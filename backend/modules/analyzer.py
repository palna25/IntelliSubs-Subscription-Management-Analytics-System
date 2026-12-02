import pandas as pd
import joblib
import numpy as np

# Load trained models (DO NOT re-train)
scaler = joblib.load("scaler.pkl")
kmeans = joblib.load("kmeans.pkl")
iso_forest = joblib.load("iso_forest.pkl")


def run_ml_analysis(df):

    if df.empty:
        return df

    df = df.copy()

    # -------------------------
    # 1️⃣ Ensure Numeric Types
    # -------------------------

    df['monthly_cost_inr'] = pd.to_numeric(df['monthly_cost_inr'], errors='coerce').fillna(0)
    df['usage_hours_per_month'] = pd.to_numeric(df['usage_hours_per_month'], errors='coerce').fillna(0)
    df['gst_percent'] = pd.to_numeric(df['gst_percent'], errors='coerce').fillna(18)

    # -------------------------
    # 2️⃣ Feature Engineering
    # -------------------------

    df['total_monthly_cost'] = df['monthly_cost_inr'] + (
        df['monthly_cost_inr'] * df['gst_percent'] / 100
    )

    df['cost_per_hour'] = df.apply(
    lambda row: row['total_monthly_cost'] / row['usage_hours_per_month']
    if row['usage_hours_per_month'] > 0 else row['total_monthly_cost'],
    axis=1
    )

    df['low_usage_flag'] = np.where(df['usage_hours_per_month'] < 5, 1, 0)

    # -------------------------
    # 3️⃣ Select ML Features
    # -------------------------

    features = df[[
        'total_monthly_cost',
        'usage_hours_per_month',
        'cost_per_hour',
        'low_usage_flag'
    ]]

    # -------------------------
    # 4️⃣ Use TRAINED Scaler
    # -------------------------

    scaled_features = scaler.transform(features)

    # -------------------------
    # 5️⃣ Use TRAINED KMeans
    # -------------------------

    df['cluster'] = kmeans.predict(scaled_features)

    # Determine high-risk cluster dynamically
    cluster_means = df.groupby('cluster')['cost_per_hour'].mean()
    high_cost_cluster = cluster_means.idxmax()

    df['cluster_label'] = df['cluster'].apply(
        lambda x: "High Risk" if x == high_cost_cluster else "Moderate / Efficient"
    )

    # -------------------------
    # 6️⃣ Use TRAINED Isolation Forest
    # -------------------------

    anomaly_pred = iso_forest.predict(scaled_features)

    df['anomaly'] = np.where(anomaly_pred == -1, "Anomaly", "Normal")
    
    # -------------------------
    # 7️⃣ Composite Risk Score
    # -------------------------

    normalized_cost = df['cost_per_hour'] / df['cost_per_hour'].max()
    anomaly_flag = np.where(df['anomaly'] == "Anomaly", 1, 0)

    df['risk_score'] = (
        0.5 * normalized_cost +
        0.3 * df['low_usage_flag'] +
        0.2 * anomaly_flag
    )

    df['risk_score'] = df['risk_score'] / df['risk_score'].max()
    # -------------------------
# 8️⃣ Risk Level Classification
# -------------------------

    def classify_risk(row):

        if row["usage_hours_per_month"] == 0:
            return "High"

        if row["cost_per_hour"] > 50:
            return "High"

        if row["cost_per_hour"] > 20:
            return "Medium"

        if row["anomaly"] == "Anomaly":
            return "Medium"

        return "Low"

    df["risk_level"] = df.apply(classify_risk, axis=1)
# -------------------------
# 9️⃣ Recommendation Engine
# -------------------------

    def generate_recommendation(row):

    # Cancel only when zero usage
        if row['usage_hours_per_month'] == 0:
            return "Cancel Subscription"

        # Very expensive for usage
        if row['cost_per_hour'] > 50:
            return "Downgrade Plan"

        # ML anomaly
        if row['anomaly'] == "Anomaly":
            return "Investigate Billing"

        # Moderate efficiency
        if row['risk_level'] == "Medium":
            return "Monitor Usage"

        return "No Action Needed"
    df['recommendation'] = df.apply(generate_recommendation, axis=1)
   
    return df
