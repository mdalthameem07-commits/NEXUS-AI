/**
 * Live Dashboard and Analytics aggregation routes.
 * Computes all KPIs, trends, category slices, department rankings, SLA rates,
 * response times, and satisfaction scores directly from MongoDB ticket data,
 * strictly scoped by the authenticated user's role.
 */
import express from 'express';
import { getDB } from '../config/db.js';
import { authenticate } from '../middleware/auth.js';
import { TICKET_CATEGORIES, TICKET_PRIORITIES, toObjectId } from '../services/validation.service.js';

const router = express.Router();

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function getScopeMatch(user) {
  if (user.role === 'Admin') return {};
  if (user.role === 'Technician') return { assignedTo: user._id };
  return { createdBy: user._id };
}

function calcPercentChange(current, previous) {
  if (!previous) return current > 0 ? 100 : 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

/**
 * Computes day-of-week Created vs Resolved series (Mon..Sun) from tickets.
 */
async function buildWeeklyTrendSeries(db, scopeMatch, sinceDate = null) {
  const match = sinceDate ? { ...scopeMatch, createdAt: { $gte: sinceDate } } : scopeMatch;

  const [createdByDay, resolvedByDay] = await Promise.all([
    db.collection('tickets')
      .aggregate([
        { $match: match },
        { $project: { isoDay: { $isoDayOfWeek: '$createdAt' } } },
        { $group: { _id: '$isoDay', count: { $sum: 1 } } },
      ])
      .toArray(),
    db.collection('tickets')
      .aggregate([
        {
          $match: {
            ...scopeMatch,
            resolvedAt: { $ne: null, ...(sinceDate ? { $gte: sinceDate } : {}) },
          },
        },
        { $project: { isoDay: { $isoDayOfWeek: '$resolvedAt' } } },
        { $group: { _id: '$isoDay', count: { $sum: 1 } } },
      ])
      .toArray(),
  ]);

  const createdMap = new Map(createdByDay.map((d) => [d._id, d.count]));
  const resolvedMap = new Map(resolvedByDay.map((d) => [d._id, d.count]));

  return DAY_LABELS.map((label, idx) => {
    const isoDay = idx + 1; // 1 = Mon .. 7 = Sun
    return {
      day: label,
      created: createdMap.get(isoDay) || 0,
      resolved: resolvedMap.get(isoDay) || 0,
    };
  });
}

/**
 * GET /api/analytics/dashboard
 * Live metrics for Dashboard screen, scoped by role and optional range.
 */
router.get('/dashboard', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const scopeMatch = getScopeMatch(req.user);
    const range = req.query.range || 'all';
    const now = new Date();
    const msPerDay = 24 * 60 * 60 * 1000;

    let rangeFilter = scopeMatch;
    if (range === '7d') {
      rangeFilter = { ...scopeMatch, createdAt: { $gte: new Date(now.getTime() - 7 * msPerDay) } };
    } else if (range === '30d') {
      rangeFilter = { ...scopeMatch, createdAt: { $gte: new Date(now.getTime() - 30 * msPerDay) } };
    }

    const d30Start = new Date(now.getTime() - 30 * msPerDay);
    const d60Start = new Date(now.getTime() - 60 * msPerDay);
    const d7Start = new Date(now.getTime() - 7 * msPerDay);
    const d14Start = new Date(now.getTime() - 14 * msPerDay);

    const [
      totalsAgg,
      current30Agg,
      prev30Agg,
      thisWeekCount,
      prevWeekCount,
      categoryAgg,
      deptAgg,
      departments,
      trendSeries,
    ] = await Promise.all([
      db.collection('tickets')
        .aggregate([
          { $match: rangeFilter },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              open: {
                $sum: { $cond: [{ $in: ['$status', ['Open', 'In Progress', 'On Hold']] }, 1, 0] },
              },
              resolved: {
                $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] },
              },
              avgResolutionMs: {
                $avg: {
                  $cond: [
                    { $and: [{ $ne: ['$resolvedAt', null] }, { $in: ['$status', ['Resolved', 'Closed']] }] },
                    { $subtract: ['$resolvedAt', '$createdAt'] },
                    null,
                  ],
                },
              },
            },
          },
        ])
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: { ...scopeMatch, createdAt: { $gte: d30Start } } },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              open: { $sum: { $cond: [{ $in: ['$status', ['Open', 'In Progress', 'On Hold']] }, 1, 0] } },
              resolved: { $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] } },
              avgResMs: {
                $avg: {
                  $cond: [
                    { $ne: ['$resolvedAt', null] },
                    { $subtract: ['$resolvedAt', '$createdAt'] },
                    null,
                  ],
                },
              },
            },
          },
        ])
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: { ...scopeMatch, createdAt: { $gte: d60Start, $lt: d30Start } } },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              open: { $sum: { $cond: [{ $in: ['$status', ['Open', 'In Progress', 'On Hold']] }, 1, 0] } },
              resolved: { $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] } },
              avgResMs: {
                $avg: {
                  $cond: [
                    { $ne: ['$resolvedAt', null] },
                    { $subtract: ['$resolvedAt', '$createdAt'] },
                    null,
                  ],
                },
              },
            },
          },
        ])
        .toArray(),
      db.collection('tickets').countDocuments({ ...scopeMatch, createdAt: { $gte: d7Start } }),
      db.collection('tickets').countDocuments({ ...scopeMatch, createdAt: { $gte: d14Start, $lt: d7Start } }),
      db.collection('tickets')
        .aggregate([
          { $match: rangeFilter },
          { $group: { _id: '$category', count: { $sum: 1 } } },
        ])
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: rangeFilter },
          { $group: { _id: '$departmentId', count: { $sum: 1 } } },
          { $sort: { count: -1 } },
        ])
        .toArray(),
      db.collection('departments').find({}).toArray(),
      buildWeeklyTrendSeries(
        db,
        scopeMatch,
        range === '7d' ? d7Start : range === '30d' ? d30Start : null
      ),
    ]);

    const t = totalsAgg[0] || { total: 0, open: 0, resolved: 0, avgResolutionMs: 0 };
    const cur30 = current30Agg[0] || { total: 0, open: 0, resolved: 0, avgResMs: 0 };
    const prv30 = prev30Agg[0] || { total: 0, open: 0, resolved: 0, avgResMs: 0 };

    const avgResolutionHours = t.avgResolutionMs
      ? Number((t.avgResolutionMs / (1000 * 60 * 60)).toFixed(1))
      : 0;

    // Category breakdown strictly across the 4 official categories
    const catCountMap = new Map(categoryAgg.map((c) => [c._id, c.count]));
    const totalForPct = t.total || 1;
    const categoryBreakdown = TICKET_CATEGORIES.map((category) => {
      const count = catCountMap.get(category) || 0;
      return {
        category,
        count,
        percentage: t.total > 0 ? Math.round((count / totalForPct) * 100) : 0,
      };
    });

    // Department breakdown referencing managed departments table
    const deptNameMap = new Map(departments.map((d) => [d._id.toString(), d.name]));
    const departmentBreakdown = deptAgg
      .map((d) => {
        const idStr = d._id ? d._id.toString() : null;
        return {
          departmentId: idStr,
          name: idStr ? (deptNameMap.get(idStr) || 'Unassigned') : 'Unassigned',
          count: d.count,
          percentage: t.total > 0 ? Math.round((d.count / totalForPct) * 100) : 0,
        };
      })
      .slice(0, 5);

    const weekDeltaPct = prevWeekCount > 0
      ? Math.round(((thisWeekCount - prevWeekCount) / prevWeekCount) * 100)
      : thisWeekCount > 0
        ? 100
        : 0;

    const insightMessage = weekDeltaPct >= 0
      ? `Ticket volume is ${weekDeltaPct}% higher this week.`
      : `Ticket volume is ${Math.abs(weekDeltaPct)}% lower this week.`;

    res.json({
      role: req.user.role,
      kpis: {
        totalTickets: t.total,
        openTickets: t.open,
        resolvedTickets: t.resolved,
        avgResolutionHours,
        trends: {
          totalPct: calcPercentChange(cur30.total, prv30.total),
          openPct: calcPercentChange(cur30.open, prv30.open),
          resolvedPct: calcPercentChange(cur30.resolved, prv30.resolved),
          avgResolutionPct: calcPercentChange(cur30.avgResMs || 0, prv30.avgResMs || 0),
        },
      },
      trendSeries,
      categoryBreakdown,
      departmentBreakdown,
      aiInsights: {
        weekDeltaPct,
        thisWeekCount,
        prevWeekCount,
        message: insightMessage,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/analytics/reports
 * Live metrics for Analytics & Reports screen, scoped by role, date range, and optional departmentId.
 */
router.get('/reports', authenticate, async (req, res, next) => {
  try {
    const db = getDB();
    const scopeMatch = getScopeMatch(req.user);
    const range = req.query.range || 'all';
    const rawDeptId = req.query.departmentId || 'all';
    const now = new Date();
    const msPerDay = 24 * 60 * 60 * 1000;

    let baseFilter = { ...scopeMatch };
    if (rawDeptId && rawDeptId !== 'all') {
      const deptObjId = toObjectId(rawDeptId);
      if (deptObjId) {
        baseFilter.departmentId = deptObjId;
      }
    }

    let rangeDays = null;
    if (range === '7d') rangeDays = 7;
    else if (range === '30d') rangeDays = 30;
    else if (range === '90d') rangeDays = 90;

    const sinceDate = rangeDays ? new Date(now.getTime() - rangeDays * msPerDay) : null;
    const prevStart = rangeDays ? new Date(now.getTime() - rangeDays * 2 * msPerDay) : new Date(now.getTime() - 60 * msPerDay);
    const curStart = sinceDate || new Date(now.getTime() - 30 * msPerDay);

    const rangeFilter = sinceDate ? { ...baseFilter, createdAt: { $gte: sinceDate } } : baseFilter;
    const curPeriodFilter = { ...baseFilter, createdAt: { $gte: curStart } };
    const prevPeriodFilter = { ...baseFilter, createdAt: { $gte: prevStart, $lt: curStart } };

    const [
      metricsAgg,
      curPeriodAgg,
      prevPeriodAgg,
      categoryAgg,
      priorityAgg,
      deptAgg,
      departments,
      performanceOverview,
      agentAgg,
      techniciansList,
      hourAgg,
      aiConvDocs,
    ] = await Promise.all([
      db.collection('tickets')
        .aggregate([
          { $match: rangeFilter },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              open: { $sum: { $cond: [{ $eq: ['$status', 'Open'] }, 1, 0] } },
              inProgress: { $sum: { $cond: [{ $eq: ['$status', 'In Progress'] }, 1, 0] } },
              onHold: { $sum: { $cond: [{ $eq: ['$status', 'On Hold'] }, 1, 0] } },
              pending: {
                $sum: { $cond: [{ $in: ['$status', ['Open', 'In Progress', 'On Hold']] }, 1, 0] },
              },
              resolved: {
                $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] },
              },
              slaMet: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ['$status', ['Resolved', 'Closed']] },
                        { $ne: ['$resolvedAt', null] },
                        { $lte: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 24 * 60 * 60 * 1000] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              fastResolved: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ['$status', ['Resolved', 'Closed']] },
                        { $ne: ['$resolvedAt', null] },
                        { $lte: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 4 * 60 * 60 * 1000] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              avgResponseMs: {
                $avg: {
                  $cond: [
                    { $ne: ['$firstResponseAt', null] },
                    { $subtract: ['$firstResponseAt', '$createdAt'] },
                    null,
                  ],
                },
              },
              avgResolutionMs: {
                $avg: {
                  $cond: [
                    { $and: [{ $ne: ['$resolvedAt', null] }, { $in: ['$status', ['Resolved', 'Closed']] }] },
                    { $subtract: ['$resolvedAt', '$createdAt'] },
                    null,
                  ],
                },
              },
              avgRating: {
                $avg: {
                  $cond: [{ $ne: ['$rating', null] }, '$rating', null],
                },
              },
            },
          },
        ])
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: curPeriodFilter },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              resolved: { $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] } },
              pending: { $sum: { $cond: [{ $in: ['$status', ['Open', 'In Progress', 'On Hold']] }, 1, 0] } },
              slaMet: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ['$status', ['Resolved', 'Closed']] },
                        { $ne: ['$resolvedAt', null] },
                        { $lte: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 24 * 60 * 60 * 1000] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              avgRespMs: {
                $avg: { $cond: [{ $ne: ['$firstResponseAt', null] }, { $subtract: ['$firstResponseAt', '$createdAt'] }, null] },
              },
            },
          },
        ])
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: prevPeriodFilter },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              resolved: { $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] } },
              pending: { $sum: { $cond: [{ $in: ['$status', ['Open', 'In Progress', 'On Hold']] }, 1, 0] } },
              slaMet: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ['$status', ['Resolved', 'Closed']] },
                        { $ne: ['$resolvedAt', null] },
                        { $lte: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 24 * 60 * 60 * 1000] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              avgRespMs: {
                $avg: { $cond: [{ $ne: ['$firstResponseAt', null] }, { $subtract: ['$firstResponseAt', '$createdAt'] }, null] },
              },
            },
          },
        ])
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: rangeFilter },
          { $group: { _id: '$category', count: { $sum: 1 } } },
        ])
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: rangeFilter },
          { $group: { _id: '$priority', count: { $sum: 1 } } },
        ])
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: rangeFilter },
          {
            $group: {
              _id: '$departmentId',
              total: { $sum: 1 },
              resolved: {
                $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] },
              },
              avgResMs: {
                $avg: {
                  $cond: [
                    { $ne: ['$resolvedAt', null] },
                    { $subtract: ['$resolvedAt', '$createdAt'] },
                    null,
                  ],
                },
              },
            },
          },
          { $sort: { total: -1 } },
        ])
        .toArray(),
      db.collection('departments').find({}).sort({ name: 1 }).toArray(),
      buildWeeklyTrendSeries(db, baseFilter, sinceDate),
      db.collection('tickets')
        .aggregate([
          { $match: { ...rangeFilter, assignedTo: { $ne: null } } },
          {
            $group: {
              _id: '$assignedTo',
              totalAssigned: { $sum: 1 },
              resolvedCount: { $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] } },
              slaMetCount: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ['$status', ['Resolved', 'Closed']] },
                        { $ne: ['$resolvedAt', null] },
                        { $lte: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 24 * 60 * 60 * 1000] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          { $sort: { resolvedCount: -1, totalAssigned: -1 } },
        ])
        .toArray(),
      db.collection('users')
        .find({ role: { $in: ['Technician', 'Admin'] } }, { projection: { name: 1, role: 1 } })
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: rangeFilter },
          { $project: { hr: { $hour: '$createdAt' } } },
          { $group: { _id: '$hr', count: { $sum: 1 } } },
        ])
        .toArray(),
      db.collection('ai_conversations')
        .find({}, { projection: { messages: 1 } })
        .toArray(),
    ]);

    const m = metricsAgg[0] || {
      total: 0,
      open: 0,
      inProgress: 0,
      onHold: 0,
      pending: 0,
      resolved: 0,
      slaMet: 0,
      fastResolved: 0,
      avgResponseMs: 0,
      avgResolutionMs: 0,
      avgRating: 0,
    };

    const cur = curPeriodAgg[0] || { total: 0, resolved: 0, pending: 0, slaMet: 0, avgRespMs: 0 };
    const prv = prevPeriodAgg[0] || { total: 0, resolved: 0, pending: 0, slaMet: 0, avgRespMs: 0 };

    const resolutionRate = m.resolved > 0
      ? Number(((m.slaMet / m.resolved) * 100).toFixed(1))
      : 0;
    const avgResponseMinutes = m.avgResponseMs
      ? Math.round(m.avgResponseMs / (1000 * 60))
      : 0;
    const avgResolutionHours = m.avgResolutionMs
      ? Number((m.avgResolutionMs / (1000 * 60 * 60)).toFixed(1))
      : 0;
    const customerSatisfaction = m.avgRating
      ? Number(m.avgRating.toFixed(1))
      : 0;
    const breachedTickets = Math.max(0, m.resolved - m.slaMet);

    // Live AI-assisted metrics derived from fast-resolved tickets and active AI assistant sessions
    const aiChatTurnCount = aiConvDocs.reduce(
      (sum, doc) => sum + ((doc.messages || []).filter((msg) => msg.role === 'user').length),
      0
    );
    const aiHandledTickets = Math.min(m.total, m.fastResolved + aiChatTurnCount);
    const aiResolutionRate = m.resolved > 0
      ? Number(((m.fastResolved / m.resolved) * 100).toFixed(1))
      : 0;

    const curSlaPct = cur.resolved > 0 ? (cur.slaMet / cur.resolved) * 100 : 0;
    const prvSlaPct = prv.resolved > 0 ? (prv.slaMet / prv.resolved) * 100 : 0;

    const totalSafe = m.total || 1;
    const pct = (val) => (m.total > 0 ? Number(((val / totalSafe) * 100).toFixed(1)) : 0);

    const statusBreakdown = {
      open: m.open,
      openPct: pct(m.open),
      inProgress: m.inProgress + m.onHold,
      inProgressPct: pct(m.inProgress + m.onHold),
      resolved: m.resolved,
      resolvedPct: pct(m.resolved),
      onHold: m.onHold,
      onHoldPct: pct(m.onHold),
    };

    const catCountMap = new Map(categoryAgg.map((c) => [c._id, c.count]));
    const topCategories = TICKET_CATEGORIES.map((category) => {
      const count = catCountMap.get(category) || 0;
      return {
        category,
        count,
        percentage: m.total > 0 ? Number(((count / m.total) * 100).toFixed(1)) : 0,
      };
    }).sort((a, b) => b.count - a.count);

    const prioMap = new Map(priorityAgg.map((p) => [p._id, p.count]));
    const priorityBreakdown = TICKET_PRIORITIES.map((priority) => {
      const count = prioMap.get(priority) || 0;
      return {
        priority,
        count,
        percentage: m.total > 0 ? Number(((count / m.total) * 100).toFixed(1)) : 0,
      };
    });

    const deptNameMap = new Map(departments.map((d) => [d._id.toString(), d.name]));
    const departmentPerformance = deptAgg.map((d) => ({
      departmentId: d._id ? d._id.toString() : null,
      name: d._id ? (deptNameMap.get(d._id.toString()) || 'Unassigned') : 'Unassigned',
      totalTickets: d.total,
      resolvedTickets: d.resolved,
      avgResolutionHours: d.avgResMs ? Number((d.avgResMs / (1000 * 60 * 60)).toFixed(1)) : 0,
    }));

    const userMap = new Map(techniciansList.map((u) => [u._id.toString(), u]));
    const agentPerformance = agentAgg
      .map((row) => {
        const u = row._id ? userMap.get(row._id.toString()) : null;
        const rate = row.totalAssigned > 0
          ? Number(((row.resolvedCount / row.totalAssigned) * 100).toFixed(1))
          : 0;
        return {
          userId: row._id?.toString(),
          name: u?.name || 'Technician',
          totalAssigned: row.totalAssigned,
          resolvedCount: row.resolvedCount,
          slaMetCount: row.slaMetCount,
          resolutionRate: rate,
        };
      })
      .sort((a, b) => b.resolutionRate - a.resolutionRate || b.resolvedCount - a.resolvedCount)
      .slice(0, 4);

    // Compute workload balance score across technicians (100 = evenly balanced)
    let workloadBalancedPct = 100;
    if (agentAgg.length > 1) {
      const counts = agentAgg.map((a) => a.totalAssigned);
      const mean = counts.reduce((s, c) => s + c, 0) / counts.length;
      const avgDev = counts.reduce((s, c) => s + Math.abs(c - mean), 0) / counts.length;
      workloadBalancedPct = mean > 0 ? Math.max(40, Math.round((1 - Math.min(0.6, avgDev / mean)) * 100)) : 100;
    }

    // Compute peak 3-hour window from createdAt timestamps
    let peakStartHour = 9;
    let peakWindowCount = 0;
    const hrMap = new Map(hourAgg.map((h) => [h._id, h.count]));
    for (let start = 0; start < 24; start += 1) {
      const windowSum =
        (hrMap.get(start) || 0) +
        (hrMap.get((start + 1) % 24) || 0) +
        (hrMap.get((start + 2) % 24) || 0);
      if (windowSum > peakWindowCount) {
        peakWindowCount = windowSum;
        peakStartHour = start;
      }
    }
    const fmtHr = (hr) => {
      const h12 = hr % 12 === 0 ? 12 : hr % 12;
      return `${h12} ${hr < 12 ? 'AM' : 'PM'}`;
    };
    const peakSharePct = m.total > 0 ? Math.round((peakWindowCount / m.total) * 100) : 0;
    const peakHoursLabel = `${fmtHr(peakStartHour)} – ${fmtHr((peakStartHour + 3) % 24)}`;

    // Build predictive forecast from weekly created trend slope
    const weeklyAvg = performanceOverview.length > 0
      ? performanceOverview.reduce((s, d) => s + (d.created || 0), 0) / performanceOverview.length
      : 0;
    const lastDayVal = performanceOverview[performanceOverview.length - 1]?.created || weeklyAvg;
    const stepSlope = performanceOverview.length > 1
      ? ((lastDayVal - (performanceOverview[0]?.created || 0)) / (performanceOverview.length - 1)) * 0.4
      : 0;
    const predictiveForecast = [
      ...performanceOverview.slice(-4).map((d) => ({
        label: d.day,
        actual: d.created,
        predicted: d.created,
      })),
      { label: 'Next +1', actual: null, predicted: Math.max(0, Math.round(lastDayVal + stepSlope)) },
      { label: 'Next +2', actual: null, predicted: Math.max(0, Math.round(lastDayVal + stepSlope * 2)) },
      { label: 'Next +3', actual: null, predicted: Math.max(0, Math.round(lastDayVal + stepSlope * 3)) },
    ];
    const projectedNextPeriodTotal = Math.max(
      m.total,
      Math.round(m.total * (1 + Math.max(-0.15, Math.min(0.25, calcPercentChange(cur.total, prv.total) / 100))))
    );
    const slaBreachRisk =
      resolutionRate >= 90 ? 'Low' : resolutionRate >= 75 ? 'Medium' : 'High';

    res.json({
      role: req.user.role,
      kpis: {
        resolutionRate,
        slaMetCount: m.slaMet,
        resolvedCount: m.resolved,
        resolvedTickets: m.resolved,
        pendingTickets: m.pending,
        breachedTickets,
        avgResponseMinutes,
        avgResolutionHours,
        customerSatisfaction,
        totalTickets: m.total,
        aiResolutionRate,
        aiHandledTickets,
        trends: {
          totalPct: calcPercentChange(cur.total, prv.total),
          resolvedPct: calcPercentChange(cur.resolved, prv.resolved),
          pendingPct: calcPercentChange(cur.pending, prv.pending),
          slaPct: Number((curSlaPct - prvSlaPct).toFixed(1)),
          responsePct: calcPercentChange(cur.avgRespMs || 0, prv.avgRespMs || 0),
        },
      },
      statusBreakdown,
      priorityBreakdown,
      performanceOverview,
      topCategories,
      departmentPerformance,
      departments: departments.map((d) => ({ _id: d._id.toString(), name: d.name })),
      agentPerformance,
      workloadBalancedPct,
      aiInsightsSummary: {
        volumeDeltaPct: calcPercentChange(cur.total, prv.total),
        slaCompliancePct: resolutionRate,
        peakHoursLabel,
        peakSharePct,
      },
      predictiveForecast: {
        series: predictiveForecast,
        projectedTotal: projectedNextPeriodTotal,
        slaBreachRisk,
        breachRiskPct: Number((100 - resolutionRate).toFixed(1)),
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/analytics/public-summary
 * Unauthenticated aggregate-only metrics (no PII or ticket records) powering
 * the public Landing Page live dashboard preview and IT Performance Overview.
 */
router.get('/public-summary', async (_req, res, next) => {
  try {
    const db = getDB();
    const now = new Date();
    const msPerDay = 24 * 60 * 60 * 1000;
    const d30Start = new Date(now.getTime() - 30 * msPerDay);
    const d60Start = new Date(now.getTime() - 60 * msPerDay);

    const [overallAgg, cur30Agg, prev30Agg, trendSeries] = await Promise.all([
      db.collection('tickets')
        .aggregate([
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              resolved: {
                $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] },
              },
              slaMet: {
                $sum: {
                  $cond: [
                    {
                      $and: [
                        { $in: ['$status', ['Resolved', 'Closed']] },
                        { $ne: ['$resolvedAt', null] },
                        { $lte: [{ $subtract: ['$resolvedAt', '$createdAt'] }, 24 * 60 * 60 * 1000] },
                      ],
                    },
                    1,
                    0,
                  ],
                },
              },
              avgResolutionMs: {
                $avg: {
                  $cond: [
                    { $and: [{ $ne: ['$resolvedAt', null] }, { $in: ['$status', ['Resolved', 'Closed']] }] },
                    { $subtract: ['$resolvedAt', '$createdAt'] },
                    null,
                  ],
                },
              },
              avgResponseMs: {
                $avg: {
                  $cond: [
                    { $ne: ['$firstResponseAt', null] },
                    { $subtract: ['$firstResponseAt', '$createdAt'] },
                    null,
                  ],
                },
              },
              avgRating: {
                $avg: {
                  $cond: [{ $ne: ['$rating', null] }, '$rating', null],
                },
              },
            },
          },
        ])
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: { createdAt: { $gte: d30Start } } },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              resolved: { $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] } },
              avgResMs: {
                $avg: {
                  $cond: [{ $ne: ['$resolvedAt', null] }, { $subtract: ['$resolvedAt', '$createdAt'] }, null],
                },
              },
            },
          },
        ])
        .toArray(),
      db.collection('tickets')
        .aggregate([
          { $match: { createdAt: { $gte: d60Start, $lt: d30Start } } },
          {
            $group: {
              _id: null,
              total: { $sum: 1 },
              resolved: { $sum: { $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0] } },
              avgResMs: {
                $avg: {
                  $cond: [{ $ne: ['$resolvedAt', null] }, { $subtract: ['$resolvedAt', '$createdAt'] }, null],
                },
              },
            },
          },
        ])
        .toArray(),
      buildWeeklyTrendSeries(db, {}),
    ]);

    const s = overallAgg[0] || {
      total: 0,
      resolved: 0,
      slaMet: 0,
      avgResolutionMs: 0,
      avgResponseMs: 0,
      avgRating: 0,
    };
    const c30 = cur30Agg[0] || { total: 0, resolved: 0, avgResMs: 0 };
    const p30 = prev30Agg[0] || { total: 0, resolved: 0, avgResMs: 0 };

    res.json({
      totalTickets: s.total,
      resolvedTickets: s.resolved,
      slaCompliancePct: s.resolved > 0 ? Number(((s.slaMet / s.resolved) * 100).toFixed(1)) : 0,
      avgResolutionHours: s.avgResolutionMs ? Number((s.avgResolutionMs / (1000 * 60 * 60)).toFixed(1)) : 0,
      avgResponseMinutes: s.avgResponseMs ? Math.round(s.avgResponseMs / (1000 * 60)) : 0,
      customerSatisfaction: s.avgRating ? Number(s.avgRating.toFixed(1)) : 0,
      trends: {
        totalPct: calcPercentChange(c30.total, p30.total),
        resolvedPct: calcPercentChange(c30.resolved, p30.resolved),
        avgResolutionPct: calcPercentChange(c30.avgResMs || 0, p30.avgResMs || 0),
      },
      trendSeries,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
