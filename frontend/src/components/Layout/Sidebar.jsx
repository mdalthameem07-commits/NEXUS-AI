/**
 * Persistent left navigation sidebar matching nexus-sidebar-A.png in both expanded and collapsed states.
 * Preserves existing routes, role scoping (hides All Tickets & Tools for Employee, hides My Tickets for Admin), live ticket badge,
 * and signed-in user data from AuthContext.
 */
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  LayoutGrid,
  Sparkles,
  Ticket,
  Inbox,
  Terminal,
  Activity,
  BookOpen,
  BarChart2,
  Gauge,
  SlidersHorizontal,
  Plus,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/api';

function FourPointStarIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
      <path
        d="M12 2L14.6 9.4L22 12L14.6 14.6L12 22L9.4 14.6L2 12L9.4 9.4L12 2Z"
        stroke="#00d2ff"
        strokeWidth="1.8"
        strokeLinejoin="round"
        fill="rgba(0, 210, 255, 0.14)"
      />
    </svg>
  );
}

export default function Sidebar({ mobileOpen, onClose }) {
  const { user } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [ticketCount, setTicketCount] = useState(null);
  const navRef = useRef(null);
  const [indicator, setIndicator] = useState({ top: 0, height: 34, visible: false });

  const isEffectiveCollapsed = collapsed && !mobileOpen;
  const isEmployee = user?.role === 'Employee';
  const isTechnician = user?.role === 'Technician';
  const isAdmin = user?.role === 'Admin';

  useEffect(() => {
    if (!user || isEmployee) return;
    apiRequest('/api/tickets?limit=1')
      .then((res) => {
        const counts = res?.statusCounts || {};
        const open = (counts.Open || 0) + (counts['In Progress'] || 0) + (counts['On Hold'] || 0);
        setTicketCount(open || res?.total || 0);
      })
      .catch(() => {});
  }, [user, isEmployee, location.pathname]);

  const initials = (user?.name || 'JD')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const roleDisplay = user?.role === 'Admin' ? 'Administrator' : user?.role || 'Employee';

  const sections = [
    {
      heading: 'WORKSPACE',
      items: [
        { to: '/dashboard', label: 'Dashboard', icon: LayoutGrid },
        { to: '/ai-assistant', label: 'AI Assistant', icon: Sparkles },
        ...(!isEmployee
          ? [{ to: '/tickets', label: 'All Tickets', icon: Ticket, end: true, badge: ticketCount }]
          : []),
        ...(!isAdmin
          ? [{ to: '/my-tickets', label: 'My Tickets', icon: Inbox }]
          : []),
      ],
    },
    ...(isTechnician
      ? [
          {
            heading: 'TOOLS',
            items: [
              { to: '/tickets?tool=remote', label: 'Remote Access', icon: Terminal, matchQuery: 'tool=remote' },
              { to: '/tickets?tool=diagnostics', label: 'Diagnostics', icon: Activity, matchQuery: 'tool=diagnostics' },
            ],
          },
        ]
      : []),
    {
      heading: 'INSIGHTS',
      items: [
        { to: '/knowledge-base', label: 'Knowledge Base', icon: BookOpen },
        ...(!isEmployee
          ? [
              {
                to: '/analytics',
                label: isAdmin ? 'Analytics' : 'My Performance',
                icon: isAdmin ? BarChart2 : Gauge,
              },
            ]
          : []),
        { to: '/settings', label: 'Settings', icon: SlidersHorizontal },
      ],
    },
  ];

  const isNavActive = (item, routerIsActive) => {
    if (item.matchQuery) {
      return location.pathname === '/tickets' && location.search.includes(item.matchQuery);
    }
    if (item.to === '/tickets') {
      return location.pathname === '/tickets' && !location.search.includes('tool=');
    }
    return routerIsActive;
  };

  useLayoutEffect(() => {
    const navEl = navRef.current;
    if (!navEl) return;
    const activeEl = navEl.querySelector('.sidebar-nav-item.active');
    if (activeEl) {
      const navRect = navEl.getBoundingClientRect();
      const actRect = activeEl.getBoundingClientRect();
      setIndicator({
        top: actRect.top - navRect.top + 6,
        height: Math.max(18, actRect.height - 12),
        visible: true,
      });
    } else {
      setIndicator((prev) => ({ ...prev, visible: false }));
    }
  }, [location.pathname, location.search, isEffectiveCollapsed, user?.role]);

  return (
    <aside className={`app-sidebar ${mobileOpen ? 'open' : ''} ${isEffectiveCollapsed ? 'collapsed' : ''}`}>
      {/* Top Section: Header + Create Ticket + Grouped Nav */}
      <div>
        {/* Header */}
        <div
          style={{
            padding: isEffectiveCollapsed ? '16px 12px 10px' : '16px 16px 14px',
            display: 'flex',
            flexDirection: isEffectiveCollapsed ? 'column' : 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: isEffectiveCollapsed ? 10 : 8,
          }}
        >
          <Link
            to="/dashboard"
            onClick={onClose}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 11,
              textDecoration: 'none',
            }}
            title="NEXUS AI — IT Support Hub"
          >
            <div
              style={{
                width: 38,
                height: 38,
                borderRadius: 10,
                background: 'linear-gradient(135deg, #00c6ff 0%, #2563eb 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1.15rem',
                color: '#ffffff',
                flexShrink: 0,
                boxShadow: '0 0 18px rgba(0, 198, 255, 0.45)',
              }}
            >
              N
            </div>
            {!isEffectiveCollapsed && (
              <div style={{ lineHeight: 1.2 }}>
                <div style={{ fontWeight: 700, fontSize: '1.02rem', color: 'var(--text-primary)', letterSpacing: '0.02em' }}>
                  NEXUS AI
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--accent-cyan-text)', fontWeight: 500, marginTop: 1 }}>
                  IT Support Hub
                </div>
              </div>
            )}
          </Link>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={isEffectiveCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={isEffectiveCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              style={{
                width: 30,
                height: 30,
                borderRadius: 8,
                background: 'var(--glass-bg)',
                border: '1px solid var(--border-subtle)',
                color: 'var(--text-muted)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              {isEffectiveCollapsed ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
            </button>

            <button
              type="button"
              className="mobile-menu-btn"
              onClick={onClose}
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--text-muted)',
                cursor: 'pointer',
              }}
              aria-label="Close navigation"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Create Ticket CTA Button */}
        <div style={{ padding: isEffectiveCollapsed ? '4px 16px 12px' : '2px 16px 14px' }}>
          <Link
            to="/tickets/new"
            onClick={onClose}
            data-tooltip={isEffectiveCollapsed ? 'Create Ticket' : undefined}
            title={isEffectiveCollapsed ? undefined : 'Create Ticket'}
            className="sidebar-cta-btn"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              width: isEffectiveCollapsed ? 42 : '100%',
              height: 42,
              margin: isEffectiveCollapsed ? '0 auto' : 0,
              borderRadius: 11,
              background: 'linear-gradient(90deg, #00d2ff 0%, #2563eb 100%)',
              color: '#ffffff',
              fontSize: '0.88rem',
              fontWeight: 700,
              boxShadow: '0 4px 20px rgba(0, 180, 255, 0.35)',
              transition: 'transform 0.15s ease, box-shadow 0.2s ease',
            }}
          >
            <Plus size={18} strokeWidth={2.4} />
            {!isEffectiveCollapsed && <span>Create Ticket</span>}
          </Link>
        </div>

        {/* Grouped Navigation Sections */}
        <nav
          ref={navRef}
          className="sidebar-nav-container"
          style={{
            padding: isEffectiveCollapsed ? '4px 12px' : '4px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: isEffectiveCollapsed ? 6 : 14,
          }}
        >
          <div
            className="sidebar-active-indicator"
            aria-hidden="true"
            style={{
              transform: `translateY(${indicator.top}px)`,
              height: indicator.height,
              opacity: indicator.visible ? 1 : 0,
            }}
          />
          {sections.map((section) => (
            <div key={section.heading} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {!isEffectiveCollapsed && (
                <div
                  style={{
                    fontSize: '0.66rem',
                    fontWeight: 700,
                    letterSpacing: '0.09em',
                    color: 'var(--text-muted)',
                    padding: '2px 10px 4px',
                    textTransform: 'uppercase',
                  }}
                >
                  {section.heading}
                </div>
              )}

              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onClose}
                    data-tooltip={isEffectiveCollapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `sidebar-nav-item ${isNavActive(item, isActive) ? 'active' : ''}`
                    }
                    style={({ isActive }) => {
                      const active = isNavActive(item, isActive);
                      if (isEffectiveCollapsed) {
                        return {
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: 42,
                          height: 40,
                          margin: '0 auto',
                          borderRadius: 11,
                          color: active ? 'var(--accent-cyan-text)' : 'var(--text-muted)',
                          background: active ? 'rgba(14, 165, 233, 0.16)' : 'transparent',
                          border: active ? '1px solid rgba(56, 189, 248, 0.28)' : '1px solid transparent',
                          boxShadow: active ? '0 0 16px rgba(0, 210, 255, 0.18)' : 'none',
                          transition: 'all 0.15s ease',
                        };
                      }

                      return {
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '9px 12px',
                        borderRadius: 11,
                        fontSize: '0.86rem',
                        fontWeight: active ? 600 : 500,
                        color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                        background: active ? 'rgba(14, 165, 233, 0.13)' : 'transparent',
                        border: active ? '1px solid rgba(56, 189, 248, 0.25)' : '1px solid transparent',
                        boxShadow: active ? 'inset 0 1px 0 rgba(125, 211, 252, 0.08)' : 'none',
                        transition: 'all 0.15s ease',
                      };
                    }}
                  >
                    {({ isActive }) => {
                      const active = isNavActive(item, isActive);
                      return (
                        <>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
                            <Icon size={17} color={active ? 'var(--accent-cyan-text)' : 'currentColor'} />
                            {!isEffectiveCollapsed && <span>{item.label}</span>}
                          </span>
                          {!isEffectiveCollapsed && item.badge !== undefined && item.badge !== null && (
                            <span
                              style={{
                                padding: '2px 8px',
                                borderRadius: 999,
                                fontSize: '0.7rem',
                                fontWeight: 700,
                                background: '#00a8ff',
                                color: '#ffffff',
                                boxShadow: '0 0 10px rgba(0, 168, 255, 0.45)',
                              }}
                            >
                              {item.badge}
                            </span>
                          )}
                        </>
                      );
                    }}
                  </NavLink>
                );
              })}
            </div>
          ))}
        </nav>
      </div>

      {/* Bottom Cards: Ask Nexus AI + User Profile */}
      <div
        style={{
          padding: isEffectiveCollapsed ? '14px 12px 20px' : '12px 14px 16px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: isEffectiveCollapsed ? 'center' : 'stretch',
          gap: 10,
        }}
      >
        {!isEffectiveCollapsed && (
          <Link
            to="/ai-assistant"
            onClick={onClose}
            className="sidebar-card-link nexus-gradient-border"
            style={{
              padding: '12px 14px',
              borderRadius: 13,
              background: 'var(--glass-bg)',
              border: '1px solid var(--glass-border)',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <FourPointStarIcon />
            <div>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-primary)' }}>Ask Nexus AI</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 1 }}>Smarter IT support</div>
            </div>
          </Link>
        )}

        <Link
          to="/settings"
          onClick={onClose}
          className={`sidebar-card-link ${!isEffectiveCollapsed ? 'nexus-gradient-border' : ''}`}
          title={isEffectiveCollapsed ? `${user?.name} (${roleDisplay})` : undefined}
          style={
            isEffectiveCollapsed
              ? {
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 44,
                  height: 44,
                  padding: 4,
                  margin: '0 auto',
                  borderRadius: 13,
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--glass-bg)',
                  boxShadow: 'inset 0 1px 0 var(--glass-highlight)',
                }
              : {
                  padding: '10px 12px',
                  borderRadius: 13,
                  border: '1px solid var(--glass-border)',
                  background: 'var(--glass-bg)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 11,
                }
          }
        >
          <div
            style={{
              width: isEffectiveCollapsed ? 32 : 34,
              height: isEffectiveCollapsed ? 32 : 34,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #00b4ff, #0284c7)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: '0.78rem',
              color: '#ffffff',
              flexShrink: 0,
              boxShadow: '0 0 12px rgba(0, 180, 255, 0.35)',
            }}
          >
            {initials}
          </div>
          {!isEffectiveCollapsed && (
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontSize: '0.84rem',
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {user?.name}
              </div>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  fontSize: '0.72rem',
                  color: 'var(--accent-green-text)',
                  marginTop: 1,
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: '#22c55e',
                    boxShadow: '0 0 6px #22c55e',
                  }}
                />
                {roleDisplay}
              </div>
            </div>
          )}
        </Link>
      </div>
    </aside>
  );
}
