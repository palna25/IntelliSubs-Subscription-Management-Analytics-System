import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import html2canvas from "html2canvas";
import React, { useState, useEffect, useCallback } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  Legend,
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  CartesianGrid
} from "recharts";

function Dashboard({ onLogout }) {
  const [dashboardData, setDashboardData] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isBackfilling, setIsBackfilling] = useState(false);
  const [activeTab, setActiveTab] = useState('overview');
  const [showModal, setShowModal] = useState(false);
  const [riskFilter, setRiskFilter] = useState("ALL");
  const [toast, setToast] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    subscription_name: '',
    category: '',
    monthly_cost_inr: '',
    usage_hours_per_month: '',
    billing_cycle: 'Monthly',
    next_billing_date: ''
  });
  const [settings, setSettings] = useState({
    notification_enabled: true,
    email_reminders: true,
    theme: "light",
    billing_alert_threshold: 7
    
  });
  useEffect(() => {
  if (settings.theme === "dark") {
    document.body.classList.add("dark-mode");
    document.body.classList.remove("light-mode");
  } else {
    document.body.classList.add("light-mode");
    document.body.classList.remove("dark-mode");
  }
}, [settings.theme]);
  
  const [recommendationActions, setRecommendationActions] = useState({});
  const [recommendationDrafts, setRecommendationDrafts] = useState({});
  const [newSub, setNewSub] = useState({
    subscription_name: '',
    category: '',
    monthly_cost_inr: '',
    usage_hours_per_month: '',
    billing_cycle: 'Monthly',
    next_billing_date: ''
  });

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      const [response, profileResponse, recActionsResponse] = await Promise.all([
        fetch('/api/analyze', {
          credentials: 'include'
        }),
        fetch('/api/profile', {
          credentials: 'include'
        }),
        fetch('/api/recommendations/actions', {
          credentials: 'include'
        })
      ]);

      if (!response.ok || !profileResponse.ok) {
        onLogout();
        return;
      }

      const data = await response.json();
      const profileData = await profileResponse.json();
      const recActionsData = recActionsResponse.ok ? await recActionsResponse.json() : { actions: {} };

      if (data.success) {
        setDashboardData(data.dashboard);
        setProfile(profileData.user || null);
        if (profileData.user?.preferences) {
          setSettings(prev => ({
            ...prev,
            ...profileData.user.preferences
          }));
        }
        if (recActionsData?.actions) {
          setRecommendationActions(recActionsData.actions);
          setRecommendationDrafts((prev) => {
            const next = { ...prev };
            Object.keys(recActionsData.actions).forEach((key) => {
              if (next[key] === undefined) {
                next[key] = recActionsData.actions[key]?.note || "";
              }
            });
            return next;
          });
        }
      } else {
        onLogout();
      }
    } catch (err) {
      console.error(err);
      onLogout();
    } finally {
      setLoading(false);
    }
  }, [onLogout]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleLogout = async () => {
    try {
      await fetch('/api/logout', {
        method: 'POST',
        credentials: 'include'
      });
    } catch (err) {
      console.error(err);
    }

    onLogout();
  };

  const handleChange = (e) => {
    setNewSub({
      ...newSub,
      [e.target.name]: e.target.value
    });
  };

  const handleAddSubscription = async (e) => {
    e.preventDefault();
    if (!newSub.subscription_name || !newSub.category) {
      setToast({ type: "error", message: "Please fill in the required fields." });
      return;
    }
    if (Number(newSub.monthly_cost_inr) <= 0) {
      setToast({ type: "error", message: "Monthly cost must be greater than zero." });
      return;
    }

    try {
      const response = await fetch('/api/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(newSub)
      });

      const data = await response.json();

      if (data.success) {
        setShowModal(false);
        await loadDashboard();
        setToast({ type: "success", message: "Subscription added successfully." });
      }
    } catch (err) {
      console.error(err);
      setToast({ type: "error", message: "Failed to add subscription." });
    }
  };

  const handleBackfillSubscriptions = async () => {
    try {
      setIsBackfilling(true);

      const response = await fetch('/api/subscriptions/backfill', {
        method: 'POST',
        credentials: 'include'
      });

      const data = await response.json();

      if (data.success) {
        setToast({ type: "success", message: data.message || "Subscription data updated successfully." });
        await loadDashboard();
        return;
      }

      setToast({ type: "error", message: data.message || "Failed to backfill subscription data." });
    } catch (err) {
      console.error(err);
      setToast({ type: "error", message: "Failed to backfill subscription data." });
    } finally {
      setIsBackfilling(false);
    }
  };
  

  if (loading) return <div className="loading">Loading dashboard...</div>;

