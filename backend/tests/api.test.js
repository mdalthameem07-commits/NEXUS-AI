/**
 * Backend unit & integration tests using Node's built-in test runner.
 * Tests schema validation, real Remote Access probes, real Run Diagnostics
 * with per-check timeouts, and Power BI disabled-by-default behavior.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import http from 'node:http';
import {
  validateTicketCreateInput,
  validateDepartmentInput,
  validateUserInput,
  TICKET_CATEGORIES,
} from '../src/services/validation.service.js';
import { probeRemoteAccess, runAssetDiagnostics } from '../src/services/diagnostics.service.js';
import { isPowerBIConfigured, pushToPowerBI } from '../src/services/powerbi.service.js';

test('Ticket categories are strictly Hardware, Software, Network, Security', () => {
  assert.deepEqual(TICKET_CATEGORIES, ['Hardware', 'Software', 'Network', 'Security']);
  const badCat = validateTicketCreateInput({
    title: 'Test ticket',
    category: 'Other',
    priority: 'High',
    description: 'Testing category validation',
  });
  assert.equal(badCat.length, 1);

  const ok = validateTicketCreateInput({
    title: 'Test ticket',
    category: 'Software',
    priority: 'High',
    description: 'Valid ticket payload',
  });
  assert.equal(ok.length, 0);
});

test('User and department validation catches invalid inputs', () => {
  assert.ok(validateDepartmentInput({ name: 'A' }).length > 0);
  assert.equal(validateDepartmentInput({ name: 'IT Support', description: 'Desk' }).length, 0);

  const badUser = validateUserInput({
    name: 'A',
    email: 'not-an-email',
    password: '123',
    role: 'SuperAdmin',
    departmentId: 'invalid',
  });
  assert.equal(badUser.length, 5);
});

test('Remote Access performs real TCP probe against live and closed local ports', async () => {
  const server = net.createServer((socket) => socket.end());
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  try {
    const liveResult = await probeRemoteAccess({ host: '127.0.0.1', port, timeoutMs: 2000 });
    assert.equal(liveResult.reachable, true);
    assert.equal(liveResult.resolvedIp, '127.0.0.1');
    assert.equal(typeof liveResult.latencyMs, 'number');

    await new Promise((resolve) => server.close(resolve));

    const closedResult = await probeRemoteAccess({ host: '127.0.0.1', port, timeoutMs: 1500 });
    assert.equal(closedResult.reachable, false);
    assert.ok(closedResult.reason.length > 0);
  } finally {
    if (server.listening) {
      await new Promise((resolve) => server.close(resolve));
    }
  }
});

test('Run Diagnostics runs all asset checks and enforces per-check timeouts', async () => {
  const httpServer = http.createServer((req, res) => {
    if (req.url === '/slow') {
      setTimeout(() => {
        res.writeHead(200);
        res.end('ok');
      }, 1500);
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok' }));
  });

  await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const { port } = httpServer.address();

  try {
    const asset = {
      _id: '507f1f77bcf86cd799439011',
      assetTag: 'AST-TEST',
      name: 'Test Node',
      host: '127.0.0.1',
      timeoutMs: 1000,
      checks: [
        { id: 'c1', label: 'Local DNS', type: 'dns', host: 'localhost', timeoutMs: 1000 },
        { id: 'c2', label: 'TCP Port', type: 'tcp', host: '127.0.0.1', port, timeoutMs: 1000 },
        { id: 'c3', label: 'Fast HTTP', type: 'http', url: `http://127.0.0.1:${port}/fast`, timeoutMs: 1000 },
        { id: 'c4', label: 'Slow HTTP Timeout', type: 'http', url: `http://127.0.0.1:${port}/slow`, timeoutMs: 300 },
      ],
    };

    const report = await runAssetDiagnostics(asset);
    assert.equal(report.summary.total, 4);
    assert.equal(report.summary.passed, 3);
    assert.equal(report.summary.timedOut, 1);
    assert.equal(report.checks[3].status, 'timeout');
  } finally {
    await new Promise((resolve) => httpServer.close(resolve));
  }
});

test('Power BI push stays disabled when credentials are absent', async () => {
  assert.equal(isPowerBIConfigured(), false);
  const res = await pushToPowerBI({ trigger: 'test' });
  assert.equal(res.pushed, false);
  assert.equal(res.disabled, true);
});
