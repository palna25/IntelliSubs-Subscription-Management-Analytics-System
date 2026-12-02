from pymongo import MongoClient # type: ignore
from datetime import datetime, timedelta
from bson import ObjectId 
from config import MONGO_URI, DATABASE_NAME, SUBSCRIPTIONS_COLLECTION

class Subscription:

    def __init__(self):
        self.client = MongoClient(MONGO_URI)
        self.db = self.client[DATABASE_NAME]
        self.collection = self.db[SUBSCRIPTIONS_COLLECTION]

    def add_subscription(self, user_id, data):
        next_billing = data.get("next_billing_date")

        if not next_billing:

            today = datetime.now()

            if data.get("billing_cycle") == "Yearly":
                next_billing = today + timedelta(days=365)

            elif data.get("billing_cycle") == "Quarterly":
                next_billing = today + timedelta(days=90)

            else:
                next_billing = today + timedelta(days=30)

            next_billing = next_billing.strftime("%Y-%m-%d")
        subscription = {
            "user_id":ObjectId(user_id),
            "subscription_name": data.get("subscription_name"),
            "category": data.get("category"),
            "monthly_cost_inr": float(data.get("monthly_cost_inr", 0)),
            "gst_percent": float(data.get("gst_percent", 18)),
            "billing_cycle": data.get("billing_cycle"),
            "usage_hours_per_month": float(data.get("usage_hours_per_month", 0)),
            "auto_renewal": data.get("auto_renewal") in [True, "Yes", "true", "1"],
            "next_billing_date": next_billing,
            "created_at": datetime.utcnow()
        }

        next_billing_input = subscription.get("next_billing_date")

        if isinstance(next_billing_input, str):
            subscription["next_billing_date"] = datetime.strptime(next_billing_input, "%Y-%m-%d")
        elif isinstance(next_billing_input, datetime):
            subscription["next_billing_date"] = next_billing_input
        else:
            subscription["next_billing_date"] = None
        subscription["total_monthly_cost"] = (
            subscription["monthly_cost_inr"] +
            (subscription["monthly_cost_inr"] * subscription["gst_percent"] / 100)
        )

        result = self.collection.insert_one(subscription)
        subscription["_id"] = str(result.inserted_id)
        if subscription["next_billing_date"]:
            subscription["next_billing_date"] = subscription["next_billing_date"].strftime("%Y-%m-%d")
        subscription["user_id"] = str(subscription["user_id"])
        return {
            "success": True,
            "message": "Subscription added successfully",
            "subscription": subscription
        }
    
    def get_user_subscriptions(self, user_id):

        subs = list(self.collection.find({"user_id": ObjectId(user_id)}))
        # Convert ObjectId to string for JSON serialization
        for sub in subs:
            sub["_id"] = str(sub["_id"])

        return subs
