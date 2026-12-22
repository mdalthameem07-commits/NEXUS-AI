/**
 * Persistent glass footer ticker strip with slow horizontal marquee.
 */
import React from 'react';
import { Shield, Cpu, Zap, ShieldCheck } from 'lucide-react';

function MarqueeItems() {
  return (
    <>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
        <Cpu size={14} color="var(--accent-cyan-text)" />
        AI-Powered Support
      </span>
      <span style={{ color: 'var(--border-subtle)' }}>•</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
        <Zap size={14} color="var(--accent-blue-text)" />
        Real-Time Monitoring
      </span>
      <span style={{ color: 'var(--border-subtle)' }}>•</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
        <ShieldCheck size={14} color="var(--accent-green-text)" />
        Enterprise Ready
      </span>
      <span style={{ color: 'var(--border-subtle)' }}>•</span>
    </>
  );
}

export default function Footer() {
  return (
    <footer className="app-footer">
      <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexShrink: 0 }}>
        <Shield size={15} color="#00d2ff" />
        <span>
          <strong style={{ color: 'var(--text-primary)' }}>
            NEXUS <span style={{ color: '#00d2ff' }}>AI</span>
          </strong>{' '}
          — Empowering Your IT Infrastructure
        </span>
      </div>

      <div className="footer-marquee-viewport" aria-label="Platform capabilities">
        <div className="footer-marquee-track">
          <MarqueeItems />
          <MarqueeItems />
        </div>
      </div>
    </footer>
  );
}
