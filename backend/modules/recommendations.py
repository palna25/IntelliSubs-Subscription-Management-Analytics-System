def generate_recommendations(df):

    recommendations = []
    total_savings = 0

    for _, row in df.iterrows():

        risk_score = float(row.get('risk_score', 0))

        # normalize if needed
        if risk_score > 1:
            risk_score = risk_score / 100

        risk_level = row.get("risk_level", "Low")
        monthly_cost = float(row.get('total_monthly_cost', 0))

        # ✅ NEW LOGIC (based on ML)
        if risk_level == "High":
            if monthly_cost > 500:
                action = "Cancel Subscription"
            else:
                action = "Downgrade Plan"

        elif risk_level == "Medium":
            action = "Monitor Usage"

        else:
            action = "Keep Subscription"

        # ✅ savings
        if action == "Cancel Subscription":
            estimated_savings = monthly_cost
        elif action == "Downgrade Plan":
            estimated_savings = monthly_cost * 0.5
        else:
            estimated_savings = 0

        total_savings += estimated_savings

        recommendations.append({
            "subscription_name": row['subscription_name'],
            "risk_score": round(risk_score * 100, 2),
            "action": action,
            "estimated_savings": round(estimated_savings, 2)
        })

    return {
        "recommendations": recommendations,
        "total_potential_savings": round(total_savings, 2)
    }