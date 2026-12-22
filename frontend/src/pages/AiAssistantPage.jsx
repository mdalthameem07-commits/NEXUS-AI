/**
 * Dedicated NEXUS AI Assistant Page (accessible to Admin, Technician, and Employee).
 * Matches the AI Assistant reference design:
 *  - Hero banner with personalized greeting, feature badges & glowing 3D-style cyber robot graphic
 *  - Purple/cyan glowing prompt bar wired to Gemini AI + automatic fallback + MongoDB persistence
 *  - Role-scoped Quick Actions (4 glowing gradient action cards)
 *  - Bottom overview strip: Live Recent Activity, AI Capabilities + Brain graphic, NEXUS AI tagline
 */
import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Zap,
  BarChart2,
  ShieldCheck,
  Send,
  Paperclip,
  Wand2,
  Ticket,
  Users,
  BookOpen,
  ArrowRight,
  Activity,
  CheckCircle2,
  Crown,
  Trash2,
  Cpu,
  Headphones,
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../components/Common/Toast';

function formatRelativeTime(dateStr) {
  if (!dateStr) return 'just now';
  const diffMin = Math.max(0, Math.round((Date.now() - new Date(dateStr).getTime()) / 60000));
  if (diffMin < 1) return 'just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.round(diffHr / 24)}d ago`;
}

/**
 * Custom cyber robot assistant illustration with floating holographic icons & speech bubble
 * matching the AI Assistant hero reference design.
 */
function HeroAiRobotIllustration({ greetingText = 'How can I help you today?' }) {
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        maxWidth: 370,
        height: 235,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'flex-end',
        marginLeft: 'auto',
      }}
    >
      {/* Ambient radial glow */}
      <div
        style={{
          position: 'absolute',
          right: 16,
          top: 10,
          width: 230,
          height: 215,
          borderRadius: '50%',
          background:
            'radial-gradient(circle, rgba(56,189,248,0.28) 0%, rgba(139,92,246,0.2) 48%, rgba(5,11,26,0) 74%)',
          pointerEvents: 'none',
        }}
      />

      {/* Floating speech bubble */}
      <div
        style={{
          position: 'absolute',
          left: 8,
          top: 10,
          maxWidth: 168,
          padding: '10px 13px',
          borderRadius: 13,
          background: 'rgba(13, 25, 58, 0.92)',
          border: '1px solid rgba(56, 189, 248, 0.45)',
          boxShadow: '0 8px 24px rgba(0, 210, 255, 0.16)',
          fontSize: '0.78rem',
          fontWeight: 600,
          color: 'var(--text-secondary)',
          display: 'flex',
          alignItems: 'flex-start',
          gap: 7,
          zIndex: 3,
        }}
      >
        <Sparkles size={14} color="#38bdf8" style={{ flexShrink: 0, marginTop: 2 }} />
        <span>{greetingText}</span>
      </div>

      {/* Floating holographic tiles */}
      <div
        style={{
          position: 'absolute',
          left: 22,
          top: 96,
          width: 44,
          height: 44,
          borderRadius: 11,
          background: 'rgba(15, 30, 68, 0.85)',
          border: '1px solid rgba(56, 189, 248, 0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 0 18px rgba(56, 189, 248, 0.25)',
        }}
      >
        <BarChart2 size={20} color="#38bdf8" />
      </div>

      <div
        style={{
          position: 'absolute',
          left: 88,
          bottom: 20,
          width: 44,
          height: 44,
          borderRadius: 11,
          background: 'rgba(20, 28, 66, 0.85)',
          border: '1px solid rgba(139, 92, 246, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: '0 0 18px rgba(139, 92, 246, 0.25)',
        }}
      >
        <Ticket size={20} color="#a78bfa" />
      </div>

      <div
        style={{
          position: 'absolute',
          right: 4,
          top: 90,
          width: 42,
          height: 42,
          borderRadius: 11,
          background: 'rgba(15, 30, 68, 0.85)',
          border: '1px solid rgba(0, 210, 255, 0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 3,
        }}
      >
        <Headphones size={19} color="#00d2ff" />
      </div>

      {/* 3D-Styled Glowing Cyber Robot SVG */}
      <svg viewBox="0 0 210 210" style={{ width: 205, height: 205, zIndex: 2, marginRight: 24 }} aria-hidden="true">
        <defs>
          <linearGradient id="botBodyGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f8fafc" />
            <stop offset="55%" stopColor="#cbd5e1" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
          <linearGradient id="botChestGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#00d2ff" />
          </linearGradient>
        </defs>

        {/* Bottom glowing platform ring */}
        <ellipse cx="110" cy="192" rx="74" ry="12" fill="rgba(0, 210, 255, 0.16)" stroke="#00d2ff" strokeWidth="1.5" />

        {/* Left extended hand */}
        <path d="M72 132 Q42 126 30 112" stroke="#cbd5e1" strokeWidth="12" strokeLinecap="round" fill="none" />
        <circle cx="28" cy="110" r="8" fill="#e2e8f0" stroke="#38bdf8" strokeWidth="1.5" />

        {/* Right arm */}
        <path d="M148 134 Q166 150 158 170" stroke="#cbd5e1" strokeWidth="12" strokeLinecap="round" fill="none" />

        {/* Torso */}
        <rect x="74" y="114" width="72" height="68" rx="22" fill="url(#botBodyGrad)" stroke="#38bdf8" strokeWidth="1.5" />
        <rect x="92" y="128" width="36" height="36" rx="10" fill="rgba(15, 23, 42, 0.9)" stroke="#38bdf8" strokeWidth="1.5" />
        <text x="110" y="153" textAnchor="middle" fill="url(#botChestGrad)" fontSize="22" fontWeight="900" fontFamily="Segoe UI">
          N
        </text>

        {/* Headset band & ear cups */}
        <path d="M62 66 C62 28, 158 28, 158 66" fill="none" stroke="#2563eb" strokeWidth="6" />
        <rect x="52" y="56" width="14" height="32" rx="7" fill="#1e40af" stroke="#00d2ff" strokeWidth="1.5" />
        <rect x="154" y="56" width="14" height="32" rx="7" fill="#1e40af" stroke="#00d2ff" strokeWidth="1.5" />

        {/* Helmet head */}
        <rect x="64" y="38" width="92" height="68" rx="28" fill="url(#botBodyGrad)" stroke="#7dd3fc" strokeWidth="1.6" />
        {/* Visor */}
        <rect x="74" y="50" width="72" height="44" rx="18" fill="#060e24" stroke="#38bdf8" strokeWidth="1.4" />
        {/* Happy glowing eyes */}
        <path d="M88 70 Q95 62 102 70" fill="none" stroke="#00f2fe" strokeWidth="4" strokeLinecap="round" />
        <path d="M118 70 Q125 62 132 70" fill="none" stroke="#00f2fe" strokeWidth="4" strokeLinecap="round" />
        {/* Smile */}
        <path d="M104 82 Q110 87 116 82" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </div>
  );
}

