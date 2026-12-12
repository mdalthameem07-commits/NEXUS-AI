/**
 * Glowing semantic badges for ticket status, priority, and user roles.
 */
import React from 'react';

const STATUS_STYLES = {
  Open: { bg: 'rgba(14, 165, 233, 0.16)', color: '#38bdf8', border: 'rgba(56, 189, 248, 0.4)' },
  'In Progress': { bg: 'rgba(16, 185, 129, 0.16)', color: '#34d399', border: 'rgba(52, 211, 153, 0.45)' },
  'On Hold': { bg: 'rgba(245, 158, 11, 0.16)', color: '#fbbf24', border: 'rgba(251, 191, 36, 0.45)' },
  Resolved: { bg: 'rgba(34, 197, 94, 0.18)', color: '#4ade80', border: 'rgba(74, 222, 128, 0.45)' },
  Closed: { bg: 'rgba(100, 116, 139, 0.2)', color: '#94a3b8', border: 'rgba(148, 163, 184, 0.35)' },
  Active: { bg: 'rgba(16, 185, 129, 0.16)', color: '#34d399', border: 'rgba(52, 211, 153, 0.45)' },
  Inactive: { bg: 'rgba(239, 68, 68, 0.16)', color: '#f87171', border: 'rgba(248, 113, 113, 0.45)' },
};

const PRIORITY_STYLES = {
  High: { bg: 'rgba(239, 68, 68, 0.18)', color: '#f87171', dot: '#ef4444', border: 'rgba(239, 68, 68, 0.45)' },
  Medium: { bg: 'rgba(245, 158, 11, 0.18)', color: '#fbbf24', dot: '#f59e0b', border: 'rgba(245, 158, 11, 0.45)' },
  Low: { bg: 'rgba(14, 165, 233, 0.18)', color: '#38bdf8', dot: '#0ea5e9', border: 'rgba(56, 189, 248, 0.45)' },
};

const ROLE_STYLES = {
  Admin: { bg: 'rgba(37, 99, 235, 0.24)', color: '#60a5fa', border: 'rgba(59, 130, 246, 0.55)' },
  Technician: { bg: 'rgba(139, 92, 246, 0.22)', color: '#c084fc', border: 'rgba(167, 139, 250, 0.5)' },
  Employee: { bg: 'rgba(6, 182, 212, 0.2)', color: '#22d3ee', border: 'rgba(34, 211, 238, 0.45)' },
};

export function StatusBadge({ status }) {
  const s = STATUS_STYLES[status] || STATUS_STYLES.Open;
  return (
    <span
      className="badge"
      style={{
        background: s.bg,
        color: s.color,
        border: `1px solid ${s.border}`,
      }}
    >
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const p = PRIORITY_STYLES[priority] || PRIORITY_STYLES.Medium;
  return (
    <span
      className="badge"
      style={{
        background: p.bg,
        color: p.color,
        border: `1px solid ${p.border}`,
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          background: p.dot,
          boxShadow: `0 0 8px ${p.dot}`,
        }}
      />
      {priority}
    </span>
  );
}

export function RoleBadge({ role }) {
  const r = ROLE_STYLES[role] || ROLE_STYLES.Employee;
  return (
    <span
      className="badge"
      style={{
        background: r.bg,
        color: r.color,
        border: `1px solid ${r.border}`,
      }}
    >
      {role}
    </span>
  );
}
