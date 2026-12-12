/**
 * Real network reachability and asset diagnostics engine for Technician Workspace.
 * Uses Node.js native dns, net, and fetch APIs with strict per-check timeouts.
 * Never executes shell commands or returns canned results.
 */
import dns from 'dns/promises';
import net from 'net';
import { performance } from 'perf_hooks';

const HOST_REGEX = /^[a-zA-Z0-9.:_-]{1,253}$/;

/**
 * Validates and normalizes a hostname or IP input to prevent malformed probes.
 */
export function sanitizeHost(rawHost) {
  if (typeof rawHost !== 'string') return null;
  const trimmed = rawHost.trim();
  if (!trimmed || !HOST_REGEX.test(trimmed)) return null;
  return trimmed;
}

/**
 * Wraps a promise with a strict timeout so individual checks cannot hang.
 */
function withTimeout(promise, timeoutMs, label) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`${label} timed out after ${timeoutMs}ms`);
      err.code = 'ETIMEDOUT';
      reject(err);
    }, timeoutMs);
  });

  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

/**
 * Performs a real TCP socket connection probe with DNS resolution.
 */
function tcpConnectProbe(targetAddress, port, timeoutMs) {
  return new Promise((resolve) => {
    const start = performance.now();
    const socket = net.createConnection({ host: targetAddress, port });
    let settled = false;

    const finish = (result) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(result);
    };

    socket.setTimeout(timeoutMs);

    socket.on('connect', () => {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      finish({ ok: true, latencyMs, reason: 'Connected' });
    });

    socket.on('timeout', () => {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      finish({ ok: false, timedOut: true, latencyMs, reason: `TCP connection timed out after ${timeoutMs}ms` });
    });

    socket.on('error', (err) => {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      finish({ ok: false, timedOut: false, latencyMs, reason: err.code ? `${err.code}: ${err.message}` : err.message });
    });
  });
}

/**
 * Remote Access reachability probe against a Technician-selected host and port.
 */
export async function probeRemoteAccess({ host, port = 443, timeoutMs = 3000 }) {
  const cleanHost = sanitizeHost(host);
  if (!cleanHost) {
    const err = new Error('Invalid target host format.');
    err.status = 400;
    throw err;
  }

  const numericPort = Number(port);
  if (!Number.isInteger(numericPort) || numericPort < 1 || numericPort > 65535) {
    const err = new Error('Port must be an integer between 1 and 65535.');
    err.status = 400;
    throw err;
  }

  const effectiveTimeout = Math.min(Math.max(Number(timeoutMs) || 3000, 300), 10000);
  const start = performance.now();
  const checkedAt = new Date().toISOString();

  // Step 1: DNS resolution (or direct IP check)
  let resolvedIp = cleanHost;
  if (!net.isIP(cleanHost)) {
    try {
      const lookup = await withTimeout(
        dns.lookup(cleanHost),
        effectiveTimeout,
        `DNS lookup for ${cleanHost}`
      );
      resolvedIp = lookup.address;
    } catch (err) {
      return {
        reachable: false,
        host: cleanHost,
        port: numericPort,
        resolvedIp: null,
        latencyMs: Number((performance.now() - start).toFixed(2)),
        reason: err.code === 'ETIMEDOUT' ? err.message : `DNS resolution failed (${err.code || err.message})`,
        checkedAt,
      };
    }
  }

  // Step 2: Real TCP reachability probe
  const tcpResult = await tcpConnectProbe(resolvedIp, numericPort, effectiveTimeout);
  return {
    reachable: tcpResult.ok,
    host: cleanHost,
    port: numericPort,
    resolvedIp,
    latencyMs: tcpResult.latencyMs,
    reason: tcpResult.ok ? 'Reachable (TCP handshake succeeded)' : tcpResult.reason,
    checkedAt,
  };
}

/**
 * Executes a single check defined on an asset record with its own timeout.
 */
