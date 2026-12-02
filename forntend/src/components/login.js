import React, { useState } from 'react';

function Login({ onLogin }) {
  const [isLogin, setIsLogin] = useState(true);
  const [form, setForm] = useState({ email: '', password: '', username: '' });
  const [error, setError] = useState('');

  const handleChange = (e) => {
    setForm({...form, [e.target.name]: e.target.value});
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const endpoint = isLogin ? '/api/login' : '/api/register';

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
      credentials: 'include'
    });

    const data = await response.json();
    if (data.success) {

  // verify session
  const sessionCheck = await fetch('/api/session', {
    credentials: 'include'
  });

  if (sessionCheck.ok) {
    onLogin();
  }
}
else {
  setError(data.message || 'Authentication failed');
}
  };

  return (
    <div className="auth-wrapper">
      <div className="auth-card">
        <div className="auth-hero">
          <div className="auth-badge">Smart Subscription Control</div>
          <h1>IntelliSubs</h1>
          <p>
            Track spending, detect anomalies, and organize every subscription in one focused workspace.
          </p>

          <div className="auth-feature-list">
            <div className="auth-feature-card">
              <span>📊</span>
              <div>
                <strong>Live Insights</strong>
                <p>Know where your monthly spend is going.</p>
              </div>
            </div>

            <div className="auth-feature-card">
              <span>🚨</span>
              <div>
                <strong>Anomaly Alerts</strong>
                <p>Catch unusual subscription behavior early.</p>
              </div>
            </div>

            <div className="auth-feature-card">
              <span>💡</span>
              <div>
                <strong>Better Decisions</strong>
                <p>See risk and savings recommendations instantly.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="auth-panel">
          <div className="auth-panel-header">
            <div className="auth-panel-icon">{isLogin ? '🔐' : '✨'}</div>
            <h2>{isLogin ? 'Welcome Back' : 'Create Account'}</h2>
            <p>{isLogin ? 'Sign in to continue to your dashboard.' : 'Create your account and start tracking smarter.'}</p>
          </div>

          {error && <p className="error">{error}</p>}

          <form onSubmit={handleSubmit} className="auth-form">
            {!isLogin && (
              <div className="auth-field">
                <label htmlFor="username">Username</label>
                <input id="username" name="username" placeholder="Enter your username" onChange={handleChange} required />
              </div>
            )}

            <div className="auth-field">
              <label htmlFor="email">Email</label>
              <input id="email" name="email" type="email" placeholder="you@example.com" onChange={handleChange} required />
            </div>

            <div className="auth-field">
              <label htmlFor="password">Password</label>
              <input id="password" name="password" type="password" placeholder="Enter your password" onChange={handleChange} required />
            </div>

            <button type="submit" className="auth-submit">{isLogin ? 'Login' : 'Register'}</button>
          </form>

          <button type="button" onClick={() => setIsLogin(!isLogin)} className="switch">
            {isLogin ? 'Create an account' : 'Already have an account?'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default Login;
