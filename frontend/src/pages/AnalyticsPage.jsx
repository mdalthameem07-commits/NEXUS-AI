/**
 * Analytics & Reports Command Center.
 * Replicates the dark-neon ITSM Analytics & Reports layout powered strictly
 * by live MongoDB aggregations (with role, date range, and department filters),
 * plus real CSV/Print report exports and Admin Power BI sync trigger.
 */
import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Calendar,
  Building2,
  Download,
  Printer,
  FileText,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Timer,
  Bot,
  TrendingUp,
  Zap,
  Sparkles,
  Brain,
  Users,
  Search,
  AlertTriangle,
  ArrowRight,
  Database,
  RefreshCw,
  X,
  Star,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DualLineTrendChart, CircularGauge } from '../components/Common/Charts';
import { useInView } from '../hooks/useInView';
import { useCountUp } from '../hooks/useCountUp';
import { useToast } from '../components/Common/Toast';

const CATEGORY_COLORS = {
  Hardware: '#3b82f6',
  Software: '#00d2ff',
  Network: '#10b981',
  Security: '#8b5cf6',
};

const PRIORITY_COLORS = {
  High: '#f97316',
  Medium: '#eab308',
  Low: '#10b981',
};

function formatDelta(pct) {
  const num = Number(pct || 0);
  const sign = num >= 0 ? '↑ +' : '↓ ';
  return `${sign}${num}%`;
}

/**
 * Compact multi-bar sparkline used inside the top 6 KPI cards.
 */
function MiniBarSparkline({ color = '#00d2ff', bars = [35, 48, 42, 62, 55, 76, 88] }) {
  return (
    <svg viewBox="0 0 76 34" style={{ width: 72, height: 32, flexShrink: 0 }} aria-hidden="true">
      {bars.map((h, idx) => {
        const barH = Math.max(4, Math.round((h / 100) * 30));
        return (
          <rect
            key={idx}
            className="chart-bar-grow"
            style={{ '--i': idx }}
            x={idx * 10 + 4}
            y={32 - barH}
            width="6"
            height={barH}
            rx="2"
            fill={color}
            opacity={0.35 + (idx / Math.max(1, bars.length - 1)) * 0.65}
          />
        );
      })}
    </svg>
  );
}

/**
 * Reusable animated multi-segment glowing donut ring for Ticket Status & Priority Distribution.
 */
function MultiSegmentDonut({ segments = [], centerValue = 0, centerLabel = 'Total', size = 122 }) {
  const [svgRef, inView] = useInView({ threshold: 0.15 });
  const animatedCenter = useCountUp(centerValue, 850, inView);
  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const active = prefersReduced || inView;

  const r = 43;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((sum, s) => sum + (Number(s.value) || 0), 0) || 1;
  let offsetAcc = 0;

  return (
    <svg ref={svgRef} viewBox="0 0 120 120" style={{ width: size, height: size, flexShrink: 0 }}>
      <circle cx="60" cy="60" r={r} fill="none" stroke="rgba(148, 163, 184, 0.14)" strokeWidth="13" />
      {segments.map((seg, idx) => {
        const val = Number(seg.value) || 0;
        const dash = (val / total) * c;
        const targetOffset = -offsetAcc;
        offsetAcc += dash;
        if (dash <= 0) return null;
        return (
          <circle
            key={seg.label || idx}
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke={seg.color}
            strokeWidth="13"
            strokeDasharray={`${dash} ${c}`}
            strokeDashoffset={active ? targetOffset : c}
            transform="rotate(-90 60 60)"
            style={{
              filter: `drop-shadow(0 0 6px ${seg.color}88)`,
              transition: prefersReduced
                ? 'none'
                : `stroke-dashoffset 820ms cubic-bezier(0.22, 1, 0.36, 1) ${idx * 90}ms`,
            }}
          />
        );
      })}
      <text x="60" y="57" textAnchor="middle" fill="var(--text-primary)" fontSize="17" fontWeight="800">
        {Number(animatedCenter || 0).toLocaleString()}
      </text>
      <text x="60" y="73" textAnchor="middle" fill="var(--text-muted)" fontSize="10" fontWeight="600">
        {centerLabel}
      </text>
    </svg>
  );
}

/**
 * Glowing cyan neural brain SVG for the AI Intelligence panel.
 */
