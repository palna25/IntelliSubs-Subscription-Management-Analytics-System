import re
from datetime import datetime


EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
ALLOWED_BILLING_CYCLES = {"Monthly", "Quarterly", "Yearly"}


def is_valid_email(email: str) -> bool:
    return bool(email) and bool(EMAIL_RE.match(email))


def require_fields(data: dict, fields):
    missing = [field for field in fields if not data.get(field)]
    if missing:
        return False, f"Missing required fields: {', '.join(missing)}"
    return True, ""


def parse_positive_float(value, field: str, allow_zero: bool = False):
    try:
        parsed = float(value)
    except (TypeError, ValueError):
        return False, f"{field} must be a number", None

    if allow_zero:
        if parsed < 0:
            return False, f"{field} must be zero or greater", None
    else:
        if parsed <= 0:
            return False, f"{field} must be greater than zero", None

    return True, "", parsed


def parse_date(value):
    if not value:
        return True, "", None

    # Already datetime → OK
    if isinstance(value, datetime):
        return True, "", value

    # Convert to string safely
    if isinstance(value, str):
        try:
            return True, "", datetime.strptime(value.strip(), "%Y-%m-%d")
        except ValueError:
            return False, "Date must be in YYYY-MM-DD format", None

    # Any other type → invalid
    return False, "Invalid date value", None
def validate_subscription_payload(data: dict, for_update: bool = False):
    cleaned = {}

    if not for_update:
        ok, msg = require_fields(
            data,
            ["subscription_name", "category", "monthly_cost_inr", "usage_hours_per_month"]
        )
        if not ok:
            return False, msg, None

    if "subscription_name" in data:
        name = str(data.get("subscription_name", "")).strip()
        if not name:
            return False, "Subscription name is required", None
        cleaned["subscription_name"] = name

    if "category" in data:
        category = str(data.get("category", "")).strip()
        if not category:
            return False, "Category is required", None
        cleaned["category"] = category

    if "monthly_cost_inr" in data:
        ok, msg, value = parse_positive_float(data.get("monthly_cost_inr"), "Monthly cost")
        if not ok:
            return False, msg, None
        cleaned["monthly_cost_inr"] = value

    if "usage_hours_per_month" in data:
        ok, msg, value = parse_positive_float(
            data.get("usage_hours_per_month"),
            "Usage hours",
            allow_zero=True
        )
        if not ok:
            return False, msg, None
        cleaned["usage_hours_per_month"] = value

    if "billing_cycle" in data and data.get("billing_cycle"):
        cycle = str(data.get("billing_cycle")).strip()
        if cycle not in ALLOWED_BILLING_CYCLES:
            return False, "Billing cycle must be Monthly, Quarterly, or Yearly", None
        cleaned["billing_cycle"] = cycle

    if "next_billing_date" in data:
        print("TYPE:", type(data.get("next_billing_date")))
        ok, msg, parsed_date = parse_date(data.get("next_billing_date"))
        if not ok:
            return False, msg, None
        if parsed_date:
            cleaned["next_billing_date"] = parsed_date

    if "gst_percent" in data:
        ok, msg, value = parse_positive_float(
            data.get("gst_percent"),
            "GST percent",
            allow_zero=True
        )
        if not ok:
            return False, msg, None
        cleaned["gst_percent"] = value

    if "auto_renewal" in data:
        cleaned["auto_renewal"] = bool(data.get("auto_renewal"))

    return True, "", cleaned
