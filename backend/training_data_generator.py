import random
import pandas as pd

NUM_RECORDS = 200

categories = ["OTT", "SaaS", "Utility", "Fitness", "Cloud", "Gaming"]
regions = ["Tier1", "Tier2", "Tier3"]

def generate_record():

    category = random.choice(categories)

    if category == "OTT":
        cost = random.randint(199, 899)
    elif category == "SaaS":
        cost = random.randint(299, 1999)
    elif category == "Cloud":
        cost = random.randint(1000, 5000)
    elif category == "Gaming":
        cost = random.randint(499, 1499)
    elif category == "Fitness":
        cost = random.randint(799, 2499)
    else:
        cost = random.randint(300, 3000)

    usage = random.randint(1, 80)

    # Inject anomalies
    if random.random() < 0.1:
        cost *= random.randint(2, 4)
        usage = random.randint(0, 3)

    return {
        "monthly_cost_inr": cost,
        "gst_percent": random.choice([5, 12, 18]),
        "usage_hours_per_month": usage,
        "region": random.choice(regions)
    }

data = [generate_record() for _ in range(NUM_RECORDS)]

df = pd.DataFrame(data)
df.to_csv("training_dataset.csv", index=False)

print("Training dataset created successfully.")
