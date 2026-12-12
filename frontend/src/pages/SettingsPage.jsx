/**
 * Role-scoped Settings screen.
 * - All roles see Profile and Notifications.
 * - Admins additionally see Users (User Directory), Departments (with Bulk Reassignment
 *   and server-enforced deletion protection), Security, and Integrations (Power BI).
 */
import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  User,
  Bell,
  Users,
  Building2,
  Shield,
  Plug,
  Plus,
  Edit3,
  Trash2,
  ArrowRightLeft,
  RefreshCw,
  X,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { RoleBadge, StatusBadge } from '../components/Common/StatusBadge';
import { useToast } from '../components/Common/Toast';

const TAB_META = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'departments', label: 'Departments', icon: Building2 },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'integrations', label: 'Integrations', icon: Plug },
];

export default function SettingsPage() {
  const { user, updateCurrentUser } = useAuth();
  const { showToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [allowedPanels, setAllowedPanels] = useState(['profile', 'notifications']);
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'profile');
  const [loading, setLoading] = useState(true);

  // Profile state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [departmentName, setDepartmentName] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Notifications state
  const [notifications, setNotifications] = useState({
    emailOnReply: true,
    statusChanges: true,
    ticketAssigned: true,
    weeklyDigest: false,
  });

  // Admin: Users directory state
  const [usersList, setUsersList] = useState([]);
  const [userSearch, setUserSearch] = useState('');

  // Admin: Departments state
  const [departments, setDepartments] = useState([]);
  const [deptModal, setDeptModal] = useState(null); // null | { _id?, name, description }
  const [deptFormName, setDeptFormName] = useState('');
  const [deptFormDesc, setDeptFormDesc] = useState('');

  // Admin: Bulk Reassign modal state
  const [reassignModal, setReassignModal] = useState(null); // { department, users, tickets, totalTicketCount }
  const [targetDeptId, setTargetDeptId] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState([]);
  const [selectedTicketIds, setSelectedTicketIds] = useState([]);
  const [reassignAllTickets, setReassignAllTickets] = useState(false);
  const [reassigning, setReassigning] = useState(false);

  // Admin: Security & Power BI state
  const [security, setSecurity] = useState({
    minPasswordLength: 8,
    sessionTimeoutHours: 24,
    enforceStrictRbac: true,
    allowSelfRegistration: true,
  });
  const [powerBi, setPowerBi] = useState(null);
  const [pushingPbi, setPushingPbi] = useState(false);

  const isAdmin = user?.role === 'Admin';

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await apiRequest('/api/settings');
      const panels = data.allowedPanels || ['profile', 'notifications'];
      setAllowedPanels(panels);
      if (!panels.includes(activeTab)) {
        setActiveTab('profile');
      }

      if (data.profile) {
        setFullName(data.profile.name);
        setEmail(data.profile.email);
        setDepartmentId(data.profile.departmentId || '');
        setDepartmentName(data.profile.departmentName || '');
      }
      if (data.notifications) {
        setNotifications(data.notifications);
      }
      if (data.security) {
        setSecurity(data.security);
      }
      if (data.integrations?.powerBi) {
        setPowerBi(data.integrations.powerBi);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load settings.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadDepartments = async () => {
    try {
      const res = await apiRequest('/api/departments');
      setDepartments(res.departments || []);
    } catch {
      // ignore
    }
  };

  const loadUsers = async () => {
    if (!isAdmin) return;
    try {
      const res = await apiRequest(`/api/users${userSearch ? `?search=${encodeURIComponent(userSearch)}` : ''}`);
      setUsersList(res.users || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadSettings();
    loadDepartments();
    if (isAdmin) loadUsers();
  }, [isAdmin]);

  const switchTab = (tabId) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId });
  };

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await apiRequest('/api/settings/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: fullName,
          email,
          ...(isAdmin ? { departmentId } : {}),
        }),
      });
      updateCurrentUser({
        name: res.profile.name,
        email: res.profile.email,
        departmentId: res.profile.departmentId,
        departmentName: res.profile.departmentName,
      });
      setDepartmentName(res.profile.departmentName);
      showToast('Profile updated successfully.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleNotificationsSave = async () => {
    try {
      await apiRequest('/api/settings/notifications', {
        method: 'PATCH',
        body: JSON.stringify(notifications),
      });
      showToast('Notification preferences saved.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to save notifications.', 'error');
    }
  };

  const handleToggleUserStatus = async (targetUser) => {
    const nextStatus = targetUser.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await apiRequest(`/api/users/${targetUser._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(`${targetUser.name} set to ${nextStatus}.`, 'success');
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Could not update user status.', 'error');
    }
  };

  const handleUserDepartmentChange = async (targetUser, newDeptId) => {
    try {
      await apiRequest(`/api/users/${targetUser._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ departmentId: newDeptId }),
      });
      showToast(`Updated ${targetUser.name}'s department.`, 'success');
      loadUsers();
      loadDepartments();
    } catch (err) {
      showToast(err.message || 'Failed to reassign user department.', 'error');
    }
  };

  const handleSaveDepartment = async (e) => {
    e.preventDefault();
    try {
      if (deptModal?._id) {
        await apiRequest(`/api/departments/${deptModal._id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: deptFormName, description: deptFormDesc }),
        });
        showToast('Department updated.', 'success');
      } else {
        await apiRequest('/api/departments', {
          method: 'POST',
          body: JSON.stringify({ name: deptFormName, description: deptFormDesc }),
        });
        showToast('Department created.', 'success');
      }
      setDeptModal(null);
      loadDepartments();
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Failed to save department.', 'error');
    }
  };

  const handleDeleteDepartment = async (dept) => {
    if (!window.confirm(`Delete department "${dept.name}"?`)) return;
    try {
      await apiRequest(`/api/departments/${dept._id}`, { method: 'DELETE' });
      showToast(`Department "${dept.name}" deleted.`, 'success');
      loadDepartments();
    } catch (err) {
      showToast(err.message || 'Department deletion blocked.', 'error');
    }
  };

  const openBulkReassignModal = async (dept) => {
    try {
      const res = await apiRequest(`/api/departments/${dept._id}/references`);
      const otherDepts = departments.filter((d) => d._id !== dept._id);
      setTargetDeptId(otherDepts[0]?._id || '');
      setSelectedUserIds((res.users || []).map((u) => u._id));
      setSelectedTicketIds((res.tickets || []).map((t) => t._id));
      setReassignAllTickets((res.totalTicketCount || 0) > (res.tickets || []).length);
      setReassignModal(res);
    } catch (err) {
      showToast(err.message || 'Failed to load department references.', 'error');
    }
  };

  const handleBulkReassign = async (e) => {
    e.preventDefault();
    if (!reassignModal || !targetDeptId) return;
    setReassigning(true);
    try {
      const res = await apiRequest(`/api/departments/${reassignModal.department._id}/reassign`, {
        method: 'POST',
        body: JSON.stringify({
          targetDepartmentId: targetDeptId,
          userIds: selectedUserIds,
          ticketIds: reassignAllTickets ? [] : selectedTicketIds,
          reassignAllTickets,
        }),
      });
      showToast(
        `Moved ${res.usersReassigned} user(s) and ${res.ticketsReassigned} ticket(s) to ${res.targetDepartment}.`,
        'success'
      );
      setReassignModal(null);
      loadDepartments();
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Bulk reassignment failed.', 'error');
    } finally {
      setReassigning(false);
    }
  };

  const handleSaveSecurity = async (e) => {
    e.preventDefault();
    try {
      await apiRequest('/api/settings/security', {
        method: 'PATCH',
        body: JSON.stringify(security),
      });
      showToast('Security policies saved.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update security settings.', 'error');
    }
  };

  const handlePushNow = async () => {
    setPushingPbi(true);
    try {
      const res = await apiRequest('/api/integrations/powerbi/push', { method: 'POST' });
      setPowerBi(res.status);
      if (res.result?.disabled) {
        showToast(res.result.message, 'info');
      } else if (res.result?.pushed) {
        showToast(`Power BI push succeeded (${res.result.ticketRowsPushed} rows).`, 'success');
      } else {
        showToast(res.result?.error || 'Power BI push failed.', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Push failed.', 'error');
    } finally {
      setPushingPbi(false);
    }
  };

  const visibleTabs = TAB_META.filter((t) => allowedPanels.includes(t.id));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ fontSize: '1.65rem', fontWeight: 700 }}>Settings</h1>
        <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginTop: 3 }}>
          Configure your preferences and system options
        </p>
      </div>

      {/* Role-scoped Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, borderBottom: '1px solid rgba(56, 189, 248, 0.16)', paddingBottom: 12 }}>
        {visibleTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => switchTab(tab.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '9px 15px',
                borderRadius: 10,
                border: active ? '1px solid rgba(0, 210, 255, 0.55)' : '1px solid rgba(56, 189, 248, 0.16)',
                background: active ? 'rgba(14, 165, 233, 0.18)' : 'rgba(11, 20, 46, 0.65)',
                color: active ? '#00d2ff' : '#cbd5e1',
                fontSize: '0.86rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Icon size={15} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="nexus-card" style={{ padding: 28, color: '#94a3b8' }}>Loading settings...</div>
      ) : (
        <>
          {/* PROFILE PANEL (All Roles) */}
          {activeTab === 'profile' && (
            <form onSubmit={handleProfileSave} className="nexus-card" style={{ padding: 24, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 18 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                <div
                  style={{
                    width: 60,
                    height: 60,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, #2563eb, #00d2ff)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '1.3rem',
                    fontWeight: 800,
                  }}
                >
                  {(fullName || 'U').slice(0, 2).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{fullName}</div>
                  <div style={{ fontSize: '0.84rem', color: '#94a3b8', marginBottom: 4 }}>{email}</div>
                  <RoleBadge role={user?.role} />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.83rem', fontWeight: 600, marginBottom: 6 }}>
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  className="nexus-input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.83rem', fontWeight: 600, marginBottom: 6 }}>
                  Email
                </label>
                <input
                  type="email"
                  required
                  className="nexus-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.83rem', fontWeight: 600, marginBottom: 6 }}>
                  Department
                </label>
                {isAdmin ? (
                  <select
                    className="nexus-select"
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                  >
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>{d.name}</option>
                    ))}
                  </select>
                ) : (
                  <input type="text" readOnly className="nexus-input" value={departmentName} style={{ opacity: 0.75 }} />
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn-neon" disabled={savingProfile}>
                  {savingProfile ? 'Updating...' : 'Update Profile'}
                </button>
              </div>
            </form>
          )}

          {/* NOTIFICATIONS PANEL (All Roles) */}
          {activeTab === 'notifications' && (
            <div className="nexus-card" style={{ padding: 24, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <h2 style={{ fontSize: '1.08rem', fontWeight: 700 }}>Notification Preferences</h2>
              {[
                { key: 'emailOnReply', label: 'Email alerts on new ticket replies' },
                { key: 'statusChanges', label: 'Notify when ticket status changes' },
                { key: 'ticketAssigned', label: 'Notify on ticket assignment updates' },
                { key: 'weeklyDigest', label: 'Weekly IT helpdesk summary digest' },
              ].map((item) => (
                <label
                  key={item.key}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 14px',
                    borderRadius: 10,
                    background: 'rgba(6, 12, 30, 0.8)',
                    border: '1px solid rgba(56, 189, 248, 0.16)',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ fontSize: '0.9rem' }}>{item.label}</span>
                  <input
                    type="checkbox"
                    checked={Boolean(notifications[item.key])}
                    onChange={(e) =>
                      setNotifications((prev) => ({ ...prev, [item.key]: e.target.checked }))
                    }
                    style={{ width: 18, height: 18, accentColor: '#00d2ff' }}
                  />
                </label>
              ))}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="btn-neon" onClick={handleNotificationsSave}>
                  Save Preferences
                </button>
              </div>
            </div>
          )}

          {/* USERS DIRECTORY PANEL (Admin Only - inside Settings, NOT a standalone sidebar page) */}
          {activeTab === 'users' && isAdmin && (
            <div className="nexus-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 700 }}>Team &amp; User Management</h2>
                  <p style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                    Manage user departments and account status (Technicians are provisioned via seed; new sign-ups join as Employee)
                  </p>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    loadUsers();
                  }}
                  style={{ display: 'flex', gap: 8 }}
                >
                  <input
                    type="text"
                    className="nexus-input"
                    placeholder="Search users..."
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    style={{ width: 220 }}
                  />
                  <button type="submit" className="btn-outline">Filter</button>
                </form>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.2)', color: '#94a3b8', textAlign: 'left' }}>
                      <th style={{ padding: '10px 8px' }}>Name</th>
                      <th style={{ padding: '10px 8px' }}>Email</th>
                      <th style={{ padding: '10px 8px' }}>Role</th>
                      <th style={{ padding: '10px 8px' }}>Department</th>
                      <th style={{ padding: '10px 8px' }}>Status</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersList.map((u) => (
                      <tr key={u._id} style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.1)' }}>
                        <td style={{ padding: '11px 8px', fontWeight: 600 }}>{u.name}</td>
                        <td style={{ padding: '11px 8px', color: '#cbd5e1' }}>{u.email}</td>
                        <td style={{ padding: '11px 8px' }}>
                          <RoleBadge role={u.role} />
                        </td>
                        <td style={{ padding: '11px 8px' }}>
                          <select
                            className="nexus-select"
                            value={u.departmentId || ''}
                            onChange={(e) => handleUserDepartmentChange(u, e.target.value)}
                            style={{ padding: '5px 8px', fontSize: '0.8rem', width: 150 }}
                          >
                            {departments.map((d) => (
                              <option key={d._id} value={d._id}>{d.name}</option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: '11px 8px' }}>
                          <StatusBadge status={u.status} />
                        </td>
                        <td style={{ padding: '11px 8px', textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                            onClick={() => handleToggleUserStatus(u)}
                          >
                            {u.status === 'Active' ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DEPARTMENTS PANEL (Admin Only, with Bulk Reassignment + Safe Delete) */}
          {activeTab === 'departments' && isAdmin && (
            <div className="nexus-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 700 }}>Departments</h2>
                  <p style={{ fontSize: '0.82rem', color: '#94a3b8' }}>
                    Create, edit, bulk-reassign users &amp; tickets, and remove empty departments.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-neon"
                  onClick={() => {
                    setDeptFormName('');
                    setDeptFormDesc('');
                    setDeptModal({});
                  }}
                >
                  <Plus size={16} /> Add Department
                </button>
              </div>

              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.2)', color: '#94a3b8', textAlign: 'left' }}>
                      <th style={{ padding: '10px 8px' }}>Department</th>
                      <th style={{ padding: '10px 8px' }}>Description</th>
                      <th style={{ padding: '10px 8px' }}>Users</th>
                      <th style={{ padding: '10px 8px' }}>Tickets</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {departments.map((d) => {
                      const hasRefs = (d.userCount || 0) > 0 || (d.ticketCount || 0) > 0;
                      return (
                        <tr key={d._id} style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.1)' }}>
                          <td style={{ padding: '11px 8px', fontWeight: 700, color: '#f8fafc' }}>{d.name}</td>
                          <td style={{ padding: '11px 8px', color: '#94a3b8' }}>{d.description || '—'}</td>
                          <td style={{ padding: '11px 8px' }}>{d.userCount ?? 0}</td>
                          <td style={{ padding: '11px 8px' }}>{d.ticketCount ?? 0}</td>
                          <td style={{ padding: '11px 8px', textAlign: 'right' }}>
                            <div style={{ display: 'inline-flex', gap: 7 }}>
                              {hasRefs && (
                                <button
                                  type="button"
                                  className="btn-outline"
                                  style={{ padding: '5px 10px', fontSize: '0.77rem' }}
                                  onClick={() => openBulkReassignModal(d)}
                                >
                                  <ArrowRightLeft size={13} color="#00d2ff" /> Bulk Reassign
                                </button>
                              )}
                              <button
                                type="button"
                                className="btn-outline"
                                style={{ padding: '5px 10px', fontSize: '0.77rem' }}
                                onClick={() => {
                                  setDeptFormName(d.name);
                                  setDeptFormDesc(d.description || '');
                                  setDeptModal(d);
                                }}
                              >
                                <Edit3 size={13} /> Edit
                              </button>
                              <button
                                type="button"
                                className="btn-danger"
                                style={{ padding: '5px 9px' }}
                                onClick={() => handleDeleteDepartment(d)}
                                title={hasRefs ? 'Deletion blocked while users/tickets are attached' : 'Delete department'}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SECURITY PANEL (Admin Only) */}
          {activeTab === 'security' && isAdmin && (
            <form onSubmit={handleSaveSecurity} className="nexus-card" style={{ padding: 24, maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 700 }}>Security &amp; Access Policy</h2>

              <div className="grid-2">
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 6 }}>
                    Minimum Password Length
                  </label>
                  <input
                    type="number"
                    min={6}
                    max={32}
                    className="nexus-input"
                    value={security.minPasswordLength}
                    onChange={(e) => setSecurity((s) => ({ ...s, minPasswordLength: Number(e.target.value) }))}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 6 }}>
                    Session Timeout (Hours)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    className="nexus-input"
                    value={security.sessionTimeoutHours}
                    onChange={(e) => setSecurity((s) => ({ ...s, sessionTimeoutHours: Number(e.target.value) }))}
                  />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderRadius: 10, background: 'rgba(6, 12, 30, 0.8)' }}>
                <span style={{ fontSize: '0.88rem' }}>Enforce strict server-side RBAC scoping</span>
                <input
                  type="checkbox"
                  checked={security.enforceStrictRbac}
                  onChange={(e) => setSecurity((s) => ({ ...s, enforceStrictRbac: e.target.checked }))}
                  style={{ width: 18, height: 18, accentColor: '#00d2ff' }}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderRadius: 10, background: 'rgba(6, 12, 30, 0.8)' }}>
                <span style={{ fontSize: '0.88rem' }}>Allow self-registration (Employee role default)</span>
                <input
                  type="checkbox"
                  checked={security.allowSelfRegistration}
                  onChange={(e) => setSecurity((s) => ({ ...s, allowSelfRegistration: e.target.checked }))}
                  style={{ width: 18, height: 18, accentColor: '#00d2ff' }}
                />
              </label>

              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" className="btn-neon">Save Security Settings</button>
              </div>
            </form>
          )}

          {/* INTEGRATIONS PANEL (Admin Only - Power BI) */}
          {activeTab === 'integrations' && isAdmin && (
            <div className="nexus-card" style={{ padding: 24, maxWidth: 680, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <h2 style={{ fontSize: '1.12rem', fontWeight: 700 }}>Power BI Push Integration</h2>
                <span
                  className="badge"
                  style={{
                    background: powerBi?.configured ? 'rgba(16,185,129,0.16)' : 'rgba(245,158,11,0.16)',
                    color: powerBi?.configured ? '#34d399' : '#fbbf24',
                  }}
                >
                  {powerBi?.configured ? 'Enabled' : 'Disabled (Credentials Blank)'}
                </span>
              </div>

              <p style={{ fontSize: '0.86rem', color: '#94a3b8', lineHeight: 1.55 }}>
                Configure <code>POWERBI_CLIENT_ID</code>, <code>POWERBI_CLIENT_SECRET</code>,{' '}
                <code>POWERBI_TENANT_ID</code>, <code>POWERBI_WORKSPACE_ID</code>, and{' '}
                <code>POWERBI_DATASET_ID</code> in <code>backend/.env</code> after running{' '}
                <code>npm run setup:powerbi</code>.
              </p>

              <div style={{ padding: 14, borderRadius: 10, background: 'rgba(6, 12, 30, 0.85)', fontSize: '0.84rem', display: 'grid', gap: 6 }}>
                <div>Timer Interval: <strong>{powerBi?.intervalMinutes ?? 1} minute(s)</strong></div>
                <div>Last Push: <strong>{powerBi?.lastPushedAt ? new Date(powerBi.lastPushedAt).toLocaleString() : 'Never'}</strong></div>
                <div>Last Trigger: <strong>{powerBi?.lastTrigger || '—'}</strong></div>
                <div>Last Ticket Rows Pushed: <strong>{powerBi?.lastTicketCount ?? 0}</strong></div>
                {powerBi?.lastError && <div style={{ color: '#f87171' }}>Last Error: {powerBi.lastError}</div>}
              </div>

              <div>
                <button type="button" className="btn-neon" onClick={handlePushNow} disabled={pushingPbi}>
                  <RefreshCw size={15} /> {pushingPbi ? 'Pushing...' : 'Push Now'}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Create / Edit Department Modal */}
      {deptModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            zIndex: 80,
          }}
        >
          <div className="nexus-card" style={{ width: '100%', maxWidth: 460, padding: 24, background: 'rgba(8, 15, 36, 0.98)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700 }}>
                {deptModal._id ? 'Edit Department' : 'Create Department'}
              </h3>
              <button type="button" onClick={() => setDeptModal(null)} style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveDepartment} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>Name *</label>
                <input
                  type="text"
                  required
                  className="nexus-input"
                  value={deptFormName}
                  onChange={(e) => setDeptFormName(e.target.value)}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>Description</label>
                <textarea
                  rows={3}
                  className="nexus-textarea"
                  value={deptFormDesc}
                  onChange={(e) => setDeptFormDesc(e.target.value)}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn-outline" onClick={() => setDeptModal(null)}>Cancel</button>
                <button type="submit" className="btn-neon">Save Department</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Department Reassignment Modal */}
      {reassignModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.8)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            zIndex: 85,
          }}
        >
          <div className="nexus-card" style={{ width: '100%', maxWidth: 620, maxHeight: '88vh', overflowY: 'auto', padding: 24, background: 'rgba(8, 15, 36, 0.98)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                Bulk Reassign from &ldquo;{reassignModal.department.name}&rdquo;
              </h3>
              <button type="button" onClick={() => setReassignModal(null)} style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleBulkReassign} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 6 }}>
                  Target Department *
                </label>
                <select
                  required
                  className="nexus-select"
                  value={targetDeptId}
                  onChange={(e) => setTargetDeptId(e.target.value)}
                >
                  {departments
                    .filter((d) => d._id !== reassignModal.department._id)
                    .map((d) => (
                      <option key={d._id} value={d._id}>{d.name}</option>
                    ))}
                </select>
              </div>

              {/* Users selection */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                  <span>Users ({selectedUserIds.length}/{reassignModal.users.length} selected)</span>
                  <button
                    type="button"
                    style={{ background: 'transparent', border: 'none', color: '#38bdf8', cursor: 'pointer', fontSize: '0.78rem' }}
                    onClick={() =>
                      setSelectedUserIds(
                        selectedUserIds.length === reassignModal.users.length
                          ? []
                          : reassignModal.users.map((u) => u._id)
                      )
                    }
                  >
                    {selectedUserIds.length === reassignModal.users.length ? 'Deselect All' : 'Select All'}
                  </button>
                </div>
                <div style={{ maxHeight: 130, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, padding: 8, borderRadius: 9, background: 'rgba(6, 12, 30, 0.85)' }}>
                  {reassignModal.users.length === 0 ? (
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>No users attached.</span>
                  ) : (
                    reassignModal.users.map((u) => (
                      <label key={u._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={selectedUserIds.includes(u._id)}
                          onChange={(e) =>
                            setSelectedUserIds((prev) =>
                              e.target.checked ? [...prev, u._id] : prev.filter((id) => id !== u._id)
                            )
                          }
                        />
                        <span>{u.name} ({u.role})</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              {/* Tickets selection */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.84rem', fontWeight: 600, marginBottom: 6 }}>
                  <span>
                    Tickets ({reassignAllTickets ? reassignModal.totalTicketCount : selectedTicketIds.length} / {reassignModal.totalTicketCount})
                  </span>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: '#38bdf8', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={reassignAllTickets}
                      onChange={(e) => setReassignAllTickets(e.target.checked)}
                    />
                    Move all {reassignModal.totalTicketCount} ticket(s)
                  </label>
                </div>
                {!reassignAllTickets && (
                  <div style={{ maxHeight: 150, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, padding: 8, borderRadius: 9, background: 'rgba(6, 12, 30, 0.85)' }}>
                    {reassignModal.tickets.length === 0 ? (
                      <span style={{ fontSize: '0.8rem', color: '#64748b' }}>No tickets attached.</span>
                    ) : (
                      reassignModal.tickets.map((t) => (
                        <label key={t._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={selectedTicketIds.includes(t._id)}
                            onChange={(e) =>
                              setSelectedTicketIds((prev) =>
                                e.target.checked ? [...prev, t._id] : prev.filter((id) => id !== t._id)
                              )
                            }
                          />
                          <span>#{t.ticketNumber} — {t.title}</span>
                        </label>
                      ))
                    )}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn-outline" onClick={() => setReassignModal(null)}>Cancel</button>
                <button type="submit" className="btn-neon" disabled={reassigning || !targetDeptId}>
                  {reassigning ? 'Reassigning...' : 'Bulk Reassign Selected'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
