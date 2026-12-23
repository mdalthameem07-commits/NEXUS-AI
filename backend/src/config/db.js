/**
 * Shared native MongoDB driver connection module.
 * All database access across routes, services, and scripts uses this single client.
 */
import { MongoClient } from 'mongodb';
import env from './env.js';

let client = null;
let dbInstance = null;

/**
 * Connects to MongoDB if not already connected and ensures core indexes exist.
 * @returns {Promise<import('mongodb').Db>}
 */
export async function connectDB({ retries = 3, delayMs = 2000 } = {}) {
  if (dbInstance) {
    return dbInstance;
  }

  let lastErr = null;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    try {
      client = new MongoClient(env.mongodbUri, {
        maxPoolSize: 20,
        minPoolSize: 1,
        serverSelectionTimeoutMS: 15000,
        connectTimeoutMS: 15000,
        socketTimeoutMS: 45000,
        heartbeatFrequencyMS: 10000,
        retryReads: true,
        retryWrites: true,
      });

      await client.connect();
      client.on('error', (poolErr) => {
        console.error('[MongoDB] Client error:', poolErr.message);
      });
      dbInstance = client.db(env.mongodbDbName);
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      if (client) {
        await client.close().catch(() => {});
        client = null;
      }
      if (attempt < retries) {
        console.warn(
          `[MongoDB] Connection attempt ${attempt}/${retries} failed (${err.message}). Retrying in ${delayMs}ms...`
        );
        await new Promise((r) => setTimeout(r, delayMs));
      }
    }
  }

  if (lastErr) {
    throw lastErr;
  }

  // Create indexes idempotently for fast lookups and unique constraints
  await Promise.all([
    dbInstance.collection('users').createIndex({ email: 1 }, { unique: true }),
    dbInstance.collection('departments').createIndex({ name: 1 }, { unique: true }),
    dbInstance.collection('tickets').createIndex({ ticketNumber: 1 }, { unique: true }),
    dbInstance.collection('tickets').createIndex({ createdBy: 1, createdAt: -1 }),
    dbInstance.collection('tickets').createIndex({ assignedTo: 1, createdAt: -1 }),
    dbInstance.collection('tickets').createIndex({ updatedAt: 1 }),
    dbInstance.collection('tickets').createIndex({ departmentId: 1 }),
    dbInstance.collection('assets').createIndex({ assetTag: 1 }, { unique: true }),
    dbInstance.collection('kb_articles').createIndex({ category: 1 }),
    dbInstance.collection('ai_conversations').createIndex({ userId: 1, channel: 1 }, { unique: true }),
    dbInstance.collection('recycle_bin').createIndex({ deletedAt: -1 }),
    dbInstance.collection('recycle_bin').createIndex({ itemType: 1, expiresAt: 1 }),
    dbInstance.collection('notifications').createIndex({ userId: 1, read: 1, createdAt: -1 }),
  ]);

  return dbInstance;
}

/**
 * Returns the active MongoDB database instance.
 * @returns {import('mongodb').Db}
 */
export function getDB() {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call connectDB() before accessing collections.');
  }
  return dbInstance;
}

/**
 * Gracefully closes the MongoDB connection.
 */
export async function closeDB() {
  if (client) {
    await client.close();
    client = null;
    dbInstance = null;
  }
}
