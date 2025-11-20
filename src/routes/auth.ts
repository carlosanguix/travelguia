// Authentication routes: register, login, refresh
import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import {
  generateTokenPair,
  verifyToken,
  extractTokenFromHeader,
} from '../services/tokenService';
import {
  registerUser,
  loginUser,
  getUserById,
} from '../services/userService';
import { authMiddleware } from '../middleware/auth';
import {
  sendSuccess,
  sendCreated,
  sendBadRequest,
  sendUnauthorized,
  sendConflict,
  sendInternalError,
} from '../utils/response';
import { logger, hashForLog } from '../utils/logger';

const router = Router();

// Rate limiters for auth endpoints
const registerLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // max 5 registration attempts per IP
  message: 'Too many registration attempts, please try again later.',
  standardHeaders: false,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn({ ip: req.ip }, 'Registration rate limit exceeded');
    res.setHeader('Retry-After', String(Math.ceil(15 * 60)));
    res.status(429).json({
      success: false,
      error: {
        message: 'Too many registration attempts, please try again later',
        code: 'TOO_MANY_REQUESTS',
      },
    });
  },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // max 10 login attempts per IP
  message: 'Too many login attempts, please try again later.',
  standardHeaders: false,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn({ ip: req.ip }, 'Login rate limit exceeded');
    res.setHeader('Retry-After', String(Math.ceil(15 * 60)));
    res.status(429).json({
      success: false,
      error: {
        message: 'Too many login attempts, please try again later',
        code: 'TOO_MANY_REQUESTS',
      },
    });
  },
});

const refreshLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30, // max 30 refresh attempts per IP
  message: 'Too many token refresh attempts, please try again later.',
  standardHeaders: false,
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    logger.warn({ ip: req.ip }, 'Token refresh rate limit exceeded');
    res.setHeader('Retry-After', '60');
    res.status(429).json({
      success: false,
      error: {
        message: 'Too many refresh attempts, please try again later',
        code: 'TOO_MANY_REQUESTS',
      },
    });
  },
});

/**
 * POST /auth/register
 * Register a new user
 * Body: { email, password, name? }
 */
router.post(
  '/register',
  registerLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password, name } = req.body;

      // Validate required fields
      if (!email || !password) {
        return sendBadRequest(res, 'Email and password are required');
      }

      // Register user
      let user;
      try {
        user = await registerUser(email, password, name);
      } catch (error) {
        if (error instanceof Error) {
          if (error.message === 'Email already registered') {
            return sendConflict(res, error.message);
          }
          return sendBadRequest(res, error.message);
        }
        throw error;
      }

      // Generate tokens
      const { accessToken, refreshToken } = generateTokenPair(user.id, user.email);

      logger.info(
        { userId: user.id, email: hashForLog(user.email) },
        'User registration successful'
      );

      return sendCreated(res, {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: (user as any).role ?? 'user',
        },
        accessToken,
        refreshToken,
      });
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error(err, 'Unexpected error in registration endpoint');
      return sendInternalError(res);
    }
  }
);

/**
 * POST /auth/login
 * Authenticate user with email and password
 * Body: { email, password }
 */
router.post(
  '/login',
  loginLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body;

      // Validate required fields
      if (!email || !password) {
        return sendBadRequest(res, 'Email and password are required');
      }

      // Login user
      let user;
      try {
        user = await loginUser(email, password);
      } catch (error) {
        if (error instanceof Error) {
          if (error.message === 'Invalid credentials') {
            return sendUnauthorized(res, error.message);
          }
          return sendBadRequest(res, error.message);
        }
        throw error;
      }

      // Generate tokens
      const { accessToken, refreshToken } = generateTokenPair(user.id, user.email);

      logger.info(
        { userId: user.id, email: hashForLog(user.email) },
        'User login successful'
      );

      return sendSuccess(res, {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: (user as any).role ?? 'user',
        },
        accessToken,
        refreshToken,
      });
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error(err, 'Unexpected error in login endpoint');
      return sendInternalError(res);
    }
  }
);

/**
 * POST /auth/refresh
 * Refresh access token using refresh token
 * Body: { refreshToken }
 */
router.post(
  '/refresh',
  refreshLimiter,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { refreshToken } = req.body;

      if (!refreshToken) {
        return sendBadRequest(res, 'Refresh token is required');
      }

      // Verify refresh token
      let decoded;
      try {
        decoded = verifyToken(refreshToken);
      } catch (error) {
        if (error instanceof Error) {
          logger.warn(
            { error: error.message },
            'Invalid refresh token attempt'
          );
          return sendUnauthorized(res, error.message);
        }
        throw error;
      }

      // Verify user still exists
      let user;
      try {
        user = await getUserById(decoded.userId);
      } catch (error) {
        logger.warn(
          { userId: hashForLog(decoded.userId) },
          'Refresh token for non-existent user'
        );
        return sendUnauthorized(res, 'User not found');
      }

      // Generate new token pair
      const { accessToken, refreshToken: newRefreshToken } = generateTokenPair(
        user.id,
        user.email
      );

      logger.info(
        { userId: user.id, email: hashForLog(user.email) },
        'Token refreshed successfully'
      );

      return sendSuccess(res, {
        accessToken,
        refreshToken: newRefreshToken,
      });
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error(err, 'Unexpected error in refresh endpoint');
      return sendInternalError(res);
    }
  }
);

/**
 * GET /auth/me
 * Get current authenticated user profile
 */
router.get(
  '/me',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return sendUnauthorized(res, 'Not authenticated');
      }

      const user = await getUserById(req.user.userId);

      return sendSuccess(res, user);
    } catch (error) {
      if (error instanceof Error) {
        if (error.message === 'User not found') {
          return sendUnauthorized(res, 'User not found');
        }
      }
      const err = error instanceof Error ? error : new Error(String(error));
      logger.error(err, 'Unexpected error in /me endpoint');
      return sendInternalError(res);
    }
  }
);

export default router;
