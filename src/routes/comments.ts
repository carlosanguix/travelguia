/**
 * Comments Routes
 *
 * Sprint 3 endpoints for comments and discussions
 * - GET /comments          - List comments by place or event
 * - GET /comments/:id      - Get single comment
 * - POST /comments         - Create new comment on a place or event
 * - PATCH /comments/:id    - Update comment (author only)
 * - DELETE /comments/:id   - Delete comment (author only)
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
  sendCreated,
  sendForbidden,
  sendNotFound,
  sendSuccess,
} from '../utils/response';
import { logger, hashForLog } from '../utils/logger';

const router = Router();

/**
 * GET /comments
 * List comments with pagination and filtering
 *
 * Query params:
 * - page, limit
 * - placeId or eventId (at least one required)
 */
router.get(
  '/',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { page, limit, offset } = parsePaginationParams(req.query);
      const placeId = req.query.placeId as string | undefined;
      const eventId = req.query.eventId as string | undefined;

      if (!placeId && !eventId) {
        return sendBadRequest(
          res,
          'placeId or eventId query parameter is required'
        );
      }

      const where: any = {};
      if (placeId) where.place_id = placeId;
      if (eventId) where.event_id = eventId;

      const [total, comments] = await Promise.all([
        prisma.comment.count({ where }),
        prisma.comment.findMany({
          where,
          orderBy: { created_at: 'desc' },
          skip: offset,
          take: limit,
          include: {
            user: { select: { id: true, name: true } },
          },
        }),
      ]);

      const data = comments.map((comment) => ({
        id: comment.id,
        text: comment.text,
        visibility: comment.visibility,
        created_at: comment.created_at,
        updated_at: comment.updated_at,
        user: comment.user,
        place_id: comment.place_id,
        event_id: comment.event_id,
      }));

      return res.json(buildPaginatedResponse(data, page, limit, total));
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /comments/:id
 * Get comment details
 */
router.get(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const comment = await prisma.comment.findUnique({
        where: { id },
        include: {
          user: { select: { id: true, name: true } },
          place: { select: { id: true, name: true } },
          event: { select: { id: true, name: true } },
        },
      });

      if (!comment) {
        return sendNotFound(res, 'Comment not found');
      }

      return sendSuccess(res, comment);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /comments
 * Create new comment on a place or event
 *
 * Body: { placeId?, eventId?, text }
 */
router.post(
  '/',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.userId;
      const { placeId, eventId, text } = req.body as {
        placeId?: string;
        eventId?: string;
        text?: string;
      };

      if (!userId) {
        return sendForbidden(res, 'Not authenticated');
      }

      if (!text || typeof text !== 'string' || text.trim().length === 0) {
        return sendBadRequest(res, 'text is required');
      }

      if (!placeId && !eventId) {
        return sendBadRequest(
          res,
          'placeId or eventId must be provided'
        );
      }

      if (placeId && eventId) {
        return sendBadRequest(
          res,
          'Only one of placeId or eventId can be provided'
        );
      }

      // Ensure referenced entity exists
      if (placeId) {
        const place = await prisma.place.findUnique({
          where: { id: placeId },
          select: { id: true },
        });
        if (!place) {
          return sendBadRequest(res, 'Invalid placeId');
        }
      }

      if (eventId) {
        const event = await prisma.event.findUnique({
          where: { id: eventId },
          select: { id: true },
        });
        if (!event) {
          return sendBadRequest(res, 'Invalid eventId');
        }
      }

      const created = await prisma.comment.create({
        data: {
          user_id: userId,
          place_id: placeId ?? null,
          event_id: eventId ?? null,
          text: text.trim(),
        },
        include: {
          user: { select: { id: true, name: true } },
        },
      });

      logger.info(
        {
          userId: hashForLog(userId),
          commentId: created.id,
          placeId,
          eventId,
        },
        'Comment created'
      );

      return sendCreated(res, {
        id: created.id,
        text: created.text,
        visibility: created.visibility,
        created_at: created.created_at,
        updated_at: created.updated_at,
        user: created.user,
        place_id: created.place_id,
        event_id: created.event_id,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PATCH /comments/:id
 * Update comment content (author only)
 */
router.patch(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user?.userId;

      const existing = await prisma.comment.findUnique({
        where: { id },
      });

      if (!existing) {
        return sendNotFound(res, 'Comment not found');
      }

      if (existing.user_id !== userId) {
        return sendForbidden(res, 'You can only edit your own comments');
      }

      if (
        typeof req.body.text !== 'string' ||
        req.body.text.trim().length === 0
      ) {
        return sendBadRequest(res, 'text cannot be empty');
      }

      const updated = await prisma.comment.update({
        where: { id },
        data: { text: req.body.text.trim() },
        include: {
          user: { select: { id: true, name: true } },
        },
      });

      logger.info(
        { userId: hashForLog(userId), commentId: id },
        'Comment updated'
      );

      return sendSuccess(res, {
        id: updated.id,
        text: updated.text,
        visibility: updated.visibility,
        created_at: updated.created_at,
        updated_at: updated.updated_at,
        user: updated.user,
        place_id: updated.place_id,
        event_id: updated.event_id,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /comments/:id
 * Delete comment (author only)
 */
router.delete(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user?.userId;

      const existing = await prisma.comment.findUnique({
        where: { id },
      });

      if (!existing) {
        return sendNotFound(res, 'Comment not found');
      }

      if (existing.user_id !== userId) {
        return sendForbidden(res, 'You can only delete your own comments');
      }

      await prisma.comment.delete({
        where: { id },
      });

      logger.info(
        { userId: hashForLog(userId), commentId: id },
        'Comment deleted'
      );

      return sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
