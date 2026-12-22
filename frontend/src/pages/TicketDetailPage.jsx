/**
 * Ticket Detail view (e.g., Ticket #TK-1007).
 * - Live chat Conversation tab
 * - Audit Activity Log tab (status, assignment, priority, category changes)
 * - Read-only Attachments tab (NO upload control here per specification)
 * - Role-enforced Ticket Info sidebar:
 *     * Status: editable by Admin or assigned Technician
 *     * Priority & Category: editable by Admin ONLY
 *     * Assignee: visible and editable ONLY by Admin (hidden from Technicians & Employees)
 *     * Delete Ticket action: Admin ONLY
 */
import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Send,
  MessageSquare,
  History,
  Paperclip,
  Trash2,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Calendar,
} from 'lucide-react';
import { apiRequest, buildAttachmentUrl } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge, PriorityBadge } from '../components/Common/StatusBadge';
import { useToast } from '../components/Common/Toast';

const CATEGORIES = ['Hardware', 'Software', 'Network', 'Security'];
const PRIORITIES = ['High', 'Medium', 'Low'];
const STATUSES = ['Open', 'In Progress', 'On Hold', 'Resolved', 'Closed'];

function formatRelative(dateStr) {
  if (!dateStr) return '—';
  const d = new Date(dateStr);
  const diffMin = Math.round((Date.now() - d.getTime()) / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr > 1 ? 's' : ''} ago`;
  return d.toLocaleString();
}

export default function TicketDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [ticket, setTicket] = useState(null);
  const [messages, setMessages] = useState([]);
  const [activity, setActivity] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [activeTab, setActiveTab] = useState('conversation');
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [error, setError] = useState('');
  const chatContainerRef = useRef(null);
  const lastMsgCountRef = useRef(0);

  const loadTicket = async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError('');
    }
    try {
      const data = await apiRequest(`/api/tickets/${encodeURIComponent(id)}`);
      const incomingMsgs = data.messages || [];
      setTicket(data.ticket);
      setMessages(incomingMsgs);
      setActivity(data.activity || []);
      if (incomingMsgs.length > lastMsgCountRef.current) {
        lastMsgCountRef.current = incomingMsgs.length;
        setTimeout(() => {
          if (chatContainerRef.current) {
            chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
          }
        }, 40);
      } else {
        lastMsgCountRef.current = incomingMsgs.length;
      }
    } catch (err) {
      if (!silent) {
        setError(err.message || 'Unable to load ticket.');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    lastMsgCountRef.current = 0;
    loadTicket({ silent: false });
    if (user?.role === 'Admin') {
      apiRequest('/api/tickets/technicians')
        .then((res) => setTechnicians(res.technicians || []))
        .catch(() => {});
    }

    // Live auto-refresh conversation, activity log, and status without reloading the website
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadTicket({ silent: true });
      }
    }, 2500);
    const onFocusSync = () => loadTicket({ silent: true });
    window.addEventListener('focus', onFocusSync);
    document.addEventListener('visibilitychange', onFocusSync);

    return () => {
      clearInterval(interval);
      window.removeEventListener('focus', onFocusSync);
      document.removeEventListener('visibilitychange', onFocusSync);
    };
  }, [id, user?.role]);

  const handleFieldUpdate = async (patchPayload, label) => {
    setUpdating(true);
    try {
      await apiRequest(`/api/tickets/${encodeURIComponent(ticket._id)}`, {
        method: 'PATCH',
        body: JSON.stringify(patchPayload),
      });
      showToast(`${label} updated.`, 'success');
      await loadTicket();
    } catch (err) {
      showToast(err.message || 'Update failed.', 'error');
    } finally {
      setUpdating(false);
    }
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim()) return;
    setSending(true);
    try {
      const res = await apiRequest(`/api/tickets/${encodeURIComponent(ticket._id)}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body: newMessage }),
      });
      setMessages((prev) => {
        const next = [...prev, res.message];
        lastMsgCountRef.current = next.length;
        return next;
      });
      setNewMessage('');
      setTimeout(() => {
        if (chatContainerRef.current) {
          chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        }
      }, 30);
    } catch (err) {
      showToast(err.message || 'Failed to post message.', 'error');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteTicket = async () => {
    if (!window.confirm(`Move ticket ${ticket.ticketNumber} to Recycle Bin? You can restore it within 30 days from Settings → Recycle Bin.`)) return;
    try {
      await apiRequest(`/api/tickets/${encodeURIComponent(ticket._id)}`, { method: 'DELETE' });
      showToast(`Ticket ${ticket.ticketNumber} moved to Recycle Bin.`, 'success');
      navigate('/tickets');
    } catch (err) {
      showToast(err.message || 'Failed to delete ticket.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="nexus-card" style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading ticket details...
      </div>
    );
  }

  if (error || !ticket) {
    return (
      <div className="nexus-card" style={{ padding: 32, textAlign: 'center' }}>
        <p style={{ color: 'var(--accent-red-text)', marginBottom: 14 }}>{error || 'Ticket not found.'}</p>
        <button
          type="button"
          className="btn-outline"
          onClick={() => navigate(user?.role === 'Employee' ? '/my-tickets' : '/tickets')}
        >
          <ArrowLeft size={15} /> Back to Tickets
        </button>
      </div>
    );
  }

  const isAdmin = user?.role === 'Admin';
  const canChangeStatus = isAdmin || user?.role === 'Technician';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top Action Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 700 }}>Ticket #{ticket.ticketNumber}</h1>
          <StatusBadge status={ticket.status} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button type="button" className="btn-outline" onClick={() => navigate(-1)}>
            <ArrowLeft size={15} /> Back
          </button>
          {isAdmin && (
            <button type="button" className="btn-danger" onClick={handleDeleteTicket}>
              <Trash2 size={15} /> Delete Ticket
            </button>
          )}
        </div>
      </div>

      {/* Main Layout */}
      <div
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2.3fr) minmax(280px, 1fr)', gap: 18 }}
        className="ticket-detail-grid"
      >
        {/* Left: Title + Tabs + Conversation / Activity / Read-only Attachments */}
        <div className="nexus-card" style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div>
            <h2 style={{ fontSize: '1.22rem', fontWeight: 700 }}>{ticket.title}</h2>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 4 }}>
              Created by <span style={{ color: 'var(--text-secondary)' }}>{ticket.createdBy?.name}</span> •{' '}
              {formatRelative(ticket.createdAt)}
            </p>
          </div>

          {/* Tabs */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8, borderBottom: '1px solid var(--border-soft)', paddingBottom: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[
                { id: 'conversation', label: 'Conversation', icon: MessageSquare, count: messages.length },
                { id: 'activity', label: 'Activity Log', icon: History, count: activity.length },
                { id: 'attachments', label: 'Attachments', icon: Paperclip, count: ticket.attachments?.length || 0 },
              ].map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '8px 14px',
                      borderRadius: 9,
                      border: active ? '1px solid rgba(0, 210, 255, 0.45)' : '1px solid transparent',
                      background: active ? 'rgba(14, 165, 233, 0.15)' : 'transparent',
                      color: active ? '#00d2ff' : '#94a3b8',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <Icon size={15} />
                    {tab.label} ({tab.count})
                  </button>
                );
              })}
            </div>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                fontSize: '0.73rem',
                color: 'var(--accent-green-text)',
                fontWeight: 600,
              }}
              title="Conversation auto-updates in real time"
            >
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#10b981', boxShadow: '0 0 8px #10b981' }} />
              Live Sync
            </span>
          </div>

          {/* Conversation Tab */}
          {activeTab === 'conversation' && (
            <>
              <div
                ref={chatContainerRef}
                style={{ display: 'flex', flexDirection: 'column', gap: 12, maxHeight: 420, overflowY: 'auto', paddingRight: 4 }}
              >
                {messages.map((msg) => {
                  const isStaff = msg.senderRole === 'Technician' || msg.senderRole === 'Admin';
                  return (
                    <div
                      key={msg._id}
                      style={{
                        padding: '13px 16px',
                        borderRadius: 12,
                        background: isStaff
                          ? 'rgba(37, 99, 235, 0.18)'
                          : 'rgba(15, 23, 42, 0.85)',
                        border: isStaff
                          ? '1px solid rgba(56, 189, 248, 0.35)'
                          : '1px solid rgba(56, 189, 248, 0.16)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                        <span style={{ fontWeight: 600, fontSize: '0.86rem', color: isStaff ? '#38bdf8' : '#f8fafc' }}>
                          {msg.senderName}{' '}
                          <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                            ({msg.senderRole})
                          </span>
                        </span>
                        <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                          {formatRelative(msg.createdAt)}
                        </span>
                      </div>
                      <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                        {msg.body}
                      </p>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSendMessage} style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                <input
                  type="text"
                  className="nexus-input"
                  placeholder="Type a message..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                />
                <button type="submit" className="btn-neon" disabled={sending || !newMessage.trim()}>
                  <Send size={16} />
                </button>
              </form>
            </>
          )}

          {/* Activity Log Tab — Glowing Vertical Timeline */}
          {activeTab === 'activity' && (
            <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 12, paddingLeft: 24 }}>
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  left: 7,
                  top: 8,
                  bottom: 8,
                  width: 2,
                  borderRadius: 999,
                  background: 'linear-gradient(180deg, #00d2ff 0%, rgba(139, 92, 246, 0.55) 100%)',
                  boxShadow: '0 0 10px rgba(0, 210, 255, 0.55)',
                }}
              />
              {activity.map((item) => (
                <div
                  key={item._id}
                  style={{
                    position: 'relative',
                    padding: '11px 14px',
                    borderRadius: 12,
                    background: 'var(--glass-bg)',
                    border: '1px solid var(--glass-border)',
                    boxShadow: 'inset 0 1px 0 var(--glass-highlight)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: -21,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: '#00d2ff',
                      border: '2px solid #0b0f19',
                      boxShadow: '0 0 10px rgba(0, 210, 255, 0.9)',
                    }}
                  />
                  <div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-primary)' }}>{item.action}</div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 2 }}>
                      By {item.actorName} ({item.actorRole})
                    </div>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                    {new Date(item.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Read-only Attachments Tab (NO upload control) */}
          {activeTab === 'attachments' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(ticket.attachments || []).length === 0 ? (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                  No attachments on this ticket. (Attachments can only be uploaded during ticket creation.)
                </p>
              ) : (
                ticket.attachments.map((att) => {
                  const url = buildAttachmentUrl(ticket._id, att.filename);
                  const isPdf = att.mimeType === 'application/pdf';
                  return (
                    <div
                      key={att.filename}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 10,
                        background: 'var(--surface-subtle)',
                        border: '1px solid rgba(56, 189, 248, 0.2)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                        {isPdf ? <FileText size={18} color="#f87171" /> : <ImageIcon size={18} color="#38bdf8" />}
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.86rem', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {att.originalName}
                          </div>
                          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                            {att.mimeType} • {(att.size / 1024).toFixed(1)} KB
                          </div>
                        </div>
                      </div>
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="btn-outline"
                        style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                      >
                        View <ExternalLink size={13} />
                      </a>
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right: Ticket Info Sidebar */}
        <div className="nexus-card" style={{ padding: 20, height: 'fit-content', display: 'flex', flexDirection: 'column', gap: 16 }}>
          <h3 style={{ fontSize: '1.02rem', fontWeight: 700, borderBottom: '1px solid var(--border-soft)', paddingBottom: 10 }}>
            Ticket Info
          </h3>

          {/* Status */}
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>Status</div>
            {canChangeStatus ? (
              <select
                className="nexus-select"
                disabled={updating}
                value={ticket.status}
                onChange={(e) => handleFieldUpdate({ status: e.target.value }, 'Status')}
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            ) : (
              <StatusBadge status={ticket.status} />
            )}
          </div>

          {/* Priority (Editable ONLY by Admin) */}
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>Priority</div>
            {isAdmin ? (
              <select
                className="nexus-select"
                disabled={updating}
                value={ticket.priority}
                onChange={(e) => handleFieldUpdate({ priority: e.target.value }, 'Priority')}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            ) : (
              <PriorityBadge priority={ticket.priority} />
            )}
          </div>

          {/* Category (Editable ONLY by Admin) */}
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>Category</div>
            {isAdmin ? (
              <select
                className="nexus-select"
                disabled={updating}
                value={ticket.category}
                onChange={(e) => handleFieldUpdate({ category: e.target.value }, 'Category')}
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : (
              <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>{ticket.category}</div>
            )}
          </div>

          {/* Department */}
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4 }}>Department</div>
            <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>{ticket.departmentName}</div>
          </div>

          {/* Assignee: Visible ONLY to Admins */}
          {isAdmin && (
            <div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 6 }}>Assignee</div>
              <select
                className="nexus-select"
                disabled={updating}
                value={ticket.assignedTo?._id || ''}
                onChange={(e) => handleFieldUpdate({ assignedTo: e.target.value || null }, 'Assignee')}
              >
                <option value="">Unassigned</option>
                {technicians.map((tech) => (
                  <option key={tech._id} value={tech._id}>
                    {tech.name} ({tech.role})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Due Date */}
          <div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4 }}>Due Date</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
              <Calendar size={14} color="#38bdf8" />
              {ticket.dueDate ? new Date(ticket.dueDate).toLocaleString() : 'Not set'}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        @media (max-width: 960px) {
          .ticket-detail-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
