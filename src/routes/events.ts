/**
 * Events Routes
 *
 * Sprint 3 endpoints for event discovery and calendar
 * - GET /events                 - List events with filtering
 * - GET /events/:id             - Get event details
 * - GET /events/:id/analytics   - Get basic analytics for organiser
 * - POST /events                - Create new event (organiser only)
 * - PATCH /events/:id           - Update event (organiser only)
 * - DELETE /events/:id          - Delete event (organiser only)
 */

import { Router, Request, Response, NextFunction } from 'express';
import { authMiddleware } from '../middleware/auth';
import { prisma } from '../config/database';
import {
  parsePaginationParams,
  parseFilterParams,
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

const ensureOrganiser = async (userId: string | undefined) => {
  if (!userId) {
    return false;
  }
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });
  return user?.role === 'guide' || user?.role === 'organiser' || user?.role === 'admin';
};

/**
 * GET /events
 * List events with pagination and basic filtering
 *
 * Query params:
 * - page, limit
 * - month, year (calendar view)
 * - placeId (filter by place)
 */
router.get(
  '/',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = parseFilterParams(req.query);
      const { page, limit, offset } = parsePaginationParams(req.query);

      const where: any = {};

      if (filters.placeId) {
        where.place_id = filters.placeId;
      }

      if (filters.year && filters.month) {
        const from = new Date(filters.year, filters.month - 1, 1);
        const to = new Date(filters.year, filters.month, 0, 23, 59, 59, 999);
        where.start_time = {
          gte: from,
          lte: to,
        };
      }

      const [total, events] = await Promise.all([
        prisma.event.count({ where }),
        prisma.event.findMany({
          where,
          orderBy: { start_time: 'asc' },
          skip: offset,
          take: limit,
          include: {
            place: { select: { id: true, name: true } },
            organiser: { select: { id: true, name: true } },
          },
        }),
      ]);

      const data = events.map((event) => ({
        id: event.id,
        name: event.name,
        description: event.description,
        start_time: event.start_time,
        end_time: event.end_time,
        place: event.place,
        organiser: event.organiser,
      }));

      return res.json(buildPaginatedResponse(data, page, limit, total));
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /events/:id
 * Get event details
 */
router.get(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const event = await prisma.event.findUnique({
        where: { id },
        include: {
          organiser: { select: { id: true, name: true } },
          place: { select: { id: true, name: true, coordinates: true } },
          comments: {
            select: {
              id: true,
              text: true,
              created_at: true,
              user: { select: { id: true, name: true } },
            },
            take: 10,
            orderBy: { created_at: 'desc' },
          },
        },
      });

      if (!event) {
        return sendNotFound(res, 'Event not found');
      }

      return sendSuccess(res, event);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * GET /events/:id/analytics
 * Basic organiser analytics: comments count and average rating (from reviews)
 */
router.get(
  '/:id/analytics',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user?.userId;

      const event = await prisma.event.findUnique({
        where: { id },
        select: { id: true, organiser_id: true },
      });

      if (!event) {
        return sendNotFound(res, 'Event not found');
      }

      if (event.organiser_id !== userId) {
        return sendForbidden(
          res,
          'Only the organiser can view event analytics'
        );
      }

      const [reviewsAgg, commentsCount] = await Promise.all([
        prisma.review.aggregate({
          where: { event_id: id },
          _avg: { rating: true },
          _count: true,
        }),
        prisma.comment.count({
          where: { event_id: id },
        }),
      ]);

      return sendSuccess(res, {
        eventId: id,
        averageRating: reviewsAgg._avg.rating ?? 0,
        totalReviews: reviewsAgg._count,
        totalComments: commentsCount,
      });
    } catch (error) {
      next(error);
    }
  }
);

/**
 * POST /events
 * Create new event (organiser only)
 */
router.post(
  '/',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.userId;

      if (!(await ensureOrganiser(userId))) {
        return sendForbidden(
          res,
          'Only organisers can create events'
        );
      }

      const {
        name,
        description,
        placeId,
        start_time,
        end_time,
        capacity,
      } = req.body as {
        name?: string;
        description?: string;
        placeId?: string;
        start_time?: string;
        end_time?: string;
        capacity?: number;
      };

      if (!name || !description || !start_time || !end_time) {
        return sendBadRequest(
          res,
          'name, description, start_time and end_time are required'
        );
      }

      const start = new Date(start_time);
      const end = new Date(end_time);

      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        return sendBadRequest(res, 'Invalid start_time or end_time');
      }

      if (placeId) {
        const place = await prisma.place.findUnique({
          where: { id: placeId },
          select: { id: true },
        });
        if (!place) {
          return sendBadRequest(res, 'Invalid placeId');
        }
      }

      const created = await prisma.event.create({
        data: {
          name,
          description,
          organiser_id: userId!,
          place_id: placeId ?? null,
          start_time: start,
          end_time: end,
          capacity: capacity ?? 20,
        },
        include: {
          organiser: { select: { id: true, name: true } },
          place: { select: { id: true, name: true } },
        },
      });

      logger.info(
        { userId: hashForLog(userId), eventId: created.id },
        'Event created'
      );

      return sendCreated(res, created);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * PATCH /events/:id
 * Update event details (organiser only)
 */
router.patch(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user?.userId;

      const existing = await prisma.event.findUnique({
        where: { id },
      });

      if (!existing) {
        return sendNotFound(res, 'Event not found');
      }

      if (existing.organiser_id !== userId) {
        return sendForbidden(res, 'Only organiser can update this event');
      }

      const data: any = {};

      if (req.body.name) data.name = req.body.name;
      if (req.body.description) data.description = req.body.description;
      if (req.body.capacity != null) data.capacity = Number(req.body.capacity);

      if (req.body.start_time) {
        const start = new Date(req.body.start_time);
        if (Number.isNaN(start.getTime())) {
          return sendBadRequest(res, 'Invalid start_time');
        }
        data.start_time = start;
      }

      if (req.body.end_time) {
        const end = new Date(req.body.end_time);
        if (Number.isNaN(end.getTime())) {
          return sendBadRequest(res, 'Invalid end_time');
        }
        data.end_time = end;
      }

      const updated = await prisma.event.update({
        where: { id },
        data,
        include: {
          organiser: { select: { id: true, name: true } },
          place: { select: { id: true, name: true } },
        },
      });

      logger.info(
        { userId: hashForLog(userId), eventId: id },
        'Event updated'
      );

      return sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  }
);

/**
 * DELETE /events/:id
 * Delete event (organiser only)
 */
router.delete(
  '/:id',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const userId = req.user?.userId;

      const existing = await prisma.event.findUnique({
        where: { id },
        select: { organiser_id: true },
      });

      if (!existing) {
        return sendNotFound(res, 'Event not found');
      }

      if (existing.organiser_id !== userId) {
        return sendForbidden(res, 'Only organiser can delete this event');
      }

      await prisma.event.delete({
        where: { id },
      });

      logger.info(
        { userId: hashForLog(userId), eventId: id },
        'Event deleted'
      );

      return sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
