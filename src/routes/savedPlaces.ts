/**
 * Saved Places Routes
 *
 * Endpoints for user saved places (favorites/bookmarks)
 * - GET /saved-places        - List user's saved places (optional filter by placeId)
 * - POST /saved-places       - Save a place
 * - DELETE /saved-places/:id - Remove saved place
 */

import { Router, Request, Response, NextFunction } from 'express';
import { authMiddleware } from '../middleware/auth';
import { prisma } from '../config/database';
import {
  parsePaginationParams,
  buildPaginatedResponse,
} from '../utils/pagination';
import {
  sendBadRequest,
  sendNotFound,
  sendSuccess,
} from '../utils/response';
import { logger, hashForLog } from '../utils/logger';

const router = Router();

/**
 * GET /saved-places
 * List current user's saved places with pagination
 *
 * Query params:
 * - page, limit
 * - placeId (optional, to check if a specific place is saved)
 */
router.get(
  '/',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.userId;
      if (!userId) {
        return sendBadRequest(res, 'User not authenticated');
      }

      const { page, limit, offset } = parsePaginationParams(req.query);
      const placeId = req.query.placeId as string | undefined;

      const where: any = { user_id: userId };
      if (placeId) {
        where.place_id = placeId;
      }

      const [total, savedPlaces] = await Promise.all([
        prisma.savedPlace.count({ where }),
        prisma.savedPlace.findMany({
          where,
          orderBy: { created_at: 'desc' },
          skip: offset,
          take: limit,
          include: {
            place: {
              select: {
                id: true,
                name: true,
                description: true,
                type: true,
                difficulty: true,
              },
            },
          },
        }),
      ]);

      const data = savedPlaces.map((saved) => ({
        id: saved.id,
        created_at: saved.created_at,
        place: saved.place,
      }));

      return res.json(buildPaginatedResponse(data, page, limit, total));
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /saved-places
 * Save a place to current user's favorites
 * Body: { placeId: string }
 */
router.post(
  '/',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.userId;
      if (!userId) {
        return sendBadRequest(res, 'User not authenticated');
      }

      const { placeId } = req.body as { placeId?: string };

      if (!placeId || typeof placeId !== 'string') {
        return sendBadRequest(res, 'placeId is required');
      }

      // Ensure place exists
      const place = await prisma.place.findUnique({
        where: { id: placeId },
        select: { id: true },
      });

      if (!place) {
        return sendBadRequest(res, 'Invalid placeId');
      }

      // Check if already saved
      const existing = await prisma.savedPlace.findUnique({
        where: {
          user_id_place_id: {
            user_id: userId,
            place_id: placeId,
          },
        },
      });

      if (existing) {
        // Idempotent: just return the existing record
        const existingWithPlace = await prisma.savedPlace.findUnique({
          where: { id: existing.id },
          include: {
            place: {
              select: {
                id: true,
                name: true,
                description: true,
                type: true,
                difficulty: true,
              },
            },
          },
        });

        return sendSuccess(res, existingWithPlace);
      }

      const created = await prisma.savedPlace.create({
        data: {
          user_id: userId,
          place_id: placeId,
        },
        include: {
          place: {
            select: {
              id: true,
              name: true,
              description: true,
              type: true,
              difficulty: true,
            },
          },
        },
      });

      logger.info(
        { userId: hashForLog(userId), placeId },
        'Place saved to favorites'
      );

      return sendSuccess(res, created);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /saved-places/:id
 * Remove place from user's saved places
 */
router.delete(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.userId;
      const { id } = req.params;

      if (!userId) {
        return sendBadRequest(res, 'User not authenticated');
      }

      const existing = await prisma.savedPlace.findUnique({
        where: { id },
        select: { id: true, user_id: true },
      });

      if (!existing) {
        return sendNotFound(res, 'Saved place not found');
      }

      if (existing.user_id !== userId) {
        return sendBadRequest(
          res,
          'You can only remove your own saved places'
        );
      }

      await prisma.savedPlace.delete({
        where: { id },
      });

      logger.info(
        { userId: hashForLog(userId), savedPlaceId: id },
        'Place removed from favorites'
      );

      return sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
