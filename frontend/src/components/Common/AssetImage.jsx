/**
 * Renders an illustration from `/assets/` so user-supplied PNG/SVG files
 * replace the placeholders automatically without code changes.
 */
import React, { useState } from 'react';

const ASSET_MAP = {
  'robot-hero': '/assets/robot-hero.svg',
  'ai-assistant': '/assets/ai-assistant.svg',
  'ai-insights': '/assets/ai-insights.svg',
};

export default function AssetImage({ name, alt, className = '', style = {} }) {
  const [errored, setErrored] = useState(false);
  const src = ASSET_MAP[name] || `/assets/${name}`;

  if (errored) {
    return (
      <div
        className={className}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 16,
          border: '1px dashed rgba(0, 210, 255, 0.4)',
          color: '#00d2ff',
          fontSize: '0.8rem',
          ...style,
        }}
      >
        {alt || 'Nexus AI'}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt || name}
      className={className}
      style={style}
      onError={() => setErrored(true)}
    />
  );
}
