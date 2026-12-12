/**
 * Custom dark-neon SVG data visualization components:
 *  - DualLineTrendChart (Created vs Resolved with glowing strokes & hover tooltip)
 *  - CategoryDonutChart (Hardware, Software, Network, Security)
 *  - DepartmentBars (Top Departments horizontal progress bars)
 *  - CircularGauge (Analytics KPI ring)
 */
import React, { useState } from 'react';

const CATEGORY_COLORS = {
  Hardware: '#ef4444',
  Software: '#f59e0b',
  Network: '#00d2ff',
  Security: '#8b5cf6',
};

function buildSmoothPath(points) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export function DualLineTrendChart({ data = [], height = 210 }) {
  const [hoveredIdx, setHoveredIdx] = useState(2); // Default focus on Wed like the design
  const safeData = data.length > 0 ? data : [
    { day: 'Mon', created: 0, resolved: 0 },
    { day: 'Tue', created: 0, resolved: 0 },
    { day: 'Wed', created: 0, resolved: 0 },
    { day: 'Thu', created: 0, resolved: 0 },
    { day: 'Fri', created: 0, resolved: 0 },
    { day: 'Sat', created: 0, resolved: 0 },
    { day: 'Sun', created: 0, resolved: 0 },
  ];

  const width = 560;
  const padL = 38;
  const padR = 18;
  const padT = 18;
  const padB = 28;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;

  const maxVal = Math.max(
    10,
    ...safeData.flatMap((d) => [d.created || 0, d.resolved || 0])
  );
  const niceMax = Math.ceil(maxVal / 10) * 10;

  const toPoints = (key) =>
    safeData.map((d, i) => ({
      x: padL + (i / Math.max(1, safeData.length - 1)) * innerW,
      y: padT + innerH - ((d[key] || 0) / niceMax) * innerH,
      val: d[key] || 0,
      day: d.day,
    }));

  const createdPts = toPoints('created');
  const resolvedPts = toPoints('resolved');
  const createdPath = buildSmoothPath(createdPts);
  const resolvedPath = buildSmoothPath(resolvedPts);

  const areaPath = `${createdPath} L ${createdPts[createdPts.length - 1].x} ${padT + innerH} L ${createdPts[0].x} ${padT + innerH} Z`;
  const activeIdx = Math.min(hoveredIdx, safeData.length - 1);
  const activePoint = createdPts[activeIdx];
  const activeResolved = resolvedPts[activeIdx];
  const activeData = safeData[activeIdx];

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
      >
        <defs>
          <linearGradient id="createdArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#00d2ff" stopOpacity="0.0" />
          </linearGradient>
          <filter id="lineGlow" x="-10%" y="-20%" width="120%" height="140%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Horizontal gridlines */}
        {[0, 0.33, 0.66, 1].map((ratio, idx) => {
          const y = padT + innerH - ratio * innerH;
          const label = Math.round(ratio * niceMax);
          return (
            <g key={idx}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke="rgba(56, 189, 248, 0.12)"
                strokeDasharray="3 4"
              />
              <text
                x={padL - 8}
                y={y + 4}
                textAnchor="end"
                fill="#64748b"
                fontSize="10"
              >
                {label}
              </text>
            </g>
          );
        })}

        {/* Area fill */}
        <path d={areaPath} fill="url(#createdArea)" />

        {/* Lines */}
        <path
          d={resolvedPath}
          fill="none"
          stroke="#8b5cf6"
          strokeWidth="2.6"
          filter="url(#lineGlow)"
        />
        <path
          d={createdPath}
          fill="none"
          stroke="#00d2ff"
          strokeWidth="2.8"
          filter="url(#lineGlow)"
        />

        {/* Active vertical guide */}
        {activePoint && (
          <line
            x1={activePoint.x}
            y1={padT}
            x2={activePoint.x}
            y2={padT + innerH}
            stroke="rgba(0, 210, 255, 0.35)"
            strokeDasharray="4 4"
          />
        )}

        {/* Data dots & hover targets */}
        {safeData.map((d, idx) => {
          const cp = createdPts[idx];
          const rp = resolvedPts[idx];
          const isActive = idx === activeIdx;
          return (
            <g key={d.day} onMouseEnter={() => setHoveredIdx(idx)} style={{ cursor: 'pointer' }}>
              <rect
                x={cp.x - innerW / 14}
                y={padT}
                width={innerW / 7}
                height={innerH + padB}
                fill="transparent"
              />
              <circle
                cx={rp.x}
                cy={rp.y}
                r={isActive ? 5 : 3}
                fill="#8b5cf6"
                stroke="#040814"
                strokeWidth="1.5"
              />
              <circle
                cx={cp.x}
                cy={cp.y}
                r={isActive ? 5.5 : 3.2}
                fill="#00d2ff"
                stroke="#040814"
                strokeWidth="1.5"
              />
              <text
                x={cp.x}
                y={height - 6}
                textAnchor="middle"
                fill={isActive ? '#e2e8f0' : '#64748b'}
                fontSize="11"
                fontWeight={isActive ? '600' : '400'}
              >
                {d.day}
              </text>
            </g>
          );
        })}

        {/* Floating Tooltip */}
        {activeData && activePoint && (
          <g
            transform={`translate(${Math.min(width - 140, Math.max(padL, activePoint.x - 56))}, ${Math.max(
              8,
              Math.min(activePoint.y, activeResolved.y) - 52
            )})`}
          >
            <rect
              width="126"
              height="48"
              rx="8"
              fill="rgba(8, 15, 36, 0.94)"
              stroke="rgba(56, 189, 248, 0.45)"
            />
            <text x="10" y="15" fill="#f8fafc" fontSize="10.5" fontWeight="600">
              {activeData.day}
            </text>
            <circle cx="13" cy="27" r="3" fill="#00d2ff" />
            <text x="21" y="30" fill="#cbd5e1" fontSize="10">
              Created: {activeData.created}
            </text>
            <circle cx="13" cy="40" r="3" fill="#8b5cf6" />
            <text x="21" y="43" fill="#cbd5e1" fontSize="10">
              Resolved: {activeData.resolved}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}

export function CategoryDonutChart({ data = [] }) {
  const radius = 52;
  const strokeWidth = 17;
  const circumference = 2 * Math.PI * radius;
  const total = data.reduce((acc, item) => acc + (item.count || 0), 0);

  let cumulativeOffset = 0;

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 22, flexWrap: 'wrap' }}>
      <div style={{ position: 'relative', width: 140, height: 140, flexShrink: 0 }}>
        <svg viewBox="0 0 140 140" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="rgba(30, 58, 110, 0.35)"
            strokeWidth={strokeWidth}
          />
          {total > 0 &&
            data.map((item) => {
              const fraction = item.count / total;
              const dash = fraction * circumference;
              const gap = circumference - dash;
              const offset = -cumulativeOffset;
              cumulativeOffset += dash;
              const color = CATEGORY_COLORS[item.category] || '#38bdf8';

              return (
                <circle
                  key={item.category}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${Math.max(0, dash - 2)} ${gap + 2}`}
                  strokeDashoffset={offset}
                  strokeLinecap="butt"
                />
              );
            })}
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <span style={{ fontSize: '1.15rem', fontWeight: 700, color: '#f8fafc' }}>
            {total.toLocaleString()}
          </span>
          <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>Tickets</span>
        </div>
      </div>

      <div style={{ flex: 1, minWidth: 140, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {data.map((item) => {
          const color = CATEGORY_COLORS[item.category] || '#38bdf8';
          return (
            <div
              key={item.category}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '0.84rem',
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#cbd5e1' }}>
                <span
                  style={{
                    width: 9,
                    height: 9,
                    borderRadius: '50%',
                    background: color,
                    boxShadow: `0 0 8px ${color}`,
                  }}
                />
                {item.category}
              </span>
              <span style={{ fontWeight: 600, color: '#f8fafc' }}>{item.percentage}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DepartmentBars({ data = [] }) {
  const barColors = ['#0ea5e9', '#3b82f6', '#8b5cf6', '#10b981', '#f59e0b'];
  if (data.length === 0) {
    return <p style={{ fontSize: '0.84rem', color: '#64748b' }}>No department ticket data yet.</p>;
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
      {data.map((dept, idx) => {
        const color = barColors[idx % barColors.length];
        return (
          <div key={dept.name} style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem' }}>
              <span style={{ color: '#cbd5e1', fontWeight: 500 }}>{dept.name}</span>
              <span style={{ color: '#f8fafc', fontWeight: 600 }}>{dept.percentage}%</span>
            </div>
            <div
              style={{
                height: 8,
                borderRadius: 999,
                background: 'rgba(15, 23, 42, 0.9)',
                border: '1px solid rgba(56, 189, 248, 0.14)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${Math.max(4, dept.percentage)}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: `linear-gradient(90deg, ${color}, #00d2ff)`,
                  boxShadow: `0 0 12px ${color}88`,
                  transition: 'width 0.4s ease',
                }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CircularGauge({ value = 0, max = 100, color = '#00d2ff', size = 66 }) {
  const radius = 26;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.min(1, Math.max(0, value / (max || 1)));
  const dash = pct * circumference;

  return (
    <svg width={size} height={size} viewBox="0 0 66 66" style={{ flexShrink: 0 }}>
      <circle
        cx="33"
        cy="33"
        r={radius}
        fill="none"
        stroke="rgba(30, 58, 110, 0.4)"
        strokeWidth="6"
      />
      <circle
        cx="33"
        cy="33"
        r={radius}
        fill="none"
        stroke={color}
        strokeWidth="6"
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circumference}`}
        transform="rotate(-90 33 33)"
      />
    </svg>
  );
}
