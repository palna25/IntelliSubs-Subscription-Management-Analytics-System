import smtplib
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
from typing import Tuple

from config import EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASSWORD, EMAIL_FROM


def send_email(to_address: str, subject: str, body: str) -> Tuple[bool, str]:
    if not EMAIL_HOST or not EMAIL_PORT or not EMAIL_USER or not EMAIL_PASSWORD or not EMAIL_FROM:
        return False, "Email is not configured. Set EMAIL_HOST, EMAIL_PORT, EMAIL_USER, EMAIL_PASSWORD, EMAIL_FROM."

    msg = MIMEMultipart()
    msg["From"] = EMAIL_FROM
    msg["To"] = to_address
    msg["Subject"] = subject
    msg.attach(MIMEText(body, "plain"))

    try:
        with smtplib.SMTP(EMAIL_HOST, int(EMAIL_PORT)) as server:
            server.starttls()
            server.login(EMAIL_USER, EMAIL_PASSWORD)
            server.send_message(msg)
        return True, "Email sent successfully."
    except Exception as exc:
        return False, f"Failed to send email: {exc}"


def build_reminder_email(username: str, upcoming: list, overdue: list) -> Tuple[str, str]:
    subject = "Subscription Renewal Reminder"
    lines = [f"Hello {username},", "", "Here are your upcoming renewals:"]

    if not upcoming and not overdue:
        lines.append("No upcoming renewals within your alert window.")
    else:
        if overdue:
            lines.append("")
            lines.append("Overdue subscriptions:")
            for sub in overdue:
                lines.append(f"- {sub['subscription_name']} (overdue)")

        if upcoming:
            lines.append("")
            lines.append("Upcoming renewals:")
            for sub in upcoming:
                lines.append(
                    f"- {sub['subscription_name']} (renews in {sub['days_left']} days)"
                )

    lines.append("")
    lines.append("Thanks,")
    lines.append("IntelliSubs")
    return subject, "\n".join(lines)
