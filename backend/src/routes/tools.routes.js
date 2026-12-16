/**
 * Technician Workspace tools routes: Remote Access reachability probe and
 * asset-driven Run Diagnostics. Restricted to Technician and Admin roles.
 */
import express from 'express';
import { getDB } from '../config/db.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { createRateLimiter } from '../middleware/rateLimit.js';
import { probeRemoteAccess, runAssetDiagnostics } from '../services/diagnostics.service.js';
import { toObjectId } from '../services/validation.service.js';

const router = express.Router();
const toolsRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 25,
  keyGenerator: (req) => `tools:${req.user?._id?.toString() || req.ip}`,
  message: 'Too many diagnostic or probe requests. Please wait a minute before retrying.',
});

// All workspace diagnostic tools require Technician or Admin role
router.use(authenticate, requireRole('Technician', 'Admin'));

/**
 * GET /api/tools/assets
 * Lists stored asset/device records available for Run Diagnostics and Remote Access target selection.
 */
router.get('/assets', async (_req, res, next) => {
  try {
    const db = getDB();
    const assets = await db.collection('assets').find({}).sort({ assetTag: 1 }).toArray();
    const departments = await db.collection('departments').find({}).toArray();
    const deptMap = new Map(departments.map((d) => [d._id.toString(), d.name]));

    res.json({
      assets: assets.map((a) => ({
        _id: a._id.toString(),
        assetTag: a.assetTag,
        name: a.name,
        host: a.host,
        defaultPort: a.defaultPort || 443,
        type: a.type || 'Server',
        departmentName: a.departmentId ? (deptMap.get(a.departmentId.toString()) || 'IT Support') : 'IT Support',
        timeoutMs: a.timeoutMs || 2500,
        checkCount: Array.isArray(a.checks) ? a.checks.length : 0,
        checkLabels: Array.isArray(a.checks) ? a.checks.map((c) => c.label) : [],
      })),
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/tools/remote-access
 * Performs a real DNS + TCP reachability probe against a Technician-selected host and port.
 */
router.post('/remote-access', toolsRateLimiter, async (req, res, next) => {
  try {
    const { host, port = 443, timeoutMs = 3000 } = req.body || {};
    const result = await probeRemoteAccess({ host, port, timeoutMs });

    const db = getDB();
    await db.collection('diagnostic_logs').insertOne({
      tool: 'Remote Access',
      target: `${result.host}:${result.port}`,
      status: result.reachable ? 'Reachable' : 'Unreachable',
      detail: `${result.reason} (${result.latencyMs}ms)`,
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: req.user.role,
      createdAt: new Date(),
    });

    res.json({ result });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/tools/diagnostics
 * Runs ALL checks defined on the selected asset/device record in MongoDB with per-check timeouts.
 */
router.post('/diagnostics', toolsRateLimiter, async (req, res, next) => {
  try {
    const { assetId } = req.body || {};
    const objId = toObjectId(assetId);
    if (!objId) {
      return res.status(400).json({ error: 'A valid assetId is required.' });
    }

    const db = getDB();
    const asset = await db.collection('assets').findOne({ _id: objId });
    if (!asset) {
      return res.status(404).json({ error: 'Asset record not found.' });
    }

    const report = await runAssetDiagnostics(asset);

    await db.collection('diagnostic_logs').insertOne({
      tool: 'Run Diagnostics',
      target: `${asset.assetTag} (${asset.host})`,
      status: `${report.summary.passed}/${report.summary.total} Passed`,
      detail: report.checks.map((c) => `${c.label}: ${c.status}`).join(' | '),
      actorId: req.user._id,
      actorName: req.user.name,
      actorRole: req.user.role,
      createdAt: new Date(),
    });

    res.json({ report });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/tools/logs
 * Returns recent Remote Access and Run Diagnostics execution logs.
 */
router.get('/logs', async (_req, res, next) => {
  try {
    const db = getDB();
    const logs = await db
      .collection('diagnostic_logs')
      .find({})
      .sort({ createdAt: -1 })
      .limit(30)
      .toArray();

    res.json({
      logs: logs.map((l) => ({
        _id: l._id.toString(),
        tool: l.tool,
        target: l.target,
        status: l.status,
        detail: l.detail,
        actorName: l.actorName,
        actorRole: l.actorRole,
        createdAt: l.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

export default router;
