import express, { Express, Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { httpLogger, logger } from './utils/logger';
import config from './config/env';
import { sendSuccess } from './utils/response';
import authRoutes from './routes/auth';
import placesRoutes from './routes/places';
import eventsRoutes from './routes/events';
import reviewsRoutes from './routes/reviews';
import commentsRoutes from './routes/comments';
import savedPlacesRoutes from './routes/savedPlaces';
import usersRoutes from './routes/users';

const app: Express = express();

// Security middleware
app.use(helmet());

// CORS configuration (Security by Design: whitelisted origin only)
app.use(
  cors({
    origin: config.frontendOrigin,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);

// Reject requests from unauthorized origins with 403
app.use((req: Request, res: Response, next: NextFunction) => {
  const origin = req.get('origin');
  if (
    origin &&
    origin !== config.frontendOrigin &&
    process.env.NODE_ENV === 'production'
  ) {
    logger.warn({ origin }, 'CORS violation attempt');
    return res.status(403).json({
      success: false,
      error: { message: 'Forbidden' },
    });
  }
  next();
});

// Request logging (after CORS so we can log rejected requests)
app.use(httpLogger);

// Body parser middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// Rate limiting middleware (General API limit)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: false, // Disable the `X-RateLimit-*` headers
  handler: (req: Request, res: Response) => {
    logger.warn({ ip: req.ip }, 'Rate limit exceeded');
    res.setHeader('Retry-After', String(Math.ceil(15 * 60)));
    res.status(429).json({
      success: false,
      error: {
        message: 'Too many requests, please try again later',
        code: 'TOO_MANY_REQUESTS',
      },
    });
  },
});

app.use(limiter);

// Health check endpoint (no authentication required)
app.get('/health', (req: Request, res: Response) => {
  return sendSuccess(res, {
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// Routes
app.use('/auth', authRoutes);
app.use('/places', placesRoutes);
app.use('/events', eventsRoutes);
app.use('/reviews', reviewsRoutes);
app.use('/comments', commentsRoutes);
app.use('/saved-places', savedPlacesRoutes);
app.use('/users', usersRoutes);

// 404 handler
app.use((req: Request, res: Response) => {
  return res.status(404).json({
    success: false,
    error: {
      message: 'Endpoint not found',
      code: 'NOT_FOUND',
    },
  });
});

// Global error handler (must be last)
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  logger.error(
    {
      error: err.message,
      stack: err.stack,
      method: req.method,
      path: req.path,
    },
    'Unhandled error'
  );

  return res.status(err.status || 500).json({
    success: false,
    error: {
      message: err.message || 'Internal server error',
      code: err.code || 'INTERNAL_ERROR',
    },
  });
});

export default app;
