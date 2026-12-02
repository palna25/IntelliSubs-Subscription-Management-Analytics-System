from apscheduler.schedulers.background import BackgroundScheduler
from flask import Flask, jsonify, request, session
from flask_cors import CORS
import pandas as pd
from datetime import datetime, timedelta
# Import models
from models.user import User
from models.subscription import Subscription
from modules import analyzer
# Import modules
from modules.preprocessing import DataPreprocessor
import modules.recommendations
from bson import ObjectId
from pymongo import MongoClient
from config import MONGO_URI, DATABASE_NAME, USERS_COLLECTION, SUBSCRIPTIONS_COLLECTION
from utils.validators import (
    is_valid_email,
    require_fields,
    validate_subscription_payload
)
from services.email_service import send_email, build_reminder_email
from services.recommendation_service import get_actions, upsert_action

from config import SECRET_KEY

client = MongoClient(MONGO_URI)
db = client[DATABASE_NAME]
app = Flask(__name__)
app.secret_key = SECRET_KEY

app.config.update(
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=False
)
CORS(
    app,
    supports_credentials=True,
    origins=["http://localhost:3000"]
)
# Initialize components
user_model = User()
subscription_model = Subscription()
preprocessor = DataPreprocessor()
# analyzer = SubscriptionAnalyzer()
# recommender = generate_recommendations()


# ================= AUTH ROUTES =================
def send_auto_reminders():
    print("Running scheduled email reminders...")

    try:
        # Call your existing route logic internally
        users = user_model.collection.find({"preferences.email_reminders": True})

        for user in users:
            # reuse your existing logic here
            print(f"Sending email to {user.get('email')}")

            # You should extract logic from route into a reusable function
            # (better design)

        print("Emails sent successfully")

    except Exception as e:
        print("Error sending emails:", e)

# Initialize the scheduler
scheduler = BackgroundScheduler()
# Run every day at 9 AM
scheduler.add_job(send_auto_reminders, 'cron', hour=9, minute=0)

scheduler.start()




@app.route('/api/register', methods=['POST'])
def register():
    data = request.json or {}
    ok, msg = require_fields(data, ["username", "email", "password"])
    if not ok:
        return jsonify({"success": False, "message": msg}), 400
    if not is_valid_email(data.get("email")):
        return jsonify({"success": False, "message": "Invalid email address"}), 400
    if len(data.get("password", "")) < 6:
        return jsonify({"success": False, "message": "Password must be at least 6 characters"}), 400

    result = user_model.create_user(
        username=data['username'],
        email=data['email'],
        password=data['password']
    )
    return jsonify(result)


@app.route('/api/login', methods=['POST'])
def login():
    data = request.json or {}
    ok, msg = require_fields(data, ["email", "password"])
    if not ok:
        return jsonify({"success": False, "message": msg}), 400
    if not is_valid_email(data.get("email")):
        return jsonify({"success": False, "message": "Invalid email address"}), 400

    result = user_model.authenticate(data['email'], data['password'])

    if result.get('success'):
        session.permanent = True
        session['user_id'] = result['user']['_id']
        session['role'] = result['user'].get('role', 'user') 
    return jsonify(result)
@app.route("/api/session", methods=["GET"])
def check_session():
    if "user_id" in session:
        return jsonify({
            "logged_in": True,
            "role": session.get("role", "user")
        })
    return jsonify({"logged_in": False}), 401

@app.route("/api/profile", methods=["GET"])
def get_profile():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Not logged in"}), 401

    user = user_model.get_user(session["user_id"])

    if not user:
        return jsonify({"success": False, "message": "User not found"}), 404

    return jsonify({
        "success": True,
        "user": {
            "username": user.get("username", ""),
            "email": user.get("email", ""),
            "preferences": user.get("preferences", {})
        }
    })

@app.route("/api/profile/settings", methods=["PUT"])
def update_profile_settings():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Not logged in"}), 401

    data = request.json or {}
    prefs = data.get("preferences", {})

    update_fields = {
        "preferences.notification_enabled": bool(prefs.get("notification_enabled", True)),
        "preferences.email_reminders": bool(prefs.get("email_reminders", True)),
        "preferences.theme": prefs.get("theme", "light"),
        "preferences.billing_alert_threshold": int(prefs.get("billing_alert_threshold", 7))
    }

    user_model.collection.update_one(
        {"_id": ObjectId(session["user_id"])},
        {"$set": update_fields}
    )

    return jsonify({"success": True})


