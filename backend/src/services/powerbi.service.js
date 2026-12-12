/**
 * Power BI Push Dataset integration service.
 *
 * Single-process design: runs an in-app Node timer on server boot, supports
 * immediate asynchronous pushes on ticket create/update, and exposes a manual
 * "Push Now" trigger. Remains completely disabled until all Azure AD / Power BI
 * environment variables are supplied.
 */
import env from '../config/env.js';
import { getDB } from '../config/db.js';
import { TICKET_CATEGORIES } from './validation.service.js';

const SYNC_DOC_ID = 'powerbi_sync';
let timerHandle = null;
let isPushing = false;
let loggedDisabledStartup = false;

/**
 * Returns true only when all required Azure AD and Power BI dataset env vars are set.
 */
export function isPowerBIConfigured() {
  const { clientId, clientSecret, tenantId, workspaceId, datasetId } = env.powerBi;
  return Boolean(clientId && clientSecret && tenantId && workspaceId && datasetId);
}

/**
 * Acquires an Azure AD OAuth2 access token using client credentials flow.
 */
async function fetchPowerBIAccessToken() {
  const { tenantId, clientId, clientSecret } = env.powerBi;
  const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`;

  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://analysis.windows.net/powerbi/api/.default',
  });

  const response = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Azure AD token request failed (${response.status}): ${errText}`);
  }

  const data = await response.json();
  if (!data.access_token) {
    throw new Error('Azure AD token response did not include access_token.');
  }
  return data.access_token;
}

/**
 * Calls a Power BI REST API endpoint for a specific dataset table.
 */