/**
 * Glowing purple-cyan brain illustration for the AI Capabilities card.
 */
function BrainCapabilitiesGraphic() {
  return (
    <svg viewBox="0 0 110 100" style={{ width: 92, height: 84, flexShrink: 0 }} aria-hidden="true">
      <defs>
        <radialGradient id="capBrainGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#00d2ff" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="55" cy="50" r="46" fill="url(#capBrainGlow)" />
      <path
        d="M53 20 C36 20, 25 32, 25 47 C25 56, 30 64, 36 69 C36 79, 44 84, 53 84 Z"
        fill="rgba(37, 99, 235, 0.2)"
        stroke="#38bdf8"
        strokeWidth="2"
      />
      <path
        d="M57 20 C74 20, 85 32, 85 47 C85 56, 80 64, 74 69 C74 79, 66 84, 57 84 Z"
        fill="rgba(139, 92, 246, 0.22)"
        stroke="#a855f7"
        strokeWidth="2"
      />
      {[
        [39, 38], [46, 50], [38, 60], [71, 38], [64, 50], [72, 60],
      ].map(([cx, cy], i) => (
        <circle key={i} cx={cx} cy={cy} r="2.8" fill={i < 3 ? '#00d2ff' : '#c084fc'} />
      ))}
    </svg>
  );
}

