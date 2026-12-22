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
  RotateCcw,
  Search,
  Ticket,
  BookOpen,
  AlertTriangle,
  Paperclip,
  MessageSquare,
  Lock,
  UserPlus,
  KeyRound,
  Eye,
  EyeOff,
  Wand2,
  XCircle,
  CheckCircle2,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { PriorityBadge, RoleBadge, StatusBadge } from '../components/Common/StatusBadge';
import { useToast } from '../components/Common/Toast';

const TAB_META = [
  { id: 'profile', label: 'Profile', icon: User },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'departments', label: 'Departments', icon: Building2 },
  { id: 'recycle-bin', label: 'Recycle Bin', icon: RotateCcw },
  { id: 'security', label: 'Security', icon: Shield },
  { id: 'integrations', label: 'Integrations', icon: Plug },
];

export default function SettingsPage() {
  const { user, updateCurrentUser, replaceSessionToken } = useAuth();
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

  // Change Password state (available to all roles for their own account)
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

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
  const [createUserModal, setCreateUserModal] = useState(null); // null | { presetRole: 'Employee' | 'Admin' }
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState('Employee');
  const [newUserDeptId, setNewUserDeptId] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [showNewUserPass, setShowNewUserPass] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);

  // Admin: Reset User Password & Delete User modals state
  const [resetPwdModal, setResetPwdModal] = useState(null); // null | targetUser
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [showResetPwd, setShowResetPwd] = useState(false);
  const [resettingPwd, setResettingPwd] = useState(false);
  const [deleteUserModal, setDeleteUserModal] = useState(null); // null | targetUser
  const [deletingUser, setDeletingUser] = useState(false);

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

  // Admin: Recycle Bin state (Tickets & KB articles, 30-day retention)
  const [recycleItems, setRecycleItems] = useState([]);
  const [recycleCounts, setRecycleCounts] = useState({ total: 0, tickets: 0, kb: 0, users: 0 });
  const [recycleTypeFilter, setRecycleTypeFilter] = useState('All');
  const [recycleSearch, setRecycleSearch] = useState('');
  const [recycleLoading, setRecycleLoading] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [permanentConfirm, setPermanentConfirm] = useState(null); // null | { mode: 'single' | 'empty', item? }
  const [purging, setPurging] = useState(false);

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
      if (typeof data.recycleBinCount === 'number') {
        setRecycleCounts((prev) => ({ ...prev, total: data.recycleBinCount }));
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

  const loadRecycleBin = async (typeVal = recycleTypeFilter, searchVal = recycleSearch) => {
    if (!isAdmin) return;
    setRecycleLoading(true);
    try {
      const params = new URLSearchParams();
      if (typeVal && typeVal !== 'All') params.set('type', typeVal);
      if (searchVal && searchVal.trim()) params.set('search', searchVal.trim());
      const res = await apiRequest(`/api/settings/recycle-bin?${params.toString()}`);
      setRecycleItems(res.items || []);
      if (res.counts) {
        setRecycleCounts(res.counts);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load Recycle Bin.', 'error');
    } finally {
      setRecycleLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
    loadDepartments();
    if (isAdmin) {
      loadUsers();
      loadRecycleBin('All', '');
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin && activeTab === 'recycle-bin') {
      loadRecycleBin(recycleTypeFilter, recycleSearch);
    }
  }, [activeTab, recycleTypeFilter]);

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

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      showToast('New passwords do not match.', 'error');
      return;
    }
    setSavingPassword(true);
    try {
      const res = await apiRequest('/api/settings/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (res.token) {
        replaceSessionToken(res.token);
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('Password updated and previous sessions revoked.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to update password.', 'error');
    } finally {
      setSavingPassword(false);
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

  const generateStrongTempPassword = () => {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    return `Nexus@${suffix}!`;
  };

  const openCreateUserModal = (presetRole = 'Employee') => {
    setNewUserName('');
    setNewUserEmail('');
    setNewUserRole(presetRole);
    setNewUserDeptId(departments[0]?._id || '');
    setNewUserPassword('');
    setShowNewUserPass(false);
    setCreateUserModal({ presetRole });
  };

  const handleCreateUserSubmit = async (e) => {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await apiRequest('/api/users', {
        method: 'POST',
        body: JSON.stringify({
          name: newUserName,
          email: newUserEmail,
          password: newUserPassword,
          role: newUserRole,
          departmentId: newUserDeptId || undefined,
        }),
      });
      showToast(`Created ${res.user.role} account for ${res.user.name}.`, 'success');
      setCreateUserModal(null);
      loadUsers();
      loadDepartments();
    } catch (err) {
      showToast(err.message || 'Failed to create user account.', 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleUserRoleChange = async (targetUser, nextRole) => {
    if (targetUser.role === nextRole) return;
    try {
      await apiRequest(`/api/users/${targetUser._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role: nextRole }),
      });
      showToast(`Changed ${targetUser.name}'s role to ${nextRole} (previous sessions revoked).`, 'success');
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Failed to change user role.', 'error');
    }
  };

  const openResetPasswordModal = (targetUser) => {
    setResetPwdValue('');
    setShowResetPwd(false);
    setResetPwdModal(targetUser);
  };

  const handleResetPasswordSubmit = async (e) => {
    e.preventDefault();
    if (!resetPwdModal) return;
    setResettingPwd(true);
    try {
      await apiRequest(`/api/users/${resetPwdModal._id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword: resetPwdValue }),
      });
      showToast(`Password reset for ${resetPwdModal.name} (active sessions revoked).`, 'success');
      setResetPwdModal(null);
      setResetPwdValue('');
    } catch (err) {
      showToast(err.message || 'Failed to reset password.', 'error');
    } finally {
      setResettingPwd(false);
    }
  };

  const handleToggleUserStatus = async (targetUser) => {
    const nextStatus = targetUser.status === 'Active' ? 'Inactive' : 'Active';
    try {
      await apiRequest(`/api/users/${targetUser._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(
        nextStatus === 'Inactive'
          ? `${targetUser.name} deactivated and signed-in sessions revoked.`
          : `${targetUser.name} activated.`,
        'success'
      );
      loadUsers();
    } catch (err) {
      showToast(err.message || 'Could not update user status.', 'error');
    }
  };

  const handleDeleteUserConfirm = async () => {
    if (!deleteUserModal) return;
    setDeletingUser(true);
    try {
      await apiRequest(`/api/users/${deleteUserModal._id}`, { method: 'DELETE' });
      showToast(`User "${deleteUserModal.name}" moved to Recycle Bin (30-day recovery).`, 'success');
      setDeleteUserModal(null);
      loadUsers();
      loadDepartments();
      loadRecycleBin(recycleTypeFilter, recycleSearch);
    } catch (err) {
      showToast(err.message || 'Failed to delete user.', 'error');
    } finally {
      setDeletingUser(false);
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

  const handleRestoreItem = async (item) => {
    setRestoringId(item._id);
    try {
      const res = await apiRequest(`/api/settings/recycle-bin/${item._id}/restore`, {
        method: 'POST',
      });
      let label = `Knowledge Base article "${res.title || item.title}" restored.`;
      if (item.itemType === 'ticket') {
        label = `Ticket ${res.ticketNumber || item.ticketNumber} restored to its previous place.`;
      } else if (item.itemType === 'user') {
        label = `User "${res.title || item.title}" restored to User Directory.`;
      }
      showToast(label, 'success');
      if (Array.isArray(res.warnings) && res.warnings.length > 0) {
        showToast(res.warnings.join(' '), 'info');
      }
      await loadRecycleBin(recycleTypeFilter, recycleSearch);
      loadDepartments();
      if (item.itemType === 'user') {
        loadUsers();
      }
    } catch (err) {
      showToast(err.message || 'Failed to restore item.', 'error');
    } finally {
      setRestoringId(null);
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permanentConfirm) return;
    setPurging(true);
    try {
      if (permanentConfirm.mode === 'empty') {
        const query = recycleTypeFilter !== 'All' ? `?type=${recycleTypeFilter}` : '';
        const res = await apiRequest(`/api/settings/recycle-bin${query}`, { method: 'DELETE' });
        showToast(`Permanently removed ${res.deletedCount} item(s) from Recycle Bin.`, 'success');
      } else if (permanentConfirm.item) {
        await apiRequest(`/api/settings/recycle-bin/${permanentConfirm.item._id}`, {
          method: 'DELETE',
        });
        showToast(`"${permanentConfirm.item.title}" permanently deleted.`, 'success');
      }
      setPermanentConfirm(null);
      await loadRecycleBin(recycleTypeFilter, recycleSearch);
    } catch (err) {
      showToast(err.message || 'Permanent deletion failed.', 'error');
    } finally {
      setPurging(false);
    }
  };

  const visibleTabs = TAB_META.filter((t) => allowedPanels.includes(t.id));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ fontSize: '1.65rem', fontWeight: 700 }}>Settings</h1>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: 3 }}>
          Configure your preferences and system options
        </p>
      </div>

      {/* Role-scoped Tabs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, borderBottom: '1px solid var(--border-soft)', paddingBottom: 12 }}>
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
              {tab.id === 'recycle-bin' && recycleCounts.total > 0 && (
                <span
                  style={{
                    marginLeft: 2,
                    padding: '1px 7px',
                    borderRadius: 999,
                    background: 'rgba(244, 63, 94, 0.2)',
                    border: '1px solid rgba(244, 63, 94, 0.45)',
                    color: 'var(--accent-red-text)',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                  }}
                >
                  {recycleCounts.total}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="nexus-card" style={{ padding: 28, color: 'var(--text-muted)' }}>Loading settings...</div>
      ) : (
        <>
          {/* PROFILE & CHANGE PASSWORD PANELS (All Roles) */}
          {activeTab === 'profile' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 640 }}>
              <form onSubmit={handleProfileSave} className="nexus-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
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
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: 4 }}>{email}</div>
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

              <form onSubmit={handlePasswordChange} className="nexus-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 15 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Lock size={17} color="#00d2ff" />
                  <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Change Password &amp; Session Security</h2>
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>
                  Updating your password automatically revokes older signed-in sessions on other browsers/devices.
                </p>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 6 }}>
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    className="nexus-input"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                  />
                </div>
                <div className="grid-2" style={{ gap: 12 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 6 }}>
                      New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      className="nexus-input"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Min 8 chars + letter & number/symbol"
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 6 }}>
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      className="nexus-input"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                    />
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="submit" className="btn-outline" disabled={savingPassword}>
                    <Lock size={14} color="#00d2ff" /> {savingPassword ? 'Updating...' : 'Update Password'}
                  </button>
                </div>
              </form>
            </div>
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
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--border-soft)',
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
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    Create Employee, Technician, or Admin accounts, update roles &amp; departments, reset passwords, or deactivate access.
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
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
                      style={{ width: 200 }}
                    />
                    <button type="submit" className="btn-outline">Filter</button>
                  </form>
                  <button
                    type="button"
                    className="btn-neon"
                    onClick={() => openCreateUserModal('Employee')}
                    style={{ fontSize: '0.82rem' }}
                  >
                    <UserPlus size={15} /> Add User
                  </button>
                </div>
              </div>

              <div className="nexus-table-wrap" style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', minWidth: 920, borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.2)', color: 'var(--text-muted)', textAlign: 'left' }}>
                      <th style={{ padding: '10px 8px' }}>Name</th>
                      <th style={{ padding: '10px 8px' }}>Email</th>
                      <th style={{ padding: '10px 8px' }}>Role</th>
                      <th style={{ padding: '10px 8px' }}>Department</th>
                      <th style={{ padding: '10px 8px' }}>Status</th>
                      <th style={{ padding: '10px 8px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usersList.map((u) => {
                      const isSelf = user?._id === u._id;
                      return (
                        <tr key={u._id} style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.1)' }}>
                          <td style={{ padding: '11px 8px', fontWeight: 600 }}>
                            {u.name}
                            {isSelf && (
                              <span style={{ marginLeft: 6, fontSize: '0.7rem', color: 'var(--accent-cyan-text)' }}>(You)</span>
                            )}
                          </td>
                          <td style={{ padding: '11px 8px', color: 'var(--text-secondary)' }}>{u.email}</td>
                          <td style={{ padding: '11px 8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                              <select
                                className="nexus-select"
                                value={u.role}
                                disabled={isSelf}
                                title={isSelf ? 'Cannot change role of your own active session' : 'Change account role'}
                                onChange={(e) => handleUserRoleChange(u, e.target.value)}
                                style={{ padding: '5px 8px', fontSize: '0.8rem', width: 125 }}
                              >
                                <option value="Employee">Employee</option>
                                <option value="Technician">Technician</option>
                                <option value="Admin">Admin</option>
                              </select>
                            </div>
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
                            <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'flex-end', gap: 14 }}>
                              <button
                                type="button"
                                onClick={() => openResetPasswordModal(u)}
                                title="Reset Password"
                                aria-label={`Reset password for ${u.name}`}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  padding: 4,
                                  color: '#6366f1',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  borderRadius: 6,
                                  transition: 'transform 0.15s ease, color 0.15s ease',
                                }}
                              >
                                <KeyRound size={17} strokeWidth={2} />
                              </button>

                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => handleToggleUserStatus(u)}
                                title={
                                  isSelf
                                    ? 'Cannot deactivate your own active session'
                                    : u.status === 'Active'
                                      ? 'Deactivate User'
                                      : 'Activate User'
                                }
                                aria-label={u.status === 'Active' ? `Deactivate ${u.name}` : `Activate ${u.name}`}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  padding: 4,
                                  color: u.status === 'Active' ? '#6366f1' : '#34d399',
                                  opacity: isSelf ? 0.35 : 1,
                                  cursor: isSelf ? 'not-allowed' : 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  borderRadius: 6,
                                  transition: 'transform 0.15s ease, color 0.15s ease',
                                }}
                              >
                                {u.status === 'Active' ? (
                                  <XCircle size={17} strokeWidth={2} />
                                ) : (
                                  <CheckCircle2 size={17} strokeWidth={2} />
                                )}
                              </button>

                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => setDeleteUserModal(u)}
                                title={isSelf ? 'Cannot delete your own active account' : 'Delete User'}
                                aria-label={`Delete ${u.name}`}
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  padding: 4,
                                  color: '#ef4444',
                                  opacity: isSelf ? 0.35 : 1,
                                  cursor: isSelf ? 'not-allowed' : 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  borderRadius: 6,
                                  transition: 'transform 0.15s ease, color 0.15s ease',
                                }}
                              >
                                <Trash2 size={17} strokeWidth={2} />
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

          {/* DEPARTMENTS PANEL (Admin Only, with Bulk Reassignment + Safe Delete) */}
          {activeTab === 'departments' && isAdmin && (
            <div className="nexus-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: '1.15rem', fontWeight: 700 }}>Departments</h2>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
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
                    <tr style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.2)', color: 'var(--text-muted)', textAlign: 'left' }}>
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
                          <td style={{ padding: '11px 8px', fontWeight: 700, color: 'var(--text-primary)' }}>{d.name}</td>
                          <td style={{ padding: '11px 8px', color: 'var(--text-muted)' }}>{d.description || '—'}</td>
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

          {/* RECYCLE BIN PANEL (Admin Only - 30-day Ticket & KB Recovery) */}
          {activeTab === 'recycle-bin' && isAdmin && (
            <div className="nexus-card nexus-popup" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                <div>
                  <h2 style={{ fontSize: '1.12rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <RotateCcw size={18} color="#00d2ff" /> Admin Recycle Bin
                  </h2>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 3 }}>
                    Accidentally deleted tickets (with messages, activity log, attachments), Knowledge Base articles, and User accounts stay here for <strong>30 days</strong> before permanent purge.
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => loadRecycleBin(recycleTypeFilter, recycleSearch)}
                    disabled={recycleLoading}
                    style={{ padding: '7px 12px', fontSize: '0.8rem' }}
                  >
                    <RefreshCw size={14} /> Refresh
                  </button>
                  <button
                    type="button"
                    className="btn-danger"
                    disabled={recycleCounts.total === 0 || purging}
                    onClick={() => setPermanentConfirm({ mode: 'empty' })}
                    style={{ padding: '7px 13px', fontSize: '0.8rem' }}
                  >
                    <Trash2 size={14} /> Empty Recycle Bin
                  </button>
                </div>
              </div>

              {/* Filter pills & search bar */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  {[
                    { key: 'All', label: `All (${recycleCounts.total})` },
                    { key: 'ticket', label: `Tickets (${recycleCounts.tickets})` },
                    { key: 'user', label: `Users (${recycleCounts.users || 0})` },
                    { key: 'kb', label: `Knowledge Base (${recycleCounts.kb})` },
                  ].map((pill) => {
                    const selected = recycleTypeFilter === pill.key;
                    return (
                      <button
                        key={pill.key}
                        type="button"
                        onClick={() => setRecycleTypeFilter(pill.key)}
                        style={{
                          padding: '6px 13px',
                          borderRadius: 999,
                          fontSize: '0.79rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: selected ? '1px solid rgba(0, 210, 255, 0.55)' : '1px solid rgba(56, 189, 248, 0.2)',
                          background: selected ? 'rgba(14, 165, 233, 0.2)' : 'rgba(6, 12, 30, 0.72)',
                          color: selected ? '#00d2ff' : '#cbd5e1',
                        }}
                      >
                        {pill.label}
                      </button>
                    );
                  })}
                </div>

                <div style={{ display: 'flex', gap: 8, minWidth: 260, flex: '0 1 340px' }}>
                  <div style={{ position: 'relative', flex: 1 }}>
                    <Search size={14} color="#64748b" style={{ position: 'absolute', left: 10, top: 11 }} />
                    <input
                      type="text"
                      className="nexus-input"
                      placeholder="Search #TK-, name, email, dept, deleted by..."
                      value={recycleSearch}
                      onChange={(e) => setRecycleSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          loadRecycleBin(recycleTypeFilter, recycleSearch);
                        }
                      }}
                      style={{ paddingLeft: 32, fontSize: '0.82rem' }}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => loadRecycleBin(recycleTypeFilter, recycleSearch)}
                    style={{ padding: '7px 12px', fontSize: '0.8rem' }}
                  >
                    Search
                  </button>
                </div>
              </div>

              {/* Recycled items list */}
              {recycleLoading ? (
                <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>Loading deleted items...</div>
              ) : recycleItems.length === 0 ? (
                <div
                  style={{
                    padding: '38px 20px',
                    textAlign: 'center',
                    borderRadius: 12,
                    border: '1px dashed rgba(56, 189, 248, 0.22)',
                    background: 'var(--surface-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <RotateCcw size={28} color="#38bdf8" style={{ margin: '0 auto 10px', opacity: 0.7 }} />
                  <div style={{ fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 4 }}>Recycle Bin is empty</div>
                  <div style={{ fontSize: '0.82rem' }}>
                    Deleted tickets, Knowledge Base articles, and users will appear here for 30 days.
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {recycleItems.map((item) => {
                    const isTicket = item.itemType === 'ticket';
                    const isUser = item.itemType === 'user';
                    return (
                      <div
                        key={item._id}
                        style={{
                          padding: '14px 16px',
                          borderRadius: 12,
                          background: 'var(--surface-subtle)',
                          border: '1px solid rgba(56, 189, 248, 0.2)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: 14,
                        }}
                      >
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, flex: '1 1 380px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span
                              className="badge"
                              style={{
                                background: isTicket
                                  ? 'rgba(37, 99, 235, 0.2)'
                                  : isUser
                                  ? 'rgba(16, 185, 129, 0.18)'
                                  : 'rgba(139, 92, 246, 0.2)',
                                color: isTicket ? '#60a5fa' : isUser ? '#34d399' : '#c4b5fd',
                                border: isTicket
                                  ? '1px solid rgba(59, 130, 246, 0.35)'
                                  : isUser
                                  ? '1px solid rgba(16, 185, 129, 0.38)'
                                  : '1px solid rgba(167, 139, 250, 0.35)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 5,
                                fontSize: '0.73rem',
                              }}
                            >
                              {isTicket ? <Ticket size={12} /> : isUser ? <User size={12} /> : <BookOpen size={12} />}
                              {isTicket ? `#${item.ticketNumber}` : isUser ? 'User Account' : 'KB Article'}
                            </span>

                            <span style={{ fontWeight: 700, fontSize: '0.94rem', color: 'var(--text-primary)' }}>
                              {item.title}
                            </span>

                            {isUser ? (
                              <>
                                <RoleBadge role={item.userRole || item.category} />
                                {item.status && (
                                  <span
                                    className="badge"
                                    style={{
                                      background:
                                        item.status === 'Active'
                                          ? 'rgba(16, 185, 129, 0.14)'
                                          : 'rgba(244, 63, 94, 0.14)',
                                      color: item.status === 'Active' ? '#34d399' : '#fda4af',
                                      border:
                                        item.status === 'Active'
                                          ? '1px solid rgba(16, 185, 129, 0.32)'
                                          : '1px solid rgba(244, 63, 94, 0.32)',
                                    }}
                                  >
                                    {item.status}
                                  </span>
                                )}
                              </>
                            ) : (
                              item.category && (
                                <span
                                  className="badge"
                                  style={{
                                    background: 'rgba(14, 165, 233, 0.14)',
                                    color: 'var(--accent-cyan-text)',
                                    border: '1px solid rgba(56, 189, 248, 0.3)',
                                  }}
                                >
                                  {item.category}
                                </span>
                              )
                            )}
                            {isTicket && item.priority && <PriorityBadge priority={item.priority} />}
                            {isTicket && item.status && <StatusBadge status={item.status} />}
                          </div>

                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, fontSize: '0.77rem', color: 'var(--text-muted)' }}>
                            {isUser && (
                              <>
                                <span>
                                  Email: <strong style={{ color: 'var(--text-secondary)' }}>{item.email}</strong>
                                </span>
                                <span>
                                  Dept: <strong style={{ color: 'var(--text-secondary)' }}>{item.departmentName || 'IT Support'}</strong>
                                </span>
                                {item.unassignedTicketCount > 0 && (
                                  <span>
                                    Unassigned on delete: <strong style={{ color: 'var(--text-secondary)' }}>{item.unassignedTicketCount} ticket(s)</strong>
                                  </span>
                                )}
                              </>
                            )}
                            {isTicket && (
                              <>
                                <span>
                                  Dept: <strong style={{ color: 'var(--text-secondary)' }}>{item.departmentName || 'IT Support'}</strong>
                                </span>
                                <span>
                                  Assignee: <strong style={{ color: 'var(--text-secondary)' }}>{item.assigneeName || 'Unassigned'}</strong>
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  <MessageSquare size={12} /> {item.messageCount || 0} msg(s)
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  <Paperclip size={12} /> {item.attachmentCount || 0} file(s)
                                </span>
                              </>
                            )}
                            <span>
                              Deleted by <strong style={{ color: 'var(--text-secondary)' }}>{item.deletedByName}</strong> on{' '}
                              {new Date(item.deletedAt).toLocaleString()}
                            </span>
                            <span
                              style={{
                                color: item.daysRemaining <= 5 ? '#fda4af' : '#fbbf24',
                                fontWeight: 600,
                              }}
                            >
                              {item.daysRemaining}d left
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <button
                            type="button"
                            className="btn-neon"
                            disabled={restoringId === item._id}
                            onClick={() => handleRestoreItem(item)}
                            style={{ padding: '7px 14px', fontSize: '0.8rem' }}
                          >
                            <RotateCcw size={14} />
                            {restoringId === item._id ? 'Restoring...' : 'Restore'}
                          </button>
                          <button
                            type="button"
                            className="btn-danger"
                            onClick={() => setPermanentConfirm({ mode: 'single', item })}
                            style={{ padding: '7px 12px', fontSize: '0.8rem' }}
                          >
                            <Trash2 size={14} /> Delete Forever
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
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

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderRadius: 10, background: 'var(--surface-subtle)' }}>
                <span style={{ fontSize: '0.88rem' }}>Enforce strict server-side RBAC scoping</span>
                <input
                  type="checkbox"
                  checked={security.enforceStrictRbac}
                  onChange={(e) => setSecurity((s) => ({ ...s, enforceStrictRbac: e.target.checked }))}
                  style={{ width: 18, height: 18, accentColor: '#00d2ff' }}
                />
              </label>

              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 14px', borderRadius: 10, background: 'var(--surface-subtle)' }}>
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

              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>
                Configure <code>POWERBI_CLIENT_ID</code>, <code>POWERBI_CLIENT_SECRET</code>,{' '}
                <code>POWERBI_TENANT_ID</code>, <code>POWERBI_WORKSPACE_ID</code>, and{' '}
                <code>POWERBI_DATASET_ID</code> in <code>backend/.env</code> after running{' '}
                <code>npm run setup:powerbi</code>.
              </p>

              <div style={{ padding: 14, borderRadius: 10, background: 'var(--surface-subtle)', fontSize: '0.84rem', display: 'grid', gap: 6 }}>
                <div>Timer Interval: <strong>{powerBi?.intervalMinutes ?? 1} minute(s)</strong></div>
                <div>Last Push: <strong>{powerBi?.lastPushedAt ? new Date(powerBi.lastPushedAt).toLocaleString() : 'Never'}</strong></div>
                <div>Last Trigger: <strong>{powerBi?.lastTrigger || '—'}</strong></div>
                <div>Last Ticket Rows Pushed: <strong>{powerBi?.lastTicketCount ?? 0}</strong></div>
                {powerBi?.lastError && <div style={{ color: 'var(--accent-red-text)' }}>Last Error: {powerBi.lastError}</div>}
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
          className="nexus-backdrop-pop"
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
          <div className="nexus-card nexus-popup" style={{ width: '100%', maxWidth: 460, padding: 24, background: 'var(--surface-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700 }}>
                {deptModal._id ? 'Edit Department' : 'Create Department'}
              </h3>
              <button type="button" onClick={() => setDeptModal(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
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
          className="nexus-backdrop-pop"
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
          <div className="nexus-card nexus-popup" style={{ width: '100%', maxWidth: 620, maxHeight: '88vh', overflowY: 'auto', padding: 24, background: 'var(--surface-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 14 }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                Bulk Reassign from &ldquo;{reassignModal.department.name}&rdquo;
              </h3>
              <button type="button" onClick={() => setReassignModal(null)} style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}>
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
                    style={{ background: 'transparent', border: 'none', color: 'var(--accent-cyan-text)', cursor: 'pointer', fontSize: '0.78rem' }}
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
                <div style={{ maxHeight: 130, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, padding: 8, borderRadius: 9, background: 'var(--surface-subtle)' }}>
                  {reassignModal.users.length === 0 ? (
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No users attached.</span>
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
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: 'var(--accent-cyan-text)', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={reassignAllTickets}
                      onChange={(e) => setReassignAllTickets(e.target.checked)}
                    />
                    Move all {reassignModal.totalTicketCount} ticket(s)
                  </label>
                </div>
                {!reassignAllTickets && (
                  <div style={{ maxHeight: 150, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 5, padding: 8, borderRadius: 9, background: 'var(--surface-subtle)' }}>
                    {reassignModal.tickets.length === 0 ? (
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No tickets attached.</span>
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

      {/* Permanent Delete / Empty Recycle Bin Confirmation Modal */}
      {permanentConfirm && (
        <div
          className="nexus-backdrop-pop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.82)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            zIndex: 90,
          }}
        >
          <div
            className="nexus-card nexus-popup"
            style={{
              width: '100%',
              maxWidth: 460,
              padding: 24,
              background: 'var(--surface-subtle)',
              border: '1px solid rgba(244, 63, 94, 0.4)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <AlertTriangle size={20} color="#fb7185" />
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--accent-red-text)' }}>
                {permanentConfirm.mode === 'empty' ? 'Empty Recycle Bin?' : 'Delete Forever?'}
              </h3>
            </div>

            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: 18 }}>
              {permanentConfirm.mode === 'empty'
                ? `This will permanently delete all ${
                    recycleTypeFilter === 'All' ? recycleCounts.total : recycleItems.length
                  } recycled item(s) and their uploaded attachments. This action cannot be undone.`
                : `This will permanently delete "${permanentConfirm.item?.title}" and any associated attachments. This cannot be undone.`}
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-outline"
                disabled={purging}
                onClick={() => setPermanentConfirm(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={purging}
                onClick={handleConfirmPermanentDelete}
              >
                <Trash2 size={14} /> {purging ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin: Create User Account Modal (supports Employee, Technician, Admin via Role dropdown) */}
      {createUserModal && (
        <div
          className="nexus-backdrop-pop"
          onClick={() => setCreateUserModal(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.82)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            zIndex: 1100,
          }}
        >
          <div
            className="nexus-card nexus-popup"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 500,
              padding: 24,
              background: 'var(--surface-subtle)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <UserPlus size={19} color="#00d2ff" />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>
                  Add New User Account
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateUserModal(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateUserSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  className="nexus-input"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="e.g. Priya Sharma"
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  className="nexus-input"
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="user@nexusai.com"
                />
              </div>

              <div className="grid-2" style={{ gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>
                    Role *
                  </label>
                  <select
                    className="nexus-select"
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value)}
                  >
                    <option value="Employee">Employee</option>
                    <option value="Technician">Technician</option>
                    <option value="Admin">Admin</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: 5 }}>
                    Department *
                  </label>
                  <select
                    className="nexus-select"
                    value={newUserDeptId}
                    onChange={(e) => setNewUserDeptId(e.target.value)}
                  >
                    {departments.map((d) => (
                      <option key={d._id} value={d._id}>{d.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                    Initial Password *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setNewUserPassword(generateStrongTempPassword());
                      setShowNewUserPass(true);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--accent-cyan-text)',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Wand2 size={12} /> Generate Strong Password
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showNewUserPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    className="nexus-input"
                    value={newUserPassword}
                    onChange={(e) => setNewUserPassword(e.target.value)}
                    placeholder="Min 8 chars + letter & number/symbol"
                    style={{ paddingRight: 38 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewUserPass((v) => !v)}
                    aria-label="Toggle password visibility"
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {showNewUserPass ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
                <button type="button" className="btn-outline" onClick={() => setCreateUserModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-neon" disabled={creatingUser}>
                  {creatingUser ? 'Creating...' : `Create ${newUserRole}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin: Reset User Password Modal */}
      {resetPwdModal && (
        <div
          className="nexus-backdrop-pop"
          onClick={() => setResetPwdModal(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.82)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            zIndex: 1100,
          }}
        >
          <div
            className="nexus-card nexus-popup"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 460,
              padding: 24,
              background: 'var(--surface-subtle)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <KeyRound size={18} color="#38bdf8" />
                <h3 style={{ fontSize: '1.08rem', fontWeight: 700, margin: 0 }}>
                  Reset Password
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setResetPwdModal(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border-soft)',
                marginBottom: 14,
                fontSize: '0.82rem',
              }}
            >
              <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{resetPwdModal.name}</div>
              <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>
                {resetPwdModal.email} • <strong>{resetPwdModal.role}</strong>
              </div>
            </div>

            <form onSubmit={handleResetPasswordSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                  <label style={{ fontSize: '0.82rem', fontWeight: 600 }}>
                    New Password *
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setResetPwdValue(generateStrongTempPassword());
                      setShowResetPwd(true);
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--accent-cyan-text)',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                    }}
                  >
                    <Wand2 size={12} /> Generate Strong Password
                  </button>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showResetPwd ? 'text' : 'password'}
                    required
                    minLength={8}
                    className="nexus-input"
                    value={resetPwdValue}
                    onChange={(e) => setResetPwdValue(e.target.value)}
                    placeholder="Min 8 chars + letter & number/symbol"
                    style={{ paddingRight: 38 }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPwd((v) => !v)}
                    aria-label="Toggle reset password visibility"
                    style={{
                      position: 'absolute',
                      right: 10,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-muted)',
                      cursor: 'pointer',
                    }}
                  >
                    {showResetPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <p style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 6, marginBottom: 0 }}>
                  All existing sessions for this user will be immediately revoked upon reset.
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn-outline" onClick={() => setResetPwdModal(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn-neon" disabled={resettingPwd}>
                  {resettingPwd ? 'Resetting...' : 'Reset Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Admin: Confirm Delete User Modal */}
      {deleteUserModal && (
        <div
          className="nexus-backdrop-pop"
          onClick={() => setDeleteUserModal(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.82)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            zIndex: 1100,
          }}
        >
          <div
            className="nexus-card nexus-popup"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 440,
              padding: 24,
              background: 'var(--surface-subtle)',
              border: '1px solid rgba(244, 63, 94, 0.45)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <AlertTriangle size={20} color="#fb7185" />
              <h3 style={{ fontSize: '1.08rem', fontWeight: 700, color: 'var(--accent-red-text)', margin: 0 }}>
                Delete User Account?
              </h3>
            </div>

            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: 18 }}>
              Are you sure you want to delete <strong>{deleteUserModal.name}</strong> ({deleteUserModal.email})?
              They will be moved to the <strong>Recycle Bin for 30 days</strong> so you can restore their account later, and any assigned tickets will become Unassigned.
            </p>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="btn-outline"
                disabled={deletingUser}
                onClick={() => setDeleteUserModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-danger"
                disabled={deletingUser}
                onClick={handleDeleteUserConfirm}
              >
                <Trash2 size={14} /> {deletingUser ? 'Deleting...' : 'Delete User'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
