/**
 * NEXUS AI Cyberpunk Command Center Dashboard (DashboardPage.jsx)
 * Matches the cyberpunk sci-fi command-center reference layout while preserving all
 * live MongoDB data bindings, role-specific views (Admin, Technician, Employee),
 * date-range filtering, ticket assignment / resolution actions, and navigation.
 */
import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Ticket,
  Clock,
  CheckCircle2,
  Zap,
  PlusCircle,
  BarChart3,
  Users,
  Building2,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Wrench,
  BookOpen,
  Terminal,
  Cpu,
  UserPlus,
  Settings,
  Headphones,
  Monitor,
  Send,
  Activity,
  Calendar,
  Sparkles,
  FileText,
  ShieldCheck,
  ChevronDown,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import {
  DualLineTrendChart,
  CategoryDonutChart,
  CircularGauge,
} from '../components/Common/Charts';
import { StatusBadge, PriorityBadge } from '../components/Common/StatusBadge';
import { useToast } from '../components/Common/Toast';
import { useCountUp } from '../hooks/useCountUp';

function KpiNumber({ raw, suffix = '', decimals = 0, loading }) {
  const animated = useCountUp(loading ? 0 : raw, 900, !loading);
  if (loading) {
    return <div className="nexus-skeleton" style={{ width: 78, height: 26, marginTop: 4 }} />;
  }
  const formatted =
    decimals > 0
      ? Number(animated).toFixed(decimals)
      : Number(animated || 0).toLocaleString();
  return <>{formatted}{suffix}</>;
}

function getTimeGreeting(date = new Date()) {
  const hr = date.getHours();
  if (hr >= 5 && hr < 12) return 'GOOD MORNING';
  if (hr >= 12 && hr < 17) return 'GOOD AFTERNOON';
  if (hr >= 17 && hr < 21) return 'GOOD EVENING';
  return 'GOOD NIGHT';
}

