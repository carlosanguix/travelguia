/**
 * Places Routes
 *
 * Sprint 2 endpoints for place discovery, search, and filtering
 * - GET / - List places with pagination and filters
 * - GET /:id - Get place details
 * - POST / - Create new place (admin)
 * - PUT /:id - Update place (admin)
 * - DELETE /:id - Delete place (admin)
 */

import { Router, Request, Response, NextFunction } from 'express';
import { authMiddleware } from '../middleware/auth';
import { prisma } from '../config/database';
import { sendSuccess } from '../utils/response';
import {
  parsePaginationParams,
  parseFilterParams,
  buildPaginatedResponse,
  parseSortParam,
} from '../utils/pagination';
import { logger } from '../utils/logger';

const router = Router();

type Coordinates = { lat: number; lon: number };

const parseCoordinates = (
  coordinates: string | null,
  latitude: number | null,
  longitude: number | null
): Coordinates | null => {
  if (latitude != null && longitude != null) {
    return { lat: latitude, lon: longitude };
  }

  if (!coordinates) return null;

  try {
    const parsed = JSON.parse(coordinates) as {
      lat?: number;
      lon?: number;
    };
    if (
      typeof parsed.lat === 'number' &&
      typeof parsed.lon === 'number'
    ) {
      return { lat: parsed.lat, lon: parsed.lon };
    }
  } catch {
    // Ignore invalid JSON and fall through
  }

  return null;
};

const parseFacilities = (facilities: string | null): string[] => {
  if (!facilities) return [];
  try {
    const parsed = JSON.parse(facilities) as Record<string, unknown>;
    return Object.entries(parsed)
      .filter(([, value]) => value === true)
      .map(([key]) => key);
  } catch {
    return [];
  }
};

const haversineDistanceKm = (
  from: Coordinates,
  to: Coordinates
): number => {
  const R = 6371; // Earth radius in km
  const toRad = (value: number) => (value * Math.PI) / 180;

  const dLat = toRad(to.lat - from.lat);
  const dLon = toRad(to.lon - from.lon);

  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) *
      Math.sin(dLon / 2) *
      Math.cos(lat1) *
      Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
};

/**
 * GET /places
 * List places with pagination and filtering
 * Query params: page, limit, difficulty, type, facilities, search, sort, lat, lon, radius
 *
 * Example: GET /places?page=1&limit=20&difficulty=easy&type=mountain
 */
router.get('/', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // Parse pagination params
    const { page, limit, offset } = parsePaginationParams(req.query);

    // Parse filter params
    const filters = parseFilterParams(req.query);

    // Build where clause for Prisma query
    interface WhereClause {
      AND?: Array<any>;
      difficulty?: string;
      type?: string;
    }

    const where: WhereClause = {};
    const andConditions: any[] = [];

    // Filter by difficulty
    if (filters.difficulty && ['easy', 'moderate', 'hard'].includes(filters.difficulty)) {
      where.difficulty = filters.difficulty;
    }

    // Filter by type
    if (filters.type) {
      where.type = filters.type;
    }

    // Filter by search text (name or description)
    if (filters.search) {
      andConditions.push({
        OR: [
          { name: { contains: filters.search, mode: 'insensitive' } },
          { description: { contains: filters.search, mode: 'insensitive' } },
        ],
      });
    }

    // Apply AND conditions if any
    if (andConditions.length > 0) {
      where.AND = andConditions;
    }

    // Determine safe sort parameters
    const sort = parseSortParam(req.query, ['rating', 'created_at', 'name']);

    // Fetch all matching places first; we will apply
    // facilities, rating and geo filters plus sorting in-memory,
    // then paginate the final result.
    const places = await prisma.place.findMany({
      where,
      select: {
        id: true,
        name: true,
        description: true,
        type: true,
        difficulty: true,
        latitude: true,
        longitude: true,
        coordinates: true,
        facilities: true,
        created_at: true,
        _count: {
          select: { reviews: true },
        },
      },
    });

    // Calculate average rating from reviews and normalize fields
    type RawPlace = (typeof places)[number];

    type PlaceWithStats = {
      id: string;
      name: string;
      description: string;
      difficulty: string;
      type: string;
      coordinates: Coordinates | null;
      facilities: string[];
      rating: number;
      reviewCount: number;
      created_at: Date;
    };

    const placesWithStats: PlaceWithStats[] = await Promise.all(
      places.map(async (place: RawPlace) => {
        const avgRating = await prisma.review.aggregate({
          where: { place_id: place.id, visibility: 'public' },
          _avg: { rating: true },
        });

        const coords = parseCoordinates(
          place.coordinates,
          place.latitude,
          place.longitude
        );
        const facilitiesList = parseFacilities(place.facilities);

        return {
          id: place.id,
          name: place.name,
          description: place.description,
          difficulty: place.difficulty,
          type: place.type,
          coordinates: coords,
          facilities: facilitiesList,
          rating: avgRating._avg.rating || 0,
          reviewCount: place._count.reviews,
          created_at: place.created_at,
        };
      })
    );

    // Filter by facilities (require all requested facilities)
    let filtered: PlaceWithStats[] = placesWithStats;
    if (filters.facilities && filters.facilities.length > 0) {
      filtered = filtered.filter((place: PlaceWithStats) =>
        filters.facilities!.every((facility) =>
          place.facilities.includes(facility)
        )
      );
    }

    // Filter by rating range if provided
    if (filters.ratingMin != null) {
      filtered = filtered.filter(
        (place: PlaceWithStats) =>
          place.rating >= (filters.ratingMin as number)
      );
    }
    if (filters.ratingMax != null) {
      filtered = filtered.filter(
        (place: PlaceWithStats) =>
          place.rating <= (filters.ratingMax as number)
      );
    }

    // Geo-filtering based on lat, lon, radius
    if (
      filters.lat != null &&
      filters.lon != null &&
      filters.radius != null
    ) {
      const center: Coordinates = {
        lat: filters.lat,
        lon: filters.lon,
      };
      filtered = filtered.filter((place: PlaceWithStats) => {
        if (!place.coordinates) return false;
        const distance = haversineDistanceKm(center, place.coordinates);
        return distance <= (filters.radius as number);
      });
    }

    // Sorting
    if (sort) {
      filtered.sort((a: PlaceWithStats, b: PlaceWithStats) => {
        const direction = sort.direction === 'asc' ? 1 : -1;
        if (sort.field === 'rating') {
          return (a.rating - b.rating) * direction;
        }
        if (sort.field === 'created_at') {
          return (
            (a.created_at.getTime() - b.created_at.getTime()) * direction
          );
        }
        if (sort.field === 'name') {
          return a.name.localeCompare(b.name) * direction;
        }
        return 0;
      });
    } else {
      // Default sort: newest first
      filtered.sort(
        (a: PlaceWithStats, b: PlaceWithStats) =>
          b.created_at.getTime() - a.created_at.getTime()
      );
    }

    const total = filtered.length;
    const paginatedData = filtered.slice(offset, offset + limit);

    logger.info(
      { filter: filters, pagination: { page, limit, total } },
      `Fetched ${paginatedData.length} places`
    );

    return res.json(
      buildPaginatedResponse(paginatedData, page, limit, total)
    );
  } catch (error) {
    logger.error({ error: (error as Error).message }, 'Error fetching places');
    next(error);
  }
});

