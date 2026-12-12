/**
 * Persistent cyberpunk footer ticker bar rendered across authenticated AppShell and auth pages.
 */
import React from 'react';
import { Shield, Cpu, Zap, ShieldCheck } from 'lucide-react';

export default function Footer() {
  return (
    <footer
      style={{
        borderTop: '1px solid rgba(56, 189, 248, 0.22)',
        background: 'linear-gradient(90deg, rgba(4, 9, 24, 0.96) 0%, rgba(9, 22, 52, 0.94) 50%, rgba(4, 9, 24, 0.96) 100%)',
        padding: '12px 24px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 14,
        fontSize: '0.78rem',
        color: '#94a3b8',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <Shield size={15} color="#00d2ff" />
        <span>
          <strong style={{ color: '#e2e8f0' }}>
            NEXUS <span style={{ color: '#00d2ff' }}>AI</span>
          </strong>{' '}
          - Empowering Your IT Infrastructure
        </span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#cbd5e1' }}>
          <Cpu size={14} color="#38bdf8" />
          AI-Powered Support
        </span>
        <span style={{ color: 'rgba(56, 189, 248, 0.35)' }}>|</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#cbd5e1' }}>
          <Zap size={14} color="#00d2ff" />
          Real-Time Monitoring
        </span>
        <span style={{ color: 'rgba(56, 189, 248, 0.35)' }}>|</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#cbd5e1' }}>
          <ShieldCheck size={14} color="#34d399" />
          Enterprise Ready
        </span>
      </div>
    </footer>
  );
}
