import pandas as pd
import numpy as np
import joblib
from sklearn.preprocessing import StandardScaler
from sklearn.cluster import KMeans
from sklearn.ensemble import IsolationForest
from sklearn.metrics import silhouette_score

# Load dataset
df = pd.read_csv("training_dataset.csv")

# Feature Engineering
df["total_monthly_cost"] = df["monthly_cost_inr"] + (
    df["monthly_cost_inr"] * df["gst_percent"] / 100
)

df["cost_per_hour"] = df["total_monthly_cost"] / df["usage_hours_per_month"].replace(0, 1)

df["low_usage_flag"] = np.where(df["usage_hours_per_month"] < 5, 1, 0)

features = df[[
    "total_monthly_cost",
    "usage_hours_per_month",
    "cost_per_hour",
    "low_usage_flag"
]]

# Scaling
scaler = StandardScaler()
scaled_features = scaler.fit_transform(features)

# Train KMeans
kmeans = KMeans(n_clusters=3, random_state=42, n_init=10)
clusters = kmeans.fit_predict(scaled_features)

sil_score = silhouette_score(scaled_features, clusters)

# Train Isolation Forest
iso_forest = IsolationForest(contamination=0.05, random_state=42)
iso_forest.fit(scaled_features)

# Save models
joblib.dump(scaler, "scaler.pkl")
joblib.dump(kmeans, "kmeans.pkl")
joblib.dump(iso_forest, "iso_forest.pkl")

print("Models trained and saved successfully.")
print("Silhouette Score:", sil_score)
