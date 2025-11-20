/**
 * Reviews Routes
 *
 * Sprint 3 endpoints for reviews and ratings
 * - GET /reviews          - List reviews (by place, route, tour or event)
 * - GET /reviews/:id      - Get single review details
 * - POST /reviews         - Create new review (typically for a place)
 * - PATCH /reviews/:id    - Update review (author only)
 * - DELETE /reviews/:id   - Delete review (author only)
 *
 * Note: The spec menciona rutas del estilo `/places/:id/reviews`; en esta
 * implementación inicial exponemos `/reviews` con `placeId` como filtro,
 * manteniendo el mismo comportamiento y pudiendo añadir alias de ruta
 * específicos más adelante si es necesario.
 */

import { Router, Request, Response, NextFunction } from 'express';
import { authMiddleware } from '../middleware/auth';
import { prisma } from '../config/database';
import {
  parsePaginationParams,
  parseFilterParams,
  parseSortParam,
  buildPaginatedResponse,
} from '../utils/pagination';
import {
  sendBadRequest,
  sendCreated,
  sendForbidden,
  sendNotFound,
  sendSuccess,
  sendTooManyRequests,
} from '../utils/response';
import { logger, hashForLog } from '../utils/logger';

const router = Router();

/**
 * GET /reviews
 * List reviews with filtering and pagination
 *
 * Query params:
 * - page, limit
 * - placeId (required for MVP)
 * - ratingMin, ratingMax
 * - sort (created_at or rating, asc/desc)
 */
