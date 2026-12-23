/**
 * Environment configuration loader.
 * Centralizes all environment-driven settings so local defaults and cloud
 * deployments (Render + Netlify/Vercel) work without hardcoded local URLs.
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, '../..');

/**
 * Resolves the upload directory to an absolute path so relative paths
 * and Render persistent disk mount paths both work seamlessly.
 */
function resolveUploadDir(rawPath) {
  if (!rawPath) {
    return path.join(BACKEND_ROOT, 'uploads');
  }
  return path.isAbsolute(rawPath) ? rawPath : path.resolve(BACKEND_ROOT, rawPath);
}

/**
 * Parses comma-separated allowed CORS origins from ALLOWED_ORIGINS or FRONTEND_ORIGIN.
 */
function parseAllowedOrigins() {
  const raw = process.env.ALLOWED_ORIGINS || process.env.FRONTEND_ORIGIN || 'http://localhost:5173';
  return raw
    .split(',')
    .map((origin) => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);
}

const env = {
  port: Number(process.env.PORT) || 5000,
  nodeEnv: process.env.NODE_ENV || 'development',
  mongodbUri: process.env.MONGODB_URI || 'mongodb://localhost:27017',
  mongodbDbName: process.env.MONGODB_DB_NAME || 'nexus_ai_helpdesk',
  jwtSecret: process.env.JWT_SECRET || 'nexus_ai_dev_jwt_secret_change_in_production_2026',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  allowedOrigins: parseAllowedOrigins(),
  uploadDir: resolveUploadDir(process.env.UPLOAD_DIR),
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  powerBi: {
    clientId: (process.env.POWERBI_CLIENT_ID || '').trim(),
    clientSecret: (process.env.POWERBI_CLIENT_SECRET || '').trim(),
    tenantId: (process.env.POWERBI_TENANT_ID || '').trim(),
    workspaceId: (process.env.POWERBI_WORKSPACE_ID || '').trim(),
    datasetId: (process.env.POWERBI_DATASET_ID || '').trim(),
    pushIntervalMinutes: Math.max(0.25, Number(process.env.POWERBI_PUSH_INTERVAL_MINUTES) || 1),
  },
  ai: {
    geminiApiKey: (process.env.GEMINI_API_KEY || '').trim(),
    geminiModel: (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim(),
    openaiApiKey: (process.env.OPENAI_API_KEY || '').trim(),
    openaiModel: (process.env.OPENAI_MODEL || 'gpt-4o-mini').trim(),
  },
};

export default env;
