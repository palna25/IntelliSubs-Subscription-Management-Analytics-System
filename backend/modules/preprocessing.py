import pandas as pd
import numpy as np
from datetime import datetime, timedelta

class DataPreprocessor:

    def clean_data(self, df):
        # Fill numeric columns with 0
        numeric_cols = df.select_dtypes(include=['int64', 'float64']).columns
        df[numeric_cols] = df[numeric_cols].fillna(0)

        # Fill string/object columns with empty string
        string_cols = df.select_dtypes(include=['string', 'object']).columns
        df[string_cols] = df[string_cols].fillna('')

        if "auto_renewal" in df.columns:
            df["auto_renewal"] = df["auto_renewal"].astype(bool)

        return df

    def normalize_features(self, df):
        df = df.copy()
        df["cost_norm"] = (
            df["monthly_cost_inr"] - df["monthly_cost_inr"].min()
        ) / (
            df["monthly_cost_inr"].max() - df["monthly_cost_inr"].min() + 1e-6
        )
        return df

    def detect_outliers(self, df):
        threshold = df["monthly_cost_inr"].mean() + 2 * df["monthly_cost_inr"].std()
        return df[df["monthly_cost_inr"] > threshold].to_dict("records")

    def enrich_subscription_data(self, df):
        if df.empty:
            return df

        df = df.copy()

        df["monthly_cost_inr"] = pd.to_numeric(df.get("monthly_cost_inr", 0), errors="coerce").fillna(0)
        df["gst_percent"] = pd.to_numeric(df.get("gst_percent", 18), errors="coerce").fillna(18)

        df["total_monthly_cost"] = df["monthly_cost_inr"] + (
            df["monthly_cost_inr"] * df["gst_percent"] / 100
        )

        if "billing_cycle" not in df.columns:
            df["billing_cycle"] = "Monthly"
        else:
            df["billing_cycle"] = df["billing_cycle"].fillna("").replace("", "Monthly")

        if "auto_renewal" not in df.columns:
            df["auto_renewal"] = True
        else:
            df["auto_renewal"] = df["auto_renewal"].fillna(True).astype(bool)

        cycle_days = {
            "Monthly": 30,
            "Quarterly": 90,
            "Yearly": 365
        }

        if "next_billing_date" not in df.columns:
            df["next_billing_date"] = pd.NaT
        else:
            df["next_billing_date"] = pd.to_datetime(df["next_billing_date"], errors="coerce")

        created_at = pd.to_datetime(df["created_at"], errors="coerce") if "created_at" in df.columns else pd.Series(pd.NaT, index=df.index)
        fallback_base_date = pd.Series(pd.Timestamp(datetime.now()), index=df.index)
        base_dates = created_at.fillna(fallback_base_date)

        for index, row in df.iterrows():
            if pd.isna(row["next_billing_date"]):
                days = cycle_days.get(row["billing_cycle"], 30)
                df.at[index, "next_billing_date"] = base_dates.loc[index] + timedelta(days=days)

        return df
