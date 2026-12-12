/**
 * Pure CSS/SVG graphic illustrations for the NEXUS AI landing page.
 * Zero external image assets are used:
 *  - HeroHorizonGlobe
 *  - CyberRobotWithTablet
 *  - CloudUploadGlowSvg
 *  - WireframeGlobeSvg
 *  - SkylineSilhouetteSvg
 *  - StylizedAvatar
 */
import React from 'react';

export function HeroHorizonGlobe() {
  return (
    <svg
      viewBox="0 0 1440 280"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: -2,
        width: '100%',
        height: 220,
        pointerEvents: 'none',
        zIndex: 0,
      }}
    >
      <defs>
        <radialGradient id="heroEarthFill" cx="50%" cy="125%" r="85%">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.32" />
          <stop offset="55%" stopColor="#1d4ed8" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#040814" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="horizonRim" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0" />
          <stop offset="25%" stopColor="#00d2ff" stopOpacity="0.65" />
          <stop offset="50%" stopColor="#7dd3fc" stopOpacity="0.95" />
          <stop offset="75%" stopColor="#00d2ff" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0" />
        </linearGradient>
        <filter id="horizonBlur" x="-10%" y="-40%" width="120%" height="180%">
          <feGaussianBlur stdDeviation="5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path d="M0 240 Q 720 35 1440 240 L 1440 280 L 0 280 Z" fill="url(#heroEarthFill)" />
      {/* Subtle cyber latitude/longitude grid */}
      <path
        d="M80 258 Q 720 82 1360 258"
        fill="none"
        stroke="#38bdf8"
        strokeOpacity="0.18"
        strokeDasharray="4 7"
      />
      <path
        d="M220 272 Q 720 132 1220 272"
        fill="none"
        stroke="#38bdf8"
        strokeOpacity="0.12"
        strokeDasharray="3 6"
      />
      <path
        d="M0 240 Q 720 35 1440 240"
        fill="none"
        stroke="url(#horizonRim)"
        strokeWidth="2.5"
        filter="url(#horizonBlur)"
      />
      {/* Network constellation nodes along horizon */}
      {[290, 460, 650, 820, 1020, 1180].map((cx, idx) => {
        const t = cx / 1440;
        const y = (1 - t) * (1 - t) * 240 + 2 * (1 - t) * t * 35 + t * t * 240;
        return (
          <g key={cx}>
            <circle cx={cx} cy={y + 18 + (idx % 2) * 14} r="2.6" fill="#00f2fe" opacity="0.75" />
          </g>
        );
      })}
    </svg>
  );
}