router.get(
  '/',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = parseFilterParams(req.query);
      const { page, limit, offset } = parsePaginationParams(req.query);

      if (!filters.placeId) {
        return sendBadRequest(res, 'placeId query parameter is required');
      }

      const sort =
        parseSortParam(req.query, ['created_at', 'rating']) ||
        ({ field: 'created_at', direction: 'desc' } as const);

      // Build where clause
      const where: any = {
        place_id: filters.placeId,
      };

      if (filters.ratingMin != null || filters.ratingMax != null) {
        where.rating = {};
        if (filters.ratingMin != null) {
          where.rating.gte = Math.floor(filters.ratingMin);
        }
        if (filters.ratingMax != null) {
          where.rating.lte = Math.ceil(filters.ratingMax);
        }
      }

      // Only public reviews are visible, except the author's own reviews
      const userId = req.user?.userId;
      if (userId) {
        where.OR = [
          { visibility: 'public' },
          { user_id: userId },
        ];
      } else {
        where.visibility = 'public';
      }

      const [total, reviews] = await Promise.all([
        prisma.review.count({ where }),
        prisma.review.findMany({
          where,
          orderBy: { [sort.field]: sort.direction },
          skip: offset,
          take: limit,
          include: {
            user: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        }),
      ]);

      const data = reviews.map((review) => ({
        id: review.id,
        rating: review.rating,
        text: review.text,
        visibility: review.visibility,
        created_at: review.created_at,
        updated_at: review.updated_at,
        user: {
          id: review.user.id,
          name: review.user.name,
        },
      }));

      return res.json(buildPaginatedResponse(data, page, limit, total));
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /reviews/:id
 * Get review details
 */
router.get(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user?.userId;

      const review = await prisma.review.findUnique({
        where: { id },
        include: {
          user: {
            select: {
              id: true,
              name: true,
            },
          },
          place: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      });

      if (!review) {
        return sendNotFound(res, 'Review not found');
      }

      // Enforce visibility: private reviews solo visibles para el autor
      if (review.visibility === 'private' && review.user_id !== userId) {
        return sendForbidden(res, 'You are not allowed to view this review');
      }

      return sendSuccess(res, {
        id: review.id,
        rating: review.rating,
        text: review.text,
        visibility: review.visibility,
        created_at: review.created_at,
        updated_at: review.updated_at,
        user: {
          id: review.user.id,
          name: review.user.name,
        },
        place: review.place,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /reviews
 * Create new review for a place
 *
 * Body: { placeId, rating, text, visibility? }
 * Rate limit: max 5 reviews per user per day
 */
router.post(
  '/',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.userId;

      if (!userId) {
        return sendForbidden(res, 'Not authenticated');
      }

      const { placeId, rating, text, visibility } = req.body as {
        placeId?: string;
        rating?: number;
        text?: string;
        visibility?: string;
      };

      if (!placeId || typeof placeId !== 'string') {
        return sendBadRequest(res, 'placeId is required');
      }

      const numericRating = Number(rating);
      if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5) {
        return sendBadRequest(res, 'rating must be an integer between 1 and 5');
      }

      if (!text || typeof text !== 'string' || text.trim().length === 0) {
        return sendBadRequest(res, 'text is required');
      }

      const visibilityValue =
        visibility === 'private' ? 'private' : 'public';

      // Rate limiting: max 5 reviews per user per day
      const now = new Date();
      const startOfDay = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        0,
        0,
        0,
        0
      );

      const todaysReviewsCount = await prisma.review.count({
        where: {
          user_id: userId,
          created_at: {
            gte: startOfDay,
          },
        },
      });

      if (todaysReviewsCount >= 5) {
        logger.warn(
          { userId: hashForLog(userId), placeId },
          'Daily review limit exceeded'
        );
        return sendTooManyRequests(
          res,
          'You have reached the daily limit of 5 reviews',
          24 * 60 * 60
        );
      }

      // Ensure place exists
      const place = await prisma.place.findUnique({
        where: { id: placeId },
        select: { id: true },
      });

      if (!place) {
        return sendBadRequest(res, 'Invalid placeId');
      }

      const created = await prisma.review.create({
        data: {
          user_id: userId,
          place_id: placeId,
          rating: numericRating,
          text: text.trim(),
          visibility: visibilityValue,
        },
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
      });

      logger.info(
        { userId: hashForLog(userId), reviewId: created.id, placeId },
        'Review created'
      );

      return sendCreated(res, {
        id: created.id,
        rating: created.rating,
        text: created.text,
        visibility: created.visibility,
        created_at: created.created_at,
        updated_at: created.updated_at,
        user: created.user,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PATCH /reviews/:id
 * Update review content or rating (author only)
 */
router.patch(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user?.userId;

      const existing = await prisma.review.findUnique({
        where: { id },
      });

      if (!existing) {
        return sendNotFound(res, 'Review not found');
      }

      if (existing.user_id !== userId) {
        return sendForbidden(res, 'You can only edit your own reviews');
      }

      const updates: any = {};

      if (req.body.rating !== undefined) {
        const numericRating = Number(req.body.rating);
        if (
          !Number.isInteger(numericRating) ||
          numericRating < 1 ||
          numericRating > 5
        ) {
          return sendBadRequest(
            res,
            'rating must be an integer between 1 and 5'
          );
        }
        updates.rating = numericRating;
      }

      if (req.body.text !== undefined) {
        if (
          typeof req.body.text !== 'string' ||
          req.body.text.trim().length === 0
        ) {
          return sendBadRequest(res, 'text cannot be empty');
        }
        updates.text = req.body.text.trim();
      }

      if (req.body.visibility !== undefined) {
        updates.visibility =
          req.body.visibility === 'private' ? 'private' : 'public';
      }

      const updated = await prisma.review.update({
        where: { id },
        data: updates,
        include: {
          user: {
            select: { id: true, name: true },
          },
        },
      });

      logger.info(
        { userId: hashForLog(userId), reviewId: id },
        'Review updated'
      );

      return sendSuccess(res, {
        id: updated.id,
        rating: updated.rating,
        text: updated.text,
        visibility: updated.visibility,
        created_at: updated.created_at,
        updated_at: updated.updated_at,
        user: updated.user,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /reviews/:id
 * Delete review (author only)
 */
router.delete(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user?.userId;

      const existing = await prisma.review.findUnique({
        where: { id },
      });

      if (!existing) {
        return sendNotFound(res, 'Review not found');
      }

      if (existing.user_id !== userId) {
        return sendForbidden(res, 'You can only delete your own reviews');
      }

      await prisma.review.delete({
        where: { id },
      });

      logger.info(
        { userId: hashForLog(userId), reviewId: id },
        'Review deleted'
      );

      return sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
