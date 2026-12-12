/**
 * Admin-only Power BI integration routes: status inspection and manual "Push Now".
 */
import express from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { getPowerBIStatus, pushToPowerBI } from '../services/powerbi.service.js';

const router = express.Router();

router.use(authenticate, requireRole('Admin'));

/**
 * GET /api/integrations/powerbi/status
 * Returns Power BI configuration status, timer interval, and last push metadata.
 */
router.get('/status', async (_req, res, next) => {
  try {
    const status = await getPowerBIStatus();
    res.json(status);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/integrations/powerbi/push
 * Manual "Push Now" trigger running the incremental Power BI push on demand.
 */
router.post('/push', async (_req, res, next) => {
  try {
    const result = await pushToPowerBI({ trigger: 'manual' });
    const status = await getPowerBIStatus();
    res.json({ result, status });
  } catch (err) {
    next(err);
  }
});

export default router;