/**
 * GET /places/:id
 * Get place details with related reviews, routes, and events
 */
router.get('/:id', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;

    // Fetch place with related data
    const place = await prisma.place.findUnique({
      where: { id },
      include: {
        reviews: {
          select: {
            id: true,
            rating: true,
            text: true,
            created_at: true,
            user: {
              select: { id: true, name: true },
            },
          },
          orderBy: { created_at: 'desc' },
          take: 5, // Limit to recent reviews
        },
        routes: {
          select: {
            id: true,
            name: true,
            distance_km: true,
            estimated_duration_hours: true,
          },
          take: 5,
        },
        events: {
          select: {
            id: true,
            name: true,
            start_time: true,
            end_time: true,
            organiser_id: true,
          },
          where: {
            start_time: { gte: new Date() }, // Only future events
          },
          take: 5,
        },
      },
    });

    if (!place) {
      return res.status(404).json({
        success: false,
        error: { message: 'Place not found', code: 'NOT_FOUND' },
      });
    }

    // Calculate average rating (only public reviews)
    const avgRating = await prisma.review.aggregate({
      where: { place_id: id, visibility: 'public' },
      _avg: { rating: true },
      _count: true,
    });

    const placeWithStats = {
      id: place.id,
      name: place.name,
      description: place.description,
      type: place.type,
      difficulty: place.difficulty,
      coordinates: parseCoordinates(
        (place as any).coordinates ?? null,
        (place as any).latitude ?? null,
        (place as any).longitude ?? null
      ),
      facilities: parseFacilities((place as any).facilities ?? null),
      created_at: place.created_at,
      updated_at: place.updated_at,
      reviews: place.reviews,
      routes: place.routes,
      events: place.events.map((event) => ({
        id: event.id,
        name: event.name,
        start_time: event.start_time,
        end_time: event.end_time,
        organiser_id: event.organiser_id,
      })),
      rating: avgRating._avg.rating || 0,
      totalReviews: avgRating._count,
    };

    logger.info({ placeId: id }, 'Fetched place details');

    return sendSuccess(res, placeWithStats);
  } catch (error) {
    logger.error({ error: (error as Error).message, placeId: req.params.id }, 'Error fetching place');
    next(error);
  }
});

/**
 * POST /places
 * Create new place (admin only)
 */
router.post('/', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // TODO: Sprint 2+ implementation
    // - Validate admin role
    // - Validate place data
    // - Create place in database
    // - Return created place
    res.json({
      success: true,
      data: null,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * PUT /places/:id
 * Update place details (admin only)
 */
router.put('/:id', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // TODO: Sprint 2+ implementation
    // - Validate admin role
    // - Update place in database
    // - Return updated place
    res.json({
      success: true,
      data: null,
    });
  } catch (error) {
    next(error);
  }
});

/**
 * DELETE /places/:id
 * Delete place (admin only)
 */
router.delete('/:id', authMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    // TODO: Sprint 2+ implementation
    // - Validate admin role
    // - Delete place from database
    // - Return success
    res.json({
      success: true,
      data: null,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
