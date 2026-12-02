from datetime import datetime
import bcrypt
from pymongo import MongoClient
from config import MONGO_URI, DATABASE_NAME, USERS_COLLECTION

class User:
    def __init__(self):
        self.client = MongoClient(MONGO_URI)
        self.db = self.client[DATABASE_NAME]
        self.collection = self.db[USERS_COLLECTION]
    
    def create_user(self, username, email, password):
        if self.collection.find_one({'$or': [{'email': email}, {'username': username}]}):
            return {'success': False, 'message': 'User already exists'}
        
        salt = bcrypt.gensalt()
        hashed = bcrypt.hashpw(password.encode('utf-8'), salt)
        
        user = {
            'username': username,
            'email': email,
            'password': hashed,
            'role':'user',
            'created_at': datetime.now(),
            'updated_at': datetime.now(),
            'total_subscriptions': 0,
            'total_monthly_cost': 0,
            'preferences': {
                'currency': 'USD',
                'notification_enabled': True,
                'email_reminders': True,
                'theme': 'light',
                'billing_alert_threshold': 7
            }
        }
        
        result = self.collection.insert_one(user)
        return {'success': True, 'user_id': str(result.inserted_id)}
    
    def authenticate(self, email, password):
        user = self.collection.find_one({'email': email})
        
        if user and bcrypt.checkpw(password.encode('utf-8'), user['password']):
            user['_id'] = str(user['_id'])   # Convert ObjectId to string
            user.pop('password', None)       # Remove password before sending
            
            return {'success': True, 'user': user}
        
        return {'success': False, 'message': 'Invalid credentials'}
    def get_user(self, user_id):
        from bson.objectid import ObjectId
        user = self.collection.find_one({'_id': ObjectId(user_id)})
        if user:
            user['_id'] = str(user['_id'])
            user.pop('password', None)
        return user
