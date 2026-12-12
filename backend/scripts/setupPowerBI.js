/**
 * One-time Power BI Push Dataset setup script.
 * Creates a single Push dataset ("NexusAIHelpdesk") in the configured Power BI
 * workspace with three related tables: `tickets`, `departments`, and `categories`.
 *
 * Usage: npm run setup:powerbi
 * After running, copy the printed Dataset ID into POWERBI_DATASET_ID in .env.
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const CLIENT_ID = (process.env.POWERBI_CLIENT_ID || '').trim();
const CLIENT_SECRET = (process.env.POWERBI_CLIENT_SECRET || '').trim();
const TENANT_ID = (process.env.POWERBI_TENANT_ID || '').trim();
const WORKSPACE_ID = (process.env.POWERBI_WORKSPACE_ID || '').trim();

if (!CLIENT_ID || !CLIENT_SECRET || !TENANT_ID || !WORKSPACE_ID) {
  console.error(
    'Missing Power BI setup credentials. Please set POWERBI_CLIENT_ID, POWERBI_CLIENT_SECRET, POWERBI_TENANT_ID, and POWERBI_WORKSPACE_ID in backend/.env before running this script.'
  );
  process.exit(1);
}

async function getAccessToken() {
  const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(TENANT_ID)}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: CLIENT_ID,
    client_secret: CLIENT_SECRET,
    scope: 'https://analysis.windows.net/powerbi/api/.default',
  });

  const res = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    throw new Error(`Azure AD authentication failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  return data.access_token;
}

async function createPushDataset() {
  console.log('[PowerBI Setup] Acquiring Azure AD token...');
  const token = await getAccessToken();

  const datasetDefinition = {
    name: 'NexusAIHelpdesk',
    defaultMode: 'Push',
    tables: [
      {
        name: 'tickets',
        columns: [
          { name: 'ticketId', dataType: 'String' },
          { name: 'ticketNumber', dataType: 'String' },
          { name: 'title', dataType: 'String' },
          { name: 'category', dataType: 'String' },
          { name: 'priority', dataType: 'String' },
          { name: 'status', dataType: 'String' },
          { name: 'departmentId', dataType: 'String' },
          { name: 'departmentName', dataType: 'String' },
          { name: 'createdAt', dataType: 'DateTime' },
          { name: 'updatedAt', dataType: 'DateTime' },
          { name: 'resolvedAt', dataType: 'DateTime' },
          { name: 'resolutionHours', dataType: 'Double' },
          { name: 'responseMinutes', dataType: 'Double' },
          { name: 'rating', dataType: 'Int64' },
        ],
      },
      {
        name: 'departments',
        columns: [
          { name: 'departmentId', dataType: 'String' },
          { name: 'departmentName', dataType: 'String' },
          { name: 'totalTickets', dataType: 'Int64' },
          { name: 'openTickets', dataType: 'Int64' },
          { name: 'resolvedTickets', dataType: 'Int64' },
          { name: 'updatedAt', dataType: 'DateTime' },
        ],
      },
      {
        name: 'categories',
        columns: [
          { name: 'category', dataType: 'String' },
          { name: 'totalTickets', dataType: 'Int64' },
          { name: 'openTickets', dataType: 'Int64' },
          { name: 'resolvedTickets', dataType: 'Int64' },
          { name: 'updatedAt', dataType: 'DateTime' },
        ],
      },
    ],
    relationships: [
      {
        name: 'TicketsToDepartments',
        fromTable: 'tickets',
        fromColumn: 'departmentId',
        toTable: 'departments',
        toColumn: 'departmentId',
        crossFilteringBehavior: 'OneDirection',
      },
      {
        name: 'TicketsToCategories',
        fromTable: 'tickets',
        fromColumn: 'category',
        toTable: 'categories',
        toColumn: 'category',
        crossFilteringBehavior: 'OneDirection',
      },
    ],
  };

  const url = `https://api.powerbi.com/v1.0/myorg/groups/${encodeURIComponent(WORKSPACE_ID)}/datasets?defaultRetentionPolicy=None`;
  console.log(`[PowerBI Setup] Creating push dataset in workspace ${WORKSPACE_ID}...`);

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(datasetDefinition),
  });

  if (!response.ok) {
    throw new Error(`Failed to create dataset (${response.status}): ${await response.text()}`);
  }

  const created = await response.json();
  console.log('\n[PowerBI Setup] Push dataset created successfully!');
  console.log(`Dataset Name: ${created.name}`);
  console.log(`Dataset ID:   ${created.id}`);
  console.log('\nAdd the following line to backend/.env:');
  console.log(`POWERBI_DATASET_ID=${created.id}\n`);
}

createPushDataset().catch((err) => {
  console.error('[PowerBI Setup] Error:', err.message);
  process.exit(1);
});