async function powerBiTableRequest(accessToken, tableName, method, rowsPayload = null) {
  const { workspaceId, datasetId } = env.powerBi;
  const url = `https://api.powerbi.com/v1.0/myorg/groups/${encodeURIComponent(workspaceId)}/datasets/${encodeURIComponent(datasetId)}/tables/${encodeURIComponent(tableName)}/rows`;

  const options = {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  };

  if (rowsPayload !== null) {
    options.body = JSON.stringify({ rows: rowsPayload });
  }

  const response = await fetch(url, options);
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Power BI ${method} ${tableName} failed (${response.status}): ${errText}`);
  }
}

/**
 * Pushes incremental ticket rows and refreshed department/category summary tables
 * into the configured Power BI push dataset.
 */
export async function pushToPowerBI({ trigger = 'manual' } = {}) {
  if (!isPowerBIConfigured()) {
    if (!loggedDisabledStartup) {
      console.log('[PowerBI] Integration disabled: missing Azure AD / Power BI credentials in environment.');
      loggedDisabledStartup = true;
    }
    return {
      pushed: false,
      disabled: true,
      trigger,
      message: 'Power BI integration is disabled. Configure POWERBI_* credentials in .env to enable.',
    };
  }

  if (isPushing) {
    return {
      pushed: false,
      skipped: true,
      trigger,
      message: 'A Power BI push is already in progress.',
    };
  }

  isPushing = true;
  const db = getDB();

  try {
    const syncState = await db.collection('integration_state').findOne({ _id: SYNC_DOC_ID });
    const lastPushedAt = syncState?.lastPushedAt ? new Date(syncState.lastPushedAt) : null;
    const pushStartedAt = new Date();

    // Load departments lookup map
    const departments = await db.collection('departments').find({}).toArray();
    const deptMap = new Map(departments.map((d) => [d._id.toString(), d.name]));

    // Query only new or changed tickets since lastPushedAt
    const ticketFilter = lastPushedAt ? { updatedAt: { $gt: lastPushedAt } } : {};
    const changedTickets = await db.collection('tickets').find(ticketFilter).toArray();

    // Build ticket rows for the `tickets` table
    const ticketRows = changedTickets.map((t) => {
      const created = new Date(t.createdAt);
      const resolved = t.resolvedAt ? new Date(t.resolvedAt) : null;
      const firstResp = t.firstResponseAt ? new Date(t.firstResponseAt) : null;
      const resolutionHours = resolved
        ? Number(((resolved - created) / (1000 * 60 * 60)).toFixed(2))
        : null;
      const responseMinutes = firstResp
        ? Number(((firstResp - created) / (1000 * 60)).toFixed(1))
        : null;

      return {
        ticketId: t._id.toString(),
        ticketNumber: t.ticketNumber,
        title: t.title,
        category: t.category,
        priority: t.priority,
        status: t.status,
        departmentId: t.departmentId ? t.departmentId.toString() : '',
        departmentName: t.departmentId ? (deptMap.get(t.departmentId.toString()) || 'Unassigned') : 'Unassigned',
        createdAt: created.toISOString(),
        updatedAt: new Date(t.updatedAt).toISOString(),
        resolvedAt: resolved ? resolved.toISOString() : null,
        resolutionHours: resolutionHours ?? 0,
        responseMinutes: responseMinutes ?? 0,
        rating: typeof t.rating === 'number' ? t.rating : 0,
      };
    });

    // Aggregate current department & category breakdown for the related tables
    const allTicketsForSummary = await db.collection('tickets').aggregate([
      {
        $group: {
          _id: { departmentId: '$departmentId', status: '$status' },
          count: { $sum: 1 },
        },
      },
    ]).toArray();

    const deptCounts = new Map();
    for (const row of allTicketsForSummary) {
      const idStr = row._id.departmentId ? row._id.departmentId.toString() : 'unassigned';
      const current = deptCounts.get(idStr) || { total: 0, open: 0, resolved: 0 };
      current.total += row.count;
      if (row._id.status === 'Resolved' || row._id.status === 'Closed') {
        current.resolved += row.count;
      } else {
        current.open += row.count;
      }
      deptCounts.set(idStr, current);
    }

    const departmentRows = departments.map((dept) => {
      const counts = deptCounts.get(dept._id.toString()) || { total: 0, open: 0, resolved: 0 };
      return {
        departmentId: dept._id.toString(),
        departmentName: dept.name,
        totalTickets: counts.total,
        openTickets: counts.open,
        resolvedTickets: counts.resolved,
        updatedAt: pushStartedAt.toISOString(),
      };
    });

    const categoryAgg = await db.collection('tickets').aggregate([
      {
        $group: {
          _id: '$category',
          totalTickets: { $sum: 1 },
          resolvedTickets: {
            $sum: {
              $cond: [{ $in: ['$status', ['Resolved', 'Closed']] }, 1, 0],
            },
          },
        },
      },
    ]).toArray();

    const categoryMap = new Map(categoryAgg.map((c) => [c._id, c]));
    const categoryRows = TICKET_CATEGORIES.map((cat) => {
      const stats = categoryMap.get(cat) || { totalTickets: 0, resolvedTickets: 0 };
      return {
        category: cat,
        totalTickets: stats.totalTickets,
        openTickets: stats.totalTickets - stats.resolvedTickets,
        resolvedTickets: stats.resolvedTickets,
        updatedAt: pushStartedAt.toISOString(),
      };
    });

    const accessToken = await fetchPowerBIAccessToken();

    // Push incremental ticket rows in chunks of 5,000
    if (ticketRows.length > 0) {
      const CHUNK_SIZE = 5000;
      for (let i = 0; i < ticketRows.length; i += CHUNK_SIZE) {
        await powerBiTableRequest(accessToken, 'tickets', 'POST', ticketRows.slice(i, i + CHUNK_SIZE));
      }
    }

    // Refresh related summary tables (`departments` and `categories`)
    if (departmentRows.length > 0) {
      await powerBiTableRequest(accessToken, 'departments', 'DELETE');
      await powerBiTableRequest(accessToken, 'departments', 'POST', departmentRows);
    }

    if (categoryRows.length > 0) {
      await powerBiTableRequest(accessToken, 'categories', 'DELETE');
      await powerBiTableRequest(accessToken, 'categories', 'POST', categoryRows);
    }

    await db.collection('integration_state').updateOne(
      { _id: SYNC_DOC_ID },
      {
        $set: {
          lastPushedAt: pushStartedAt,
          lastTrigger: trigger,
          lastStatus: 'success',
          lastTicketCount: ticketRows.length,
          lastError: null,
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );

    console.log(
      `[PowerBI] Push succeeded (${trigger}): ${ticketRows.length} changed tickets, ${departmentRows.length} departments, ${categoryRows.length} categories.`
    );

    return {
      pushed: true,
      disabled: false,
      trigger,
      ticketRowsPushed: ticketRows.length,
      departmentRowsPushed: departmentRows.length,
      categoryRowsPushed: categoryRows.length,
      lastPushedAt: pushStartedAt.toISOString(),
    };
  } catch (err) {
    console.error(`[PowerBI] Push error (${trigger}):`, err.message);
    await db.collection('integration_state').updateOne(
      { _id: SYNC_DOC_ID },
      {
        $set: {
          lastTrigger: trigger,
          lastStatus: 'error',
          lastError: err.message,
          updatedAt: new Date(),
        },
      },
      { upsert: true }
    );
    return {
      pushed: false,
      disabled: false,
      trigger,
      error: err.message,
    };
  } finally {
    isPushing = false;
  }
}

/**
 * Triggers an asynchronous immediate push after a ticket create or update
 * without blocking the HTTP response to the user.
 */
export function triggerImmediatePush(reason = 'ticket-change') {
  if (!isPowerBIConfigured()) {
    return;
  }
  setImmediate(() => {
    pushToPowerBI({ trigger: reason }).catch((err) => {
      console.error('[PowerBI] Immediate push failed:', err.message);
    });
  });
}

/**
 * Starts the single-process in-app push timer on server boot.
 */
export function startPowerBITimer() {
  stopPowerBITimer();

  if (!isPowerBIConfigured()) {
    if (!loggedDisabledStartup) {
      console.log('[PowerBI] Integration disabled: missing Azure AD / Power BI credentials in environment.');
      loggedDisabledStartup = true;
    }
    return;
  }

  const intervalMs = Math.round(env.powerBi.pushIntervalMinutes * 60 * 1000);
  console.log(`[PowerBI] Starting in-app push timer every ${env.powerBi.pushIntervalMinutes} minute(s).`);

  timerHandle = setInterval(() => {
    pushToPowerBI({ trigger: 'timer' }).catch((err) => {
      console.error('[PowerBI] Scheduled push failed:', err.message);
    });
  }, intervalMs);

  // Unref so the timer doesn't prevent graceful shutdown
  if (typeof timerHandle.unref === 'function') {
    timerHandle.unref();
  }
}

export function stopPowerBITimer() {
  if (timerHandle) {
    clearInterval(timerHandle);
    timerHandle = null;
  }
}

/**
 * Returns safe Power BI integration status for the Admin UI.
 */
export async function getPowerBIStatus() {
  const configured = isPowerBIConfigured();
  const db = getDB();
  const state = await db.collection('integration_state').findOne({ _id: SYNC_DOC_ID });

  return {
    configured,
    status: configured ? (state?.lastStatus || 'ready') : 'disabled',
    intervalMinutes: env.powerBi.pushIntervalMinutes,
    workspaceId: env.powerBi.workspaceId ? `${env.powerBi.workspaceId.slice(0, 8)}...` : null,
    datasetId: env.powerBi.datasetId ? `${env.powerBi.datasetId.slice(0, 8)}...` : null,
    lastPushedAt: state?.lastPushedAt || null,
    lastTrigger: state?.lastTrigger || null,
    lastTicketCount: state?.lastTicketCount ?? 0,
    lastError: state?.lastError || null,
  };
}
