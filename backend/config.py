# Database configuration
import os
from dotenv import load_dotenv

load_dotenv()

# MongoDB Configuration
MONGO_URI = 'mongodb://localhost:27017/subscription_intelligence'
DATABASE_NAME = 'subscription_intelligence'

# Collections
USERS_COLLECTION = 'users'
SUBSCRIPTIONS_COLLECTION = 'subscriptions'
ANALYSIS_COLLECTION = 'analysis'
REPORTS_COLLECTION = 'reports'

# Secret key for sessions
SECRET_KEY = os.getenv('SECRET_KEY', 'your-secret-key-here')

# Email configuration (optional)
EMAIL_HOST = os.getenv("EMAIL_HOST")
EMAIL_PORT = os.getenv("EMAIL_PORT")
EMAIL_USER = os.getenv("EMAIL_USER")
EMAIL_PASSWORD = os.getenv("EMAIL_PASSWORD")
EMAIL_FROM = os.getenv("EMAIL_FROM")

# Collections
RECOMMENDATION_ACTIONS_COLLECTION = 'recommendation_actions'