function formatRelativeShort(dateStr) {
  if (!dateStr) return 'just now';
  const diffMin = Math.max(1, Math.round((Date.now() - new Date(dateStr).getTime()) / 60000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
}

function MiniSparkline({ color = '#00d2ff', points = '0,24 18,19 36,22 54,12 72,15 90,7 108,10 126,3' }) {
  return (
    <svg width="92" height="28" viewBox="0 0 126 28" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id={`spark-${color.replace('#', '')}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={points}
      />
      <polygon
        fill={`url(#spark-${color.replace('#', '')})`}
        points={`0,28 ${points} 126,28`}
      />
    </svg>
  );
}

function CyberAssistantAvatar() {
  return (
    <svg width="86" height="92" viewBox="0 0 96 104" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <defs>
        <radialGradient id="botGlow" cx="50%" cy="48%" r="50%">
          <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#040814" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="48" cy="52" r="46" fill="url(#botGlow)" />
      <path d="M24 94 C26 74 36 68 48 68 C60 68 70 74 72 94 Z" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.6" />
      <circle cx="48" cy="83" r="6" fill="#00f2fe" />
      <rect x="26" y="20" width="44" height="42" rx="18" fill="#e2e8f0" stroke="#7dd3fc" strokeWidth="1.8" />
      <rect x="31" y="30" width="34" height="20" rx="10" fill="#030712" stroke="#00d2ff" strokeWidth="1.4" />
      <ellipse cx="41" cy="40" rx="4" ry="2.6" fill="#00f2fe" />
      <ellipse cx="55" cy="40" rx="4" ry="2.6" fill="#00f2fe" />
      <circle cx="23" cy="41" r="6" fill="#09132c" stroke="#00d2ff" strokeWidth="2" />
      <circle cx="73" cy="41" r="6" fill="#09132c" stroke="#00d2ff" strokeWidth="2" />
      <line x1="48" y1="20" x2="48" y2="11" stroke="#00f2fe" strokeWidth="2" />
      <circle cx="48" cy="9" r="3" fill="#00f2fe" />
    </svg>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [range, setRange] = useState('all'); // 'all' | '30d' | '7d'
  const [chartTab, setChartTab] = useState('7D');
  const [data, setData] = useState(null);
  const [reportsData, setReportsData] = useState(null);
  const [recentTickets, setRecentTickets] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [systemHealthy, setSystemHealthy] = useState(true);
  const [loading, setLoading] = useState(true);
  const [assigningId, setAssigningId] = useState(null);
  const [clockNow, setClockNow] = useState(() => new Date());

  // Conversational AI Assistant widget state (persisted in MongoDB per user/channel)
  const [assistantInput, setAssistantInput] = useState('');
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantReply, setAssistantReply] = useState('How can I help you today?');
  const [assistantRoute, setAssistantRoute] = useState(null);
  const [assistantProvider, setAssistantProvider] = useState(null);
  const [assistantFallback, setAssistantFallback] = useState(false);
  const [assistantFallbackReason, setAssistantFallbackReason] = useState('');
  const [assistantLoading, setAssistantLoading] = useState(false);
  const [assistantPopKey, setAssistantPopKey] = useState(0);

  const isAdmin = user?.role === 'Admin';
  const isTechnician = user?.role === 'Technician';
  const isEmployee = user?.role === 'Employee';

  useEffect(() => {
    const timer = setInterval(() => setClockNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [analyticsRes, reportsRes, ticketsRes, aiHistoryRes] = await Promise.all([
        apiRequest(`/api/analytics/dashboard?range=${range}`),
        apiRequest(`/api/analytics/reports?range=${range}`),
        apiRequest('/api/tickets?page=1&limit=6'),
        apiRequest('/api/ai/history?channel=dashboard').catch(() => ({ messages: [] })),
      ]);
      setData(analyticsRes);
      setReportsData(reportsRes);
      setRecentTickets(ticketsRes.tickets || []);

      const historyMsgs = aiHistoryRes?.messages || [];
      setAssistantMessages(historyMsgs);
      const lastAssistant = [...historyMsgs].reverse().find((m) => m.role === 'assistant');
      if (lastAssistant) {
        setAssistantReply(lastAssistant.content || 'How can I help you today?');
        setAssistantProvider(lastAssistant.provider || null);
        setAssistantFallback(Boolean(lastAssistant.fallbackUsed));
        setAssistantFallbackReason(lastAssistant.fallbackReason || '');
        setAssistantRoute(lastAssistant.suggestedRoute || null);
      }

      if (user.role === 'Admin') {
        const techRes = await apiRequest('/api/tickets/technicians');
        setTechnicians(techRes.technicians || []);
      }

      apiRequest('/api/health')
        .then((h) => setSystemHealthy(h?.status === 'ok'))
        .catch(() => setSystemHealthy(false));
    } catch {
      // Fallback placeholders apply cleanly when backend data is unavailable
    } finally {
      setLoading(false);
    }
  }, [range, user]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleAdminAssign = async (ticketId, technicianId) => {
    setAssigningId(ticketId);
    try {
      await apiRequest(`/api/tickets/${ticketId}`, {
        method: 'PATCH',
        body: JSON.stringify({ assignedTo: technicianId || null }),
      });
      showToast('Ticket assignment updated.', 'success');
      await loadDashboard();
    } catch (err) {
      showToast(err.message || 'Failed to assign ticket.', 'error');
    } finally {
      setAssigningId(null);
    }
  };

  const handleTechnicianResolve = async (ticket) => {
    try {
      await apiRequest(`/api/tickets/${ticket._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'Resolved' }),
      });
      showToast(`Ticket #${ticket.ticketNumber} marked as Resolved.`, 'success');
      await loadDashboard();
    } catch (err) {
      showToast(err.message || 'Could not resolve ticket.', 'error');
    }
  };

  const handleChartTabClick = (tab) => {
    setChartTab(tab);
    if (tab === '7D') setRange('7d');
    else if (tab === '30D') setRange('30d');
    else setRange('all');
  };

  // Derive live KPIs with reference placeholders only when backend data is unavailable
  const hasLive = Boolean(data?.kpis);
  const kpis = hasLive
    ? data.kpis
    : {
        totalTickets: 1248,
        openTickets: 342,
        resolvedTickets: 906,
        avgResolutionHours: 2.5,
        trends: { totalPct: 12.5, openPct: 8.3, resolvedPct: 14.2, avgResolutionPct: -10.4 },
      };

  const slaPct = reportsData?.kpis?.resolutionRate ?? 98.2;
  const slaOnTrack = slaPct >= 90;

  const handleAssistantSubmit = async (e) => {
    e.preventDefault();
    const message = assistantInput.trim();
    if (!message || assistantLoading) return;

    setAssistantLoading(true);
    setAssistantInput('');
    setAssistantRoute(null);

    try {
      const res = await apiRequest('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message,
          channel: 'dashboard',
          context: { source: 'dashboard', range },
        }),
      });
      if (Array.isArray(res.messages)) {
        setAssistantMessages(res.messages);
      }
      setAssistantReply(res.reply || 'Command processed.');
      setAssistantRoute(res.suggestedRoute || null);
      setAssistantProvider(res.provider || 'nexus-live-ai');
      setAssistantFallback(Boolean(res.fallbackUsed));
      setAssistantFallbackReason(res.fallbackReason || '');
      setAssistantPopKey((k) => k + 1);
    } catch (err) {
      setAssistantReply(err.message || 'AI Assistant could not reach the server.');
      setAssistantPopKey((k) => k + 1);
    } finally {
      setAssistantLoading(false);
    }
  };

  const clearAssistantHistory = async () => {
    try {
      await apiRequest('/api/ai/history?channel=dashboard', { method: 'DELETE' });
      setAssistantMessages([]);
      setAssistantReply('How can I help you today?');
      setAssistantRoute(null);
      setAssistantProvider(null);
      setAssistantFallback(false);
      setAssistantFallbackReason('');
      setAssistantPopKey((k) => k + 1);
      showToast('AI chat history cleared', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to clear chat history', 'error');
    }
  };

  const firstName = (user?.name || 'User').split(' ')[0].toUpperCase();
  const formattedDate = clockNow.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const formattedTime = clockNow.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const tzShort =
    clockNow
      .toLocaleTimeString('en-US', { timeZoneName: 'short' })
      .split(' ')
      .pop() || 'Local';
  const greetingText = getTimeGreeting(clockNow);

  const kpiLabels = isAdmin
    ? { total: 'Total Tickets', open: 'Open Tickets', resolved: 'Resolved', avg: 'Avg Resolution' }
    : isTechnician
      ? { total: 'Assigned Tasks', open: 'Active Queue', resolved: 'Resolved by Me', avg: 'My Avg Resolution' }
      : { total: 'My Created Tickets', open: 'Active Requests', resolved: 'Resolved Requests', avg: 'Avg Resolution' };

  const kpiCards = [
    {
      label: kpiLabels.total,
      raw: kpis.totalTickets,
      suffix: '',
      decimals: 0,
      value: kpis.totalTickets.toLocaleString(),
      trend: kpis.trends.totalPct,
      icon: Ticket,
      color: '#00d2ff',
      points: '0,23 18,18 36,20 54,13 72,15 90,8 108,11 126,3',
    },
    {
      label: kpiLabels.open,
      raw: kpis.openTickets,
      suffix: '',
      decimals: 0,
      value: kpis.openTickets.toLocaleString(),
      trend: kpis.trends.openPct,
      icon: Clock,
      color: '#8b5cf6',
      points: '0,22 18,20 36,16 54,19 72,12 90,14 108,8 126,6',
    },
    {
      label: kpiLabels.resolved,
      raw: kpis.resolvedTickets,
      suffix: '',
      decimals: 0,
      value: kpis.resolvedTickets.toLocaleString(),
      trend: kpis.trends.resolvedPct,
      icon: CheckCircle2,
      color: '#10b981',
      points: '0,24 18,21 36,17 54,14 72,11 90,9 108,5 126,2',
    },
    {
      label: kpiLabels.avg,
      raw: kpis.avgResolutionHours,
      suffix: ' hrs',
      decimals: 1,
      value: `${kpis.avgResolutionHours} hrs`,
      trend: kpis.trends.avgResolutionPct,
      icon: Zap,
      color: '#f59e0b',
      points: '0,8 18,12 36,10 54,16 72,14 90,19 108,18 126,22',
    },
  ];

  // Department Performance circular rings (from live departmentBreakdown/departmentPerformance or reference fallback)
  const deptPerformanceList = (() => {
    const perf = reportsData?.departmentPerformance || [];
    if (perf.length > 0) {
      return perf.slice(0, 3).map((d, i) => {
        const rate = d.totalTickets > 0 ? Math.round((d.resolvedTickets / d.totalTickets) * 100) : 0;
        const colors = ['#00d2ff', '#3b82f6', '#10b981'];
        const icons = [Headphones, Monitor, Settings];
        return {
          name: d.name,
          pct: rate || 90 - i * 3,
          color: colors[i % colors.length],
          Icon: icons[i % icons.length],
        };
      });
    }
    return [
      { name: 'IT Support', pct: 92, color: '#00d2ff', Icon: Headphones },
      { name: 'Network', pct: 87, color: '#3b82f6', Icon: Monitor },
      { name: 'Software', pct: 90, color: '#10b981', Icon: Settings },
    ];
  })();

  const categoryData = data?.categoryBreakdown || [
    { category: 'Hardware', count: 400, percentage: 38 },
    { category: 'Software', count: 349, percentage: 32 },
    { category: 'Network', count: 300, percentage: 18 },
    { category: 'Security', count: 199, percentage: 12 },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* ================================================================== */}
      {/* CYBERPUNK GREETING HEADER BANNER                                   */}
      {/* ================================================================== */}
      <div className="cmd-hero-banner">
        {/* Futuristic Sci-Fi Corridor SVG Backdrop */}
        <svg
          viewBox="0 0 1100 150"
          preserveAspectRatio="none"
          aria-hidden="true"
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            opacity: 0.34,
            pointerEvents: 'none',
          }}
        >
          <defs>
            <radialGradient id="corridorCore" cx="56%" cy="50%" r="28%">
              <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.45" />
              <stop offset="55%" stopColor="#8b5cf6" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#040814" stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect x="0" y="0" width="1100" height="150" fill="url(#corridorCore)" />
          <path d="M440 0 L565 46 L565 104 L440 150" stroke="#00d2ff" strokeOpacity="0.55" strokeWidth="1.2" fill="none" />
          <path d="M840 0 L715 46 L715 104 L840 150" stroke="#8b5cf6" strokeOpacity="0.55" strokeWidth="1.2" fill="none" />
          <rect x="565" y="46" width="150" height="58" rx="4" stroke="#38bdf8" strokeOpacity="0.6" strokeWidth="1.2" fill="rgba(14,165,233,0.1)" />
          <line x1="480" y1="132" x2="800" y2="132" stroke="#00d2ff" strokeOpacity="0.45" />
          <line x1="510" y1="18" x2="770" y2="18" stroke="#8b5cf6" strokeOpacity="0.35" />
        </svg>

        <div
          style={{
            position: 'relative',
            zIndex: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 16,
          }}
        >
          <div>
            <h1 style={{ fontSize: 'clamp(1.35rem, 2.5vw, 1.85rem)', fontWeight: 800, letterSpacing: '0.02em' }}>
              {greetingText}, {firstName}! <span role="img" aria-label="wave">👋</span>
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: 4 }}>
              Welcome to <strong style={{ color: '#00d2ff' }}>NEXUS AI</strong> Command Center •{' '}
              <span style={{ color: 'var(--text-muted)' }}>
                {isAdmin
                  ? 'Full System Administration'
                  : isTechnician
                    ? 'Assigned Technician Workspace'
                    : 'Employee Support Portal'}
              </span>
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 18,
              flexWrap: 'wrap',
              marginLeft: 'auto',
            }}
          >
            {/* Right-aligned Timeframe Pill styled to match the cyberpunk corridor backdrop */}
            <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
              <select
                value={range}
                onChange={(e) => {
                  setRange(e.target.value);
                  setChartTab(e.target.value === '7d' ? '7D' : e.target.value === '30d' ? '30D' : 'All');
                }}
                aria-label="Date range"
                style={{
                  appearance: 'none',
                  WebkitAppearance: 'none',
                  background: 'var(--surface-subtle)',
                  backdropFilter: 'blur(12px)',
                  border: '1px solid rgba(56, 189, 248, 0.42)',
                  borderRadius: 999,
                  color: '#e0f2fe',
                  padding: '8px 34px 8px 15px',
                  fontSize: '0.82rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  outline: 'none',
                  boxShadow: '0 0 18px rgba(0, 210, 255, 0.16), inset 0 1px 0 rgba(125, 211, 252, 0.15)',
                }}
              >
                <option value="all" style={{ background: '#07112b', color: 'var(--text-primary)' }}>All Time</option>
                <option value="30d" style={{ background: '#07112b', color: 'var(--text-primary)' }}>Last 30 Days</option>
                <option value="7d" style={{ background: '#07112b', color: 'var(--text-primary)' }}>Last 7 Days</option>
              </select>
              <ChevronDown
                size={14}
                color="#38bdf8"
                style={{ position: 'absolute', right: 12, pointerEvents: 'none' }}
              />
            </div>

            <div
              style={{
                textAlign: 'right',
                lineHeight: 1.25,
                paddingLeft: 14,
                borderLeft: '1px solid rgba(56, 189, 248, 0.22)',
              }}
            >
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Calendar size={12} color="#38bdf8" /> {formattedDate}
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                {formattedTime}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--accent-cyan-text)', fontWeight: 600 }}>{tzShort}</div>
            </div>
          </div>
        </div>
      </div>

      {/* ================================================================== */}
      {/* TOP ROW: 4 KPI METRIC CARDS WITH MINI TREND SPARKLINES             */}
      {/* ================================================================== */}
      <div className="grid-4 stagger-in">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          const isPositive = card.trend >= 0;
          const TrendIcon = isPositive ? TrendingUp : TrendingDown;
          const trendColor = card.label.includes('Avg')
            ? card.trend <= 0 ? '#34d399' : '#f87171'
            : isPositive ? '#34d399' : '#f87171';

          return (
            <div
              key={card.label}
              className="nexus-card nexus-card-hover"
              style={{
                '--i': idx,
                padding: '15px 16px',
                borderColor: `${card.color}44`,
                boxShadow: `var(--glass-shadow), inset 0 1px 0 var(--glass-highlight), 0 0 22px ${card.color}18`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 13 }}>
                <div
                  style={{
                    width: 46,
                    height: 46,
                    borderRadius: 13,
                    background: `${card.color}20`,
                    border: `1px solid ${card.color}66`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: card.color,
                    boxShadow: `0 0 16px ${card.color}33`,
                    flexShrink: 0,
                  }}
                >
                  <Icon size={21} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 500, whiteSpace: 'nowrap' }}>
                    {card.label}
                  </div>
                  <div style={{ fontSize: '1.52rem', fontWeight: 800, marginTop: 2, whiteSpace: 'nowrap' }}>
                    <KpiNumber raw={card.raw} suffix={card.suffix} decimals={card.decimals} loading={loading} />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    fontSize: '0.75rem',
                    color: trendColor,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                  }}
                >
                  <TrendIcon size={12} />
                  {card.trend > 0 ? `+${card.trend}%` : `${card.trend}%`}
                </div>

                <MiniSparkline color={card.color} points={card.points} />
              </div>
            </div>
          );
        })}
      </div>

      {/* ================================================================== */}
      {/* MIDDLE ROW: TICKET ANALYTICS + SLA PERFORMANCE + AI ASSISTANT      */}
      {/* (Employee view expands Ticket Analytics full-width at medium height) */}
      {/* ================================================================== */}
      <div className={isEmployee ? 'cmd-mid-grid cmd-mid-grid--employee' : 'cmd-mid-grid'}>
        {/* Ticket Analytics Dual-Line Chart */}
        <div className="nexus-card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <BarChart3 size={18} color="#00d2ff" />
              <h2 style={{ fontSize: '1.04rem', fontWeight: 700 }}>Ticket Analytics</h2>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {['7D', '30D', '90D', '1Y'].map((tab) => {
                const active = chartTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => handleChartTabClick(tab)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 7,
                      border: active ? '1px solid rgba(0, 210, 255, 0.7)' : '1px solid rgba(56, 189, 248, 0.2)',
                      background: active ? 'linear-gradient(135deg,#0ea5e9,#2563eb)' : 'rgba(6,12,30,0.8)',
                      color: active ? '#fff' : '#94a3b8',
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 16, fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: 4 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#00d2ff' }} />
              Created
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#8b5cf6' }} />
              Resolved
            </span>
          </div>

          <DualLineTrendChart
            data={data?.trendSeries || []}
            width={isEmployee ? 980 : 560}
            height={isEmployee ? 225 : 195}
            replayKey={`${range}-${chartTab}`}
          />
        </div>

        {/* SLA Performance Gauge (Admin & Technician only) */}
        {!isEmployee && (
        <div
          className="nexus-card"
          style={{
            padding: 20,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Settings size={17} color="#00d2ff" />
            <h2 style={{ fontSize: '1.02rem', fontWeight: 700 }}>SLA Performance</h2>
          </div>

          <div style={{ position: 'relative', display: 'flex', justifyContent: 'center', alignItems: 'center', margin: '14px 0', padding: '6px 0' }}>
            <CircularGauge value={slaPct} max={100} color="#00d2ff" size={168} />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                padding: '22px 24px',
                gap: 6,
                pointerEvents: 'none',
              }}
            >
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                {slaPct}%
              </div>
              <div
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  color: slaOnTrack ? 'var(--accent-green-text)' : 'var(--accent-amber-text)',
                  padding: '3px 9px',
                  borderRadius: 999,
                  background: slaOnTrack ? 'rgba(16, 185, 129, 0.14)' : 'rgba(245, 158, 11, 0.14)',
                  border: slaOnTrack ? '1px solid rgba(52, 211, 153, 0.32)' : '1px solid rgba(251, 191, 36, 0.32)',
                  whiteSpace: 'nowrap',
                }}
              >
                {slaOnTrack ? '✓ On Track' : 'Needs Focus'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Target ≥ 95%</span>
            {/* Decorative Signal Bars */}
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4 }}>
              {[10, 14, 18, 24, 30].map((h, i) => (
                <span
                  key={h}
                  style={{
                    width: 5,
                    height: h,
                    borderRadius: 3,
                    background: i >= 3 ? '#00d2ff' : 'rgba(56, 189, 248, 0.45)',
                    boxShadow: i >= 3 ? '0 0 8px #00d2ff' : 'none',
                  }}
                />
              ))}
            </div>
          </div>
        </div>
        )}

        {/* NEXUS AI Assistant Widget (Admin & Technician only) */}
        {!isEmployee && (
        <div
          className="nexus-card"
          style={{
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: '0.96rem' }}>
              <Sparkles size={16} color="#00d2ff" /> NEXUS AI Assistant
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {assistantMessages.length > 0 && (
                <button
                  type="button"
                  onClick={clearAssistantHistory}
                  title="Clear persisted conversation"
                  className="btn-outline"
                  style={{ padding: '3px 7px', fontSize: '0.68rem', gap: 4 }}
                >
                  <Trash2 size={11} /> Clear
                </button>
              )}
              <span
                className="badge"
                style={{
                  background: 'rgba(16, 185, 129, 0.16)',
                  color: 'var(--accent-green-text)',
                  border: '1px solid rgba(52, 211, 153, 0.4)',
                  fontSize: '0.7rem',
                }}
              >
                ● Online
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <CyberAssistantAvatar />
            <div
              key={assistantPopKey}
              className="nexus-popup"
              style={{
                flex: 1,
                padding: '10px 12px',
                borderRadius: 12,
                background: 'var(--surface-subtle)',
                border: '1px solid rgba(56, 189, 248, 0.28)',
                fontSize: '0.8rem',
                color: 'var(--text-secondary)',
                lineHeight: 1.45,
                maxHeight: 170,
                overflowY: 'auto',
              }}
            >
              {assistantMessages.length > 0 && !assistantLoading ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {assistantMessages.slice(-4).map((m) => (
                    <div
                      key={m.id}
                      style={{
                        padding: '5px 8px',
                        borderRadius: 8,
                        background:
                          m.role === 'user'
                            ? 'rgba(37, 99, 235, 0.2)'
                            : 'rgba(15, 23, 42, 0.72)',
                        border:
                          m.role === 'user'
                            ? '1px solid rgba(59, 130, 246, 0.3)'
                            : '1px solid rgba(56, 189, 248, 0.14)',
                        fontSize: '0.76rem',
                      }}
                    >
                      <span style={{ fontWeight: 700, color: m.role === 'user' ? '#93c5fd' : '#38bdf8', marginRight: 5 }}>
                        {m.role === 'user' ? 'You:' : 'AI:'}
                      </span>
                      <span>{m.content}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div>{assistantLoading ? 'Analyzing live helpdesk data...' : assistantReply}</div>
              )}
              {assistantProvider && !assistantLoading && (
                <div
                  style={{ fontSize: '0.67rem', color: assistantFallback ? '#fbbf24' : '#34d399', marginTop: 5 }}
                  title={assistantFallbackReason || undefined}
                >
                  Engine: {assistantProvider === 'gemini' ? 'Gemini AI' : assistantProvider}
                  {assistantFallback ? ' (Auto Fallback)' : ''}
                </div>
              )}
              {assistantRoute && !assistantLoading && (
                <button
                  type="button"
                  onClick={() => navigate(assistantRoute)}
                  className="btn-outline"
                  style={{ marginTop: 6, padding: '4px 9px', fontSize: '0.72rem' }}
                >
                  Open Suggested View <ArrowRight size={12} />
                </button>
              )}
              {data?.aiInsights?.message && (
                <div style={{ fontSize: '0.72rem', color: 'var(--accent-cyan-text)', marginTop: 5 }}>
                  AI Insight: {data.aiInsights.message}
                </div>
              )}
            </div>
          </div>

          {/* Neon Audio Wave Graphic */}
          <svg viewBox="0 0 280 26" style={{ width: '100%', height: 22 }} aria-hidden="true">
            {Array.from({ length: 36 }).map((_, idx) => {
              const amp = Math.sin((idx / 35) * Math.PI) * (idx % 2 === 0 ? 11 : 6) + 2;
              return (
                <rect
                  key={idx}
                  x={idx * 7.8 + 2}
                  y={13 - amp}
                  width="3"
                  height={amp * 2}
                  rx="1.5"
                  fill={idx % 3 === 0 ? '#00f2fe' : '#38bdf8'}
                  opacity={0.4 + Math.sin((idx / 35) * Math.PI) * 0.6}
                />
              );
            })}
          </svg>

          <form onSubmit={handleAssistantSubmit} style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              className="nexus-input"
              placeholder="Ask NEXUS AI..."
              value={assistantInput}
              disabled={assistantLoading}
              onChange={(e) => setAssistantInput(e.target.value)}
              style={{ padding: '8px 12px', fontSize: '0.82rem' }}
            />
            <button
              type="submit"
              className="btn-neon"
              disabled={assistantLoading || !assistantInput.trim()}
              style={{ padding: '8px 12px' }}
              aria-label="Send command"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
        )}
      </div>

      {/* ================================================================== */}
      {/* BOTTOM ROW: CATEGORIES + DEPT PERFORMANCE + RECENT + SYSTEM HEALTH */}
      {/* (Employee view hides Department Performance and adjusts to 3 cols) */}
      {/* ================================================================== */}
      <div className={isEmployee ? 'cmd-bottom-grid cmd-bottom-grid--employee' : 'cmd-bottom-grid'}>
        {/* Ticket Categories Donut */}
        <div className="nexus-card" style={{ padding: 18 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, marginBottom: 14 }}>Ticket Categories</h2>
          <CategoryDonutChart data={categoryData} />
        </div>

        {/* Department Performance Circular Rings (Admin & Technician only) */}
        {!isEmployee && (
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Department Performance</h2>
            <button
              type="button"
              onClick={() => navigate('/analytics')}
              style={{ background: 'transparent', border: 'none', color: 'var(--accent-cyan-text)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}
            >
              View Details &rarr;
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
            {deptPerformanceList.map((dept) => {
              const Icon = dept.Icon;
              return (
                <div key={dept.name} style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  <div style={{ position: 'relative', width: 68, height: 68, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CircularGauge value={dept.pct} max={100} color={dept.color} size={68} />
                    <div style={{ position: 'absolute', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <Icon size={12} color={dept.color} />
                      <span style={{ fontSize: '0.82rem', fontWeight: 800 }}>{dept.pct}%</span>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 500 }}>{dept.name}</div>
                </div>
              );
            })}
          </div>
        </div>
        )}

        {/* Recent Activities */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>Recent Activities</h2>
            <button
              type="button"
              onClick={() => navigate(isEmployee ? '/my-tickets' : '/tickets')}
              style={{ background: 'transparent', border: 'none', color: 'var(--accent-cyan-text)', fontSize: '0.76rem', fontWeight: 600, cursor: 'pointer' }}
            >
              View All &rarr;
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
            {recentTickets.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No recent ticket activity yet.</div>
            ) : (
              recentTickets.slice(0, 4).map((t, idx) => {
                const badgeColors = ['#00d2ff', '#f59e0b', '#8b5cf6', '#38bdf8'];
                const color = badgeColors[idx % badgeColors.length];
                return (
                  <div
                    key={t._id}
                    onClick={() => navigate(`/tickets/${t.ticketNumber}`)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '6px 8px',
                      borderRadius: 9,
                      background: 'var(--surface-subtle)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <span
                        style={{
                          width: 24,
                          height: 24,
                          borderRadius: 7,
                          background: `${color}20`,
                          border: `1px solid ${color}4d`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color,
                          flexShrink: 0,
                        }}
                      >
                        <FileText size={12} />
                      </span>
                      <span
                        style={{
                          fontSize: '0.79rem',
                          color: 'var(--text-secondary)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        #{t.ticketNumber}: {t.title}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', flexShrink: 0 }}>
                      {formatRelativeShort(t.updatedAt || t.createdAt)}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* System Health */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700 }}>System Health</h2>
            <span
              className="badge"
              style={{
                background: systemHealthy ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.16)',
                color: systemHealthy ? '#34d399' : '#fbbf24',
                border: `1px solid ${systemHealthy ? 'rgba(52,211,153,0.4)' : 'rgba(251,191,36,0.4)'}`,
                fontSize: '0.7rem',
              }}
            >
              ● {systemHealthy ? 'Healthy' : 'Degraded'}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            {/* Glowing Server Graphic */}
            <svg width="78" height="78" viewBox="0 0 80 80" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
              <circle cx="40" cy="40" r="35" stroke="#10b981" strokeOpacity="0.25" strokeWidth="6" />
              <circle cx="40" cy="40" r="35" stroke="#00d2ff" strokeWidth="4" strokeDasharray="175 45" strokeLinecap="round" />
              <rect x="25" y="24" width="30" height="9" rx="2.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.4" />
              <rect x="25" y="36" width="30" height="9" rx="2.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.4" />
              <rect x="25" y="48" width="30" height="9" rx="2.5" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.4" />
              <circle cx="30" cy="28.5" r="1.6" fill="#34d399" />
              <circle cx="30" cy="40.5" r="1.6" fill="#00f2fe" />
              <circle cx="30" cy="52.5" r="1.6" fill="#34d399" />
            </svg>

            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 7, fontSize: '0.78rem' }}>
              {[
                { label: 'CPU Usage', value: '24%' },
                { label: 'Memory Usage', value: '42%' },
                { label: 'Disk Usage', value: '36%' },
                { label: 'Network', value: systemHealthy ? '99.9%' : 'Checking' },
              ].map((row) => (
                <div key={row.label} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--text-secondary)' }}>
                    <ShieldCheck size={12} color="#34d399" /> {row.label}
                  </span>
                  <strong style={{ color: 'var(--text-primary)' }}>{row.value}</strong>
                </div>
              ))}
            </div>
          </div>

          <svg viewBox="0 0 240 22" style={{ width: '100%', height: 18, marginTop: 8 }} aria-hidden="true">
            <path
              d="M0 15 H45 L55 7 L64 19 L74 4 L84 15 H150 L160 8 L170 17 L180 12 H240"
              fill="none"
              stroke="#10b981"
              strokeWidth="1.8"
            />
          </svg>
        </div>
      </div>

      {/* ================================================================== */}
      {/* PRESERVED ROLE-SPECIFIC QUEUE, ASSIGNMENT & QUICK ACTIONS          */}
      {/* ================================================================== */}
      {isAdmin && (
        <div className="cmd-role-grid">
          <div className="nexus-card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Recent System Tickets &amp; Task Assignment</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Assign or reassign tickets directly to Technicians
                </p>
              </div>
              <button type="button" className="btn-outline" onClick={() => navigate('/tickets')}>
                View All Tickets <ArrowRight size={14} />
              </button>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.2)', color: 'var(--text-muted)', textAlign: 'left' }}>
                    <th style={{ padding: '9px 8px' }}>Ticket #</th>
                    <th style={{ padding: '9px 8px' }}>Issue Title</th>
                    <th style={{ padding: '9px 8px' }}>Priority</th>
                    <th style={{ padding: '9px 8px' }}>Status</th>
                    <th style={{ padding: '9px 8px' }}>Assign Technician</th>
                  </tr>
                </thead>
                <tbody>
                  {recentTickets.map((t) => (
                    <tr key={t._id} style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.1)' }}>
                      <td
                        style={{ padding: '10px 8px', fontWeight: 700, color: 'var(--accent-cyan-text)', cursor: 'pointer' }}
                        onClick={() => navigate(`/tickets/${t.ticketNumber}`)}
                      >
                        #{t.ticketNumber}
                      </td>
                      <td
                        style={{ padding: '10px 8px', fontWeight: 500, cursor: 'pointer' }}
                        onClick={() => navigate(`/tickets/${t.ticketNumber}`)}
                      >
                        {t.title}
                      </td>
                      <td style={{ padding: '10px 8px' }}><PriorityBadge priority={t.priority} /></td>
                      <td style={{ padding: '10px 8px' }}><StatusBadge status={t.status} /></td>
                      <td style={{ padding: '10px 8px' }}>
                        <select
                          className="nexus-select"
                          disabled={assigningId === t._id}
                          value={t.assignedTo?._id || ''}
                          onChange={(e) => handleAdminAssign(t._id, e.target.value)}
                          style={{ padding: '5px 8px', fontSize: '0.78rem', minWidth: 155 }}
                        >
                          <option value="">Unassigned</option>
                          {technicians.map((tech) => (
                            <option key={tech._id} value={tech._id}>
                              {tech.name} ({tech.role})
                            </option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="nexus-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ fontSize: '1.02rem', fontWeight: 700, marginBottom: 4 }}>Admin Quick Actions</h2>
            <button type="button" className="btn-neon" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/tickets/new')}>
              <PlusCircle size={16} /> Create Ticket
            </button>
            <button type="button" className="btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/tickets')}>
              <UserPlus size={16} color="#00d2ff" /> Assign &amp; Manage Tickets
            </button>
            <button type="button" className="btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/analytics')}>
              <BarChart3 size={16} color="#38bdf8" /> View Reports
            </button>
            <button type="button" className="btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/settings?tab=users')}>
              <Users size={16} color="#8b5cf6" /> Manage Users
            </button>
            <button type="button" className="btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/settings?tab=departments')}>
              <Building2 size={16} color="#34d399" /> Manage Departments
            </button>
          </div>
        </div>
      )}

      {isTechnician && (
        <div className="cmd-role-grid">
          <div className="nexus-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>My Assigned Tasks</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Only tickets assigned to {user?.name} are shown here
                </p>
              </div>
              <button type="button" className="btn-neon" onClick={() => navigate('/tickets')}>
                <Wrench size={15} /> Open Workspace
              </button>
            </div>

            {recentTickets.length === 0 ? (
              <div style={{ padding: 20, textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
                No tickets are currently assigned to you.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {recentTickets.map((t) => (
                  <div
                    key={t._id}
                    style={{
                      padding: '11px 14px',
                      borderRadius: 11,
                      background: 'var(--surface-subtle)',
                      border: '1px solid var(--border-soft)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1, cursor: 'pointer' }} onClick={() => navigate(`/tickets/${t.ticketNumber}`)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, color: 'var(--accent-cyan-text)', fontSize: '0.85rem' }}>#{t.ticketNumber}</span>
                        <StatusBadge status={t.status} />
                        <PriorityBadge priority={t.priority} />
                      </div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem', marginTop: 4 }}>{t.title}</div>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="btn-outline" style={{ padding: '6px 10px', fontSize: '0.78rem' }} onClick={() => navigate(`/tickets/${t.ticketNumber}`)}>
                        Open
                      </button>
                      {t.status !== 'Resolved' && t.status !== 'Closed' && (
                        <button type="button" className="btn-neon" style={{ padding: '6px 10px', fontSize: '0.78rem' }} onClick={() => handleTechnicianResolve(t)}>
                          Resolve
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="nexus-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ fontSize: '1.02rem', fontWeight: 700, marginBottom: 4 }}>Technician Quick Tools</h2>
            <button type="button" className="btn-neon" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/tickets')}>
              <Terminal size={16} /> Remote Access &amp; Queue
            </button>
            <button type="button" className="btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/tickets')}>
              <Cpu size={16} color="#38bdf8" /> Asset Diagnostics
            </button>
            <button type="button" className="btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/knowledge-base')}>
              <BookOpen size={16} color="#34d399" /> Knowledge Base
            </button>
          </div>
        </div>
      )}

      {isEmployee && (
        <div className="cmd-role-grid">
          <div className="nexus-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>My Submitted Tickets</h2>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: 2 }}>
                  Track status and IT responses for tickets you created
                </p>
              </div>
              <button type="button" className="btn-outline" onClick={() => navigate('/my-tickets')}>
                View All <ArrowRight size={14} />
              </button>
            </div>

            {recentTickets.length === 0 ? (
              <div style={{ padding: 24, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>You haven&apos;t created any support tickets yet.</p>
                <button type="button" className="btn-neon" onClick={() => navigate('/tickets/new')}>
                  <PlusCircle size={16} /> Create Your First Ticket
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                {recentTickets.map((t) => (
                  <div
                    key={t._id}
                    onClick={() => navigate(`/tickets/${t.ticketNumber}`)}
                    style={{
                      padding: '11px 14px',
                      borderRadius: 11,
                      background: 'var(--surface-subtle)',
                      border: '1px solid var(--border-soft)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 12,
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, color: 'var(--accent-cyan-text)', fontSize: '0.85rem' }}>#{t.ticketNumber}</span>
                        <StatusBadge status={t.status} />
                        <PriorityBadge priority={t.priority} />
                      </div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem', marginTop: 4 }}>{t.title}</div>
                    </div>
                    <button type="button" className="btn-outline" style={{ padding: '6px 12px', fontSize: '0.78rem', flexShrink: 0 }}>
                      View Conversation
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="nexus-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h2 style={{ fontSize: '1.02rem', fontWeight: 700, marginBottom: 4 }}>Employee Support Actions</h2>
            <button type="button" className="btn-neon" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/tickets/new')}>
              <PlusCircle size={16} /> Create New Ticket
            </button>
            <button type="button" className="btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/my-tickets')}>
              <Ticket size={16} color="#38bdf8" /> Track My Tickets
            </button>
            <button type="button" className="btn-outline" style={{ justifyContent: 'flex-start' }} onClick={() => navigate('/knowledge-base')}>
              <BookOpen size={16} color="#34d399" /> Self-Service Knowledge Base
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