const exportUserReport = () => {
  if (!dashboardData) {
    setToast({ type: "error", message: "No data to export." });
    return;
  }

  const doc = new jsPDF();

  const {
    summary = {},
    patterns = [],
    risk_scores = [],
    recommendations = { recommendations: [], total_potential_savings: 0 }
  } = dashboardData;

  const totalMonthly = Number(summary.total_monthly_cost || 0);
  const totalSavings = Number(recommendations.total_potential_savings || 0);

  // ================= PAGE 1 =================
  doc.setFontSize(18);
  doc.text("Subscription Report", 14, 20);

  doc.setFontSize(11);
  doc.text(`Generated on: ${new Date().toLocaleString()}`, 14, 28);

  doc.setFontSize(14);
  doc.text("Summary", 14, 45);

  doc.setFontSize(11);
  doc.text(`Total Subscriptions: ${summary.total_subscriptions || 0}`, 14, 55);
  doc.text(`Total Monthly Spend: Rs ${totalMonthly.toFixed(2)}`, 14, 62);
  doc.text(`Potential Savings: Rs ${totalSavings.toFixed(2)}`, 14, 69);

  // ✅ SIMPLE INSIGHTS
  const highRiskCount = risk_scores.filter(r => r.risk_level === "High").length;

  doc.setFontSize(14);
  doc.text("Key Insights", 14, 90);

  doc.setFontSize(11);
  doc.text(`• ${highRiskCount} subscriptions are high risk`, 14, 100);
  doc.text(`• You can save Rs ${totalSavings.toFixed(2)} monthly`, 14, 107);
  doc.text(`• Review unused or costly subscriptions`, 14, 114);

  // ================= PAGE 2 =================
  doc.addPage();

  // -------- HIGH RISK TABLE --------
  const highRisk = risk_scores.filter(r => r.risk_level === "High");

  const riskRows = highRisk.map(r => {
    const p = patterns.find(x => x.subscription_name === r.subscription_name);

    return [
      r.subscription_name,
      p?.usage_hours_per_month ?? "N/A",
      `Rs ${(p?.total_monthly_cost || 0).toFixed(2)}`,
      r.risk_level
    ];
  });

  doc.setFontSize(14);
  doc.text("High Risk Subscriptions", 14, 20);

  autoTable(doc, {
    startY: 25,
    head: [["Service", "Usage (hrs)", "Cost", "Risk"]],
    body: riskRows,
    styles: { fontSize: 10 },
    theme: "grid"
  });

  // -------- RECOMMENDATIONS --------
  const recRows = recommendations.recommendations.map(r => [
    r.subscription_name,
    r.action,
    `Rs ${r.estimated_savings.toFixed(2)}`
  ]);

  doc.setFontSize(14);
  doc.text("Recommended Actions", 14, doc.lastAutoTable.finalY + 15);

  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 20,
    head: [["Service", "Action", "Savings"]],
    body: recRows,
    styles: { fontSize: 10 },
    theme: "grid"
  });

  doc.save("subscription_report.pdf");
};

const calculateDaysLeft = (date) => {

  if (!date) return "N/A";

  const today = new Date();
  const billing = new Date(date);

  const diffTime = billing - today;

  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (diffDays < 0) return "Expired";

  return diffDays + " days";
};


  const riskCounts = [
  {
    name: "Low",
    value: dashboardData?.risk_scores?.filter(
      r => r.risk_level === "Low"
    ).length || 0
  },
  {
    name: "Medium",
    value: dashboardData?.risk_scores?.filter(
      r => r.risk_level === "Medium"
    ).length || 0
  },
  {
    name: "High",
    value: dashboardData?.risk_scores?.filter(
      r => r.risk_level === "High"
    ).length || 0
  }
];

const deleteSubscription = async (name) => {

  const confirmDelete = window.confirm(
    "Are you sure you want to delete this subscription?"
  );

  if (!confirmDelete) return;

  try {

    const response = await fetch(`/api/subscriptions/delete/${name}`, {
      method: "DELETE",
      credentials: "include"
    });

    const data = await response.json();

    if (data.success) {
      await loadDashboard();
      setToast({ type: "success", message: "Subscription deleted." });
    }

  } catch (err) {
    console.error(err);
    setToast({ type: "error", message: "Failed to delete subscription." });
  }
};

const startEditSubscription = (sub) => {
  const formattedDate = sub.next_billing_date
    ? new Date(sub.next_billing_date).toISOString().slice(0, 10)
    : "";

  setEditingId(sub._id);
  setEditForm({
    subscription_name: sub.subscription_name || "",
    category: sub.category || "",
    monthly_cost_inr: sub.monthly_cost_inr ?? "",
    usage_hours_per_month: sub.usage_hours_per_month ?? "",
    billing_cycle: sub.billing_cycle || "Monthly",
    next_billing_date: formattedDate
  });
};

const handleEditChange = (e) => {
  setEditForm({
    ...editForm,
    [e.target.name]: e.target.value
  });
};