function CyberBrainGraphic() {
  return (
    <svg viewBox="0 0 110 110" style={{ width: 84, height: 84, flexShrink: 0 }} aria-hidden="true">
      <defs>
        <radialGradient id="brainGlowBg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.34" />
          <stop offset="100%" stopColor="#00d2ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="55" cy="55" r="50" fill="url(#brainGlowBg)" />
      <path
        d="M53 26 C38 26, 28 36, 28 49 C28 57, 32 64, 37 68 C37 78, 44 84, 53 84 Z"
        fill="rgba(14, 165, 233, 0.16)"
        stroke="#00d2ff"
        strokeWidth="2"
      />
      <path
        d="M57 26 C72 26, 82 36, 82 49 C82 57, 78 64, 73 68 C73 78, 66 84, 57 84 Z"
        fill="rgba(59, 130, 246, 0.16)"
        stroke="#38bdf8"
        strokeWidth="2"
      />
      {[
        [40, 42], [47, 52], [39, 60], [46, 72],
        [70, 42], [63, 52], [71, 60], [64, 72],
      ].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="2.6" fill="#00f2fe" />
      ))}
      <line x1="40" y1="42" x2="47" y2="52" stroke="#00f2fe" strokeWidth="1.2" opacity="0.8" />
      <line x1="47" y1="52" x2="39" y2="60" stroke="#00f2fe" strokeWidth="1.2" opacity="0.8" />
      <line x1="47" y1="52" x2="63" y2="52" stroke="#38bdf8" strokeWidth="1.2" opacity="0.7" />
      <line x1="70" y1="42" x2="63" y2="52" stroke="#38bdf8" strokeWidth="1.2" opacity="0.8" />
      <line x1="63" y1="52" x2="71" y2="60" stroke="#38bdf8" strokeWidth="1.2" opacity="0.8" />
    </svg>
  );
}

/**
 * Predictive Forecast dual-line chart (Actual vs Predicted dashed curve).
 */
function ForecastAreaChart({ series = [], projectedTotal = 0 }) {
  const safe = series.length > 0 ? series : [
    { label: 'D1', actual: 10, predicted: 10 },
    { label: 'D2', actual: 14, predicted: 14 },
    { label: 'D3', actual: 16, predicted: 16 },
    { label: 'Next +1', actual: null, predicted: 18 },
    { label: 'Next +2', actual: null, predicted: 21 },
  ];

  const width = 310;
  const height = 118;
  const padL = 24;
  const padR = 12;
  const padT = 18;
  const padB = 22;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(
    10,
    ...safe.flatMap((d) => [d.actual || 0, d.predicted || 0])
  );

  const toX = (i) => padL + (i / Math.max(1, safe.length - 1)) * innerW;
  const toY = (v) => padT + innerH - ((v || 0) / maxVal) * innerH;

  const actualPts = safe
    .map((d, i) => (d.actual !== null && d.actual !== undefined ? `${toX(i)},${toY(d.actual)}` : null))
    .filter(Boolean);
  const predictedPts = safe.map((d, i) => `${toX(i)},${toY(d.predicted)}`);

  return (
    <div style={{ position: 'relative' }}>
      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        <defs>
          <linearGradient id="forecastFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((r, i) => {
          const y = padT + innerH - r * innerH;
          return (
            <line
              key={i}
              x1={padL}
              y1={y}
              x2={width - padR}
              y2={y}
              stroke="rgba(148, 163, 184, 0.14)"
              strokeDasharray="3 3"
            />
          );
        })}

        {predictedPts.length > 1 && (
          <>
            <polygon
              points={`${padL},${padT + innerH} ${predictedPts.join(' ')} ${width - padR},${padT + innerH}`}
              fill="url(#forecastFill)"
            />
            <polyline
              fill="none"
              stroke="#a855f7"
              strokeWidth="2.2"
              strokeDasharray="4 3"
              points={predictedPts.join(' ')}
            />
          </>
        )}

        {actualPts.length > 1 && (
          <polyline
            fill="none"
            stroke="#00d2ff"
            strokeWidth="2.5"
            points={actualPts.join(' ')}
            style={{ filter: 'drop-shadow(0 0 6px rgba(0, 210, 255, 0.7))' }}
          />
        )}

        {safe.map((d, i) => (
          <text
            key={d.label + i}
            x={toX(i)}
            y={height - 5}
            textAnchor="middle"
            fill="#64748b"
            fontSize="8.5"
          >
            {d.label}
          </text>
        ))}

        {/* Projected volume badge */}
        <g transform={`translate(${width - 96}, 4)`}>
          <rect width="84" height="20" rx="6" fill="rgba(15, 23, 42, 0.92)" stroke="rgba(168, 85, 247, 0.45)" />
          <text x="42" y="13.5" textAnchor="middle" fill="#e9d5ff" fontSize="9.5" fontWeight="700">
            ~ {Number(projectedTotal || 0).toLocaleString()} est.
          </text>
        </g>
      </svg>
    </div>
  );
}

/**
 * Generates and downloads a live CSV report directly in the browser.
 */
