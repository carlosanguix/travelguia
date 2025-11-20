// JWT authentication middleware for protected routes
import { Request, Response, NextFunction } from 'express';
import { verifyToken, extractTokenFromHeader } from '../services/tokenService';
import { sendUnauthorized } from '../utils/response';
import { logger, hashForLog } from '../utils/logger';

/**
 * Extend Express Request type to include authenticated user data
 */
declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        email: string;
      };
    }
  }
}

/**
 * Middleware to verify JWT token from Authorization header
 * Attaches user data to req.user if token is valid
 * Responds with 401 if token is missing or invalid
 */
export const authMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  try {
    // Extract token from Authorization header
    const token = extractTokenFromHeader(req.get('authorization'));

    if (!token) {
      logger.warn(
        { path: req.path, method: req.method },
        'Missing authorization token'
      );
      sendUnauthorized(res, 'Missing authorization token');
      return;
    }

    // Verify token
    let decoded;
    try {
      decoded = verifyToken(token);
    } catch (error) {
      if (error instanceof Error) {
        logger.warn(
          { path: req.path, method: req.method, error: error.message },
          'Invalid token'
        );
        sendUnauthorized(res, error.message);
        return;
      }
      throw error;
    }

    // Attach user data to request
    req.user = {
      userId: decoded.userId,
      email: decoded.email,
    };

    logger.debug(
      { userId: hashForLog(decoded.userId), path: req.path },
      'User authenticated'
    );

    next();
  } catch (error) {
    logger.error(error as object, 'Unexpected error in auth middleware');
    sendUnauthorized(res, 'Authentication failed');
  }
};

/**
 * Optional auth middleware: attaches user data if token is valid,
 * but allows request to proceed even if token is missing or invalid
 */
export const optionalAuthMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  try {
    const token = extractTokenFromHeader(req.get('authorization'));

    if (!token) {
      return next();
    }

    try {
      const decoded = verifyToken(token);
      req.user = {
        userId: decoded.userId,
        email: decoded.email,
      };
      logger.debug(
        { userId: hashForLog(decoded.userId), path: req.path },
        'Optional user authenticated'
      );
    } catch (error) {
      // Log but don't fail - token is optional
      logger.debug(
        {
          path: req.path,
          error: error instanceof Error ? error.message : 'Unknown error'
        },
        'Optional auth token invalid or expired'
      );
    }

    next();
  } catch (error) {
    const err = error instanceof Error ? error : new Error(String(error));
    logger.error(err, 'Unexpected error in optional auth middleware');
    next();
  }
};
