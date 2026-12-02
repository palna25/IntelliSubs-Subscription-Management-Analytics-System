from datetime import datetime, timedelta
from bson import ObjectId
from config import DATABASE_NAME, MONGO_URI, RECOMMENDATION_ACTIONS_COLLECTION
from pymongo import MongoClient


client = MongoClient(MONGO_URI)
db = client[DATABASE_NAME]
collection = db[RECOMMENDATION_ACTIONS_COLLECTION]


def get_actions(user_id: str):
    actions = list(collection.find({"user_id": ObjectId(user_id)}))
    action_map = {}
    for action in actions:
        snoozed_until = action.get("snoozed_until")
        if snoozed_until:
            snoozed_until = snoozed_until.isoformat()
        action_map[action["subscription_name"]] = {
            "reviewed": action.get("reviewed", False),
            "snoozed_until": snoozed_until,
            "note": action.get("note", ""),
            "priority": action.get("priority", "Normal")
        }
    return action_map


def upsert_action(user_id: str, subscription_name: str, payload: dict):
    update_fields = {
        "subscription_name": subscription_name,
        "user_id": ObjectId(user_id),
        "updated_at": datetime.utcnow()
    }

    if "reviewed" in payload:
        update_fields["reviewed"] = bool(payload.get("reviewed"))

    if "priority" in payload:
        update_fields["priority"] = str(payload.get("priority") or "Normal")

    if "note" in payload:
        update_fields["note"] = str(payload.get("note") or "")

    if "snooze_days" in payload:
        days = int(payload.get("snooze_days") or 0)
        update_fields["snoozed_until"] = datetime.utcnow() + timedelta(days=days)

    if "snoozed_until" in payload:
        update_fields["snoozed_until"] = payload.get("snoozed_until")

    collection.update_one(
        {"user_id": ObjectId(user_id), "subscription_name": subscription_name},
        {"$set": update_fields},
        upsert=True
    )

    action = collection.find_one({"user_id": ObjectId(user_id), "subscription_name": subscription_name})
    snoozed_until = action.get("snoozed_until") if action else None
    if snoozed_until:
        snoozed_until = snoozed_until.isoformat()
    return {
        "reviewed": action.get("reviewed", False) if action else False,
        "snoozed_until": snoozed_until,
        "note": action.get("note", "") if action else "",
        "priority": action.get("priority", "Normal") if action else "Normal"
    }