function downloadCsvFile(filename, rows) {
  const csvContent = rows
    .map((row) =>
      row
        .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
        .join(',')
    )
    .join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function AnalyticsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'Admin';

  const [range, setRange] = useState('all');
  const [departmentId, setDepartmentId] = useState('all');
  const [report, setReport] = useState(null);
  const [pbiStatus, setPbiStatus] = useState(null);
  const [pushing, setPushing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [showInsightsModal, setShowInsightsModal] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ range });
    if (departmentId && departmentId !== 'all') {
      params.set('departmentId', departmentId);
    }

    apiRequest(`/api/analytics/reports?${params.toString()}`)
      .then((res) => {
        if (active) setReport(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    if (isAdmin) {
      apiRequest('/api/integrations/powerbi/status')
        .then((res) => {
          if (active) setPbiStatus(res);
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [range, departmentId, isAdmin]);

  const handleManualPush = async () => {
    setPushing(true);
    try {
      const res = await apiRequest('/api/integrations/powerbi/push', { method: 'POST' });
      setPbiStatus(res.status);
      if (res.result?.disabled) {
        showToast(res.result.message, 'info');
      } else if (res.result?.pushed) {
        showToast(`Power BI push complete (${res.result.ticketRowsPushed} ticket rows).`, 'success');
      } else {
        showToast(res.result?.error || 'Power BI push failed.', 'error');
      }
    } catch (err) {
      showToast(err.message || 'Power BI push failed.', 'error');
    } finally {
      setPushing(false);
    }
  };

  const kpis = report?.kpis || {
    totalTickets: 0,
    resolvedTickets: 0,
    resolvedCount: 0,
    pendingTickets: 0,
    resolutionRate: 0,
    slaMetCount: 0,
    breachedTickets: 0,
    avgResponseMinutes: 0,
    avgResolutionHours: 0,
    customerSatisfaction: 0,
    aiResolutionRate: 0,
    aiHandledTickets: 0,
    trends: { totalPct: 0, resolvedPct: 0, pendingPct: 0, slaPct: 0, responsePct: 0 },
  };

  const statusBreakdown = report?.statusBreakdown || {
    open: 0,
    openPct: 0,
    inProgress: 0,
    inProgressPct: 0,
    resolved: 0,
    resolvedPct: 0,
  };

  const priorityBreakdown = report?.priorityBreakdown || [];
  const topCategories = report?.topCategories || [];
  const agentPerformance = report?.agentPerformance || [];
  const departments = report?.departments || [];
  const aiInsightsSummary = report?.aiInsightsSummary || {
    volumeDeltaPct: 0,
    slaCompliancePct: 0,
    peakHoursLabel: '9 AM – 12 PM',
    peakSharePct: 0,
  };
  const predictiveForecast = report?.predictiveForecast || {
    series: [],
    projectedTotal: 0,
    slaBreachRisk: 'Low',
    breachRiskPct: 0,
  };

  const handleExportSlaCsv = () => {
    const rows = [
      ['Metric', 'Value'],
      ['Total Tickets', kpis.totalTickets],
      ['Resolved Tickets', kpis.resolvedTickets ?? kpis.resolvedCount],
      ['Pending Tickets', kpis.pendingTickets],
      ['SLA Compliance %', `${kpis.resolutionRate}%`],
      ['SLA Breached Tickets', kpis.breachedTickets],
      ['Avg Response Time (min)', kpis.avgResponseMinutes],
      ['Avg Resolution Time (hrs)', kpis.avgResolutionHours],
      [],
      ['Department', 'Total Tickets', 'Resolved Tickets', 'Avg Resolution (hrs)'],
      ...(report?.departmentPerformance || []).map((d) => [
        d.name,
        d.totalTickets,
        d.resolvedTickets,
        d.avgResolutionHours,
      ]),
    ];
    downloadCsvFile(`nexus-sla-report-${range}.csv`, rows);
    showToast('Downloaded SLA Compliance Report (CSV).', 'success');
    setShowExportMenu(false);
  };

  const handleExportTicketsCsv = () => {
    const rows = [
      ['Category', 'Count', 'Share %'],
      ...topCategories.map((c) => [c.category, c.count, `${c.percentage}%`]),
      [],
      ['Priority', 'Count', 'Share %'],
      ...priorityBreakdown.map((p) => [p.priority, p.count, `${p.percentage}%`]),
      [],
      ['Day', 'Created', 'Resolved'],
      ...(report?.performanceOverview || []).map((d) => [d.day, d.created, d.resolved]),
    ];
    downloadCsvFile(`nexus-ticket-analytics-${range}.csv`, rows);
    showToast('Downloaded Ticket Analytics Report (CSV).', 'success');
    setShowExportMenu(false);
  };

  const kpiCards = [
    {
      label: 'Total Tickets',
      value: loading ? '—' : Number(kpis.totalTickets || 0).toLocaleString(),
      delta: `${formatDelta(kpis.trends?.totalPct)} vs last period`,
      deltaColor: (kpis.trends?.totalPct || 0) >= 0 ? '#34d399' : '#f87171',
      color: '#3b82f6',
      icon: FileText,
      bars: [28, 42, 36, 54, 66, 78, 92],
    },
    {
      label: 'Resolved Tickets',
      value: loading ? '—' : Number(kpis.resolvedTickets ?? kpis.resolvedCount ?? 0).toLocaleString(),
      delta: `${formatDelta(kpis.trends?.resolvedPct)} vs last period`,
      deltaColor: (kpis.trends?.resolvedPct || 0) >= 0 ? '#34d399' : '#f87171',
      color: '#10b981',
      icon: CheckCircle2,
      bars: [30, 38, 52, 60, 74, 82, 95],
    },
    {
      label: 'Pending Tickets',
      value: loading ? '—' : Number(kpis.pendingTickets || 0).toLocaleString(),
      delta: `${formatDelta(kpis.trends?.pendingPct)} vs last period`,
      deltaColor: (kpis.trends?.pendingPct || 0) <= 0 ? '#34d399' : '#fbbf24',
      color: '#f59e0b',
      icon: Clock,
      bars: [65, 58, 52, 48, 42, 39, 34],
    },
    {
      label: 'SLA Compliance',
      value: loading ? '—' : `${kpis.resolutionRate}%`,
      delta: `${formatDelta(kpis.trends?.slaPct)} vs last period`,
      deltaColor: (kpis.trends?.slaPct || 0) >= 0 ? '#34d399' : '#f87171',
      color: '#06b6d4',
      icon: ShieldCheck,
      bars: [72, 76, 80, 82, 86, 90, 96],
    },
    {
      label: 'Avg. Response Time',
      value: loading ? '—' : `${kpis.avgResponseMinutes} min`,
      delta: `${formatDelta(kpis.trends?.responsePct)} vs last period`,
      deltaColor: (kpis.trends?.responsePct || 0) <= 0 ? '#34d399' : '#fbbf24',
      color: '#a855f7',
      icon: Timer,
      bars: [76, 68, 62, 58, 49, 44, 38],
    },
    {
      label: 'AI Resolution Rate',
      value: loading ? '—' : `${kpis.aiResolutionRate}%`,
      delta: `${kpis.aiHandledTickets} assisted tickets`,
      deltaColor: '#38bdf8',
      color: '#00d2ff',
      icon: Bot,
      bars: [32, 46, 54, 62, 71, 84, 91],
    },
  ];

  const todayLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const recurringPoints = (report?.performanceOverview || []).map((d) => d.created || 0);
  const recurringMax = Math.max(5, ...recurringPoints);
  const recurringPolyline = recurringPoints
    .map((v, idx) => {
      const x = 10 + (idx / Math.max(1, recurringPoints.length - 1)) * 165;
      const y = 78 - (v / recurringMax) * 58;
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header Bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 12,
              background: 'linear-gradient(135deg, rgba(14,165,233,0.28), rgba(37,99,235,0.42))',
              border: '1px solid rgba(0, 210, 255, 0.5)',
              boxShadow: '0 0 18px rgba(0, 210, 255, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <BarChart3 size={22} color="#00d2ff" />
          </div>
          <div>
            <h1 style={{ fontSize: '1.65rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
              Analytics &amp; <span style={{ color: 'var(--accent-cyan-text)' }}>Reports</span>
            </h1>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.84rem', marginTop: 2 }}>
              AI-Powered Insights for Smarter IT Operations
            </p>
          </div>
        </div>

        <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', position: 'relative' }}>
          {/* Date Range Select */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, position: 'relative' }}>
            <Calendar size={14} color="#38bdf8" style={{ position: 'absolute', left: 11, pointerEvents: 'none' }} />
            <select
              className="nexus-select"
              value={range}
              onChange={(e) => setRange(e.target.value)}
              style={{ width: 158, paddingLeft: 32, fontSize: '0.83rem' }}
              aria-label="Date range filter"
            >
              <option value="all">All Time</option>
              <option value="30d">Last 30 Days</option>
              <option value="7d">Last 7 Days</option>
              <option value="90d">Last 90 Days</option>
            </select>
          </div>

          {/* Department Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, position: 'relative' }}>
            <Building2 size={14} color="#38bdf8" style={{ position: 'absolute', left: 11, pointerEvents: 'none' }} />
            <select
              className="nexus-select"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              style={{ width: 175, paddingLeft: 32, fontSize: '0.83rem' }}
              aria-label="Department filter"
            >
              <option value="all">All Departments</option>
              {departments.map((d) => (
                <option key={d._id} value={d._id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {/* Print Button (Top Right) */}
          <button
            type="button"
            className="btn-outline"
            onClick={() => window.print()}
            title="Print Analytics Report"
            style={{ fontSize: '0.83rem', padding: '9px 13px' }}
          >
            <Printer size={15} color="#00d2ff" /> Print
          </button>

          {/* Export Report Dropdown */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="btn-neon"
              onClick={() => setShowExportMenu((v) => !v)}
              style={{ fontSize: '0.83rem', padding: '9px 15px' }}
            >
              <Download size={15} /> Export Report
            </button>

            {showExportMenu && (
              <div
                className="nexus-card nexus-popup"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 'calc(100% + 6px)',
                  width: 225,
                  padding: 8,
                  background: 'var(--surface-subtle)',
                  zIndex: 50,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 4,
                }}
              >
                <button
                  type="button"
                  className="btn-outline"
                  style={{ justifyContent: 'flex-start', border: 'none', fontSize: '0.8rem' }}
                  onClick={handleExportTicketsCsv}
                >
                  <Download size={13} color="#00d2ff" /> Ticket Analytics (.csv)
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ justifyContent: 'flex-start', border: 'none', fontSize: '0.8rem' }}
                  onClick={handleExportSlaCsv}
                >
                  <Download size={13} color="#10b981" /> SLA &amp; Dept Report (.csv)
                </button>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ justifyContent: 'flex-start', border: 'none', fontSize: '0.8rem' }}
                  onClick={() => {
                    setShowExportMenu(false);
                    window.print();
                  }}
                >
                  <Printer size={13} color="#a855f7" /> Print / Save as PDF
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Row 1: 6 KPI Metric Cards */}
      <div className="analytics-kpi-grid stagger-in">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="nexus-card"
              style={{
                '--i': idx,
                padding: '14px 14px 12px',
                borderColor: `${card.color}44`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 9,
                    background: `${card.color}22`,
                    border: `1px solid ${card.color}55`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Icon size={16} color={card.color} />
                </div>
                <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  {card.label}
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 6 }}>
                <div>
                  <div style={{ fontSize: '1.55rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.1 }}>
                    {card.value}
                  </div>
                  <div style={{ fontSize: '0.7rem', color: card.deltaColor, marginTop: 4, fontWeight: 600 }}>
                    {card.delta}
                  </div>
                </div>
                <MiniBarSparkline color={card.color} bars={card.bars} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Row 2: Ticket Analytics + Priority Distribution + AI Insights */}
      <div className="analytics-row-2">
        {/* Ticket Analytics (Trend Line + Ticket Status Donut) */}
        <div className="nexus-card" style={{ padding: 18 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <TrendingUp size={16} color="#00d2ff" /> Ticket Analytics
            </h2>
            <div style={{ display: 'flex', gap: 14, fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#00d2ff' }} />
                Incoming
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#8b5cf6' }} />
                Resolved
              </span>
            </div>
          </div>

          <div className="analytics-ticket-split">
            <div style={{ minWidth: 0 }}>
              <DualLineTrendChart
                data={report?.performanceOverview || []}
                height={200}
                replayKey={`${range}-${departmentId}`}
              />
            </div>

            <div
              style={{
                padding: '10px 12px',
                borderRadius: 12,
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border-soft)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
              }}
            >
              <div style={{ fontSize: '0.84rem', fontWeight: 700, alignSelf: 'flex-start', color: 'var(--text-secondary)' }}>
                Ticket Status
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
                <MultiSegmentDonut
                  centerValue={kpis.totalTickets}
                  centerLabel="Total"
                  size={110}
                  segments={[
                    { label: 'Open', value: statusBreakdown.open, color: '#00d2ff' },
                    { label: 'In Progress', value: statusBreakdown.inProgress, color: '#10b981' },
                    { label: 'Resolved', value: statusBreakdown.resolved, color: '#8b5cf6' },
                  ]}
                />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: '0.76rem', minWidth: 112 }}>
                  {[
                    { label: 'Open', pct: statusBreakdown.openPct, color: '#00d2ff' },
                    { label: 'In Progress', pct: statusBreakdown.inProgressPct, color: '#10b981' },
                    { label: 'Resolved', pct: statusBreakdown.resolvedPct, color: '#8b5cf6' },
                  ].map((s) => (
                    <div key={s.label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)' }}>
                        <span style={{ width: 7, height: 7, borderRadius: '50%', background: s.color }} />
                        {s.label}
                      </span>
                      <strong style={{ color: 'var(--text-primary)' }}>{s.pct}%</strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Priority Distribution */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Zap size={16} color="#fbbf24" /> Priority Distribution
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-around', gap: 12, flexWrap: 'wrap', flex: 1 }}>
            <MultiSegmentDonut
              centerValue={kpis.totalTickets}
              centerLabel="Tickets"
              size={124}
              segments={priorityBreakdown.map((p) => ({
                label: p.priority,
                value: p.count,
                color: PRIORITY_COLORS[p.priority] || '#38bdf8',
              }))}
            />

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 118, fontSize: '0.8rem' }}>
              {priorityBreakdown.map((p) => {
                const c = PRIORITY_COLORS[p.priority] || '#38bdf8';
                return (
                  <div key={p.priority} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, color: 'var(--text-secondary)' }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: c, boxShadow: `0 0 8px ${c}` }} />
                      {p.priority}
                    </span>
                    <strong style={{ color: 'var(--text-primary)' }}>{p.percentage}%</strong>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* AI Insights Card */}
        <div
          className="nexus-card nexus-gradient-border"
          style={{
            padding: 18,
            background: 'linear-gradient(155deg, rgba(18, 28, 68, 0.45), rgba(28, 17, 61, 0.42))',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <Sparkles size={16} color="#00d2ff" /> AI Insights
            </h2>
            <span
              className="badge"
              style={{
                background: 'rgba(56, 189, 248, 0.16)',
                color: 'var(--accent-cyan-text)',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                fontSize: '0.68rem',
              }}
            >
              Powered by AI
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start' }}>
              <TrendingUp size={15} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Ticket volume {aiInsightsSummary.volumeDeltaPct >= 0 ? 'increased' : 'decreased'} by{' '}
                <strong>{Math.abs(aiInsightsSummary.volumeDeltaPct)}%</strong> vs the prior period.
              </span>
            </div>

            <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start' }}>
              <CheckCircle2 size={15} color="#34d399" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                SLA compliance is{' '}
                <strong>{aiInsightsSummary.slaCompliancePct >= 90 ? 'excellent' : 'tracking'}</strong> at{' '}
                <strong style={{ color: 'var(--accent-green-text)' }}>{aiInsightsSummary.slaCompliancePct}%</strong>.
              </span>
            </div>

            <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start' }}>
              <Zap size={15} color="#fbbf24" style={{ flexShrink: 0, marginTop: 2 }} />
              <span>
                Peak hours: <strong>{aiInsightsSummary.peakHoursLabel}</strong> ({aiInsightsSummary.peakSharePct}% of tickets).
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn-neon"
            onClick={() => setShowInsightsModal(true)}
            style={{ width: '100%', justifyContent: 'center', fontSize: '0.81rem', padding: '8px 12px' }}
          >
            View Detailed Insights <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* Row 3: SLA Performance + AI Intelligence + Agent Performance */}
      <div className="analytics-row-3">
        {/* SLA Performance */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <ShieldCheck size={16} color="#00d2ff" /> SLA Performance
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <CircularGauge value={kpis.resolutionRate} max={100} size={102} stroke={10} color="#00d2ff" />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>SLA Compliance</span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, flex: 1 }}>
              <div>
                <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>Breached</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--accent-red-text)', marginTop: 2 }}>
                  {kpis.breachedTickets}
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--accent-green-text)' }}>Out of SLA</div>
              </div>
              <div>
                <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>Response Time</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>
                  {kpis.avgResponseMinutes} min
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--accent-cyan-text)' }}>First reply</div>
              </div>
              <div>
                <div style={{ fontSize: '0.71rem', color: 'var(--text-muted)' }}>Resolution</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>
                  {kpis.avgResolutionHours} hrs
                </div>
                <div style={{ fontSize: '0.68rem', color: 'var(--accent-green-text)' }}>Mean solve</div>
              </div>
            </div>
          </div>
        </div>

        {/* AI Intelligence */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Brain size={16} color="#00d2ff" /> AI Intelligence
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <CyberBrainGraphic />

            <div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1.05 }}>
                {kpis.aiResolutionRate}%
              </div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 3 }}>
                AI Resolution Rate
              </div>
              <span
                className="badge"
                style={{
                  marginTop: 6,
                  background: 'rgba(16, 185, 129, 0.16)',
                  color: 'var(--accent-green-text)',
                  border: '1px solid rgba(52, 211, 153, 0.35)',
                  fontSize: '0.69rem',
                }}
              >
                ★ {kpis.customerSatisfaction}/5 CSAT
              </span>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--accent-cyan-text)' }}>
                {kpis.aiHandledTickets}
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: 6 }}>
                AI Handled Tickets
              </div>
              <MiniBarSparkline color="#3b82f6" bars={[38, 44, 62, 70, 58, 86, 94]} />
            </div>
          </div>
        </div>

        {/* Agent Performance */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Users size={16} color="#00d2ff" /> Agent Performance
          </h2>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>Top Performers</div>
              {agentPerformance.length === 0 ? (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No assigned technician metrics in range.</div>
              ) : (
                agentPerformance.slice(0, 3).map((ag) => (
                  <div key={ag.userId || ag.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        background: 'rgba(14, 165, 233, 0.22)',
                        border: '1px solid rgba(56, 189, 248, 0.45)',
                        color: 'var(--accent-cyan-text)',
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {ag.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', marginBottom: 3 }}>
                        <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {ag.name}
                        </span>
                        <strong style={{ color: 'var(--accent-cyan-text)' }}>{ag.resolutionRate}%</strong>
                      </div>
                      <div style={{ height: 5, borderRadius: 999, background: 'var(--surface-subtle)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.max(6, ag.resolutionRate)}%`,
                            height: '100%',
                            background: 'linear-gradient(90deg, #2563eb, #00d2ff)',
                            borderRadius: 999,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <CircularGauge value={report?.workloadBalancedPct ?? 100} max={100} size={86} stroke={9} color="#10b981" />
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                Workload Balanced
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: Root Cause Analysis + Reports Center + Predictive Analytics */}
      <div className="analytics-row-3">
        {/* Root Cause Analysis */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <Search size={16} color="#00d2ff" /> Root Cause Analysis
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 0.85fr', gap: 14, alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600 }}>Top Categories</div>
              {topCategories.map((cat) => {
                const color = CATEGORY_COLORS[cat.category] || '#00d2ff';
                return (
                  <div key={cat.category}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', marginBottom: 3 }}>
                      <span style={{ color: 'var(--text-secondary)' }}>{cat.category}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{cat.percentage}%</span>
                    </div>
                    <div style={{ height: 6, borderRadius: 999, background: 'var(--surface-subtle)', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.max(4, cat.percentage)}%`,
                          height: '100%',
                          borderRadius: 999,
                          background: color,
                          boxShadow: `0 0 8px ${color}88`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div
              style={{
                padding: 10,
                borderRadius: 10,
                background: 'var(--surface-subtle)',
                border: '1px solid rgba(139, 92, 246, 0.24)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', fontWeight: 600 }}>Recurring Trend</span>
                <span
                  style={{
                    fontSize: '0.67rem',
                    padding: '2px 6px',
                    borderRadius: 999,
                    background: 'rgba(139, 92, 246, 0.2)',
                    color: 'var(--accent-purple-text)',
                    fontWeight: 700,
                  }}
                >
                  {topCategories[0]?.percentage ?? 0}% top
                </span>
              </div>
              <svg viewBox="0 0 185 88" style={{ width: '100%', height: 'auto', display: 'block' }}>
                <defs>
                  <linearGradient id="recurringArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#a855f7" stopOpacity="0.35" />
                    <stop offset="100%" stopColor="#a855f7" stopOpacity="0.02" />
                  </linearGradient>
                </defs>
                {recurringPolyline && (
                  <>
                    <polygon points={`10,82 ${recurringPolyline} 175,82`} fill="url(#recurringArea)" />
                    <polyline fill="none" stroke="#a855f7" strokeWidth="2.2" points={recurringPolyline} />
                  </>
                )}
              </svg>
            </div>
          </div>
        </div>

        {/* Reports Center (+ Admin Power BI Quick Sync) */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
              <FileText size={16} color="#00d2ff" /> Reports Center
            </h2>
            {isAdmin && (
              <button
                type="button"
                className="btn-outline no-print"
                onClick={handleManualPush}
                disabled={pushing}
                style={{ padding: '4px 9px', fontSize: '0.71rem' }}
                title="Trigger Power BI Push Sync"
              >
                <RefreshCw size={12} /> {pushing ? 'Syncing...' : 'Power BI Sync'}
              </button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[
              {
                badge: 'PDF',
                badgeBg: 'rgba(239, 68, 68, 0.2)',
                badgeColor: '#f87171',
                title: 'Monthly IT Performance',
                date: todayLabel,
                onClick: () => window.print(),
              },
              {
                badge: 'XLS',
                badgeBg: 'rgba(16, 185, 129, 0.2)',
                badgeColor: '#34d399',
                title: 'SLA Compliance Report',
                date: todayLabel,
                onClick: handleExportSlaCsv,
              },
              {
                badge: 'CSV',
                badgeBg: 'rgba(139, 92, 246, 0.2)',
                badgeColor: '#c4b5fd',
                title: 'Ticket Analytics Report',
                date: todayLabel,
                onClick: handleExportTicketsCsv,
              },
            ].map((rep) => (
              <div
                key={rep.title}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '8px 10px',
                  borderRadius: 9,
                  background: 'var(--surface-subtle)',
                  border: '1px solid var(--border-soft)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                  <span
                    style={{
                      padding: '4px 7px',
                      borderRadius: 6,
                      background: rep.badgeBg,
                      color: rep.badgeColor,
                      fontSize: '0.68rem',
                      fontWeight: 800,
                      letterSpacing: '0.03em',
                    }}
                  >
                    {rep.badge}
                  </span>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {rep.title}
                    </div>
                    <div style={{ fontSize: '0.69rem', color: 'var(--text-muted)' }}>{rep.date}</div>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-outline no-print"
                  onClick={rep.onClick}
                  style={{ padding: '5px 10px', fontSize: '0.73rem' }}
                >
                  Download
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Predictive Analytics */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
          <h2 style={{ fontSize: '1rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
            <TrendingUp size={16} color="#00d2ff" /> Predictive Analytics
          </h2>

          <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 0.75fr', gap: 10, alignItems: 'stretch' }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                <span>Ticket Volume Forecast</span>
                <span style={{ color: 'var(--accent-purple-text)' }}>Actual vs Predicted</span>
              </div>
              <ForecastAreaChart
                series={predictiveForecast.series}
                projectedTotal={predictiveForecast.projectedTotal}
              />
            </div>

            <div
              style={{
                padding: '12px 10px',
                borderRadius: 10,
                background: 'linear-gradient(160deg, rgba(88, 28, 135, 0.25), rgba(15, 23, 42, 0.9))',
                border: '1px solid rgba(168, 85, 247, 0.35)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                gap: 6,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                <AlertTriangle size={13} color="#fbbf24" /> SLA Breach Risk
              </span>
              <span
                style={{
                  fontSize: '1.45rem',
                  fontWeight: 800,
                  color:
                    predictiveForecast.slaBreachRisk === 'Low'
                      ? '#34d399'
                      : predictiveForecast.slaBreachRisk === 'Medium'
                        ? '#fbbf24'
                        : '#f87171',
                }}
              >
                {predictiveForecast.slaBreachRisk}
              </span>
              <span style={{ fontSize: '0.73rem', color: 'var(--accent-green-text)', fontWeight: 600 }}>
                {predictiveForecast.breachRiskPct}% variance
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Detailed Insights Modal (Department Breakdown + CSAT + Power BI) */}
      {showInsightsModal && (
        <div
          className="nexus-backdrop-pop no-print"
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
              maxWidth: 740,
              maxHeight: '86vh',
              overflowY: 'auto',
              padding: 24,
              background: 'var(--surface-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ fontSize: '1.14rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="#00d2ff" /> Detailed Department &amp; SLA Insights
              </h3>
              <button
                type="button"
                onClick={() => setShowInsightsModal(false)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid-3">
              <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-subtle)', border: '1px solid rgba(56, 189, 248, 0.2)' }}>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Customer Satisfaction</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--accent-amber-text)', display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <Star size={18} color="#fbbf24" fill="#fbbf24" /> {kpis.customerSatisfaction}/5
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-subtle)', border: '1px solid rgba(56, 189, 248, 0.2)' }}>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Peak Ticket Hours</div>
                <div style={{ fontSize: '1.12rem', fontWeight: 700, color: 'var(--accent-cyan-text)', marginTop: 6 }}>
                  {aiInsightsSummary.peakHoursLabel}
                </div>
              </div>
              <div style={{ padding: 12, borderRadius: 10, background: 'var(--surface-subtle)', border: '1px solid rgba(56, 189, 248, 0.2)' }}>
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Within SLA / Resolved</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-green-text)', marginTop: 4 }}>
                  {kpis.slaMetCount} / {kpis.resolvedCount}
                </div>
              </div>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.2)', color: 'var(--text-muted)', textAlign: 'left' }}>
                    <th style={{ padding: '8px 6px' }}>Department</th>
                    <th style={{ padding: '8px 6px' }}>Total</th>
                    <th style={{ padding: '8px 6px' }}>Resolved</th>
                    <th style={{ padding: '8px 6px' }}>Avg Resolution</th>
                  </tr>
                </thead>
                <tbody>
                  {(report?.departmentPerformance || []).map((d) => (
                    <tr key={d.name} style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.1)' }}>
                      <td style={{ padding: '9px 6px', fontWeight: 600 }}>{d.name}</td>
                      <td style={{ padding: '9px 6px' }}>{d.totalTickets}</td>
                      <td style={{ padding: '9px 6px', color: 'var(--accent-green-text)' }}>{d.resolvedTickets}</td>
                      <td style={{ padding: '9px 6px', color: 'var(--text-secondary)' }}>{d.avgResolutionHours} hrs</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {isAdmin && (
              <div
                style={{
                  padding: 14,
                  borderRadius: 10,
                  background: 'var(--surface-subtle)',
                  border: '1px solid rgba(56, 189, 248, 0.2)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Database size={15} color="#00d2ff" /> Power BI Dataset Sync (
                    {pbiStatus?.configured ? 'Configured' : 'Disabled - Blank Credentials'})
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: 3 }}>
                    Last Push: {pbiStatus?.lastPushedAt ? new Date(pbiStatus.lastPushedAt).toLocaleString() : 'Never'}
                  </div>
                </div>
                <button type="button" className="btn-neon" onClick={handleManualPush} disabled={pushing}>
                  <RefreshCw size={14} /> {pushing ? 'Pushing...' : 'Push Now'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <style>{`
        .analytics-kpi-grid {
          display: grid;
          grid-template-columns: repeat(6, minmax(0, 1fr));
          gap: 12px;
        }
        .analytics-row-2 {
          display: grid;
          grid-template-columns: minmax(0, 1.9fr) minmax(0, 1.05fr) minmax(0, 1fr);
          gap: 14px;
        }
        .analytics-ticket-split {
          display: grid;
          grid-template-columns: minmax(0, 1.45fr) minmax(0, 0.95fr);
          gap: 14px;
          align-items: center;
        }
        .analytics-row-3 {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
        }
        @media (max-width: 1320px) {
          .analytics-kpi-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
          .analytics-row-2 {
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
          }
          .analytics-row-2 > :first-child {
            grid-column: 1 / -1;
          }
        }
        @media (max-width: 1020px) {
          .analytics-row-3 {
            grid-template-columns: 1fr;
          }
          .analytics-ticket-split {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 720px) {
          .analytics-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .analytics-row-2 {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
