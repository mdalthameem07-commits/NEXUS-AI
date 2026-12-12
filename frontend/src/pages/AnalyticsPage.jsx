/**
 * Analytics & Reports screen.
 * Displays live Ticket Resolution Rate, Avg Response Time, Customer Satisfaction,
 * Performance Overview dual-line chart, Top Issue Categories, Department Performance,
 * and (for Admins) the Power BI Push Sync status + manual "Push Now" trigger.
 */
import React, { useEffect, useState } from 'react';
import { Star, Database, RefreshCw, TrendingUp } from 'lucide-react';
import { apiRequest } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { DualLineTrendChart, CircularGauge } from '../components/Common/Charts';
import { useToast } from '../components/Common/Toast';

const CATEGORY_COLORS = {
  Hardware: '#ef4444',
  Software: '#f59e0b',
  Network: '#00d2ff',
  Security: '#8b5cf6',
};

export default function AnalyticsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isAdmin = user?.role === 'Admin';

  const [range, setRange] = useState('all');
  const [report, setReport] = useState(null);
  const [pbiStatus, setPbiStatus] = useState(null);
  const [pushing, setPushing] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest(`/api/analytics/reports?range=${range}`)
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
  }, [range, isAdmin]);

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
    resolutionRate: 0,
    slaMetCount: 0,
    resolvedCount: 0,
    avgResponseMinutes: 0,
    customerSatisfaction: 0,
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: '1.65rem', fontWeight: 700 }}>Analytics &amp; Reports</h1>
          <p style={{ color: '#94a3b8', fontSize: '0.88rem', marginTop: 3 }}>
            Insights to improve your IT support performance
          </p>
        </div>

        <select
          className="nexus-select"
          value={range}
          onChange={(e) => setRange(e.target.value)}
          style={{ width: 170 }}
        >
          <option value="all">All Time (Seeded)</option>
          <option value="30d">Last 30 Days</option>
          <option value="7d">Last 7 Days</option>
        </select>
      </div>

      {/* Top 3 KPI Cards */}
      <div className="grid-3">
        <div className="nexus-card" style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 16 }}>
          <CircularGauge value={kpis.resolutionRate} max={100} color="#00d2ff" />
          <div>
            <div style={{ fontSize: '0.84rem', color: '#94a3b8' }}>Ticket Resolution Rate</div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: 2 }}>
              {loading ? '—' : `${kpis.resolutionRate}%`}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#34d399', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <TrendingUp size={12} /> {kpis.slaMetCount}/{kpis.resolvedCount} within SLA
            </div>
          </div>
        </div>

        <div className="nexus-card" style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 16 }}>
          <CircularGauge value={Math.max(5, 60 - kpis.avgResponseMinutes)} max={60} color="#10b981" />
          <div>
            <div style={{ fontSize: '0.84rem', color: '#94a3b8' }}>Avg Response Time</div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: 2 }}>
              {loading ? '—' : `${kpis.avgResponseMinutes} min`}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#34d399' }}>First technician response</div>
          </div>
        </div>

        <div className="nexus-card" style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 16 }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: '50%',
              background: 'rgba(245, 158, 11, 0.14)',
              border: '1px solid rgba(251, 191, 36, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Star size={30} color="#fbbf24" fill="#fbbf24" />
          </div>
          <div>
            <div style={{ fontSize: '0.84rem', color: '#94a3b8' }}>Customer Satisfaction</div>
            <div style={{ fontSize: '1.8rem', fontWeight: 800, marginTop: 2 }}>
              {loading ? '—' : `${kpis.customerSatisfaction}/5`}
            </div>
            <div style={{ fontSize: '0.75rem', color: '#fbbf24' }}>Based on resolved ticket ratings</div>
          </div>
        </div>
      </div>

      {/* Middle Row: Performance Overview + Top Issue Categories */}
      <div
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.8fr) minmax(0, 1.2fr)', gap: 18 }}
        className="analytics-mid-grid"
      >
        <div className="nexus-card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>Performance Overview</h2>
            <div style={{ display: 'flex', gap: 14, fontSize: '0.78rem', color: '#cbd5e1' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#00d2ff' }} />
                Created
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#8b5cf6' }} />
                Resolved
              </span>
            </div>
          </div>
          <DualLineTrendChart data={report?.performanceOverview || []} />
        </div>

        <div className="nexus-card" style={{ padding: 20 }}>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 18 }}>Top Issue Categories</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {(report?.topCategories || []).map((cat) => {
              const color = CATEGORY_COLORS[cat.category] || '#00d2ff';
              return (
                <div key={cat.category} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                    <span style={{ fontWeight: 600, color: '#e2e8f0' }}>{cat.category}</span>
                    <span style={{ color: '#94a3b8' }}>
                      {cat.count} ({cat.percentage}%)
                    </span>
                  </div>
                  <div
                    style={{
                      height: 10,
                      borderRadius: 999,
                      background: 'rgba(15, 23, 42, 0.9)',
                      border: '1px solid rgba(56, 189, 248, 0.14)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${Math.max(4, cat.percentage)}%`,
                        height: '100%',
                        borderRadius: 999,
                        background: color,
                        boxShadow: `0 0 12px ${color}88`,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Department Performance + Admin Power BI Sync Card */}
      <div className={isAdmin ? 'grid-2' : ''}>
        <div className="nexus-card" style={{ padding: 20 }}>
          <h2 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: 14 }}>Department Breakdown</h2>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.18)', color: '#94a3b8', textAlign: 'left' }}>
                  <th style={{ padding: '8px 6px' }}>Department</th>
                  <th style={{ padding: '8px 6px' }}>Total</th>
                  <th style={{ padding: '8px 6px' }}>Resolved</th>
                  <th style={{ padding: '8px 6px' }}>Avg Resolution</th>
                </tr>
              </thead>
              <tbody>
                {(report?.departmentPerformance || []).map((d) => (
                  <tr key={d.name} style={{ borderBottom: '1px solid rgba(56, 189, 248, 0.1)' }}>
                    <td style={{ padding: '10px 6px', fontWeight: 600 }}>{d.name}</td>
                    <td style={{ padding: '10px 6px' }}>{d.totalTickets}</td>
                    <td style={{ padding: '10px 6px', color: '#34d399' }}>{d.resolvedTickets}</td>
                    <td style={{ padding: '10px 6px', color: '#cbd5e1' }}>{d.avgResolutionHours} hrs</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {isAdmin && (
          <div className="nexus-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14 }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <h2 style={{ fontSize: '1.05rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Database size={18} color="#00d2ff" /> Power BI Dataset Sync
                </h2>
                <span
                  className="badge"
                  style={{
                    background: pbiStatus?.configured ? 'rgba(16,185,129,0.16)' : 'rgba(245,158,11,0.16)',
                    color: pbiStatus?.configured ? '#34d399' : '#fbbf24',
                    border: `1px solid ${pbiStatus?.configured ? 'rgba(52,211,153,0.4)' : 'rgba(251,191,36,0.4)'}`,
                  }}
                >
                  {pbiStatus?.configured ? 'Configured' : 'Disabled (No Credentials)'}
                </span>
              </div>

              <p style={{ fontSize: '0.84rem', color: '#94a3b8', lineHeight: 1.5 }}>
                Pushes incremental ticket updates and refreshed department/category tables to your Power BI Push Dataset on a{' '}
                <strong>{pbiStatus?.intervalMinutes ?? 1} min</strong> timer and immediately on ticket changes.
              </p>

              <div style={{ marginTop: 12, fontSize: '0.8rem', color: '#cbd5e1', display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div>
                  Last Push:{' '}
                  <strong>
                    {pbiStatus?.lastPushedAt ? new Date(pbiStatus.lastPushedAt).toLocaleString() : 'Never'}
                  </strong>
                </div>
                {pbiStatus?.lastError && (
                  <div style={{ color: '#f87171' }}>Last Error: {pbiStatus.lastError}</div>
                )}
              </div>
            </div>

            <button type="button" className="btn-neon" onClick={handleManualPush} disabled={pushing} style={{ width: 'fit-content' }}>
              <RefreshCw size={15} /> {pushing ? 'Pushing...' : 'Push Now'}
            </button>
          </div>
        )}
      </div>

      <style>{`
        @media (max-width: 960px) {
          .analytics-mid-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
}
