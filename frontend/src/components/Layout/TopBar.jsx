/**
 * Cyberpunk Command Center Top Bar:
 *  - Global search bar with Ctrl + K shortcut hint
 *  - Live "System Online" indicator
 *  - Notifications popover, theme contrast toggle, active Role Badge, and Profile menu with Log out
 */
import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Bell,
  ChevronDown,
  LogOut,
  Settings as SettingsIcon,
  Menu,
  Sun,
  Moon,
  Activity,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../services/api';
import { RoleBadge } from '../Common/StatusBadge';

export default function TopBar({ onOpenMobileNav }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState('');
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [systemOnline, setSystemOnline] = useState(true);
  const [highContrast, setHighContrast] = useState(false);
  const menuRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setShowProfileMenu(false);
        setShowNotifications(false);
      }
    };
    const handleShortcut = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleShortcut);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleShortcut);
    };
  }, []);

  useEffect(() => {
    apiRequest('/api/health')
      .then((res) => setSystemOnline(res?.status === 'ok'))
      .catch(() => setSystemOnline(false));
  }, []);

  const toggleThemeMode = () => {
    setHighContrast((prev) => {
      const next = !prev;
      document.body.classList.toggle('theme-high-contrast', next);
      return next;
    });
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    const basePath = user?.role === 'Employee' ? '/my-tickets' : '/tickets';
    navigate(`${basePath}?search=${encodeURIComponent(searchQuery.trim())}`);
  };

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const initials = (user?.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header
      style={{
        height: 64,
        padding: '0 22px',
        borderBottom: '1px solid rgba(56, 189, 248, 0.2)',
        background: 'rgba(5, 11, 26, 0.9)',
        backdropFilter: 'blur(14px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 14,
        position: 'sticky',
        top: 0,
        zIndex: 20,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, maxWidth: 500 }}>
        <button
          type="button"
          className="mobile-menu-btn btn-outline"
          style={{ padding: '7px 9px' }}
          onClick={onOpenMobileNav}
          aria-label="Open menu"
        >
          <Menu size={18} />
        </button>

        <form onSubmit={handleSearchSubmit} style={{ position: 'relative', flex: 1 }}>
          <Search
            size={15}
            color="#38bdf8"
            style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            ref={searchInputRef}
            type="text"
            className="nexus-input"
            placeholder="Search tickets, users, or knowledge base..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              paddingLeft: 38,
              paddingRight: 64,
              paddingTop: 8,
              paddingBottom: 8,
              fontSize: '0.84rem',
              borderRadius: 999,
            }}
          />
          <kbd
            style={{
              position: 'absolute',
              right: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              padding: '2px 7px',
              borderRadius: 6,
              fontSize: '0.7rem',
              fontWeight: 600,
              color: '#94a3b8',
              background: 'rgba(15, 23, 42, 0.9)',
              border: '1px solid rgba(56, 189, 248, 0.24)',
              pointerEvents: 'none',
            }}
          >
            Ctrl + K
          </kbd>
        </form>
      </div>

      <div ref={menuRef} style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative' }}>
        {/* Live System Online indicator */}
        <span
          className="topbar-status-hide"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.8rem',
            color: systemOnline ? '#4ade80' : '#fbbf24',
            fontWeight: 600,
          }}
        >
          <span
            style={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: systemOnline ? '#22c55e' : '#f59e0b',
              boxShadow: systemOnline ? '0 0 10px #22c55e' : '0 0 10px #f59e0b',
            }}
          />
          {systemOnline ? 'System Online' : 'Reconnecting'}
          <Activity size={14} />
        </span>

        {/* Role Badge */}
        <RoleBadge role={user?.role || 'Employee'} />

        {/* Notifications Bell */}
        <button
          type="button"
          onClick={() => {
            setShowNotifications((v) => !v);
            setShowProfileMenu(false);
          }}
          style={{
            position: 'relative',
            background: 'rgba(11, 22, 52, 0.85)',
            border: '1px solid rgba(56, 189, 248, 0.28)',
            borderRadius: 10,
            width: 36,
            height: 36,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#cbd5e1',
            cursor: 'pointer',
          }}
          aria-label="Notifications"
        >
          <Bell size={16} />
          <span
            style={{
              position: 'absolute',
              top: -4,
              right: -4,
              minWidth: 16,
              height: 16,
              borderRadius: 999,
              background: '#ef4444',
              color: '#fff',
              fontSize: '0.64rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 8px #ef4444',
            }}
          >
            3
          </span>
        </button>

        {/* Theme Contrast Toggle */}
        <button
          type="button"
          onClick={toggleThemeMode}
          title={highContrast ? 'Standard Cyberpunk Glow' : 'High-Contrast Cyberpunk Mode'}
          style={{
            background: 'rgba(11, 22, 52, 0.85)',
            border: '1px solid rgba(56, 189, 248, 0.28)',
            borderRadius: 10,
            width: 36,
            height: 36,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#7dd3fc',
            cursor: 'pointer',
          }}
          aria-label="Toggle cyberpunk contrast"
        >
          {highContrast ? <Moon size={16} /> : <Sun size={16} />}
        </button>

        {showNotifications && (
          <div
            className="nexus-card nexus-popup"
            style={{
              position: 'absolute',
              top: 48,
              right: 54,
              width: 300,
              padding: 14,
              background: 'rgba(7, 14, 34, 0.98)',
              zIndex: 50,
            }}
          >
            <div style={{ fontSize: '0.84rem', fontWeight: 700, marginBottom: 10, color: '#f8fafc' }}>
              Recent Alerts
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.8rem', color: '#cbd5e1' }}>
              <div
                onClick={() => {
                  setShowNotifications(false);
                  navigate('/tickets/TK-1007');
                }}
                style={{
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: 'rgba(14, 165, 233, 0.1)',
                  border: '1px solid rgba(56, 189, 248, 0.2)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontWeight: 600, color: '#38bdf8' }}>#TK-1007 • In Progress</div>
                <div style={{ color: '#94a3b8', marginTop: 2 }}>Email not syncing properly in Outlook</div>
              </div>
              <div style={{ fontSize: '0.76rem', color: '#64748b' }}>
                Role scope active: {user?.role}
              </div>
            </div>
          </div>
        )}

        {/* Profile Menu */}
        <button
          type="button"
          onClick={() => {
            setShowProfileMenu((v) => !v);
            setShowNotifications(false);
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(11, 22, 52, 0.85)',
            border: '1px solid rgba(56, 189, 248, 0.28)',
            borderRadius: 999,
            padding: '4px 10px 4px 5px',
            color: '#f1f5f9',
            cursor: 'pointer',
          }}
        >
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: '50%',
              background: 'linear-gradient(135deg, #2563eb, #00d2ff)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '0.74rem',
              fontWeight: 700,
            }}
          >
            {initials}
          </div>
          <ChevronDown size={14} color="#94a3b8" />
        </button>

        {showProfileMenu && (
          <div
            className="nexus-card nexus-popup"
            style={{
              position: 'absolute',
              top: 48,
              right: 0,
              width: 220,
              padding: 8,
              background: 'rgba(7, 14, 34, 0.98)',
              zIndex: 50,
            }}
          >
            <div style={{ padding: '8px 10px', borderBottom: '1px solid rgba(56, 189, 248, 0.14)' }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 600 }}>{user?.name}</div>
              <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{user?.email}</div>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowProfileMenu(false);
                navigate('/settings');
              }}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 10px',
                background: 'transparent',
                border: 'none',
                color: '#cbd5e1',
                fontSize: '0.84rem',
                borderRadius: 8,
                cursor: 'pointer',
              }}
            >
              <SettingsIcon size={15} />
              Settings
            </button>
            <button
              type="button"
              onClick={handleLogout}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 10px',
                background: 'transparent',
                border: 'none',
                color: '#f87171',
                fontSize: '0.84rem',
                borderRadius: 8,
                cursor: 'pointer',
              }}
            >
              <LogOut size={15} />
              Log out
            </button>
          </div>
        )}
      </div>

      <style>{`
        @media (max-width: 820px) {
          .topbar-status-hide {
            display: none !important;
          }
        }
      `}</style>
    </header>
  );
}
