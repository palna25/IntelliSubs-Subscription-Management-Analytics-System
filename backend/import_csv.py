import pandas as pd
from pymongo import MongoClient

client = MongoClient("mongodb://localhost:27017/")
db = client["subscription_intelligence"]
collection = db["subscriptions"]

df = pd.read_csv("../datasets/subscriptions_india.csv")

data = df.to_dict(orient="records")

collection.delete_many({})  # clear old data
collection.insert_many(data)

print("Data imported successfully")