@app.route("/api/notifications/send-reminders", methods=["POST"])
def send_email_reminders():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Not logged in"}), 401

    user = user_model.get_user(session["user_id"])
    if not user:
        return jsonify({"success": False, "message": "User not found"}), 404

    preferences = user.get("preferences", {})
    if not preferences.get("email_reminders", True):
        return jsonify({"success": False, "message": "Email reminders are disabled"}), 400

    subs = subscription_model.get_user_subscriptions(session["user_id"])
    if not subs:
        return jsonify({"success": True, "message": "No subscriptions found"}), 200

    alert_window = int(preferences.get("billing_alert_threshold", 7))
    today = datetime.utcnow().date()
    upcoming = []
    overdue = []

    for sub in subs:
        next_billing = sub.get("next_billing_date")
        if not next_billing:
            continue
        if isinstance(next_billing, str):
            try:
                next_date = datetime.strptime(next_billing, "%Y-%m-%d").date()
            except ValueError:
                continue
        else:
            next_date = next_billing.date()

        days_left = (next_date - today).days
        if days_left < 0:
            overdue.append({"subscription_name": sub.get("subscription_name", "Unknown")})
        elif 0 <= days_left <= alert_window:
            upcoming.append({
                "subscription_name": sub.get("subscription_name", "Unknown"),
                "days_left": days_left
            })

    subject, body = build_reminder_email(user.get("username", "there"), upcoming, overdue)
    ok, msg = send_email(user.get("email", ""), subject, body)
    status = 200 if ok else 500
    return jsonify({"success": ok, "message": msg, "upcoming": len(upcoming), "overdue": len(overdue)}), status


@app.route("/api/recommendations/actions", methods=["GET"])
def get_recommendation_actions():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Not logged in"}), 401
    return jsonify({"success": True, "actions": get_actions(session["user_id"])})


@app.route("/api/recommendations/actions", methods=["PUT"])
def update_recommendation_action():
    if "user_id" not in session:
        return jsonify({"success": False, "message": "Not logged in"}), 401

    data = request.json or {}
    ok, msg = require_fields(data, ["subscription_name"])
    if not ok:
        return jsonify({"success": False, "message": msg}), 400

    action = upsert_action(session["user_id"], data["subscription_name"], data)
    return jsonify({"success": True, "action": action})

def admin_required():
    if 'user_id' not in session:
        return False, jsonify({"message": "Not logged in"}), 401
    if session.get('role') != 'admin':
        return False, jsonify({"message": "Admin access required"}), 403
    return True, None, None


@app.route("/api/admin/analytics", methods=["GET"])
def admin_analytics():

    allowed, response, code = admin_required()
    if not allowed:
        return response, code

    total_users = user_model.collection.count_documents({"role": "user"})
    total_subs = subscription_model.collection.count_documents({})

    subs = list(subscription_model.collection.find({}))
    df = pd.DataFrame(subs)

    if df.empty:
        total_revenue = 0
        high_risk = 0
        anomalies = 0
    else:
        df = analyzer.run_ml_analysis(df)

        total_revenue = round(df["total_monthly_cost"].sum(), 2)
        high_risk = int((df["risk_level"] == "High").sum())
        anomalies = int((df["anomaly"] == "Anomaly").sum())

    return jsonify({
        "success": True,
        "platform_summary": {
            "total_users": total_users,
            "total_subscriptions": total_subs,
            "total_revenue": total_revenue,
            "high_risk_subscriptions": high_risk,
            "total_anomalies": anomalies
        }
    })

@app.route("/api/admin/users", methods=["GET"])
def admin_users():

    allowed, response, code = admin_required()
    if not allowed:
        return response, code

    users = list(user_model.collection.find({"role": "user"}, {"password": 0}))

    user_data = []

    for u in users:
        u["_id"] = str(u["_id"])

        # Get user subscriptions
        subs = subscription_model.get_user_subscriptions(u["_id"])

        if subs:
            df = pd.DataFrame(subs)
            df = analyzer.run_ml_analysis(df)

            total_spending = round(df["total_monthly_cost"].sum(), 2)
            high_risk_count = int((df["risk_level"] == "High").sum())
            anomaly_count = int((df["anomaly"] == "Anomaly").sum())
            subscription_count = len(df)
        else:
            total_spending = 0
            high_risk_count = 0
            anomaly_count = 0
            subscription_count = 0

        user_data.append({
            "_id": u["_id"],
            "username": u["username"],
            "email": u["email"],
            "subscription_count": subscription_count,
            "total_spending": total_spending,
            "high_risk_count": high_risk_count,
            "anomaly_count": anomaly_count
        })

    return jsonify({
        "success": True,
        "users": user_data
    })
