import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';
import requirementsRouter from './routes/requirements.js';
import { HttpError } from './services/reassignmentService.js';
import { resetAndSeedDatabase } from './services/seedService.js';
import { connectDB, forceReconnectDB, isTransientSocketError } from './config/db.js';
import { EventRequirement } from './models/EventRequirement.js';

let initialSeedPromise = null;

async function ensureConnectedAndSeeded(autoSeed = true) {
  await connectDB();

  if (!autoSeed) return;

  if (!initialSeedPromise) {
    initialSeedPromise = (async () => {
      try {
        const count = await EventRequirement.countDocuments();
        if (count === 0) {
          await resetAndSeedDatabase();
        }
      } catch (err) {
        if (!isTransientSocketError(err)) throw err;
        await forceReconnectDB();
        const count = await EventRequirement.countDocuments();
        if (count === 0) {
          await resetAndSeedDatabase();
        }
      }
    })().catch((err) => {
      initialSeedPromise = null;
      throw err;
    });
  }

  await initialSeedPromise;
}

export function createApp() {
  const app = express();

  const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
    })
  );
  app.use(express.json());

  app.get('/', (_req, res) => {
    res.json({
      service: 'gopratle-booking-api',
      status: 'running',
      endpoints: {
        health: '/api/health',
        requirements: '/api/requirements',
        cancelAndReassign: 'POST /api/requirements/:id/cancel-and-reassign',
        resetSeed: 'POST /api/seed/reset',
      },
    });
  });

  app.get('/api/health', async (_req, res) => {
    let dbError = null;
    try {
      await connectDB();
      await mongoose.connection.db.admin().ping();
    } catch (err) {
      dbError = err instanceof Error ? err.message : 'Database connection failed';
    }

    const dbConnected = !dbError && mongoose.connection.readyState === 1;
    res.status(dbConnected ? 200 : 503).json({
      ok: dbConnected,
      service: 'gopratle-booking-api',
      database: dbConnected ? 'connected' : 'disconnected',
      ...(dbError ? { error: dbError } : {}),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/requirements', async (_req, _res, next) => {
    try {
      await ensureConnectedAndSeeded(true);
      next();
    } catch (err) {
      next(new HttpError(503, 'DATABASE_UNAVAILABLE', err instanceof Error ? err.message : 'Database unavailable'));
    }
  });

  app.use('/api/requirements', requirementsRouter);

  app.post('/api/seed/reset', async (_req, res, next) => {
    try {
      await ensureConnectedAndSeeded(false);
      let result;
      try {
        result = await resetAndSeedDatabase();
      } catch (err) {
        if (!isTransientSocketError(err)) throw err;
        await forceReconnectDB();
        result = await resetAndSeedDatabase();
      }
      res.status(200).json({
        message: 'Demo database reset to initial seeded state.',
        ...result,
      });
    } catch (err) {
      if (err instanceof HttpError) return next(err);
      if (isTransientSocketError(err)) {
        return next(
          new HttpError(
            503,
            'DATABASE_UNAVAILABLE',
            err instanceof Error ? err.message : 'Database unavailable'
          )
        );
      }
      next(err);
    }
  });

  // Centralized error handler returning clean structured HTTP codes (400, 403, 404, 409, 500, 503)
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) {
      return res.status(err.status).json({
        error: {
          code: err.code,
          message: err.message,
          details: err.details || undefined,
        },
      });
    }

    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        error: {
          code: 'INVALID_JSON',
          message: 'Malformed JSON request body.',
        },
      });
    }

    console.error('Unhandled API error:', err);
    return res.status(500).json({
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred.',
      },
    });
  });

  return app;
}

const app = createApp();
export default app;
