/**
 * Pagination Utilities
 *
 * Helper functions for consistent pagination across all list endpoints
 * - parsePaginationParams: Extract and validate page/limit from query
 * - sendPaginated: Send paginated response with metadata
 */

/**
 * Parse and validate pagination parameters from query string
 *
 * @param query - Express query object
 * @returns Object with page, limit, and offset for database queries
 *
 * @example
 * const { page, limit, offset } = parsePaginationParams(req.query);
 * const items = await db.items.findMany({ skip: offset, take: limit });
 */
export function parsePaginationParams(query: any): {
  page: number;
  limit: number;
  offset: number;
} {
  // Parse page number (minimum 1)
  const page = Math.max(parseInt(query.page) || 1, 1);

  // Parse limit (minimum 1, maximum 100 for performance)
  const limit = Math.min(Math.max(parseInt(query.limit) || 20, 1), 100);

  // Calculate offset for database query
  const offset = (page - 1) * limit;

  return { page, limit, offset };
}

/**
 * Pagination response metadata
 */
export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

/**
 * Build paginated response with metadata
 *
 * @param data - Array of items to return
 * @param page - Current page number
 * @param limit - Items per page
 * @param total - Total count of items in database
 * @returns Paginated response object
 *
 * @example
 * const items = await db.items.findMany({ skip: offset, take: limit });
 * const total = await db.items.count();
 * return buildPaginatedResponse(items, page, limit, total);
 */
export function buildPaginatedResponse<T>(
  data: T[],
  page: number,
  limit: number,
  total: number
): PaginatedResponse<T> {
  return {
    success: true,
    data,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  };
}

/**
 * Pagination filter builder for common query parameters
 *
 * Builds Prisma/database filter objects from query parameters
 * Useful for places, events, reviews endpoints
 */
export interface FilterOptions {
  search?: string; // Full-text search
  difficulty?: string; // For places: 'easy', 'moderate', 'hard'
  type?: string; // For places/events: 'mountain', 'beach', 'forest', etc.
  facilities?: string[]; // Facility keys to filter for
  ratingMin?: number; // Minimum rating
  ratingMax?: number; // Maximum rating
  placeId?: string; // Filter by place ID (for reviews/events)
  month?: number; // Filter by month (for events)
  year?: number; // Filter by year (for events)
  lat?: number; // Latitude for geo-filtering
  lon?: number; // Longitude for geo-filtering
  radius?: number; // Radius in kilometers for geo-filtering
}

/**
 * Parse filter parameters from query string
 *
 * @param query - Express query object
 * @returns Parsed filter options
 *
 * @example
 * const filters = parseFilterParams(req.query);
 * const whereClause = buildWhereClause(filters);
 */
export function parseFilterParams(query: any): FilterOptions {
  return {
    search: query.search ? String(query.search).trim() : undefined,
    difficulty: query.difficulty ? String(query.difficulty).toLowerCase() : undefined,
    type: query.type ? String(query.type).toLowerCase() : undefined,
    ratingMin: query.ratingMin ? Math.max(parseFloat(query.ratingMin), 0) : undefined,
    ratingMax: query.ratingMax ? Math.min(parseFloat(query.ratingMax), 5) : undefined,
    facilities: query.facilities
      ? String(query.facilities)
          .split(',')
          .map((value) => value.trim().toLowerCase())
          .filter(Boolean)
      : undefined,
    placeId: query.placeId ? String(query.placeId).trim() : undefined,
    month: query.month ? Math.max(Math.min(parseInt(query.month), 12), 1) : undefined,
    year: query.year ? parseInt(query.year) : undefined,
    lat: query.lat ? parseFloat(query.lat) : undefined,
    lon: query.lon ? parseFloat(query.lon) : undefined,
    radius: query.radius ? Math.max(parseFloat(query.radius), 0.1) : undefined,
  };
}

/**
 * Parse sort parameter from query string
 *
 * Returns safe sort field and direction
 * Prevents SQL injection by validating against whitelist
 *
 * @param query - Express query object
 * @param allowedFields - Array of allowed sort fields
 * @returns Object with field and direction or null if invalid
 *
 * @example
 * const sort = parseSortParam(req.query, ['rating', 'created_at', 'name']);
 * // Expects: sort=rating:desc or sort=rating (defaults to asc)
 */
export function parseSortParam(
  query: any,
  allowedFields: string[]
): { field: string; direction: 'asc' | 'desc' } | null {
  if (!query.sort) return null;

  const [field, direction] = String(query.sort).split(':');

  // Validate field is in allowed list
  if (!allowedFields.includes(field)) {
    return null;
  }

  // Validate direction
  const validDirection = direction === 'desc' ? 'desc' : 'asc';

  return { field, direction: validDirection };
}