export default function AiAssistantPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const inputRef = useRef(null);
  const feedRef = useRef(null);

  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState([]);
  const [recentTickets, setRecentTickets] = useState([]);
  const [relatedArticles, setRelatedArticles] = useState([]);
  const [suggestedRoute, setSuggestedRoute] = useState(null);
  const [engineMeta, setEngineMeta] = useState({ provider: null, fallbackUsed: false, fallbackReason: '' });
  const [sending, setSending] = useState(false);

  const isAdmin = user?.role === 'Admin';
  const isTechnician = user?.role === 'Technician';
  const isEmployee = user?.role === 'Employee';
  const firstName = (user?.name || 'User').split(' ')[0];

  useEffect(() => {
    apiRequest('/api/ai/history?channel=assistant')
      .then((res) => {
        const msgs = res?.messages || [];
        setMessages(msgs);
        const lastAi = [...msgs].reverse().find((m) => m.role === 'assistant');
        if (lastAi) {
          setEngineMeta({
            provider: lastAi.provider || null,
            fallbackUsed: Boolean(lastAi.fallbackUsed),
            fallbackReason: lastAi.fallbackReason || '',
          });
          setSuggestedRoute(lastAi.suggestedRoute || null);
        }
      })
      .catch(() => {});

    apiRequest('/api/tickets?limit=3')
      .then((res) => setRecentTickets(res?.tickets || []))
      .catch(() => {});
  }, []);

  const sendPrompt = async (customText) => {
    const query = (customText ?? prompt).trim();
    if (!query || sending) return;

    setSending(true);
    if (customText === undefined) {
      setPrompt('');
    }
    setSuggestedRoute(null);

    try {
      const res = await apiRequest('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: query,
          channel: 'assistant',
          context: { source: 'assistant', role: user?.role },
        }),
      });
      if (Array.isArray(res.messages)) {
        setMessages(res.messages);
      }
      setSuggestedRoute(res.suggestedRoute || null);
      setRelatedArticles(res.relatedArticles || []);
      setEngineMeta({
        provider: res.provider || 'nexus-live-ai',
        fallbackUsed: Boolean(res.fallbackUsed),
        fallbackReason: res.fallbackReason || '',
      });
      setTimeout(() => {
        if (feedRef.current) {
          feedRef.current.scrollTop = feedRef.current.scrollHeight;
        }
      }, 40);
    } catch (err) {
      showToast(err.message || 'AI Assistant could not respond.', 'error');
    } finally {
      setSending(false);
    }
  };

  const clearHistory = async () => {
    try {
      await apiRequest('/api/ai/history?channel=assistant', { method: 'DELETE' });
      setMessages([]);
      setRelatedArticles([]);
      setSuggestedRoute(null);
      setEngineMeta({ provider: null, fallbackUsed: false, fallbackReason: '' });
      showToast('AI Assistant history cleared.', 'info');
    } catch (err) {
      showToast(err.message || 'Failed to clear conversation.', 'error');
    }
  };

  const quickActions = [
    {
      title: 'Check Tickets',
      desc: isEmployee ? 'Track your submitted requests' : 'View and manage support tickets',
      icon: Ticket,
      color: '#a855f7',
      bg: 'linear-gradient(145deg, rgba(88, 28, 135, 0.36), rgba(11, 20, 48, 0.92))',
      onClick: () => navigate(isEmployee ? '/my-tickets' : '/tickets'),
    },
    isEmployee
      ? {
          title: 'Create Ticket',
          desc: 'Submit a new IT support request',
          icon: Ticket,
          color: 'var(--accent-cyan-text)',
          bg: 'linear-gradient(145deg, rgba(14, 116, 144, 0.32), rgba(11, 20, 48, 0.92))',
          onClick: () => navigate('/tickets/new'),
        }
      : {
          title: isTechnician ? 'My Performance' : 'View Analytics',
          desc: isTechnician ? 'Review your ticket response stats' : 'Explore reports & SLA insights',
          icon: BarChart2,
          color: 'var(--accent-cyan-text)',
          bg: 'linear-gradient(145deg, rgba(14, 116, 144, 0.32), rgba(11, 20, 48, 0.92))',
          onClick: () => navigate('/analytics'),
        },
    isAdmin
      ? {
          title: 'Manage Users',
          desc: 'Control user access & roles',
          icon: Users,
          color: '#10b981',
          bg: 'linear-gradient(145deg, rgba(6, 95, 70, 0.34), rgba(11, 20, 48, 0.92))',
          onClick: () => navigate('/settings?tab=users'),
        }
      : isTechnician
        ? {
            title: 'Run Diagnostics',
            desc: 'Test hosts & asset health',
            icon: Cpu,
            color: '#10b981',
            bg: 'linear-gradient(145deg, rgba(6, 95, 70, 0.34), rgba(11, 20, 48, 0.92))',
            onClick: () => navigate('/tickets?tool=diagnostics'),
          }
        : {
            title: 'Knowledge Base',
            desc: 'Browse self-service guides',
            icon: BookOpen,
            color: '#10b981',
            bg: 'linear-gradient(145deg, rgba(6, 95, 70, 0.34), rgba(11, 20, 48, 0.92))',
            onClick: () => navigate('/knowledge-base'),
          },
    {
      title: 'Ask AI',
      desc: 'Summarize live helpdesk status',
      icon: Sparkles,
      color: '#f59e0b',
      bg: 'linear-gradient(145deg, rgba(146, 64, 14, 0.32), rgba(11, 20, 48, 0.92))',
      onClick: () => sendPrompt('Give me a live summary of my open tickets, SLA status, and top priorities.'),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Hero Banner */}
      <div className="ai-hero-grid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(260px, 0.9fr)', gap: 20, alignItems: 'center' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              width: 'fit-content',
              padding: '5px 14px',
              borderRadius: 999,
              background: 'rgba(99, 102, 241, 0.2)',
              border: '1px solid rgba(139, 92, 246, 0.45)',
              color: 'var(--accent-purple-text)',
              fontSize: '0.78rem',
              fontWeight: 600,
            }}
          >
            <Sparkles size={13} color="#a78bfa" /> Your AI Assistant
          </span>

          <h1 style={{ fontSize: '2.35rem', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.02em' }}>
            Hello{' '}
            <span
              style={{
                background: 'linear-gradient(90deg, #a855f7 0%, #38bdf8 100%)',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              {firstName}!
            </span>{' '}
            <span aria-hidden="true">👋</span>
          </h1>

          <p style={{ fontSize: '1.05rem', color: 'var(--text-secondary)', lineHeight: 1.45, maxWidth: 560 }}>
            Ask anything, get instant help with{' '}
            <span style={{ color: '#a78bfa', fontWeight: 700 }}>NEXUS AI</span> Assistant.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 4 }}>
            {[
              { icon: Zap, label: 'Smart Responses', color: 'var(--accent-amber-text)' },
              { icon: BarChart2, label: 'Real-time Insights', color: '#a855f7' },
              { icon: ShieldCheck, label: 'Powered by AI', color: 'var(--accent-green-text)' },
            ].map((pill) => {
              const Icon = pill.icon;
              return (
                <span
                  key={pill.label}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '7px 13px',
                    borderRadius: 10,
                    background: 'var(--surface-subtle)',
                    border: '1px solid rgba(56, 189, 248, 0.2)',
                    fontSize: '0.8rem',
                    color: 'var(--text-secondary)',
                    fontWeight: 500,
                  }}
                >
                  <Icon size={14} color={pill.color} />
                  {pill.label}
                </span>
              );
            })}
          </div>
        </div>

        <HeroAiRobotIllustration
          greetingText={sending ? 'Analyzing live IT data...' : 'How can I help you today?'}
        />
      </div>

      {/* Center Glowing Prompt Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendPrompt();
        }}
        style={{
          padding: 4,
          borderRadius: 16,
          background: 'linear-gradient(90deg, rgba(168, 85, 247, 0.65), rgba(56, 189, 248, 0.55))',
          boxShadow: '0 0 28px rgba(139, 92, 246, 0.25)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '8px 10px 8px 16px',
            borderRadius: 13,
            background: 'var(--surface-subtle)',
          }}
        >
          <Sparkles size={18} color="#a855f7" style={{ flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            value={prompt}
            disabled={sending}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Type your question... (e.g. Show open tickets, analyze performance, or get help)"
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontSize: '0.93rem',
              minWidth: 0,
            }}
          />

          <button
            type="button"
            title="Create Ticket with attachments"
            onClick={() => navigate('/tickets/new')}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: 6,
              display: 'inline-flex',
            }}
          >
            <Paperclip size={16} />
          </button>

          <button
            type="button"
            title="Ask about open tickets"
            onClick={() => sendPrompt('How many open tickets are there and which need attention?')}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#a78bfa',
              cursor: 'pointer',
              padding: 6,
              display: 'inline-flex',
            }}
          >
            <Wand2 size={16} />
          </button>

          <button
            type="submit"
            disabled={sending || !prompt.trim()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 7,
              padding: '9px 18px',
              borderRadius: 10,
              border: 'none',
              background: 'linear-gradient(135deg, #7c3aed 0%, #2563eb 100%)',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '0.86rem',
              cursor: sending || !prompt.trim() ? 'not-allowed' : 'pointer',
              opacity: sending || !prompt.trim() ? 0.65 : 1,
              boxShadow: '0 0 18px rgba(124, 58, 237, 0.4)',
            }}
          >
            <Send size={14} /> {sending ? 'Sending...' : 'Send'}
          </button>
        </div>
      </form>

      {/* Persisted AI Conversation Thread */}
      {(messages.length > 0 || sending) && (
        <div className="nexus-card nexus-popup" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Sparkles size={16} color="#00d2ff" />
              <span style={{ fontWeight: 700, fontSize: '0.95rem' }}>AI Conversation</span>
              {engineMeta.provider && (
                <span
                  className="badge"
                  title={engineMeta.fallbackReason || undefined}
                  style={{
                    background: engineMeta.fallbackUsed ? 'rgba(245, 158, 11, 0.16)' : 'rgba(16, 185, 129, 0.16)',
                    color: engineMeta.fallbackUsed ? '#fbbf24' : '#34d399',
                    border: `1px solid ${engineMeta.fallbackUsed ? 'rgba(251, 191, 36, 0.35)' : 'rgba(52, 211, 153, 0.35)'}`,
                    fontSize: '0.7rem',
                  }}
                >
                  {engineMeta.provider === 'gemini' ? 'Gemini AI' : engineMeta.provider}
                  {engineMeta.fallbackUsed ? ' (Auto Fallback)' : ''}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              {suggestedRoute && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={() => navigate(suggestedRoute)}
                  style={{ padding: '5px 11px', fontSize: '0.76rem' }}
                >
                  Open Suggested Page <ArrowRight size={13} />
                </button>
              )}
              {messages.length > 0 && (
                <button
                  type="button"
                  className="btn-outline"
                  onClick={clearHistory}
                  style={{ padding: '5px 11px', fontSize: '0.76rem' }}
                >
                  <Trash2 size={13} /> Clear
                </button>
              )}
            </div>
          </div>

          <div
            ref={feedRef}
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              maxHeight: 280,
              overflowY: 'auto',
              paddingRight: 4,
            }}
          >
            {messages.map((m) => {
              const isUser = m.role === 'user';
              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: isUser ? 'flex-end' : 'flex-start',
                    maxWidth: '86%',
                    padding: '10px 14px',
                    borderRadius: 12,
                    background: isUser ? 'rgba(37, 99, 235, 0.22)' : 'rgba(139, 92, 246, 0.16)',
                    border: isUser
                      ? '1px solid rgba(59, 130, 246, 0.42)'
                      : '1px solid rgba(167, 139, 250, 0.36)',
                    boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.14)',
                    fontSize: '0.86rem',
                    lineHeight: 1.5,
                    color: 'var(--text-primary)',
                  }}
                >
                  <div style={{ fontSize: '0.71rem', fontWeight: 700, color: isUser ? '#c4b5fd' : '#38bdf8', marginBottom: 3 }}>
                    {isUser ? user?.name || 'You' : 'NEXUS AI'}
                  </div>
                  <div style={{ whiteSpace: 'pre-wrap' }}>{m.content}</div>
                </div>
              );
            })}
            {sending && (
              <div
                style={{
                  alignSelf: 'flex-start',
                  padding: '10px 14px',
                  borderRadius: 12,
                  background: 'rgba(139, 92, 246, 0.14)',
                  border: '1px solid rgba(167, 139, 250, 0.3)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 10,
                  fontSize: '0.8rem',
                  color: 'var(--accent-purple-text)',
                }}
              >
                <span className="typing-dots" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </span>
                NEXUS AI is analyzing your request...
              </div>
            )}
          </div>

          {relatedArticles.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {relatedArticles.map((art) => (
                <button
                  key={art._id}
                  type="button"
                  onClick={() => navigate('/knowledge-base')}
                  className="btn-outline"
                  style={{ padding: '6px 11px', fontSize: '0.75rem' }}
                >
                  <BookOpen size={13} color="#38bdf8" /> {art.title}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Quick Actions Row */}
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.92rem', fontWeight: 700, marginBottom: 12, color: 'var(--text-primary)' }}>
          <Zap size={16} color="#fbbf24" /> Quick Actions
        </div>

        <div className="ai-quick-grid">
          {quickActions.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.title}
                type="button"
                onClick={card.onClick}
                className="nexus-card"
                style={{
                  textAlign: 'left',
                  padding: 18,
                  background: card.bg,
                  border: `1px solid ${card.color}44`,
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 14,
                  color: 'var(--text-primary)',
                }}
              >
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 11,
                    background: `${card.color}24`,
                    border: `1px solid ${card.color}55`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon size={19} color={card.color} />
                </div>

                <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>{card.title}</div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 3 }}>{card.desc}</div>
                  </div>
                  <ArrowRight size={16} color="#cbd5e1" style={{ flexShrink: 0 }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom 3-Column Overview Row */}
      <div className="ai-bottom-grid">
        {/* Recent Activity */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: '0.94rem' }}>
              <Activity size={16} color="#a78bfa" /> Recent Activity
            </span>
            <button
              type="button"
              onClick={() => navigate(isEmployee ? '/my-tickets' : '/tickets')}
              style={{ background: 'transparent', border: 'none', color: '#a78bfa', fontSize: '0.78rem', cursor: 'pointer', fontWeight: 600 }}
            >
              View all →
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {recentTickets.length === 0 ? (
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No recent ticket updates yet.</div>
            ) : (
              recentTickets.map((t, idx) => (
                <div
                  key={t._id}
                  onClick={() => navigate(`/tickets/${t.ticketNumber}`)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: idx === 0 ? '#10b981' : idx === 1 ? '#38bdf8' : '#a855f7',
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      #{t.ticketNumber} {t.title}
                    </span>
                  </span>
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem', flexShrink: 0 }}>
                    {formatRelativeTime(t.updatedAt || t.createdAt)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* AI Capabilities */}
        <div className="nexus-card" style={{ padding: 18, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: '0.94rem' }}>
              <Cpu size={16} color="#a78bfa" /> AI Capabilities
            </div>
            {[
              'Natural Language Support',
              'Ticket Analysis & Suggestions',
              'Performance Insights',
            ].map((cap) => (
              <div key={cap} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <CheckCircle2 size={14} color="#34d399" />
                <span>{cap}</span>
              </div>
            ))}
          </div>
          <BrainCapabilitiesGraphic />
        </div>

        {/* NEXUS AI Highlight Card */}
        <div
          className="nexus-card"
          style={{
            padding: 18,
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 12,
            background: 'linear-gradient(155deg, rgba(16, 22, 54, 0.94), rgba(22, 14, 46, 0.92))',
          }}
        >
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontWeight: 800, fontSize: '0.98rem' }}>
              <Crown size={17} color="#fbbf24" /> NEXUS AI
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: 6 }}>
              Smarter Support. Greater Productivity.
            </p>
          </div>

          <svg viewBox="0 0 260 44" style={{ width: '100%', height: 38 }} aria-hidden="true">
            <defs>
              <linearGradient id="waveLineGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#a855f7" />
                <stop offset="50%" stopColor="#ec4899" />
                <stop offset="100%" stopColor="#00d2ff" />
              </linearGradient>
            </defs>
            <path
              d="M0 32 Q45 12 95 26 T185 18 T260 28"
              fill="none"
              stroke="url(#waveLineGrad)"
              strokeWidth="2.8"
              style={{ filter: 'drop-shadow(0 0 8px rgba(168, 85, 247, 0.7))' }}
            />
          </svg>
        </div>
      </div>

      <style>{`
        .ai-quick-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 14px;
        }
        .ai-bottom-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 14px;
        }
        @media (max-width: 1120px) {
          .ai-quick-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .ai-bottom-grid {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 820px) {
          .ai-hero-grid {
            grid-template-columns: 1fr !important;
          }
        }
        @media (max-width: 560px) {
          .ai-quick-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
