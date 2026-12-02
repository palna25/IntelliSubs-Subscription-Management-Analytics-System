import React, { useState, useEffect } from 'react';
import Login from './components/login';
import Dashboard from './components/Dashboard';
import './App.css';
import AdminDashboard from './components/AdminDashboard';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(null); // null = loading
  const [role, setRole] = useState(null);
  useEffect(() => {
    const checkSession = async () => {
      try {
        const res = await fetch('/api/session', {
          credentials: 'include'
        });

        if (res.ok) {
          const data = await res.json();
          setIsAuthenticated(true);
          setRole(data.role);
        } else {
          setIsAuthenticated(false);
        }
      } catch (err) {
        setIsAuthenticated(false);
      }
    };

    checkSession();
  }, []);

  if (isAuthenticated === null) {
    return <div>Loading...</div>;
  }

  return (
    <div className="App">
      {isAuthenticated ? (
        role === "admin" ? (
          <AdminDashboard onLogout={() => setIsAuthenticated(false)} />
        ) : (
          <Dashboard onLogout={() => setIsAuthenticated(false)} />
        )
      ) : (
        <Login
        onLogin={async () => {

          const res = await fetch('/api/session', {
            credentials: 'include'
          });

          if (res.ok) {
            const data = await res.json();
            setIsAuthenticated(true);
            setRole(data.role);
          }

        }}
      />
    )}
    </div>
  );
}

export default App;