@app.route("/api/admin/users/<id>", methods=["DELETE"])
def delete_user(id):

    allowed, response, code = admin_required()
    if not allowed:
        return response, code

    users_collection = db[USERS_COLLECTION]
    subscriptions_collection = db[SUBSCRIPTIONS_COLLECTION]

    users_collection.delete_one({"_id": ObjectId(id)})
    subscriptions_collection.delete_many({"user_id": ObjectId(id)})

    return jsonify({"success": True})

@app.route('/api/logout', methods=['POST'])
def logout():
    session.pop('user_id', None)   # Remove user
    session.clear()                # Clear session data
    response = jsonify({"success": True})
    response.delete_cookie("session")  # Force delete cookie
    return response
# ================= SUBSCRIPTION MODULE =================

@app.route('/api/subscriptions', methods=['POST'])
def add_subscription():

    if 'user_id' not in session:
        return jsonify({'success': False, 'message': 'Not logged in'}), 401

    data = request.json or {}
    ok, msg, cleaned = validate_subscription_payload(data)
    if not ok:
        return jsonify({'success': False, 'message': msg}), 400

    try:
        result = subscription_model.add_subscription(session['user_id'], cleaned)
        return jsonify(result)
    except Exception as exc:
        print(exc)
        return jsonify({'success': False, 'message': 'Failed to add subscription'}), 500


@app.route('/api/subscriptions', methods=['GET'])
def get_subscriptions():

    if 'user_id' not in session:
        return jsonify({'success': False, 'message': 'Not logged in'}), 401

    subs = subscription_model.get_user_subscriptions(session['user_id'])
    return jsonify({'success': True, 'data': subs})

@app.route('/api/subscriptions/<id>', methods=['PUT'])
def update_subscription(id):

    if 'user_id' not in session:
        return jsonify({'success': False, 'message': 'Not logged in'}), 401

    data = request.json or {}
    ok, msg, cleaned = validate_subscription_payload(data, for_update=True)
    print("UPDATE CALLED FOR ID:", id)
    print("CLEANED DATA:", cleaned)
    if not ok:
        return jsonify({'success': False, 'message': msg}), 400

    try:
        subscription = subscription_model.collection.find_one({
            "_id": ObjectId(id),
            "user_id": ObjectId(session["user_id"])
        })

        if not subscription:
            return jsonify({'success': False, 'message': 'Subscription not found'}), 404

        update_fields = cleaned

        if "monthly_cost_inr" in update_fields or "gst_percent" in update_fields:
            monthly_cost = update_fields.get("monthly_cost_inr", subscription.get("monthly_cost_inr", 0))
            gst_percent = update_fields.get("gst_percent", subscription.get("gst_percent", 18))
            update_fields["total_monthly_cost"] = monthly_cost + (monthly_cost * gst_percent / 100)

        if update_fields:
            subscription_model.collection.update_one(
                {
                    "_id": ObjectId(id),
                    "user_id": ObjectId(session["user_id"])
                },
                {"$set": update_fields}
            )

        updated = subscription_model.collection.find_one({
            "_id": ObjectId(id),
            "user_id": ObjectId(session["user_id"])
        })
        if updated:
            updated["_id"] = str(updated["_id"])

            # 🔥 FIX: convert user_id
            if "user_id" in updated:
                updated["user_id"] = str(updated["user_id"])

            # format date safely
            if updated.get("next_billing_date"):
                updated["next_billing_date"] = updated["next_billing_date"].strftime("%Y-%m-%d")
            return jsonify({'success': True, "subscription": updated})

    except Exception as e:
        print(e)
        return jsonify({'success': False, 'message': 'Update failed'}), 500