const saveEditSubscription = async () => {
  if (!editingId) return;
  if (!editForm.subscription_name) {
    setToast({ type: "error", message: "Service name is required." });
    return;
  }
  if (Number(editForm.monthly_cost_inr) <= 0) {
    setToast({ type: "error", message: "Monthly cost must be greater than zero." });
    return;
  }

  try {
    const response = await fetch(`/api/subscriptions/${editingId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(editForm)
    });

    const data = await response.json();

    if (data.success) {
      setEditingId(null);
      await loadDashboard();
      setToast({ type: "success", message: "Subscription updated." });
    } else {
      setToast({ type: "error", message: data.message || "Failed to update subscription." });
    }
  } catch (err) {
    console.error(err);
    setToast({ type: "error", message: "Failed to update subscription." });
  }
};

const updateRecommendationAction = async (subscriptionName, payload) => {
  try {
    const res = await fetch("/api/recommendations/actions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        subscription_name: subscriptionName,
        ...payload
      })
    });
    const data = await res.json();
    if (data.success) {
      setRecommendationActions((prev) => ({
        ...prev,
        [subscriptionName]: data.action
      }));
      if (payload.note !== undefined) {
        setRecommendationDrafts((prev) => ({
          ...prev,
          [subscriptionName]: payload.note
        }));
      }
      setToast({ type: "success", message: "Recommendation updated." });
    } else {
      setToast({ type: "error", message: data.message || "Failed to update recommendation." });
    }
  } catch (err) {
    setToast({ type: "error", message: "Failed to update recommendation." });
  }
};


const upcomingBills = dashboardData.patterns.filter(sub => {

  if (!sub.next_billing_date) return false;

  const billDate = new Date(sub.next_billing_date);
  const today = new Date();

  const diffDays =
    (billDate - today) / (1000 * 60 * 60 * 24);

  return diffDays <= 5 && diffDays >= 0;
});


const totalSubscriptions =
  riskCounts.reduce((sum, item) => sum + item.value, 0);
  
const financialData = [
  {
    name: "Total Cost",
    value: dashboardData.summary.total_monthly_cost
  },
  {
    name: "Potential Savings",
    value: dashboardData.recommendations?.total_potential_savings || 0
  },
  {
    name: "Optimized Cost",
    value:
      dashboardData.summary.total_monthly_cost -
      (dashboardData.recommendations?.total_potential_savings || 0)
  }
];
const totalSavings = dashboardData.recommendations?.total_potential_savings || 0;

const topCostSubscriptions =
  [...dashboardData.patterns]
    .sort((a, b) => b.total_monthly_cost - a.total_monthly_cost)
    .slice(0, 5);

const riskData = [
  {
    name: "Low",
    value: dashboardData.risk_scores.filter(r => r.risk_level === "Low").length,
    color: "#16a34a"
  },
  {
    name: "Medium",
    value: dashboardData.risk_scores.filter(r => r.risk_level === "Medium").length,
    color: "#d97706"
  },
  {
    name: "High",
    value: dashboardData.risk_scores.filter(r => r.risk_level === "High").length,
    color: "#dc2626"
  }
];
if (!dashboardData) return <div>No data available</div>;

  const anomalyRows = (dashboardData.anomalies || []).map((anomaly) => {
    const pattern = dashboardData.patterns.find(
      (item) => item.subscription_name === anomaly.subscription_name
    );
    const risk = dashboardData.risk_scores.find(
      (item) => item.subscription_name === anomaly.subscription_name
    );

    return {
      ...anomaly,
      usage_hours_per_month: pattern?.usage_hours_per_month ?? "N/A",
      total_monthly_cost: pattern?.total_monthly_cost,
      risk_level: risk?.risk_level ?? "High"
    };
  });

  const anomalyCount = anomalyRows.length;
  const today = new Date();
  const daysBetween = (date) => Math.ceil((date - today) / (1000 * 60 * 60 * 24));

  const alertWindow = Number(settings.billing_alert_threshold || 7);
  const upcoming7 = dashboardData.patterns.filter(sub => {
    if (!sub.next_billing_date) return false;
    const diff = daysBetween(new Date(sub.next_billing_date));
    return diff >= 0 && diff <= alertWindow;
  });

  const upcoming30 = dashboardData.patterns.filter(sub => {
    if (!sub.next_billing_date) return false;
    const diff = daysBetween(new Date(sub.next_billing_date));
    return diff >= 0 && diff <= 30;
  });

  const overdueBills = dashboardData.patterns.filter(sub => {
    if (!sub.next_billing_date) return false;
    const diff = daysBetween(new Date(sub.next_billing_date));
    return diff < 0;
  });
  const riskRows = dashboardData.patterns.map((sub) => {
    const risk = dashboardData.risk_scores.find(
      (item) => item.subscription_name === sub.subscription_name
    );
    return {
      ...sub,
      risk_level: risk?.risk_level || "Low"
    };
  });
  const filteredRiskRows =
    riskFilter === "ALL"
      ? riskRows
      : riskRows.filter(row => row.risk_level?.toUpperCase() === riskFilter);
  return (
    <div className="app-layout">
      {toast && (
        <div className={`toast toast-${toast.type}`}>
          {toast.message}
        </div>
      )}

      <div className="sidebar">
  <div className="sidebar-top">
    <h2 className="logo">⚡ IntelliSubs</h2>
    <p className="region">India</p>
  </div>

  <div className="sidebar-nav">
    <button className={activeTab === 'overview' ? "active" : ""} onClick={() => setActiveTab('overview')}>📊 Overview</button>
    <button className={activeTab === 'recommendations' ? "active" : ""} onClick={() => setActiveTab('recommendations')}>💡 Recommendations</button>
    <button className={activeTab === 'risk' ? "active" : ""} onClick={() => setActiveTab('risk')}>⚠ Risk Analysis</button>
    <button className={activeTab === 'anomalies' ? "active" : ""} onClick={() => setActiveTab('anomalies')}>🚨 Anomalies</button>
    <button className={activeTab === 'manage' ? "active" : ""} onClick={() => setActiveTab('manage')}>📦 Manage Subscriptions</button>
    <button className={activeTab === 'profile' ? "active" : ""} onClick={() => setActiveTab('profile')}>👤 View Profile</button>
  </div>

  <div className="sidebar-bottom">
    <button onClick={handleLogout} className="logout-btn">
      Logout
    </button>
  </div>
</div>
      <div className="main-content">

        {(activeTab === 'overview' || activeTab === 'profile') && <div className="topbar">
          <button className="add-btn" onClick={() => setShowModal(true)}>
            + Add Subscription
          </button>
          <button onClick={exportUserReport} className="export-btn">
            📄 Export Report
          </button>
        </div>}
        {dashboardData && (
          <>
            {(activeTab === 'overview' || activeTab === 'profile') && <div className="kpi-grid">
              <div className="kpi-card">
                <h4>Total Subscriptions</h4>
                <p>{dashboardData.summary.total_subscriptions}</p>
              </div>

              <div className="kpi-card">
                <h4>Total Monthly Cost (₹)</h4>
                <p>₹{dashboardData.summary.total_monthly_cost}</p>
              </div>

              <div className="kpi-card highlight">
                <h4>Potential Savings (₹)</h4>
                <p>₹{dashboardData.recommendations?.total_potential_savings || 0}</p>
              </div>
            </div>}

            {activeTab === 'overview' && (
    
            
            <div className="dashboard-section">

                  <h3>Risk Distribution Overview</h3>
                  {settings.notification_enabled ? (
                    (upcoming7.length > 0 || overdueBills.length > 0) && (
  <>
    <div className="billing-alert">

      <h3>Upcoming Billing Alerts</h3>

      {overdueBills.map((sub, index) => (
        <p key={`overdue-${index}`}>
          ❗ {sub.subscription_name} is overdue
        </p>
      ))}

      {upcoming7.map((sub, index) => (
        <p key={`upcoming-${index}`}>
          ⚠ {sub.subscription_name} renews in {calculateDaysLeft(sub.next_billing_date)}
        </p>
      ))}

    </div>

  </>
)
                  ) : (
                    <div
                      className="billing-alert"
                      style={{ background: "#e2e8f0", border: "1px solid #cbd5f5" }}
                    >
                      <h3>Notifications Off</h3>
                      <p>Turn on notifications in Profile to see upcoming billing alerts.</p>
                    </div>
                  )}

                  <div className="card" style={{ marginBottom: "24px" }}>
                    <h2>Upcoming Renewals</h2>

                    <div style={{ display: "flex", gap: "16px", flexWrap: "wrap" }}>
                      <div style={{ flex: "1 1 220px", background: "#f1f5f9", padding: "14px", borderRadius: "12px" }}>
                        <strong>Next {alertWindow} Days</strong>
                        <p>{upcoming7.length} renewals</p>
                      </div>

                      <div style={{ flex: "1 1 220px", background: "#f1f5f9", padding: "14px", borderRadius: "12px" }}>
                        <strong>Next 30 Days</strong>
                        <p>{upcoming30.length} renewals</p>
                      </div>

                      <div style={{ flex: "1 1 220px", background: "#fee2e2", padding: "14px", borderRadius: "12px" }}>
                        <strong>Overdue</strong>
                        <p>{overdueBills.length} subscriptions</p>
                      </div>
                    </div>
                  </div>
                    <div id="dashboardChart">
                  <div style={{ display: "flex", gap: "40px", alignItems: "center" }}>

                    {/* LEFT SIDE – DONUT */}
                    <div style={{ flex: 1 }}>
                      
                      <ResponsiveContainer width="100%" height={350}>
                        <PieChart>
                          <Pie
                            data={riskData}
                            dataKey="value"
                            nameKey="name"
                            innerRadius={90}
                            outerRadius={130}
                            label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                          >
                            {riskData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={entry.color} />
                            ))}
                          </Pie>
                          <text
                            x="50%"
                            y="46%"
                            textAnchor="middle"
                            dominantBaseline="middle"
                            style={{ fontSize: "40px", fontWeight: "800", fill: "#943f27" }}
                          >
                            {totalSubscriptions}
                          </text>
                          <Tooltip formatter={(value) => [`${value} Subscriptions`, "Count"]} />
                          <Legend verticalAlign="bottom" height={40} />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>

                    {/* RIGHT SIDE – OPTIMIZATION BAR */}
                    <div style={{ flex: 1 }}>
                      <ResponsiveContainer width="100%" height={350}>
                        <BarChart
                          data={financialData}
                          layout="vertical"
                          margin={{ top: 10, right: 30, left: 20, bottom: 10 }}
                        >
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis type="number" />
                          <YAxis type="category" dataKey="name" />
                          <Tooltip formatter={(value) => `₹${value.toFixed(2)}`} />
                          <Bar
                            dataKey="value"
                            fill="#6366f1"
                            radius={[0, 8, 8, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>

                  </div>
                  </div>
                  <div className="card">
                    <h2>Top 5 Costliest Subscriptions</h2>

                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart
                        data={topCostSubscriptions}
                        margin={{ top: 20, right: 30, left: 20, bottom: 60 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" />

                        <XAxis
                          dataKey="subscription_name"
                          angle={0}
                          textAnchor="end"
                          interval={0} />

                        <YAxis tickFormatter={(value) => `₹${value}`} />

                        <Tooltip
                          formatter={(value) => [`₹${value}`, "Monthly Cost"]} />

                        <Bar
                          dataKey="total_monthly_cost"
                          fill="#6366f1"
                          radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>

                  </div>

                  


                </div>
)}
{activeTab === 'risk' && (
  <div className="card">
    <div className="card">
  <h3>Risk Summary</h3>

    <div style={{display:"flex", gap:"20px", flexWrap:"wrap"}}>

    <button
      onClick={() => setRiskFilter("LOW")}
      style={{background:"#dcfce7", padding:"12px", borderRadius:"8px", cursor:"pointer"}}
    >
      Low Risk: {dashboardData.risk_scores.filter(r => r.risk_level === "Low").length}
    </button>

    <button
      onClick={() => setRiskFilter("MEDIUM")}
      style={{background:"#fef9c3", padding:"12px", borderRadius:"8px", cursor:"pointer"}}
    >
      Medium Risk: {dashboardData.risk_scores.filter(r => r.risk_level === "Medium").length}
    </button>

    <button
      onClick={() => setRiskFilter("HIGH")}
      style={{background:"#fee2e2", padding:"12px", borderRadius:"8px", cursor:"pointer"}}
    >
      High Risk: {dashboardData.risk_scores.filter(r => r.risk_level === "High").length}
    </button>

    <button
      onClick={() => setRiskFilter("ALL")}
      style={{padding:"12px", borderRadius:"8px", cursor:"pointer"}}
    >
      Show All
    </button>

  </div>
</div>

    



    {/* Risk Table */}
    {/*
    <table style={{ marginTop: "30px" }}>
      <thead>
        <tr>
          <th>Service</th>
          <th>Usage</th>
          <th>Cost (₹)</th>
          <th>Risk Level</th>
        </tr>
      </thead>
            <tbody>
        {dashboardData.patterns.map((sub, index) => {
          const isEditing = editingId === sub._id;

          return (
            <tr key={sub._id || index}>
              <td>
                {isEditing ? (
                  <input
                    name="subscription_name"
                    value={editForm.subscription_name}
                    onChange={handleEditChange}
                  />
                ) : (
                  sub.subscription_name
                )}
              </td>
              <td>
                {isEditing ? (
                  <input
                    name="usage_hours_per_month"
                    type="number"
                    value={editForm.usage_hours_per_month}
                    onChange={handleEditChange}
                  />
                ) : (
                  `${sub.usage_hours_per_month} hrs`
                )}
              </td>
              <td>
                {isEditing ? (
                  <input
                    name="monthly_cost_inr"
                    type="number"
                    value={editForm.monthly_cost_inr}
                    onChange={handleEditChange}
                  />
                ) : (
                  `₹${sub.total_monthly_cost?.toFixed(2)}`
                )}
              </td>
              <td>
                {isEditing ? (
                  <input
                    type="date"
                    name="next_billing_date"
                    value={editForm.next_billing_date}
                    onChange={handleEditChange}
                  />
                ) : (
                  sub.next_billing_date
                    ? new Date(sub.next_billing_date).toLocaleDateString()
                    : "Not Set"
                )}
              </td>
              <td>{calculateDaysLeft(sub.next_billing_date)}</td>
              <td>
                {isEditing ? (
                  <>
                    <button className="delete-btn" onClick={saveEditSubscription}>
                      Save
                    </button>
                    <button
                      className="delete-btn"
                      style={{ background: "#64748b", marginLeft: "6px" }}
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="delete-btn"
                      style={{ background: "#2563eb", marginRight: "6px" }}
                      onClick={() => startEditSubscription(sub)}
                    >
                      Edit
                    </button>
                    <button
                      className="delete-btn"
                      onClick={() => deleteSubscription(sub.subscription_name)}
                    >
                      Delete
                    </button>
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
    */}
    <table style={{ marginTop: "30px" }}>
      <thead>
        <tr>
          <th>Service</th>
          <th>Usage</th>
          <th>Cost (Rs)</th>
          <th>Risk Level</th>
        </tr>
      </thead>
      <tbody>
        {filteredRiskRows.map((sub, index) => (
          <tr key={sub._id || index}>
            <td>{sub.subscription_name}</td>
            <td>{sub.usage_hours_per_month}</td>
            <td>Rs {sub.total_monthly_cost?.toFixed(2)}</td>
            <td>{sub.risk_level}</td>
          </tr>
        ))}
      </tbody>
    </table>
    {/* Explanation */}
    <div style={{ marginTop: "20px", padding: "15px", background: "#f8fafc", borderRadius: "8px" }}>
      <strong>Model Explanation:</strong>
      <p>
        Subscriptions are clustered using KMeans based on cost efficiency and usage.
        Isolation Forest detects anomalies. A composite risk score determines
        risk levels.
      </p>
    </div>
  </div>
)}




{activeTab === 'recommendations' && (
  <div className="card">
    <h2>Smart Recommendations</h2>

    {dashboardData.recommendations?.recommendations?.map((rec, index) => {

      const actionColor =
        rec.action === "Cancel Subscription"
          ? "#ef4444"
          : rec.action === "Downgrade Plan"
          ? "#f59e0b"
          : "#10b981";

      return (
        <div
          key={index}
          style={{
            background: "#ffffff",
            padding: "18px",
            borderRadius: "14px",
            marginBottom: "16px",
            boxShadow: "0 4px 12px rgba(0,0,0,0.06)",
            border: "1px solid #e2e8f0"
          }}
        >
          {/* Subscription Name */}
          <h3 style={{ marginBottom: "6px" }}>
            {rec.subscription_name}
          </h3>

          {/* Risk Score */}
          <p style={{ fontSize: "13px", color: "#64748b", marginBottom: "6px" }}>
            Risk Score: {rec.risk_score.toFixed(2)}%
          </p>

          {/* Recommended Action */}
          <p style={{ marginBottom: "6px" }}>
            <strong>Recommended Action:</strong>{" "}
            <span
              style={{
                background: actionColor,
                color: "white",
                padding: "4px 10px",
                borderRadius: "20px",
                fontSize: "12px"
              }}
            >
              {rec.action}
            </span>
          </p>

          {/* Savings */}
          <p style={{ marginBottom: "10px" }}>
            <strong>Estimated Monthly Savings:</strong>{" "}
            Rs {rec.estimated_savings.toFixed(2)}
          </p>

{/* Single Action Button */}

        </div>
      );
    })}

    {/* Total Savings */}
    <div
      style={{
        marginTop: "25px",
        padding: "15px",
        background: "#eef2ff",
        borderRadius: "10px",
        fontWeight: "bold"
      }}
    >
      Total Potential Monthly Savings:
      Rs {totalSavings.toFixed(2)}
    </div>

  </div>
)}
{activeTab === 'manage' && (
  <div className="card">
    <div style={{
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
      gap: "16px",
      flexWrap: "wrap"
    }}>
      <h2 style={{ margin: 0 }}>Manage Subscriptions</h2>
      <button
        onClick={handleBackfillSubscriptions}
        disabled={isBackfilling}
        style={{
          background: isBackfilling ? "#94a3b8" : "#2563eb",
          color: "#ffffff",
          border: "none",
          borderRadius: "10px",
          padding: "10px 16px",
          cursor: isBackfilling ? "not-allowed" : "pointer",
          fontWeight: "600"
        }}
      >
        {isBackfilling ? "Updating..." : "Backfill Existing Data"}
      </button>
    </div>

        <table>
      <thead>
        <tr>
          <th>Service</th>
          <th>Usage</th>
          <th>Monthly Cost</th>
          <th>Next Billing</th>
          <th>Renews In</th>
          <th>Action</th>
        </tr>
      </thead>

      <tbody>
        {dashboardData.patterns.map((sub, index) => {
          const isEditing = editingId === sub._id;

          return (
            <tr key={sub._id || index}>
              <td>
                {isEditing ? (
                  <input
                    name="subscription_name"
                    value={editForm.subscription_name}
                    onChange={handleEditChange}
                  />
                ) : (
                  sub.subscription_name
                )}
              </td>
              <td>
                {isEditing ? (
                  <input
                    name="usage_hours_per_month"
                    type="number"
                    value={editForm.usage_hours_per_month}
                    onChange={handleEditChange}
                  />
                ) : (
                  `${sub.usage_hours_per_month} hrs`
                )}
              </td>
              <td>
                {isEditing ? (
                  <input
                    name="monthly_cost_inr"
                    type="number"
                    value={editForm.monthly_cost_inr}
                    onChange={handleEditChange}
                  />
                ) : (
                  `₹${sub.total_monthly_cost?.toFixed(2)}`
                )}
              </td>
              <td>
                {isEditing ? (
                  <input
                    type="date"
                    name="next_billing_date"
                    value={editForm.next_billing_date}
                    onChange={handleEditChange}
                  />
                ) : (
                  sub.next_billing_date
                    ? new Date(sub.next_billing_date).toLocaleDateString()
                    : "Not Set"
                )}
              </td>
              <td>{calculateDaysLeft(sub.next_billing_date)}</td>
              <td>
                {isEditing ? (
                  <>
                    <button className="delete-btn" onClick={saveEditSubscription}>
                      Save
                    </button>
                    <button
                      className="delete-btn"
                      style={{ background: "#64748b", marginLeft: "6px" }}
                      onClick={() => setEditingId(null)}
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      className="delete-btn"
                      style={{ background: "#2563eb", marginRight: "6px" }}
                      onClick={() => startEditSubscription(sub)}
                    >
                      Edit
                    </button>
                    <button
                      className="delete-btn"
                      onClick={() => deleteSubscription(sub.subscription_name)}
                    >
                      Delete
                    </button>
                  </>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>

  </div>
)}
{activeTab === 'profile' && (
  <div className="card">
    <h2>User Profile</h2>

    <div style={{
      marginTop: "24px",
      display: "flex",
      justifyContent: "center"
    }}>
      <div style={{
        width: "100%",
        maxWidth: "520px",
        background: "linear-gradient(135deg, #eff6ff 0%, #ffffff 55%, #f8fafc 100%)",
        borderRadius: "24px",
        padding: "32px",
        boxShadow: "0 16px 40px rgba(15, 23, 42, 0.08)",
        border: "1px solid #e2e8f0"
      }}>
        <div style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          textAlign: "center",
          gap: "14px"
        }}>
          <div style={{
            width: "90px",
            height: "90px",
            borderRadius: "50%",
            background: "linear-gradient(135deg, #4f46e5, #7c3aed)",
            color: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: "34px",
            fontWeight: "700",
            boxShadow: "0 12px 24px rgba(79, 70, 229, 0.25)"
          }}>
            {(profile?.username || "U").charAt(0).toUpperCase()}
          </div>

          <div>
            <h3 style={{
              margin: 0,
              fontSize: "28px",
              color: "#0f172a"
            }}>
              {profile?.username || "Not available"}
            </h3>
            <p style={{
              margin: "8px 0 0 0",
              color: "#64748b",
              fontSize: "15px"
            }}>
              Your account details
            </p>
          </div>
        </div>

        <div style={{
          marginTop: "28px",
          display: "grid",
          gap: "16px"
        }}>
          <div style={{
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "16px",
            padding: "16px 18px"
          }}>
            <p style={{
              margin: 0,
              fontSize: "12px",
              fontWeight: "700",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#6366f1"
            }}>
              Name
            </p>
            <p style={{
              margin: "8px 0 0 0",
              fontSize: "18px",
              color: "#0f172a"
            }}>
              {profile?.username || "Not available"}
            </p>
          </div>

          <div style={{
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "16px",
            padding: "16px 18px"
          }}>
            <p style={{
              margin: 0,
              fontSize: "12px",
              fontWeight: "700",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#6366f1"
            }}>
              Email
            </p>
            <p style={{
              margin: "8px 0 0 0",
              fontSize: "18px",
              color: "#0f172a",
              wordBreak: "break-word"
            }}>
              {profile?.email || "Not available"}
            </p>
          </div>
        </div>
      </div>
    </div>

    <div className="card" style={{ marginTop: "20px" }}>
      <h3 style={{ marginTop: 0 }}>Preferences</h3>
      <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>

  {/* Notifications */}
  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
    <label style={{ display: "flex", alignItems: "center", gap: "10px" }}>
      <input
        type="checkbox"
        checked={settings.notification_enabled}
        onChange={(e) =>
          setSettings({ ...settings, notification_enabled: e.target.checked })
        }
      />
      Enable Notifications
    </label>

    <label style={{ display: "flex", alignItems: "center", gap: "10px" }}>
      <input
        type="checkbox"
        checked={settings.email_reminders}
        onChange={(e) =>
          setSettings({ ...settings, email_reminders: e.target.checked })
        }
      />
      Email Reminders
    </label>
  </div>

  {/* Theme */}
  <div>
    <label style={{ fontWeight: "600" }}>Theme</label>
    <select
      value={settings.theme}
      onChange={(e) =>
        setSettings({ ...settings, theme: e.target.value })
      }
      style={{
        width: "100%",
        padding: "10px",
        borderRadius: "10px",
        border: "1px solid #e2e8f0",
        marginTop: "6px"
      }}
    >
      <option value="light">🌞 Light Mode</option>
      <option value="dark">🌙 Dark Mode</option>
    </select>
  </div>

  {/* Billing Threshold */}
  <div>
    <label style={{ fontWeight: "600" }}>
      Billing Alert Threshold
    </label>

    <div style={{
      display: "flex",
      alignItems: "center",
      gap: "10px",
      marginTop: "6px"
    }}>
      <input
        type="range"
        min="1"
        max="30"
        value={settings.billing_alert_threshold}
        onChange={(e) =>
          setSettings({
            ...settings,
            billing_alert_threshold: Number(e.target.value)
          })
        }
        style={{ flex: 1 }}
      />

      <span style={{
        minWidth: "50px",
        background: "#eef2ff",
        padding: "6px 10px",
        borderRadius: "8px",
        textAlign: "center",
        fontWeight: "600"
      }}>
        {settings.billing_alert_threshold}d
      </span>
    </div>

    <p style={{
      fontSize: "12px",
      color: "#64748b",
      marginTop: "6px"
    }}>
      Get notified this many days before your subscription renews.
    </p>
  </div>

  {/* Buttons */}
  <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
    
    <button
      className="add-btn"
      onClick={async () => {
        try {
          const res = await fetch("/api/profile/settings", {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ preferences: settings })
          });
          const data = await res.json();
          if (data.success) {
            setToast({ type: "success", message: "Settings saved." });
          } else {
            setToast({ type: "error", message: data.message });
          }
        } catch {
          setToast({ type: "error", message: "Failed to save settings." });
        }
      }}
    >
      Save Settings
    </button>

    <button
      className="add-btn"
      style={{ background: "#0f766e" }}
      onClick={async () => {
        try {
          const res = await fetch("/api/notifications/send-reminders", {
            method: "POST",
            credentials: "include"
          });
          const data = await res.json();
          if (data.success) {
            setToast({ type: "success", message: "Email reminders sent." });
          } else {
            setToast({ type: "error", message: data.message });
          }
        } catch {
          setToast({ type: "error", message: "Failed to send email." });
        }
      }}
    >
      Send Email Reminders
    </button>

  </div>

</div>
    </div>
  </div>
)}{activeTab === 'anomalies' && (
  <div className="card">
    <h2>Anomaly Detection</h2>

    <div style={{
  background: anomalyCount > 0 ? "#fee2e2" : "#dcfce7",
  padding: "15px",
  borderRadius: "8px",
  marginBottom: "20px"
}}>
  <strong>
    Total Anomalies Detected: {anomalyCount}
  </strong>
</div>

        {anomalyCount === 0 ? (
      <p>No anomalies detected. All subscriptions appear normal.</p>
    ) : (
      <table>
                <thead>
          <tr>
            <th>Service</th>
            <th>Usage</th>
            <th>Cost (Rs)</th>
            <th>Risk Level</th>
            <th>Risk Score</th>
            <th>Cost/Hour</th>
            <th>Why Flagged</th>
          </tr>
        </thead>
                <tbody>
          {anomalyRows.map((item, index) => (
              <tr key={index} style={{ background: "#fef2f2" }}>
                <td>{item.subscription_name}</td>
                <td>{item.usage_hours_per_month}</td>
                <td>Rs {item.total_monthly_cost?.toFixed(2)}</td>
                <td>{item.risk_level}</td>
                <td>{item.risk_score ? `${(item.risk_score * 100).toFixed(0)}%` : "N/A"}</td>
                <td>{item.cost_per_hour ? `Rs ${item.cost_per_hour.toFixed(2)}` : "N/A"}</td>
                <td style={{ color: "red", fontWeight: "bold" }}>
                  Isolation Forest flagged this subscription as unusual.
                </td>
              </tr>
            ))}
        </tbody>
      </table>
    )}

    <div style={{
      marginTop: "20px",
      padding: "15px",
      background: "#f8fafc",
      borderRadius: "8px"
    }}>
      <strong>Model Explanation:</strong>
      <p>
        Isolation Forest detects unusual subscription behavior based on cost,
        usage patterns, and feature distribution.
      </p>
    </div>

  </div>
)}
          </>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay">
          <div className="modal">
            <h2>Add Subscription</h2>
            <form onSubmit={handleAddSubscription}>

                <input
                  name="subscription_name"
                  placeholder="Service Name"
                  onChange={handleChange}
                  required
                />

                <select name="category" onChange={handleChange} required>
                  <option value="">Select Category</option>
                  <option value="OTT">OTT</option>
                  <option value="SaaS">SaaS</option>
                  <option value="Utility">Utility</option>
                </select>

                <input
                  name="monthly_cost_inr"
                  type="number"
                  placeholder="Monthly Cost (₹)"
                  onChange={handleChange}
                  required
                />

                <input
                  name="usage_hours_per_month"
                  type="number"
                  placeholder="Usage Hours per Month"
                  onChange={handleChange}
                  required
                />

                <select name="billing_cycle" onChange={handleChange}>
                  <option value="Monthly">Monthly</option>
                  <option value="Yearly">Yearly</option>
                  <option value="Quarterly">Quarterly</option>
                </select>

                <input
                  type="date"
                  name="next_billing_date"
                  onChange={handleChange}
                />

                <div className="modal-buttons">
                  <button type="submit">Add</button>
                  <button type="button" onClick={() => setShowModal(false)}>
                    Cancel
                  </button>
                </div>

</form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Dashboard;







