/**
 * Tickets & Technician Workspace screen (handles both /tickets and /my-tickets).
 * - Employees see only their own tickets (enforced on server).
 * - Technicians see the Technician Workspace queue scoped ONLY to tickets assigned to them,
 *   plus real Remote Access reachability probe, asset-based Run Diagnostics, View Logs, and KB tools.
 * - Admins see all tickets (with Assignee column & Delete), and can also open Quick Tools.
 */
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Search,
  PlusCircle,
  Terminal,
  Cpu,
  FileClock,
  BookOpen,
  CheckCircle2,
  MessageSquarePlus,
  Trash2,
  Eye,
  Wifi,
  WifiOff,
  X,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge, PriorityBadge } from '../components/Common/StatusBadge';
import { useToast } from '../components/Common/Toast';

const STATUS_FILTERS = ['All', 'Open', 'In Progress', 'On Hold', 'Resolved'];
const CATEGORIES = ['All', 'Hardware', 'Software', 'Network', 'Security'];
const PRIORITIES = ['All', 'High', 'Medium', 'Low'];

function formatAge(dateStr) {
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(dateStr).getTime()) / 60000));
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return `${Math.round(diffHr / 24)}d`;
}

export default function TicketsPage({ mineOnly = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { showToast } = useToast();

  const [tickets, setTickets] = useState([]);
  const [statusCounts, setStatusCounts] = useState({ All: 0, Open: 0, 'In Progress': 0, 'On Hold': 0, Resolved: 0 });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [statusFilter, setStatusFilter] = useState('All');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [priorityFilter, setPriorityFilter] = useState('All');
  const [unassignedOnly, setUnassignedOnly] = useState(false);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [loading, setLoading] = useState(true);
  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [technicians, setTechnicians] = useState([]);
  const [assigningId, setAssigningId] = useState(null);

  // Quick Tools modals (Technician & Admin)
  const [activeTool, setActiveTool] = useState(null); // 'remote' | 'diagnostics' | 'logs' | 'note'
  const [assets, setAssets] = useState([]);
  const [remoteHost, setRemoteHost] = useState('127.0.0.1');
  const [remotePort, setRemotePort] = useState('5000');
  const [remoteResult, setRemoteResult] = useState(null);
  const [probing, setProbing] = useState(false);

  const [selectedAssetId, setSelectedAssetId] = useState('');
  const [diagReport, setDiagReport] = useState(null);
  const [runningDiag, setRunningDiag] = useState(false);

  const [toolLogs, setToolLogs] = useState([]);
  const [noteText, setNoteText] = useState('');

  const isTechnician = user?.role === 'Technician';
  const isAdmin = user?.role === 'Admin';
  const canUseTools = isTechnician || isAdmin;
  const showWorkspaceLayout = isTechnician && !mineOnly;

  const loadTickets = async (targetPage = page) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        limit: showWorkspaceLayout ? '15' : '15',
      });
      if (mineOnly) params.set('mine', 'true');
      if (isAdmin && unassignedOnly) params.set('unassigned', 'true');
      if (statusFilter !== 'All') params.set('status', statusFilter);
      if (categoryFilter !== 'All') params.set('category', categoryFilter);
      if (priorityFilter !== 'All') params.set('priority', priorityFilter);
      if (search.trim()) params.set('search', search.trim());

      const res = await apiRequest(`/api/tickets?${params.toString()}`);
      setTickets(res.tickets || []);
      setStatusCounts(res.statusCounts || {});
      setTotal(res.total || 0);
      setPage(res.page || 1);
      setTotalPages(res.totalPages || 1);
      if (!selectedTicketId && res.tickets?.length > 0) {
        setSelectedTicketId(res.tickets[0]._id);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load tickets.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets(1);
  }, [statusFilter, categoryFilter, priorityFilter, unassignedOnly, mineOnly, user?._id, user?.role]);

  useEffect(() => {
    if (isAdmin) {
      apiRequest('/api/tickets/technicians')
        .then((res) => setTechnicians(res.technicians || []))
        .catch(() => {});
    }
  }, [isAdmin]);

  const handleAssignTicket = async (ticketId, techId) => {
    setAssigningId(ticketId);
    try {
      await apiRequest(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedTo: techId || null }),
      });
      showToast('Ticket assignee updated.', 'success');
      loadTickets(page);
    } catch (err) {
      showToast(err.message || 'Assignment failed.', 'error');
    } finally {
      setAssigningId(null);
    }
  };

  useEffect(() => {
    if (canUseTools) {
      apiRequest('/api/tools/assets')
        .then((res) => {
          const list = res.assets || [];
          setAssets(list);
          if (list.length > 0) {
            setSelectedAssetId(list[0]._id);
            setRemoteHost(list[0].host);
            setRemotePort(String(list[0].defaultPort || 443));
          }
        })
        .catch(() => {});
    }
  }, [canUseTools]);

  useEffect(() => {
    const toolParam = searchParams.get('tool');
    if (canUseTools && (toolParam === 'remote' || toolParam === 'diagnostics')) {
      setActiveTool(toolParam);
    }
  }, [searchParams, canUseTools]);

  const closeToolModal = () => {
    setActiveTool(null);
    if (searchParams.has('tool')) {
      const next = new URLSearchParams(searchParams);
      next.delete('tool');
      setSearchParams(next, { replace: true });
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadTickets(1);
  };

  const handleResolveSelected = async () => {
    const target = tickets.find((t) => t._id === selectedTicketId) || tickets[0];
    if (!target) return;
    try {
      await apiRequest(`/api/tickets/${target._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Resolved' }),
      });
      showToast(`Ticket ${target.ticketNumber} marked as Resolved.`, 'success');
      loadTickets(page);
    } catch (err) {
      showToast(err.message || 'Could not resolve ticket.', 'error');
    }
  };

  const handleAddNoteSubmit = async (e) => {
    e.preventDefault();
    const target = tickets.find((t) => t._id === selectedTicketId) || tickets[0];
    if (!target || !noteText.trim()) return;
    try {
      await apiRequest(`/api/tickets/${target._id}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: noteText }),
      });
      showToast(`Note added to ${target.ticketNumber}.`, 'success');
      setNoteText('');
      setActiveTool(null);
    } catch (err) {
      showToast(err.message || 'Failed to add note.', 'error');
    }
  };

  const handleRemoteAccessProbe = async (e) => {
    e.preventDefault();
    setProbing(true);
    setRemoteResult(null);
    try {
      const res = await apiRequest('/api/tools/remote-access', {
        method: 'POST',
        body: JSON.stringify({ host: remoteHost, port: Number(remotePort) || 443, timeoutMs: 3000 }),
      });
      setRemoteResult(res.result);
    } catch (err) {
      showToast(err.message || 'Remote probe failed.', 'error');
    } finally {
      setProbing(false);
    }
  };

  const handleRunDiagnostics = async () => {
    if (!selectedAssetId) return;
    setRunningDiag(true);
    setDiagReport(null);
    try {
      const res = await apiRequest('/api/tools/diagnostics', {
        method: 'POST',
        body: JSON.stringify({ assetId: selectedAssetId }),
      });
      setDiagReport(res.report);
    } catch (err) {
      showToast(err.message || 'Diagnostics run failed.', 'error');
    } finally {
      setRunningDiag(false);
    }
  };

  const openLogsModal = async () => {
    setActiveTool('logs');
    try {
      const res = await apiRequest('/api/tools/logs');
      setToolLogs(res.logs || []);
    } catch (err) {
      showToast(err.message || 'Unable to load logs.', 'error');
    }
  };

  const handleDeleteTicket = async (ticket) => {
    if (!window.confirm(`Move ticket ${ticket.ticketNumber} to Recycle Bin? You can restore it within 30 days from Settings → Recycle Bin.`)) return;
    try {
      await apiRequest(`/api/tickets/${ticket._id}`, { method: 'DELETE' });
      showToast(`Ticket ${ticket.ticketNumber} moved to Recycle Bin.`, 'success');
      loadTickets(page);
    } catch (err) {
      showToast(err.message || 'Delete failed.', 'error');
    }
  };

  const selectedAsset = assets.find((a) => a._id === selectedAssetId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 700 }}>
            {showWorkspaceLayout
              ? 'Technician Workspace'
              : isTechnician
                ? 'My Assigned Tasks'
                : user?.role === 'Employee'
                  ? 'My Submitted Tickets'
                  : mineOnly
                    ? 'My Tickets'
                    : 'All System Tickets'}
          </h1>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', marginTop: 3 }}>
            {showWorkspaceLayout
              ? `Manage and resolve tickets assigned to ${user?.name}`
              : user?.role === 'Employee'
                ? 'Support tickets created by you'
                : isTechnician
                  ? `Tasks assigned exclusively to ${user?.name}`
                  : 'Full system access: view, assign technicians, update, or delete any ticket'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {showWorkspaceLayout && (
            <span className="badge" style={{ background: 'rgba(16,185,129,0.16)', color: 'var(--accent-green-text)', border: '1px solid rgba(52,211,153,0.4)' }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981' }} />
              Online
            </span>
          )}
          <button type="button" className="btn-neon" onClick={() => navigate('/tickets/new')}>
            <PlusCircle size={16} /> Create Ticket
          </button>
        </div>
      </div>

      {/* Technician Workspace Layout */}
      {showWorkspaceLayout ? (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '210px minmax(0, 1fr) 250px',
            gap: 18,
          }}
          className="tech-workspace-grid"
        >
          {/* Left Status Rail */}
          <div className="nexus-card" style={{ padding: 14, height: 'fit-content', display: 'flex', flexDirection: 'column', gap: 6 }}>
            {STATUS_FILTERS.map((st) => {
              const active = statusFilter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 12px',
                    borderRadius: 9,
                    border: active ? '1px solid rgba(0, 210, 255, 0.45)' : '1px solid transparent',
                    background: active ? 'rgba(14, 165, 233, 0.2)' : 'transparent',
                    color: active ? '#f8fafc' : '#94a3b8',
                    fontSize: '0.86rem',
                    fontWeight: active ? 600 : 500,
                    cursor: 'pointer',
                  }}
                >
                  <span>{st}</span>
                  <span style={{ fontSize: '0.78rem', color: active ? '#00d2ff' : '#64748b' }}>
                    {statusCounts[st] ?? 0}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Center Ticket Queue */}
          <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Ticket Queue ({total})</h2>
              <form onSubmit={handleSearchSubmit} style={{ position: 'relative', width: 220 }}>
                <Search size={14} color="#64748b" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="text"
                  className="nexus-input"
                  placeholder="Filter queue..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ paddingLeft: 30, paddingTop: 6, paddingBottom: 6, fontSize: '0.8rem' }}
                />
              </form>
            </div>

            {loading ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>Loading assigned queue...</div>
            ) : tickets.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>No assigned tickets match this filter.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {tickets.map((t) => {
                  const selected = selectedTicketId === t._id;
                  return (
                    <div
                      key={t._id}
                      onClick={() => setSelectedTicketId(t._id)}
                      onDoubleClick={() => navigate(`/tickets/${t.ticketNumber}`)}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 11,
                        background: selected ? 'rgba(14, 165, 233, 0.14)' : 'rgba(6, 12, 30, 0.78)',
                        border: selected ? '1px solid rgba(0, 210, 255, 0.55)' : '1px solid rgba(56, 189, 248, 0.16)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontWeight: 700, color: 'var(--accent-cyan-text)', fontSize: '0.86rem' }}>
                            #{t.ticketNumber}
                          </span>
                          <StatusBadge status={t.status} />
                        </div>
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/tickets/${t.ticketNumber}`);
                          }}
                          style={{
                            fontSize: '0.88rem',
                            fontWeight: 600,
                            color: 'var(--text-primary)',
                            marginTop: 4,
                            textDecoration: 'underline',
                            textDecorationColor: 'rgba(56,189,248,0.35)',
                          }}
                        >
                          {t.title}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
                        <PriorityBadge priority={t.priority} />
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', minWidth: 26, textAlign: 'right' }}>
                          {formatAge(t.createdAt)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, paddingTop: 6 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                <button type="button" className="btn-neon" onClick={handleResolveSelected}>
                  <CheckCircle2 size={15} /> Resolve Ticket
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => setActiveTool('note')}
                >
                  <MessageSquarePlus size={15} /> Add Note
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '5px 8px' }}
                  disabled={page <= 1}
                  onClick={() => loadTickets(page - 1)}
                >
                  <ChevronLeft size={14} />
                </button>
                <span>
                  {page} / {totalPages}
                </span>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ padding: '5px 8px' }}
                  disabled={page >= totalPages}
                  onClick={() => loadTickets(page + 1)}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>

          {/* Right Quick Tools */}
          <div className="nexus-card" style={{ padding: 18, height: 'fit-content', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 4 }}>Quick Tools</h2>
            <button
              type="button"
              className="btn-outline"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => {
                setRemoteResult(null);
                setActiveTool('remote');
              }}
            >
              <Terminal size={16} color="#00d2ff" /> Remote Access
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => {
                setDiagReport(null);
                setActiveTool('diagnostics');
              }}
            >
              <Cpu size={16} color="#38bdf8" /> Run Diagnostics
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ justifyContent: 'flex-start' }}
              onClick={openLogsModal}
            >
              <FileClock size={16} color="#8b5cf6" /> View Logs
            </button>
            <button
              type="button"
              className="btn-outline"
              style={{ justifyContent: 'flex-start' }}
              onClick={() => navigate('/knowledge-base')}
            >
              <BookOpen size={16} color="#34d399" /> Knowledge Base
            </button>
          </div>
        </div>
      ) : (
        /* Admin & Employee Table View */
        <div className="nexus-card nexus-card-dense" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Filters Toolbar */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', justifyContent: 'space-between' }}>
            <form onSubmit={handleSearchSubmit} style={{ position: 'relative', flex: '1 1 240px', maxWidth: 340 }}>
              <Search size={15} color="#64748b" style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                className="nexus-input"
                placeholder="Search tickets by # or title..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: 36 }}
              />
            </form>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <select className="nexus-select" style={{ width: 135 }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                {STATUS_FILTERS.map((s) => (
                  <option key={s} value={s}>Status: {s}</option>
                ))}
              </select>
              <select className="nexus-select" style={{ width: 145 }} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>Category: {c}</option>
                ))}
              </select>
              <select className="nexus-select" style={{ width: 135 }} value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>Priority: {p}</option>
                ))}
              </select>

              {isAdmin && (
                <>
                  <button
                    type="button"
                    className={unassignedOnly ? 'btn-neon' : 'btn-outline'}
                    onClick={() => setUnassignedOnly((v) => !v)}
                  >
                    {unassignedOnly ? 'Showing Unassigned' : 'Unassigned Only'}
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => {
                      setRemoteResult(null);
                      setActiveTool('remote');
                    }}
                  >
                    <Terminal size={15} color="#00d2ff" /> Remote Access
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() => {
                      setDiagReport(null);
                      setActiveTool('diagnostics');
                    }}
                  >
                    <Cpu size={15} color="#38bdf8" /> Diagnostics
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Tickets Table */}
          <div className="nexus-table-wrap" style={{ overflowX: 'auto' }}>
            <table
              style={{
                width: '100%',
                minWidth: isAdmin ? 1040 : 870,
                tableLayout: 'fixed',
                borderCollapse: 'collapse',
                fontSize: '0.86rem',
              }}
            >
              <colgroup>
                <col style={{ width: 96 }} />
                <col />
                <col style={{ width: 105 }} />
                <col style={{ width: 108 }} />
                <col style={{ width: 124 }} />
                <col style={{ width: 122 }} />
                {isAdmin && <col style={{ width: 174 }} />}
                <col style={{ width: 64 }} />
                <col style={{ width: 126 }} />
              </colgroup>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.2)', color: 'var(--text-muted)', textAlign: 'left' }}>
                  <th style={{ padding: '11px 10px', whiteSpace: 'nowrap' }}>Ticket #</th>
                  <th style={{ padding: '11px 10px' }}>Title</th>
                  <th style={{ padding: '11px 10px', whiteSpace: 'nowrap' }}>Category</th>
                  <th style={{ padding: '11px 10px', whiteSpace: 'nowrap' }}>Priority</th>
                  <th style={{ padding: '11px 10px', whiteSpace: 'nowrap' }}>Status</th>
                  <th style={{ padding: '11px 10px', whiteSpace: 'nowrap' }}>Department</th>
                  {isAdmin && <th style={{ padding: '11px 10px', whiteSpace: 'nowrap' }}>Assignee</th>}
                  <th style={{ padding: '11px 10px', whiteSpace: 'nowrap' }}>Age</th>
                  <th style={{ padding: '11px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 6 }).map((_, idx) => (
                    <tr key={`sk-${idx}`} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.06)' }}>
                      <td colSpan={isAdmin ? 9 : 8} style={{ padding: '10px 10px' }}>
                        <div className="nexus-skeleton" style={{ height: 22, width: '100%' }} />
                      </td>
                    </tr>
                  ))
                ) : tickets.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 9 : 8} style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)' }}>
                      No tickets found matching your filters.
                    </td>
                  </tr>
                ) : (
                  tickets.map((t) => (
                    <tr
                      key={t._id}
                      style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.1)', cursor: 'pointer' }}
                      onClick={() => navigate(`/tickets/${t.ticketNumber}`)}
                    >
                      <td style={{ padding: '12px 10px', fontWeight: 700, color: 'var(--accent-cyan-text)', whiteSpace: 'nowrap' }}>
                        #{t.ticketNumber}
                      </td>
                      <td
                        style={{
                          padding: '12px 10px',
                          fontWeight: 500,
                          color: 'var(--text-primary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                        title={t.title}
                      >
                        {t.title}
                      </td>
                      <td style={{ padding: '12px 10px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>{t.category}</td>
                      <td style={{ padding: '12px 10px', whiteSpace: 'nowrap' }}>
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td style={{ padding: '12px 10px', whiteSpace: 'nowrap' }}>
                        <StatusBadge status={t.status} />
                      </td>
                      <td
                        style={{
                          padding: '12px 10px',
                          color: 'var(--text-secondary)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {t.departmentName}
                      </td>
                      {isAdmin && (
                        <td
                          style={{ padding: '12px 10px' }}
                          onClick={(e) => e.stopPropagation()}
                        >
                          <select
                            className="nexus-select"
                            disabled={assigningId === t._id}
                            value={t.assignedTo?._id || ''}
                            onChange={(e) => handleAssignTicket(t._id, e.target.value)}
                            style={{ padding: '5px 8px', fontSize: '0.79rem', width: '100%' }}
                          >
                            <option value="">Unassigned</option>
                            {technicians.map((tech) => (
                              <option key={tech._id} value={tech._id}>
                                {tech.name}
                              </option>
                            ))}
                          </select>
                        </td>
                      )}
                      <td style={{ padding: '12px 10px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{formatAge(t.createdAt)}</td>
                      <td
                        style={{ padding: '12px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ padding: '5px 10px', fontSize: '0.78rem' }}
                            onClick={() => navigate(`/tickets/${t.ticketNumber}`)}
                          >
                            <Eye size={13} /> View
                          </button>
                          {isAdmin && (
                            <button
                              type="button"
                              className="btn-danger"
                              style={{ padding: '5px 9px' }}
                              onClick={() => handleDeleteTicket(t)}
                              title="Delete Ticket (Admin only)"
                            >
                              <Trash2 size={13} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            <span>
              Showing {tickets.length} of {total.toLocaleString()} ticket(s)
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '6px 10px' }}
                disabled={page <= 1}
                onClick={() => loadTickets(page - 1)}
              >
                <ChevronLeft size={14} /> Prev
              </button>
              <span>
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '6px 10px' }}
                disabled={page >= totalPages}
                onClick={() => loadTickets(page + 1)}
              >
                Next <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Remote Access Reachability Probe */}
      {activeTool === 'remote' && (
        <ToolModal
          title="Remote Access — Network Reachability Probe"
          icon={<Terminal size={18} color="#00d2ff" />}
          onClose={closeToolModal}
        >
          <form onSubmit={handleRemoteAccessProbe} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>
              Select a managed asset target or enter any hostname/IP and TCP port to execute a live DNS resolution and TCP handshake probe.
            </p>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Preset Target Host
              </label>
              <select
                className="nexus-select"
                onChange={(e) => {
                  const found = assets.find((a) => a._id === e.target.value);
                  if (found) {
                    setRemoteHost(found.host);
                    setRemotePort(String(found.defaultPort || 443));
                  }
                }}
              >
                <option value="">-- Choose from managed assets or enter manually below --</option>
                {assets.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.assetTag} — {a.name} ({a.host}:{a.defaultPort})
                  </option>
                ))}
              </select>
            </div>

            <div className="remote-probe-inputs" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 120px', gap: 12, alignItems: 'end' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Target Hostname / IP *
                </label>
                <input
                  type="text"
                  required
                  className="nexus-input"
                  value={remoteHost}
                  onChange={(e) => setRemoteHost(e.target.value)}
                  placeholder="e.g. 127.0.0.1 or outlook.office365.com"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  TCP Port *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={65535}
                  className="nexus-input"
                  value={remotePort}
                  onChange={(e) => setRemotePort(e.target.value)}
                />
              </div>
            </div>

            <button type="submit" className="btn-neon" disabled={probing} style={{ width: '100%' }}>
              <Terminal size={15} /> {probing ? 'Probing target...' : 'Run Reachability Probe'}
            </button>

            {remoteResult && (
              <div
                className="nexus-popup"
                style={{
                  padding: 16,
                  borderRadius: 12,
                  background: remoteResult.reachable ? 'rgba(16, 185, 129, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                  border: `1px solid ${remoteResult.reachable ? 'rgba(52,211,153,0.45)' : 'rgba(248,113,113,0.45)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '0.92rem' }}>
                    {remoteResult.reachable ? (
                      <>
                        <Wifi size={17} color="#34d399" /> <span style={{ color: 'var(--accent-green-text)' }}>Target Reachable</span>
                      </>
                    ) : (
                      <>
                        <WifiOff size={17} color="#f87171" /> <span style={{ color: 'var(--accent-red-text)' }}>Target Unreachable</span>
                      </>
                    )}
                  </div>
                  <span
                    className="badge"
                    style={{
                      background: 'var(--surface-subtle)',
                      color: remoteResult.reachable ? '#34d399' : '#fca5a5',
                      border: '1px solid rgba(148, 163, 184, 0.25)',
                      fontSize: '0.75rem',
                    }}
                  >
                    {remoteResult.latencyMs} ms
                  </span>
                </div>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '110px minmax(0, 1fr)',
                    gap: '6px 12px',
                    fontSize: '0.82rem',
                    alignItems: 'baseline',
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>Endpoint</span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 600, wordBreak: 'break-all' }}>
                    {remoteResult.host}:{remoteResult.port}
                  </span>
                  {remoteResult.resolvedIp && (
                    <>
                      <span style={{ color: 'var(--text-muted)' }}>Resolved IP</span>
                      <span style={{ color: 'var(--text-secondary)' }}>{remoteResult.resolvedIp}</span>
                    </>
                  )}
                  <span style={{ color: 'var(--text-muted)' }}>Probe Result</span>
                  <span style={{ color: 'var(--text-secondary)', lineHeight: 1.4 }}>{remoteResult.reason}</span>
                </div>
              </div>
            )}
          </form>
        </ToolModal>
      )}

      {/* Modal: Run Diagnostics (Asset-driven checks with per-check timeouts) */}
      {activeTool === 'diagnostics' && (
        <ToolModal
          title="Run Diagnostics — Asset Health Suite"
          icon={<Cpu size={18} color="#38bdf8" />}
          onClose={closeToolModal}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.5, margin: 0 }}>
              Select an asset/device record from the database. All diagnostic checks defined on that asset execute automatically with per-check timeouts.
            </p>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                Select Asset / Device
              </label>
              <select
                className="nexus-select"
                value={selectedAssetId}
                onChange={(e) => {
                  setSelectedAssetId(e.target.value);
                  setDiagReport(null);
                }}
              >
                {assets.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.assetTag} — {a.name} ({a.host}) • {a.checkCount} checks
                  </option>
                ))}
              </select>
            </div>

            {selectedAsset && (
              <div
                style={{
                  padding: 14,
                  borderRadius: 11,
                  background: 'var(--surface-subtle)',
                  border: '1px solid rgba(56, 189, 248, 0.2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <span style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--accent-cyan-text)' }}>
                    Configured Checks on {selectedAsset.assetTag}
                  </span>
                  <span
                    className="badge"
                    style={{
                      background: 'rgba(56, 189, 248, 0.14)',
                      color: 'var(--text-secondary)',
                      border: '1px solid rgba(56, 189, 248, 0.25)',
                      fontSize: '0.72rem',
                    }}
                  >
                    Timeout: {selectedAsset.timeoutMs} ms / check
                  </span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {selectedAsset.checkLabels.map((lbl) => (
                    <span
                      key={lbl}
                      style={{
                        padding: '4px 10px',
                        borderRadius: 999,
                        fontSize: '0.74rem',
                        color: 'var(--text-secondary)',
                        background: 'var(--surface-subtle)',
                        border: '1px solid var(--border-soft)',
                      }}
                    >
                      {lbl}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              className="btn-neon"
              onClick={handleRunDiagnostics}
              disabled={runningDiag || !selectedAssetId}
              style={{ width: '100%' }}
            >
              <Cpu size={15} /> {runningDiag ? 'Executing asset checks...' : 'Run All Asset Checks'}
            </button>

            {diagReport && (
              <div className="nexus-popup" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    gap: 8,
                  }}
                >
                  <div style={{ padding: '8px 10px', borderRadius: 9, background: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(52, 211, 153, 0.3)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Passed</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--accent-green-text)' }}>
                      {diagReport.summary.passed}/{diagReport.summary.total}
                    </div>
                  </div>
                  <div style={{ padding: '8px 10px', borderRadius: 9, background: 'rgba(239, 68, 68, 0.12)', border: '1px solid rgba(248, 113, 113, 0.3)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Failed</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--accent-red-text)' }}>
                      {diagReport.summary.failed}
                    </div>
                  </div>
                  <div style={{ padding: '8px 10px', borderRadius: 9, background: 'rgba(245, 158, 11, 0.12)', border: '1px solid rgba(251, 191, 36, 0.3)', textAlign: 'center' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Timed Out</div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 800, color: 'var(--accent-amber-text)' }}>
                      {diagReport.summary.timedOut}
                    </div>
                  </div>
                </div>

                {diagReport.checks.map((chk) => {
                  const color =
                    chk.status === 'pass' ? '#34d399' : chk.status === 'timeout' ? '#fbbf24' : '#f87171';
                  return (
                    <div
                      key={chk.id}
                      style={{
                        padding: '11px 14px',
                        borderRadius: 10,
                        background: 'var(--surface-subtle)',
                        border: `1px solid ${color}45`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--text-primary)' }}>{chk.label}</div>
                        <div style={{ color: 'var(--text-muted)', fontSize: '0.77rem', marginTop: 3, lineHeight: 1.4 }}>{chk.detail}</div>
                      </div>
                      <span
                        className="badge"
                        style={{
                          flexShrink: 0,
                          minWidth: 104,
                          justifyContent: 'center',
                          background: `${color}18`,
                          color,
                          border: `1px solid ${color}45`,
                          textTransform: 'uppercase',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                        }}
                      >
                        {chk.status} • {chk.latencyMs}ms
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </ToolModal>
      )}

      {/* Modal: Diagnostic Logs */}
      {activeTool === 'logs' && (
        <ToolModal
          title="Recent Diagnostic & Probe Logs"
          icon={<FileClock size={18} color="#8b5cf6" />}
          onClose={closeToolModal}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {toolLogs.length === 0 ? (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>No diagnostic runs logged yet.</p>
            ) : (
              toolLogs.map((l) => (
                <div
                  key={l._id}
                  style={{
                    padding: '11px 13px',
                    borderRadius: 10,
                    background: 'var(--surface-subtle)',
                    border: '1px solid var(--border-soft)',
                    fontSize: '0.8rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontWeight: 600, color: 'var(--accent-cyan-text)' }}>{l.tool} • {l.target}</div>
                    <div style={{ color: 'var(--text-muted)', marginTop: 3, lineHeight: 1.4 }}>{l.detail}</div>
                  </div>
                  <span
                    className="badge"
                    style={{
                      flexShrink: 0,
                      background: 'var(--surface-subtle)',
                      color: 'var(--text-secondary)',
                      border: '1px solid rgba(148, 163, 184, 0.25)',
                      fontSize: '0.72rem',
                    }}
                  >
                    {l.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </ToolModal>
      )}

      {/* Modal: Quick Add Note */}
      {activeTool === 'note' && (
        <ToolModal
          title="Add Note to Selected Ticket"
          icon={<MessageSquarePlus size={18} color="#38bdf8" />}
          onClose={closeToolModal}
        >
          <form onSubmit={handleAddNoteSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <textarea
              required
              rows={4}
              className="nexus-textarea"
              placeholder="Write a technician update..."
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
            />
            <button type="submit" className="btn-neon">
              Post Note
            </button>
          </form>
        </ToolModal>
      )}

      <style>{`
        @media (max-width: 1080px) {
          .tech-workspace-grid {
            grid-template-columns: 1fr !important;
          }
        }
        @media (max-width: 560px) {
          .remote-probe-inputs {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}

function ToolModal({ title, icon, onClose, children }) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const modalContent = (
    <div
      className="nexus-backdrop-pop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(2, 6, 23, 0.78)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
        zIndex: 1200,
      }}
    >
      <div
        className="nexus-card nexus-popup"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 620,
          maxHeight: 'calc(100vh - 40px)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          background: 'var(--surface-subtle)',
          border: '1px solid rgba(56, 189, 248, 0.38)',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65), 0 0 36px rgba(0, 210, 255, 0.14)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '18px 24px 14px',
            borderBottom: '1px solid var(--border-soft)',
            flexShrink: 0,
          }}
        >
          <h3 style={{ fontSize: '1.06rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 9, margin: 0 }}>
            {icon}
            <span>{title}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            style={{
              background: 'var(--surface-subtle)',
              border: '1px solid rgba(148, 163, 184, 0.25)',
              borderRadius: 8,
              width: 30,
              height: 30,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ padding: '18px 24px 24px', overflowY: 'auto' }}>
          {children}
        </div>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