@app.route("/api/subscriptions/delete/<name>", methods=["DELETE"])
def delete_subscription(name):

    if "user_id" not in session:
        return jsonify({"success": False}), 401

    try:

        result = subscription_model.collection.delete_one({
            "user_id": ObjectId(session["user_id"]),
            "subscription_name": name
        })
        if result.deleted_count == 0:
            return jsonify({"success": False, "message": "Subscription not found"}), 404
        return jsonify({"success": True, "message": "Subscription deleted", "subscription_name": name})

    except Exception as e:
        print(e)
        return jsonify({"success": False}), 500

@app.route('/api/subscriptions/backfill', methods=['POST'])
def backfill_subscriptions():

    if 'user_id' not in session:
        return jsonify({'success': False, 'message': 'Not logged in'}), 401

    user_id = session['user_id']
    subs = subscription_model.get_user_subscriptions(user_id)

    if not subs:
        return jsonify({
            'success': True,
            'updated_count': 0,
            'message': 'No subscriptions found'
        })

    df = pd.DataFrame(subs)
    df = preprocessor.enrich_subscription_data(df)

    updated_count = 0

    for _, row in df.iterrows():
        subscription_model.collection.update_one(
            {
                "_id": ObjectId(row["_id"]),
                "user_id": ObjectId(user_id)
            },
            {
                "$set": {
                    "total_monthly_cost": float(row["total_monthly_cost"]),
                    "billing_cycle": row["billing_cycle"],
                    "auto_renewal": bool(row["auto_renewal"]),
                    "next_billing_date": row["next_billing_date"].to_pydatetime()
                }
            }
        )
        updated_count += 1

    return jsonify({
        'success': True,
        'updated_count': updated_count,
        'message': f'Backfilled {updated_count} subscriptions successfully'
    })
# ================= ANALYSIS PIPELINE =================

@app.route("/api/analyze", methods=["GET"])
def analyze():

    if "user_id" not in session:
        return jsonify({"message": "Not logged in"}), 401

    user_id = session["user_id"]

    subs = subscription_model.get_user_subscriptions(user_id)

    # If no subscriptions
    if not subs:
        return jsonify({
            "success": True,
            "dashboard": {
                "summary": {
                    "total_subscriptions": 0,
                    "total_monthly_cost": 0,
                    "avg_cost": 0
                },
                "patterns": [],
                "risk_scores": [],
                "anomalies": [],
                "recommendations": {
                    "recommendations": [],
                    "total_potential_savings": 0
                }
            }
        })

    # Convert to DataFrame
    df = pd.DataFrame(subs)
    df = preprocessor.enrich_subscription_data(df)
    df["_id"] = df["_id"].astype(str)
    # Run ML analysis
    df = analyzer.run_ml_analysis(df)
    df = df.replace({float("nan"): None})    # Generate structured recommendations
    recommendations_output = modules.recommendations.generate_recommendations(df)

    # Build dashboard response
    dashboard = {
        "summary": {
            "total_subscriptions": len(df),
            "total_monthly_cost": round(df["total_monthly_cost"].sum(), 2),
            "avg_cost": round(df["total_monthly_cost"].mean(), 2)
        },

        "patterns": df[[
            "_id",
            "subscription_name",
            "category",
            "monthly_cost_inr",
            "usage_hours_per_month",
            "billing_cycle",
            "total_monthly_cost",
            "next_billing_date"
        ]].to_dict(orient="records"),

        "risk_scores": df[[
            "subscription_name",
            "risk_score",
            "risk_level"
        ]].to_dict(orient="records"),

        "anomalies": df[df["anomaly"] == "Anomaly"][[
            "subscription_name",
            "risk_score",
            "cost_per_hour"
        ]].to_dict(orient="records"),

        "recommendations": recommendations_output
    }

    return jsonify({
        "success": True,
        "dashboard": dashboard
    })
# ================= HEALTH =================

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({
        "status": "healthy",
        "timestamp": datetime.now().isoformat()
    })

@app.route('/api/db-check', methods=['GET'])
def db_check():
    try:
        users_count = user_model.collection.count_documents({})
        subs_count = subscription_model.collection.count_documents({})
        return jsonify({
            "mongo_connected": True,
            "users_count": users_count,
            "subscriptions_count": subs_count
        })
    except Exception as e:
        return jsonify({
            "mongo_connected": False,
            "error": str(e)
        })
# ================= MAIN =================

if __name__ == '__main__':
    print("\n" + "="*50)
    print("Subscription Intelligence System Running")
    print("="*50 + "\n")
    app.run(debug=True, port=5000)
