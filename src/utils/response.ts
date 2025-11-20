// Standardized API response wrapper
import { Response } from 'express';

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    message: string;
    code?: string;
    details?: unknown;
  };
}

/**
 * Send a success response
 */
export const sendSuccess = <T>(
  res: Response,
  data: T,
  statusCode = 200
): Response => {
  return res.status(statusCode).json({
    success: true,
    data,
  } as ApiResponse<T>);
};

/**
 * Send a created response (201)
 */
export const sendCreated = <T>(
  res: Response,
  data: T
): Response => {
  return sendSuccess(res, data, 201);
};

/**
 * Send an error response
 */
export const sendError = (
  res: Response,
  message: string,
  statusCode = 400,
  code?: string,
  details?: unknown
): Response => {
  return res.status(statusCode).json({
    success: false,
    error: {
      message,
      code,
      details: process.env.NODE_ENV === 'development' ? details : undefined,
    },
  } as ApiResponse);
};

/**
 * Common error responses
 */
export const sendBadRequest = (
  res: Response,
  message: string,
  details?: unknown
): Response => {
  return sendError(res, message, 400, 'BAD_REQUEST', details);
};

export const sendUnauthorized = (
  res: Response,
  message = 'Authentication failed'
): Response => {
  return sendError(res, message, 401, 'UNAUTHORIZED');
};

export const sendForbidden = (
  res: Response,
  message = 'Access denied'
): Response => {
  return sendError(res, message, 403, 'FORBIDDEN');
};

export const sendNotFound = (
  res: Response,
  message = 'Resource not found'
): Response => {
  return sendError(res, message, 404, 'NOT_FOUND');
};

export const sendConflict = (
  res: Response,
  message: string
): Response => {
  return sendError(res, message, 409, 'CONFLICT');
};

export const sendTooManyRequests = (
  res: Response,
  message = 'Too many requests',
  retryAfterSeconds?: number
): Response => {
  if (retryAfterSeconds && retryAfterSeconds > 0) {
    res.setHeader('Retry-After', String(Math.ceil(retryAfterSeconds)));
  }
  return sendError(res, message, 429, 'TOO_MANY_REQUESTS');
};

export const sendInternalError = (
  res: Response,
  message = 'Internal server error',
  details?: unknown
): Response => {
  return sendError(
    res,
    message,
    500,
    'INTERNAL_ERROR',
    details
  );
};