export function CyberRobotWithTablet() {
  return (
    <svg
      viewBox="0 0 380 420"
      fill="none"
      aria-label="Nexus AI Robotic Assistant holding tablet"
      style={{ width: '100%', maxWidth: 340, height: 'auto', display: 'block' }}
    >
      <defs>
        <radialGradient id="robotAura" cx="50%" cy="46%" r="48%">
          <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.42" />
          <stop offset="55%" stopColor="#2563eb" stopOpacity="0.18" />
          <stop offset="100%" stopColor="#040814" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="shellWhite" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e2e8f0" />
          <stop offset="55%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id="shellDark" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#1e293b" />
          <stop offset="100%" stopColor="#091126" />
        </linearGradient>
        <linearGradient id="tabletGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0ea5e9" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#1d4ed8" stopOpacity="0.88" />
        </linearGradient>
        <filter id="cyanGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      <circle cx="190" cy="200" r="175" fill="url(#robotAura)" />

      {/* Torso & Armored Shoulders */}
      <path
        d="M92 340 C98 258 134 228 190 228 C246 228 282 258 288 340 L264 388 L116 388 Z"
        fill="url(#shellWhite)"
        stroke="#38bdf8"
        strokeOpacity="0.55"
        strokeWidth="2"
      />
      <path
        d="M132 246 L248 246 L236 355 L144 355 Z"
        fill="url(#shellDark)"
        stroke="#0ea5e9"
        strokeOpacity="0.5"
        strokeWidth="1.5"
      />

      {/* Shoulder Joint Glows */}
      <circle cx="105" cy="272" r="22" fill="#0f172a" stroke="#00d2ff" strokeWidth="2.5" />
      <circle cx="105" cy="272" r="9" fill="#00f2fe" filter="url(#cyanGlow)" />
      <circle cx="275" cy="272" r="22" fill="#0f172a" stroke="#00d2ff" strokeWidth="2.5" />
      <circle cx="275" cy="272" r="9" fill="#00f2fe" filter="url(#cyanGlow)" />

      {/* Neck */}
      <rect x="168" y="196" width="44" height="34" rx="10" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.8" />
      <line x1="175" y1="208" x2="205" y2="208" stroke="#00d2ff" strokeWidth="2" />
      <line x1="175" y1="218" x2="205" y2="218" stroke="#00d2ff" strokeOpacity="0.6" strokeWidth="2" />

      {/* Robot Helmet & Visor */}
      <rect x="122" y="72" width="136" height="128" rx="52" fill="url(#shellWhite)" stroke="#7dd3fc" strokeWidth="2.2" />
      <rect x="136" y="106" width="108" height="62" rx="28" fill="#030712" stroke="#00d2ff" strokeWidth="2" />
      {/* Glowing Cyber Eyes */}
      <ellipse cx="166" cy="136" rx="13" ry="8" fill="#00f2fe" filter="url(#cyanGlow)" />
      <ellipse cx="214" cy="136" rx="13" ry="8" fill="#00f2fe" filter="url(#cyanGlow)" />
      {/* Smile / Voice Line */}
      <path d="M174 156 Q 190 163 206 156" stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round" />

      {/* Headset Ear Pods */}
      <circle cx="118" cy="136" r="18" fill="#09132c" stroke="#00f2fe" strokeWidth="3" filter="url(#cyanGlow)" />
      <circle cx="118" cy="136" r="7" fill="#00f2fe" />
      <circle cx="262" cy="136" r="18" fill="#09132c" stroke="#00f2fe" strokeWidth="3" filter="url(#cyanGlow)" />
      <circle cx="262" cy="136" r="7" fill="#00f2fe" />
      <path d="M122 108 Q 190 48 258 108" stroke="#0ea5e9" strokeWidth="4" strokeLinecap="round" fill="none" />

      {/* Forearms Holding Holographic Tablet */}
      <path d="M98 286 L122 336 L148 326 L128 278 Z" fill="url(#shellWhite)" stroke="#38bdf8" strokeWidth="1.5" />
      <path d="M282 286 L258 336 L232 326 L252 278 Z" fill="url(#shellWhite)" stroke="#38bdf8" strokeWidth="1.5" />

      {/* Glowing Holographic Tablet */}
      <rect
        x="128"
        y="252"
        width="134"
        height="98"
        rx="12"
        fill="url(#tabletGrad)"
        stroke="#7dd3fc"
        strokeWidth="2.5"
        filter="url(#cyanGlow)"
      />
      <rect x="135" y="259" width="120" height="84" rx="8" fill="#04122e" fillOpacity="0.86" />
      <text x="195" y="294" textAnchor="middle" fill="#ffffff" fontFamily="Inter, sans-serif" fontWeight="800" fontSize="15">
        NEXUS <tspan fill="#00f2fe">AI</tspan>
      </text>
      <text x="195" y="311" textAnchor="middle" fill="#bae6fd" fontFamily="Inter, sans-serif" fontSize="8.5">
        Your Smart IT Assistant
      </text>
      {/* Waveform */}
      <path
        d="M158 328 H172 L178 320 L184 334 L190 317 L196 333 L202 323 L208 328 H232"
        stroke="#00f2fe"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      {/* Robotic Fingers Gripping Tablet */}
      <rect x="122" y="294" width="14" height="24" rx="5" fill="#e2e8f0" stroke="#0ea5e9" strokeWidth="1.5" />
      <rect x="254" y="294" width="14" height="24" rx="5" fill="#e2e8f0" stroke="#0ea5e9" strokeWidth="1.5" />
    </svg>
  );
}

export function CloudUploadGlowSvg() {
  return (
    <svg viewBox="0 0 180 140" fill="none" aria-hidden="true" style={{ width: 150, height: 118 }}>
      <defs>
        <filter id="cloudNeon" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="5" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path
        d="M46 108 H134 C150 108 162 96 162 81 C162 67 152 56 138 54 C133 34 114 20 92 20 C67 20 47 38 44 62 C30 65 20 76 20 89 C20 100 31 108 46 108 Z"
        fill="rgba(14, 165, 233, 0.12)"
        stroke="#00d2ff"
        strokeWidth="3"
        filter="url(#cloudNeon)"
      />
      <path
        d="M91 90 V50 M75 66 L91 50 L107 66"
        stroke="#7dd3fc"
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter="url(#cloudNeon)"
      />
    </svg>
  );
}

export function WireframeGlobeSvg() {
  return (
    <svg viewBox="0 0 190 190" fill="none" aria-hidden="true" style={{ width: 170, height: 170 }}>
      <defs>
        <radialGradient id="wg" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#00d2ff" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#040814" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="95" cy="95" r="90" fill="url(#wg)" />
      <circle cx="95" cy="95" r="68" stroke="#38bdf8" strokeOpacity="0.48" strokeWidth="1.5" />
      <ellipse cx="95" cy="95" rx="34" ry="68" stroke="#00d2ff" strokeOpacity="0.4" strokeDasharray="4 4" />
      <ellipse cx="95" cy="95" rx="68" ry="26" stroke="#00d2ff" strokeOpacity="0.4" strokeDasharray="4 4" />
      <ellipse cx="95" cy="95" rx="68" ry="48" stroke="#38bdf8" strokeOpacity="0.25" />
      <line x1="27" y1="95" x2="163" y2="95" stroke="#00d2ff" strokeOpacity="0.4" />
      <line x1="95" y1="27" x2="95" y2="163" stroke="#00d2ff" strokeOpacity="0.4" />
      {[
        [62, 68], [126, 62], [75, 118], [132, 115], [95, 50], [108, 92],
      ].map(([cx, cy], idx) => (
        <circle key={idx} cx={cx} cy={cy} r="3" fill="#00f2fe" />
      ))}
    </svg>
  );
}

export function SkylineSilhouetteSvg() {
  return (
    <svg
      viewBox="0 0 600 130"
      preserveAspectRatio="none"
      aria-hidden="true"
      style={{
        position: 'absolute',
        right: 0,
        bottom: 0,
        width: '55%',
        maxWidth: 620,
        height: 110,
        pointerEvents: 'none',
        opacity: 0.65,
      }}
    >
      <defs>
        <linearGradient id="skylineFill" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#0f172a" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <path
        d="M40 130 V95 H68 V74 H88 V130 H104 V58 H134 V40 H150 V58 H172 V130 H188 V80 H218 V130 H234 V46 H266 V24 H274 V46 H294 V130 H314 V68 H350 V130 H368 V34 H396 V18 H406 V34 H424 V130 H446 V72 H478 V130 H498 V52 H534 V130 H552 V82 H584 V130 Z"
        fill="url(#skylineFill)"
        stroke="#7dd3fc"
        strokeOpacity="0.35"
      />
      {/* Lit building windows */}
      {[114, 124, 134, 244, 256, 378, 388, 508, 520].map((x, idx) => (
        <rect key={x} x={x} y={64 + (idx % 3) * 12} width="5" height="6" fill="#7dd3fc" opacity="0.65" />
      ))}
    </svg>
  );
}

export function StylizedAvatar({ initials, bgGradient }) {
  return (
    <div
      style={{
        width: 40,
        height: 40,
        borderRadius: '50%',
        background: bgGradient || 'linear-gradient(135deg, #0ea5e9, #2563eb)',
        border: '2px solid rgba(125, 211, 252, 0.75)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        fontSize: '0.78rem',
        fontWeight: 700,
        color: '#ffffff',
        flexShrink: 0,
        boxShadow: '0 0 12px rgba(14, 165, 233, 0.35)',
      }}
    >
      {initials}
    </div>
  );
}
