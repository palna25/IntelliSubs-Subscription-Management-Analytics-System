import React, { useEffect, useState } from "react";

function AdminDashboard({ onLogout }) {

  const [summary, setSummary] = useState(null);
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [filterType, setFilterType] = useState("ALL");
  useEffect(() => {
    fetch("/api/admin/analytics", { credentials: "include" })
      .then(res => res.json())
      .then(res => {
        if (res.success) setSummary(res.platform_summary);
      });

    fetch("/api/admin/users", { credentials: "include" })
      .then(res => res.json())
      .then(res => {
        if (res.success) setUsers(res.users);
      });
  }, []);

  const handleLogout = async () => {
    await fetch("/api/logout", {
      method: "POST",
      credentials: "include"
    });
    onLogout();
  };

  const deleteUser = async (id) => {

    if (!window.confirm("Delete this user?")) return;

    const res = await fetch(`/api/admin/users/${id}`, {
      method: "DELETE",
      credentials: "include"
    });

    const data = await res.json();

    if (data.success) {
      setUsers(users.filter(u => u._id !== id));
    }

  };

  if (!summary) return <div style={{padding:"40px"}}>Loading Admin Dashboard...</div>;

  const filteredUsers = users.filter(u => {

  // 🔍 Search filter
  const matchesSearch =
    u.email.toLowerCase().includes(search.toLowerCase()) ||
    u.username.toLowerCase().includes(search.toLowerCase());

  // 🎯 Type filter
  if (filterType === "HIGH_RISK") {
    return matchesSearch && u.high_risk_count > 0;
  }

  if (filterType === "ANOMALY") {
    return matchesSearch && u.anomaly_count > 0;
  }

  return matchesSearch; // ALL users
});

  return (

    <div className="admin-container">

      <h1>Admin Control Panel</h1>

      <div className="admin-kpi-grid">

        <div className="admin-kpi-card" onClick={() => setFilterType("ALL")}>
          <h3>Total Users</h3>
          <p>{summary.total_users}</p>
        </div>

        <div className="admin-kpi-card">
          <h3>Total Subscriptions</h3>
          <p>{summary.total_subscriptions}</p>
        </div>

        <div className="admin-kpi-card">
          <h3>Total Revenue</h3>
          <p>₹{summary.total_revenue}</p>
        </div>

        <div className="admin-kpi-card" onClick={() => setFilterType("HIGH_RISK")}>
          <h3>High Risk</h3>
          <p>{summary.high_risk_subscriptions}</p>
        </div>

        <div className="admin-kpi-card" onClick={() => setFilterType("ANOMALY")}>
          <h3>Anomalies</h3>
          <p>{summary.total_anomalies}</p>
        </div>

      </div>

      <div className="admin-users-section">

        <h2>User Management</h2>

        <input
          className="user-search"
          placeholder="Search users..."
          onChange={(e)=>setSearch(e.target.value)}
        />

        <table>

          <thead>
            <tr>
              <th>Username</th>
              <th>Email</th>
              <th>Subscriptions</th>
              <th>Total Spending</th>
              <th>High Risk</th>
              <th>Anomalies</th>
              <th>Actions</th>
            </tr>
          </thead>

          <tbody>

            {filteredUsers.map((u,index)=>(
              <tr key={index}>
                <td>{u.username}</td>
                <td>{u.email}</td>
                <td>{u.subscription_count}</td>
                <td>₹{u.total_spending}</td>
                <td>{u.high_risk_count}</td>
                <td>{u.anomaly_count}</td>
                
                <td>
                  <button
                    className="delete-btn"
                    onClick={()=>deleteUser(u._id)}
                  >
                    Delete
                  </button>
                </td>

              </tr>
            ))}

          </tbody>

        </table>

      </div>

      <button className="logout-btn" onClick={handleLogout}>
        Logout
      </button>

    </div>
  );
}

export default AdminDashboard;
