/**
 * Single-process Node.js server entrypoint.
 * Connects to MongoDB, ensures the upload directory exists, boots Express,
 * and starts the in-app Power BI push timer.
 */
import env from './config/env.js';
import { connectDB, closeDB } from './config/db.js';
import { ensureUploadDir } from './middleware/upload.js';
import { startPowerBITimer, stopPowerBITimer } from './services/powerbi.service.js';
import app from './app.js';

async function bootstrap() {
  try {
    ensureUploadDir();
    await connectDB();
    console.log(`[MongoDB] Connected to database "${env.mongodbDbName}".`);

    const server = app.listen(env.port, () => {
      console.log(`[Server] Nexus AI Helpdesk API listening on port ${env.port} (${env.nodeEnv}).`);
      console.log(`[CORS] Allowed origins: ${env.allowedOrigins.join(', ')}`);
      console.log(`[Uploads] Directory: ${env.uploadDir}`);
      startPowerBITimer();
    });

    const shutdown = async () => {
      console.log('\n[Server] Shutting down gracefully...');
      stopPowerBITimer();
      server.close(async () => {
        await closeDB();
        process.exit(0);
      });
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    console.error('[StartupError] Failed to boot server:', err);
    process.exit(1);
  }
}

bootstrap();
