/**
 * NEXUS AI — Futuristic ITSM Landing Page (/)
 * Replicates the reference SaaS layout with CSS/SVG graphics, live product
 * dashboard metrics from the backend API, and direct links to /login and /signup.
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Play,
  Cpu,
  Clock,
  BarChart3,
  ShieldCheck,
  Headphones,
  Settings,
  Zap,
  Rocket,
  CheckCircle2,
  ChevronsRight,
  Ticket,
  Star,
  LayoutDashboard,
  Workflow,
  Menu,
  X,
  Linkedin,
  Github,
  Twitter,
  Youtube,
  Quote,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { CircularGauge } from '../components/Common/Charts';
import GlassBackdrop from '../components/Common/GlassBackdrop';
import {
  HeroHorizonGlobe,
  CyberRobotWithTablet,
  CloudUploadGlowSvg,
  WireframeGlobeSvg,
  SkylineSilhouetteSvg,
  StylizedAvatar,
} from '../components/Landing/LandingGraphics';
import './LandingPage.css';

const FEATURES = [
  {
    icon: Headphones,
    title: 'AI-Powered Ticket Management',
    description: 'Auto-categorize and prioritize tickets with AI.',
    color: '#00d2ff',
  },
  {
    icon: BarChart3,
    title: 'Real-Time Analytics',
    description: 'Track performance and SLA compliance.',
    color: '#38bdf8',
  },
  {
    icon: Settings,
    title: 'Workflow Automation',
    description: 'Automate routine tasks and workflows.',
    color: '#60a5fa',
  },
  {
    icon: Zap,
    title: 'Smart Insights',
    description: 'Get data-driven insights for better decisions.',
    color: '#22d3ee',
  },
];

const TESTIMONIALS = [
  {
    quote: 'NEXUS AI has transformed our IT support. Incredible performance!',
    name: 'Sarah Johnson',
    title: 'IT Director, TechCorp',
    initials: 'SJ',
    gradient: 'linear-gradient(135deg, #0ea5e9, #1d4ed8)',
  },
  {
    quote: 'Smart, powerful and easy to use. Our helpdesk is 10x more efficient.',
    name: 'David Kumar',
    title: 'CTO, InnovateLabs',
    initials: 'DK',
    gradient: 'linear-gradient(135deg, #2563eb, #7c3aed)',
  },
  {
    quote: 'The best ITSM platform with AI capabilities.',
    name: 'Priya Sharma',
    title: 'Head of IT, GlobalTech',
    initials: 'PS',
    gradient: 'linear-gradient(135deg, #06b6d4, #2563eb)',
  },
];

function formatCompactCount(num) {
  if (typeof num !== 'number' || Number.isNaN(num)) return '0';
  if (num >= 10000) return `${(num / 1000).toFixed(1)}K`;
  return num.toLocaleString();
}

function buildTrendPolyline(series = [], width = 520, height = 96) {
  const safe = series.length > 1
    ? series
    : [
        { day: 'Mon', created: 12, resolved: 10 },
        { day: 'Tue', created: 18, resolved: 14 },
        { day: 'Wed', created: 26, resolved: 22 },
        { day: 'Thu', created: 21, resolved: 19 },
        { day: 'Fri', created: 32, resolved: 28 },
        { day: 'Sat', created: 16, resolved: 15 },
        { day: 'Sun', created: 22, resolved: 20 },
      ];

  const padX = 12;
  const padY = 12;
  const maxVal = Math.max(10, ...safe.flatMap((d) => [d.created || 0, d.resolved || 0]));

  const mapPoints = (key) =>
    safe.map((d, i) => {
      const x = padX + (i / (safe.length - 1)) * (width - padX * 2);
      const y = height - padY - ((d[key] || 0) / maxVal) * (height - padY * 2);
      return { x, y, label: d.day, value: d[key] || 0 };
    });

  const smooth = (pts) => {
    let d = `M ${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const cx = (pts[i].x + pts[i + 1].x) / 2;
      d += ` C ${cx} ${pts[i].y}, ${cx} ${pts[i + 1].y}, ${pts[i + 1].x} ${pts[i + 1].y}`;
    }
    return d;
  };

  const createdPts = mapPoints('created');
  const resolvedPts = mapPoints('resolved');
  const createdPath = smooth(createdPts);
  const resolvedPath = smooth(resolvedPts);
  const areaPath = `${createdPath} L ${createdPts[createdPts.length - 1].x} ${height} L ${createdPts[0].x} ${height} Z`;

  return { createdPts, resolvedPts, createdPath, resolvedPath, areaPath };
}

export default function LandingPage() {
  const { user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [systemOnline, setSystemOnline] = useState(true);
  const [infoModal, setInfoModal] = useState(null); // null | 'demo' | 'privacy' | 'terms' | 'help'

  const [metrics, setMetrics] = useState({
    totalTickets: 0,
    resolvedTickets: 0,
    slaCompliancePct: 0,
    avgResolutionHours: 0,
    avgResponseMinutes: 0,
    customerSatisfaction: 0,
    trends: { totalPct: 0, resolvedPct: 0, avgResolutionPct: 0 },
    trendSeries: [],
    loaded: false,
  });

  useEffect(() => {
    let active = true;

    apiRequest('/api/health')
      .then((res) => {
        if (active) setSystemOnline(res?.status === 'ok');
      })
      .catch(() => {
        if (active) setSystemOnline(false);
      });

    // Load live aggregate metrics from the existing backend data sources
    if (user) {
      Promise.all([
        apiRequest('/api/analytics/dashboard?range=all'),
        apiRequest('/api/analytics/reports?range=all'),
      ])
        .then(([dash, rep]) => {
          if (!active) return;
          setMetrics({
            totalTickets: dash?.kpis?.totalTickets ?? 0,
            resolvedTickets: dash?.kpis?.resolvedTickets ?? 0,
            slaCompliancePct: rep?.kpis?.resolutionRate ?? 0,
            avgResolutionHours: dash?.kpis?.avgResolutionHours ?? 0,
            avgResponseMinutes: rep?.kpis?.avgResponseMinutes ?? 0,
            customerSatisfaction: rep?.kpis?.customerSatisfaction ?? 0,
            trends: dash?.kpis?.trends || { totalPct: 0, resolvedPct: 0, avgResolutionPct: 0 },
            trendSeries: dash?.trendSeries || [],
            loaded: true,
          });
        })
        .catch(() => {});
    } else {
      apiRequest('/api/analytics/public-summary')
        .then((res) => {
          if (!active) return;
          setMetrics({
            totalTickets: res.totalTickets ?? 0,
            resolvedTickets: res.resolvedTickets ?? 0,
            slaCompliancePct: res.slaCompliancePct ?? 0,
            avgResolutionHours: res.avgResolutionHours ?? 0,
            avgResponseMinutes: res.avgResponseMinutes ?? 0,
            customerSatisfaction: res.customerSatisfaction ?? 0,
            trends: res.trends || { totalPct: 0, resolvedPct: 0, avgResolutionPct: 0 },
            trendSeries: res.trendSeries || [],
            loaded: true,
          });
        })
        .catch(() => {});
    }

    return () => {
      active = false;
    };
  }, [user]);

  const heroChart = buildTrendPolyline(metrics.trendSeries, 300, 78);
  const overviewChart = buildTrendPolyline(metrics.trendSeries, 640, 108);

  return (
    <div className="landing-page" id="home">
      <GlassBackdrop />
      {/* ================================================================== */}
      {/* TOP NAVIGATION                                                     */}
      {/* ================================================================== */}
      <header className="landing-nav">
        <div className="landing-container landing-nav-inner">
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'linear-gradient(135deg, #00d2ff 0%, #2563eb 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1.15rem',
                color: '#ffffff',
                boxShadow: '0 0 20px rgba(0, 210, 255, 0.5)',
              }}
            >
              N
            </div>
            <span style={{ fontWeight: 800, fontSize: '1.18rem', letterSpacing: '0.03em' }}>
              NEXUS <span style={{ color: '#00d2ff' }}>AI</span>
            </span>
          </Link>

          <nav className="landing-nav-links" aria-label="Primary navigation">
            <a href="#home" className="active">Home</a>
            <a href="#features">Features</a>
            <a href="#solutions">Solutions</a>
            <a href="#about">About</a>
            <a href="#contact">Contact</a>
          </nav>

          <div className="landing-nav-actions">
            <span className="landing-status-pill" title="Live backend API health">
              <span
                className="landing-status-dot"
                style={{
                  background: systemOnline ? '#22c55e' : '#f59e0b',
                  boxShadow: systemOnline ? '0 0 10px #22c55e' : '0 0 10px #f59e0b',
                }}
              />
              {systemOnline ? 'System Online' : 'Connecting...'}
            </span>

            <Link
              to={user ? '/dashboard' : '/login'}
              style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-secondary)' }}
            >
              {user ? 'Dashboard' : 'Sign In'}
            </Link>

            <Link to={user ? '/dashboard' : '/signup'} className="btn-neon" style={{ padding: '9px 18px' }}>
              Get Started <ArrowRight size={15} />
            </Link>

            <button
              type="button"
              className="btn-outline landing-mobile-toggle"
              style={{ padding: '7px 9px' }}
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div
            className="landing-container"
            style={{
              paddingBottom: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              borderTop: '1px solid var(--border-soft)',
              paddingTop: 12,
            }}
          >
            <a href="#home" onClick={() => setMobileMenuOpen(false)}>Home</a>
            <a href="#features" onClick={() => setMobileMenuOpen(false)}>Features</a>
            <a href="#solutions" onClick={() => setMobileMenuOpen(false)}>Solutions</a>
            <a href="#about" onClick={() => setMobileMenuOpen(false)}>About</a>
            <a href="#contact" onClick={() => setMobileMenuOpen(false)}>Contact</a>
            <Link to="/login" onClick={() => setMobileMenuOpen(false)} style={{ color: 'var(--accent-cyan-text)', fontWeight: 600 }}>
              Sign In
            </Link>
          </div>
        )}
      </header>

      {/* ================================================================== */}
      {/* HERO SECTION                                                       */}
      {/* ================================================================== */}
      <section className="landing-hero">
        <HeroHorizonGlobe />

        <div className="landing-container landing-hero-grid">
          {/* Left Hero Copy & CTAs */}
          <div>
            <span className="landing-badge">
              <Zap size={12} color="#00d2ff" fill="#00d2ff" />
              Next-Generation ITSM Platform
            </span>

            <h1 className="landing-hero-title">
              THE FUTURE OF
              <br />
              IT SUPPORT IS HERE.
              <span className="landing-hero-highlight">Powered by NEXUS AI.</span>
            </h1>

            <p style={{ color: 'var(--text-muted)', marginTop: 18, maxWidth: 500, lineHeight: 1.65, fontSize: '0.98rem' }}>
              Intelligent ticket management, AI-powered automation, real-time analytics and smarter IT operations in one unified platform.
            </p>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginTop: 26 }}>
              <Link to={user ? '/dashboard' : '/signup'} className="btn-neon" style={{ padding: '12px 24px', fontSize: '0.94rem' }}>
                Get Started <ArrowRight size={16} />
              </Link>
              <button
                type="button"
                className="btn-outline"
                style={{ padding: '11px 22px', fontSize: '0.92rem' }}
                onClick={() => setInfoModal('demo')}
              >
                <Play size={15} fill="#00d2ff" color="#00d2ff" /> Watch Demo
              </button>
              <Link
                to="/login"
                style={{
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  color: 'var(--accent-cyan-text)',
                  padding: '6px 4px',
                }}
              >
                Sign In &rarr;
              </Link>
            </div>

            {/* Social Proof Avatars */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 28 }}>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                {[
                  { initials: 'JD', bg: 'linear-gradient(135deg,#0284c7,#1e40af)' },
                  { initials: 'SW', bg: 'linear-gradient(135deg,#2563eb,#7c3aed)' },
                  { initials: 'MR', bg: 'linear-gradient(135deg,#0891b2,#0f766e)' },
                  { initials: 'AR', bg: 'linear-gradient(135deg,#0ea5e9,#2563eb)' },
                ].map((av, idx) => (
                  <div
                    key={av.initials}
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: '50%',
                      background: av.bg,
                      border: '2px solid #040814',
                      marginLeft: idx === 0 ? 0 : -10,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: '#fff',
                    }}
                  >
                    {av.initials}
                  </div>
                ))}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', lineHeight: 1.35 }}>
                <strong style={{ color: 'var(--text-secondary)' }}>Trusted by 10,000+ IT Teams</strong>
                <div>Worldwide • {metrics.avgResponseMinutes || '< 2'} min Avg Response</div>
              </div>
            </div>
          </div>

          {/* Right Hero Composition: Robotic Figure + Live Dashboard Preview */}
          <div className="landing-hero-visual">
            <div className="landing-robot-wrap">
              <CyberRobotWithTablet />
            </div>

            <div className="landing-preview-card" aria-label="Live Nexus AI dashboard preview">
              {/* Preview Top Bar */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: 10,
                  borderBottom: '1px solid var(--border-soft)',
                  marginBottom: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 6,
                      background: 'linear-gradient(135deg, #00d2ff, #2563eb)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                    }}
                  >
                    N
                  </span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700 }}>
                    NEXUS <span style={{ color: '#00d2ff' }}>AI</span>
                  </span>
                </div>
                <span style={{ fontSize: '0.72rem', color: 'var(--accent-green-text)', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#22c55e' }} />
                  Online
                </span>
              </div>

              {/* Preview Body: Mini Sidebar + Live Metrics */}
              <div style={{ display: 'grid', gridTemplateColumns: '92px minmax(0, 1fr)', gap: 12 }}>
                <div
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                    fontSize: '0.7rem',
                    color: 'var(--text-muted)',
                    borderRight: '1px solid var(--border-soft)',
                    paddingRight: 8,
                  }}
                >
                  {[
                    { label: 'Dashboard', icon: LayoutDashboard, active: true },
                    { label: 'Tickets', icon: Ticket },
                    { label: 'Analytics', icon: BarChart3 },
                    { label: 'Automation', icon: Workflow },
                    { label: 'Settings', icon: Settings },
                  ].map(({ label, icon: Icon, active }) => (
                    <div
                      key={label}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '6px 7px',
                        borderRadius: 7,
                        background: active ? 'linear-gradient(90deg, rgba(14,165,233,0.45), rgba(37,99,235,0.35))' : 'transparent',
                        color: active ? '#ffffff' : '#94a3b8',
                        fontWeight: active ? 600 : 400,
                      }}
                    >
                      <Icon size={12} />
                      <span>{label}</span>
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {/* 3 Live Metric Tiles */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                    <div
                      style={{
                        padding: '8px 9px',
                        borderRadius: 9,
                        background: 'var(--surface-subtle)',
                        border: '1px solid rgba(56, 189, 248, 0.2)',
                      }}
                    >
                      <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Total Tickets</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: 2 }}>
                        {metrics.loaded ? metrics.totalTickets.toLocaleString() : '—'}
                      </div>
                      <div style={{ fontSize: '0.64rem', color: 'var(--accent-green-text)', fontWeight: 600 }}>
                        {metrics.trends.totalPct >= 0 ? `+${metrics.trends.totalPct}%` : `${metrics.trends.totalPct}%`}
                      </div>
                    </div>

                    <div
                      style={{
                        padding: '8px 9px',
                        borderRadius: 9,
                        background: 'var(--surface-subtle)',
                        border: '1px solid rgba(56, 189, 248, 0.2)',
                      }}
                    >
                      <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>Resolved</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: 2 }}>
                        {metrics.loaded ? metrics.resolvedTickets.toLocaleString() : '—'}
                      </div>
                      <div style={{ fontSize: '0.64rem', color: 'var(--accent-green-text)', fontWeight: 600 }}>
                        {metrics.trends.resolvedPct >= 0 ? `+${metrics.trends.resolvedPct}%` : `${metrics.trends.resolvedPct}%`}
                      </div>
                    </div>

                    <div
                      style={{
                        padding: '8px 9px',
                        borderRadius: 9,
                        background: 'var(--surface-subtle)',
                        border: '1px solid rgba(56, 189, 248, 0.2)',
                      }}
                    >
                      <div style={{ fontSize: '0.65rem', color: 'var(--text-muted)' }}>SLA Compliance</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: 2 }}>
                        {metrics.loaded ? `${metrics.slaCompliancePct}%` : '—'}
                      </div>
                      <div style={{ fontSize: '0.64rem', color: 'var(--accent-cyan-text)', fontWeight: 600 }}>
                        Live SLA
                      </div>
                    </div>
                  </div>

                  {/* Mini Live Ticket Trends Chart */}
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      background: 'var(--surface-subtle)',
                      border: '1px solid var(--border-soft)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--text-secondary)', marginBottom: 4 }}>
                      <span style={{ fontWeight: 600 }}>Ticket Trends</span>
                      <span style={{ color: 'var(--text-muted)' }}>Weekly Live</span>
                    </div>
                    <svg viewBox="0 0 300 78" style={{ width: '100%', height: 'auto', display: 'block' }}>
                      <defs>
                        <linearGradient id="heroChartFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.32" />
                          <stop offset="100%" stopColor="#00d2ff" stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path d={heroChart.areaPath} fill="url(#heroChartFill)" />
                      <path d={heroChart.resolvedPath} fill="none" stroke="#8b5cf6" strokeWidth="1.8" />
                      <path d={heroChart.createdPath} fill="none" stroke="#00d2ff" strokeWidth="2.2" />
                      {heroChart.createdPts.map((pt) => (
                        <circle key={pt.label} cx={pt.x} cy={pt.y} r="2.5" fill="#00f2fe" />
                      ))}
                    </svg>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* KEY STATS BAR                                                      */}
      {/* ================================================================== */}
      <div className="landing-container">
        <div className="landing-stats-bar">
          {[
            { icon: Cpu, value: 'AI', label: 'Smart Assistance', color: '#00d2ff' },
            { icon: Clock, value: '24/7', label: 'IT Operations', color: '#38bdf8' },
            { icon: BarChart3, value: '360°', label: 'IT Visibility', color: '#60a5fa' },
            { icon: ShieldCheck, value: '99.9%', label: 'Uptime', color: '#34d399' },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="landing-stat-item">
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    background: `${stat.color}18`,
                    border: `1px solid ${stat.color}4d`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: stat.color,
                    flexShrink: 0,
                  }}
                >
                  <Icon size={21} />
                </div>
                <div>
                  <div style={{ fontSize: '1.22rem', fontWeight: 800, color: 'var(--text-primary)' }}>{stat.value}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>{stat.label}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ================================================================== */}
      {/* FEATURES SECTION                                                   */}
      {/* ================================================================== */}
      <section className="landing-section" id="features">
        <div className="landing-container landing-features-layout">
          <div>
            <span className="landing-badge">✦ Powerful Features</span>
            <h2 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.3rem)', fontWeight: 800, marginTop: 14, lineHeight: 1.15 }}>
              Everything you need for modern ITSM
            </h2>
            <p style={{ color: 'var(--text-muted)', marginTop: 12, lineHeight: 1.6, fontSize: '0.94rem' }}>
              Streamline IT operations with intelligent tools designed for efficiency, productivity and growth.
            </p>
            <Link to={user ? '/dashboard' : '/signup'} className="btn-neon" style={{ marginTop: 22 }}>
              Explore Features <ArrowRight size={15} />
            </Link>
          </div>

          <div className="landing-features-cards">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="landing-feature-card">
                  <div
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 11,
                      background: `${feat.color}1a`,
                      border: `1px solid ${feat.color}4d`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: feat.color,
                      marginBottom: 14,
                    }}
                  >
                    <Icon size={20} />
                  </div>
                  <h3 style={{ fontSize: '0.98rem', fontWeight: 700, lineHeight: 1.35, color: 'var(--text-primary)' }}>
                    {feat.title}
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 8, lineHeight: 1.5 }}>
                    {feat.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* HOW IT WORKS SECTION                                               */}
      {/* ================================================================== */}
      <section className="landing-section" id="solutions" style={{ paddingTop: 26 }}>
        <div className="landing-container" style={{ position: 'relative' }}>
          <div style={{ textAlign: 'center' }}>
            <span className="landing-badge">How It Works</span>
            <h2 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.25rem)', fontWeight: 800, marginTop: 14 }}>
              Get Started in 3 Simple Steps
            </h2>
          </div>

          {/* Decorative Left Cloud & Right Wireframe Globe */}
          <div
            className="landing-how-deco"
            style={{ position: 'absolute', left: 10, top: 75, opacity: 0.9, pointerEvents: 'none' }}
          >
            <CloudUploadGlowSvg />
          </div>
          <div
            className="landing-how-deco"
            style={{ position: 'absolute', right: 0, top: 55, opacity: 0.9, pointerEvents: 'none' }}
          >
            <WireframeGlobeSvg />
          </div>

          <div className="landing-steps-row">
            <Link to="/signup" className="landing-step-card" style={{ display: 'block' }}>
              <span className="landing-step-num">1</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '1.05rem', marginTop: 6 }}>
                <Rocket size={17} color="#00d2ff" /> Sign Up
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 8 }}>
                Create your account in seconds.
              </p>
            </Link>

            <ChevronsRight size={24} color="#38bdf8" className="landing-step-chevron" />

            <div className="landing-step-card">
              <span className="landing-step-num">2</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '1.05rem', marginTop: 6 }}>
                <Settings size={17} color="#38bdf8" /> Configure
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 8 }}>
                Set up your IT workflows and preferences.
              </p>
            </div>

            <ChevronsRight size={24} color="#38bdf8" className="landing-step-chevron" />

            <Link to="/login" className="landing-step-card" style={{ display: 'block' }}>
              <span className="landing-step-num">3</span>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: '1.05rem', marginTop: 6 }}>
                <CheckCircle2 size={17} color="#34d399" /> Start Using
              </div>
              <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 8 }}>
                Experience the power of NEXUS AI.
              </p>
            </Link>
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* ANALYTICS SECTION                                                  */}
      {/* ================================================================== */}
      <section className="landing-section" id="analytics-section">
        <div className="landing-container landing-analytics-layout">
          <div>
            <span className="landing-badge">✦ Insights &amp; Analytics</span>
            <h2 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.25rem)', fontWeight: 800, marginTop: 14, lineHeight: 1.15 }}>
              Gain Deep Insights into Your IT Operations
            </h2>
            <p style={{ color: 'var(--text-muted)', marginTop: 12, lineHeight: 1.6, fontSize: '0.94rem' }}>
              Monitor performance, track SLAs and make data-driven decisions.
            </p>
            <Link to={user ? '/analytics' : '/login'} className="btn-neon" style={{ marginTop: 22 }}>
              View Analytics <ArrowRight size={15} />
            </Link>
          </div>

          <div className="landing-overview-panel">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700 }}>IT Performance Overview</h3>
              <span
                style={{
                  fontSize: '0.74rem',
                  color: 'var(--text-secondary)',
                  padding: '4px 10px',
                  borderRadius: 8,
                  background: 'var(--surface-subtle)',
                  border: '1px solid rgba(56, 189, 248, 0.22)',
                }}
              >
                Last 30 Days
              </span>
            </div>

            <div className="landing-overview-kpis">
              <div className="landing-overview-kpi">
                <CircularGauge value={metrics.slaCompliancePct} max={100} color="#22c55e" size={44} />
                <div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>SLA Compliance</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                    {metrics.loaded ? `${metrics.slaCompliancePct}%` : '—'}
                  </div>
                </div>
              </div>

              <div className="landing-overview-kpi">
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: '50%',
                    background: 'rgba(14, 165, 233, 0.14)',
                    border: '1px solid rgba(56, 189, 248, 0.4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent-cyan-text)',
                    flexShrink: 0,
                  }}
                >
                  <Clock size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Avg Resolution</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                    {metrics.loaded ? `${metrics.avgResolutionHours}h` : '—'}
                  </div>
                </div>
              </div>

              <div className="landing-overview-kpi">
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: 'rgba(139, 92, 246, 0.18)',
                    border: '1px solid rgba(167, 139, 250, 0.45)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: 'var(--accent-purple-text)',
                    flexShrink: 0,
                  }}
                >
                  <Ticket size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Total Tickets</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                    {metrics.loaded ? formatCompactCount(metrics.totalTickets) : '—'}
                  </div>
                </div>
              </div>

              <div className="landing-overview-kpi">
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 10,
                    background: 'rgba(245, 158, 11, 0.15)',
                    border: '1px solid rgba(251, 191, 36, 0.4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Star size={18} color="#fbbf24" fill="#fbbf24" />
                </div>
                <div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>Customer Satisfaction</div>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800 }}>
                    {metrics.loaded ? `${metrics.customerSatisfaction}/5` : '—'}
                  </div>
                </div>
              </div>
            </div>

            {/* Live Trend Graph */}
            <div
              style={{
                marginTop: 14,
                padding: '10px 12px 6px',
                borderRadius: 12,
                background: 'var(--surface-subtle)',
                border: '1px solid var(--border-soft)',
              }}
            >
              <svg viewBox="0 0 640 108" style={{ width: '100%', height: 'auto', display: 'block' }}>
                <defs>
                  <linearGradient id="overviewArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#00d2ff" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={overviewChart.areaPath} fill="url(#overviewArea)" />
                <path d={overviewChart.resolvedPath} fill="none" stroke="#8b5cf6" strokeWidth="2.1" />
                <path d={overviewChart.createdPath} fill="none" stroke="#00d2ff" strokeWidth="2.6" />
                {overviewChart.createdPts.map((pt) => (
                  <g key={pt.label}>
                    <circle cx={pt.x} cy={pt.y} r="3.2" fill="#00f2fe" />
                    <text x={pt.x} y="103" textAnchor="middle" fill="#64748b" fontSize="9.5">
                      {pt.label}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* TESTIMONIALS SECTION                                               */}
      {/* ================================================================== */}
      <section className="landing-section" id="about" style={{ paddingTop: 28 }}>
        <div className="landing-container landing-testimonials-layout">
          <div>
            <span className="landing-badge">What Our Clients Say</span>
            <h2 style={{ fontSize: 'clamp(1.6rem, 2.8vw, 2.15rem)', fontWeight: 800, marginTop: 14, lineHeight: 1.18 }}>
              Trusted by Leading Organizations
            </h2>
            <p style={{ color: 'var(--text-muted)', marginTop: 10, fontSize: '0.9rem' }}>
              Join thousands of teams who rely on NEXUS AI.
            </p>
          </div>

          <div className="landing-testimonials-cards">
            {TESTIMONIALS.map((item) => (
              <div key={item.name} className="landing-quote-card">
                <div>
                  <Quote size={20} color="#00d2ff" style={{ opacity: 0.75, marginBottom: 10 }} />
                  <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                    &ldquo;{item.quote}&rdquo;
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                  <StylizedAvatar initials={item.initials} bgGradient={item.gradient} />
                  <div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 700, color: 'var(--text-primary)' }}>{item.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{item.title}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ================================================================== */}
      {/* BOTTOM CTA BANNER & FOOTER                                         */}
      {/* ================================================================== */}
      <section className="landing-cta-banner" id="contact">
        <SkylineSilhouetteSvg />
        <div className="landing-container landing-cta-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div
              style={{
                width: 42,
                height: 42,
                borderRadius: 11,
                background: 'linear-gradient(135deg, #00d2ff 0%, #2563eb 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1.3rem',
                boxShadow: '0 0 24px rgba(0, 210, 255, 0.5)',
              }}
            >
              N
            </div>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.15rem' }}>
                NEXUS <span style={{ color: '#00d2ff' }}>AI</span>
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>Smarter IT. Happier Teams.</div>
            </div>
          </div>

          <div style={{ maxWidth: 460 }}>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 700 }}>
              Ready to revolutionize your IT support?
            </h2>
            <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              Join NEXUS AI today and experience the next generation of ITSM.
            </p>
          </div>

          <Link to={user ? '/dashboard' : '/signup'} className="btn-neon" style={{ padding: '12px 24px', fontSize: '0.94rem' }}>
            Get Started Free <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <footer
        style={{
          background: '#030712',
          padding: '18px 0',
          fontSize: '0.8rem',
          color: 'var(--text-muted)',
        }}
      >
        <div
          className="landing-container"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div>© 2026 NEXUS AI. All rights reserved.</div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
            <button
              type="button"
              onClick={() => setInfoModal('privacy')}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem' }}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('terms')}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem' }}
            >
              Terms of Service
            </button>
            <button
              type="button"
              onClick={() => setInfoModal('help')}
              style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', fontSize: '0.8rem' }}
            >
              Help
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <a href="#contact" aria-label="LinkedIn" style={{ color: 'var(--text-muted)' }}><Linkedin size={16} /></a>
            <a href="#contact" aria-label="GitHub" style={{ color: 'var(--text-muted)' }}><Github size={16} /></a>
            <a href="#contact" aria-label="Twitter" style={{ color: 'var(--text-muted)' }}><Twitter size={16} /></a>
            <a href="#contact" aria-label="YouTube" style={{ color: 'var(--text-muted)' }}><Youtube size={16} /></a>
          </div>
        </div>
      </footer>

      {/* Modal for Watch Demo & Footer Info Links */}
      {infoModal && (
        <div
          className="nexus-backdrop-pop"
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(2, 6, 23, 0.8)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 18,
            zIndex: 90,
          }}
        >
          <div className="nexus-card nexus-popup" style={{ width: '100%', maxWidth: 480, padding: 24, background: 'var(--surface-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700 }}>
                {infoModal === 'demo'
                  ? 'NEXUS AI Platform Demo'
                  : infoModal === 'privacy'
                    ? 'Privacy Policy'
                    : infoModal === 'terms'
                      ? 'Terms of Service'
                      : 'Help & Support'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                style={{ background: 'transparent', border: 'none', color: 'var(--text-muted)', cursor: 'pointer' }}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
              {infoModal === 'demo'
                ? 'NEXUS AI provides role-tailored ITSM workflows for Employees, Technicians, and Admins—complete with live MongoDB analytics, real TCP/DNS diagnostics, and Power BI dataset synchronization. Sign in or create an Employee account to explore the live platform.'
                : infoModal === 'privacy'
                  ? 'NEXUS AI stores ticket, attachment, and audit records securely with bcrypt-hashed passwords, JWT Bearer authentication, and strict server-side role access control.'
                  : infoModal === 'terms'
                    ? 'Use of the NEXUS AI ITSM platform is governed by organizational IT support policies and role-based access rules.'
                    : 'Need assistance? Sign in to submit a support ticket or browse our Knowledge Base articles across Hardware, Software, Network, and Security.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
              <button type="button" className="btn-outline" onClick={() => setInfoModal(null)}>
                Close
              </button>
              {infoModal === 'demo' && (
                <Link to="/login" className="btn-neon" onClick={() => setInfoModal(null)}>
                  Sign In Now <ArrowRight size={15} />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
