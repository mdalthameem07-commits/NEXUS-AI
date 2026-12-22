/**
 * Fixed, pointer-events-none animated mesh-gradient backdrop + subtle SVG noise overlay.
 * Shared across AppShell, LandingPage, LoginPage, and SignupPage for visual continuity.
 */
import React from 'react';

export default function GlassBackdrop() {
  return (
    <div className="nexus-mesh-backdrop" aria-hidden="true">
      <div className="nexus-mesh-blob nexus-mesh-blob--cyan" />
      <div className="nexus-mesh-blob nexus-mesh-blob--blue" />
      <div className="nexus-mesh-blob nexus-mesh-blob--purple" />
      <div className="nexus-mesh-blob nexus-mesh-blob--magenta" />
      <div className="nexus-mesh-noise" />
    </div>
  );
}