async function executeSingleAssetCheck(asset, check) {
  const timeoutMs = Math.min(Math.max(Number(check.timeoutMs || asset.timeoutMs) || 2500, 250), 10000);
  const targetHost = sanitizeHost(check.host || asset.host);
  const start = performance.now();

  try {
    if (check.type === 'dns') {
      if (!targetHost) {
        return {
          id: check.id,
          label: check.label,
          type: check.type,
          target: check.host || asset.host,
          status: 'fail',
          latencyMs: 0,
          timeoutMs,
          detail: 'Invalid host configured on asset check.',
        };
      }
      if (net.isIP(targetHost)) {
        return {
          id: check.id,
          label: check.label,
          type: check.type,
          target: targetHost,
          status: 'pass',
          latencyMs: Number((performance.now() - start).toFixed(2)),
          timeoutMs,
          detail: `Direct IP ${targetHost} valid`,
        };
      }
      const res = await withTimeout(dns.lookup(targetHost), timeoutMs, check.label);
      return {
        id: check.id,
        label: check.label,
        type: check.type,
        target: targetHost,
        status: 'pass',
        latencyMs: Number((performance.now() - start).toFixed(2)),
        timeoutMs,
        detail: `Resolved ${targetHost} -> ${res.address}`,
      };
    }

    if (check.type === 'tcp') {
      const port = Number(check.port);
      if (!targetHost || !Number.isInteger(port) || port < 1 || port > 65535) {
        return {
          id: check.id,
          label: check.label,
          type: check.type,
          target: `${targetHost || 'invalid'}:${check.port}`,
          status: 'fail',
          latencyMs: 0,
          timeoutMs,
          detail: 'Invalid host or port configured on asset check.',
        };
      }

      let resolved = targetHost;
      if (!net.isIP(targetHost)) {
        const lookup = await withTimeout(dns.lookup(targetHost), timeoutMs, `${check.label} DNS`);
        resolved = lookup.address;
      }

      const probe = await tcpConnectProbe(resolved, port, timeoutMs);
      return {
        id: check.id,
        label: check.label,
        type: check.type,
        target: `${targetHost}:${port}`,
        status: probe.ok ? 'pass' : probe.timedOut ? 'timeout' : 'fail',
        latencyMs: probe.latencyMs,
        timeoutMs,
        detail: probe.ok ? `Port ${port} open (${probe.latencyMs}ms)` : probe.reason,
      };
    }

    if (check.type === 'http') {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(check.url, {
          method: 'GET',
          signal: controller.signal,
        });
        const latencyMs = Number((performance.now() - start).toFixed(2));
        return {
          id: check.id,
          label: check.label,
          type: check.type,
          target: check.url,
          status: response.ok ? 'pass' : 'fail',
          latencyMs,
          timeoutMs,
          detail: `HTTP ${response.status} ${response.statusText}`,
        };
      } catch (err) {
        const latencyMs = Number((performance.now() - start).toFixed(2));
        const timedOut = err.name === 'AbortError';
        return {
          id: check.id,
          label: check.label,
          type: check.type,
          target: check.url,
          status: timedOut ? 'timeout' : 'fail',
          latencyMs,
          timeoutMs,
          detail: timedOut ? `HTTP request timed out after ${timeoutMs}ms` : err.message,
        };
      } finally {
        clearTimeout(timer);
      }
    }

    return {
      id: check.id,
      label: check.label,
      type: check.type,
      target: targetHost || '-',
      status: 'fail',
      latencyMs: 0,
      timeoutMs,
      detail: `Unsupported check type "${check.type}"`,
    };
  } catch (err) {
    const latencyMs = Number((performance.now() - start).toFixed(2));
    return {
      id: check.id,
      label: check.label,
      type: check.type,
      target: targetHost || check.url || '-',
      status: err.code === 'ETIMEDOUT' ? 'timeout' : 'fail',
      latencyMs,
      timeoutMs,
      detail: err.message,
    };
  }
}

/**
 * Runs ALL diagnostic checks defined on the stored asset document.
 */
export async function runAssetDiagnostics(asset) {
  const checks = Array.isArray(asset.checks) ? asset.checks : [];
  const results = await Promise.all(checks.map((check) => executeSingleAssetCheck(asset, check)));

  const summary = {
    total: results.length,
    passed: results.filter((r) => r.status === 'pass').length,
    failed: results.filter((r) => r.status === 'fail').length,
    timedOut: results.filter((r) => r.status === 'timeout').length,
  };

  return {
    assetId: asset._id.toString(),
    assetName: asset.name,
    assetTag: asset.assetTag,
    host: asset.host,
    summary,
    checks: results,
    executedAt: new Date().toISOString(),
  };
}
