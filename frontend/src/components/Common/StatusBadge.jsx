/**
 * Theme-adaptive translucent glass pill badges for ticket status, priority, and user roles.
 * Uses CSS classes in index.css so text contrast adjusts automatically for dark & light glass.
 */
import React from 'react';

const STATUS_CLASS = {
  Open: 'badge--open',
  'In Progress': 'badge--in-progress',
  'On Hold': 'badge--on-hold',
  Resolved: 'badge--resolved',
  Closed: 'badge--closed',
  Active: 'badge--active',
  Inactive: 'badge--inactive',
};

const PRIORITY_STYLE = {
  High: { cls: 'badge--high', dot: '#ef4444' },
  Medium: { cls: 'badge--medium', dot: '#f59e0b' },
  Low: { cls: 'badge--low', dot: '#0ea5e9' },
};

const ROLE_CLASS = {
  Admin: 'badge--role-admin',
  Technician: 'badge--role-technician',
  Employee: 'badge--role-employee',
};

export function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_CLASS[status] || 'badge--open'}`}>{status}</span>;
}

export function PriorityBadge({ priority }) {
  const p = PRIORITY_STYLE[priority] || PRIORITY_STYLE.Medium;
  return (
    <span className={`badge ${p.cls}`}>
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
  return <span className={`badge ${ROLE_CLASS[role] || 'badge--role-employee'}`}>{role}</span>;
}
