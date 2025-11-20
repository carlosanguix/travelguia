import request from 'supertest';
import app from '../../app';
import { prisma } from '../../config/database';
import { tokenService } from '../../services/tokenService';

describe('Places Routes', () => {
  let accessToken: string;
  let userId: string;
  let placeId: string;

  beforeAll(async () => {
    // Create a test user
    const user = await prisma.user.create({
      data: {
        email: `test-places-${Date.now()}@test.com`,
        password_hash: 'hashed_password',
        name: 'Test User',
      },
    });

    userId = user.id;

    // Create JWT token
    accessToken = tokenService.generateAccessToken(user.id, user.email);

    // Create a test place
    const place = await prisma.place.create({
      data: {
        name: 'Test Place',
        description: 'A beautiful test place',
        type: 'mountain',
        difficulty: 'easy',
        coordinates: JSON.stringify({ lat: 40.1234, lon: -74.5678 }),
        sustainability_score: 85,
        facilities: JSON.stringify({
          parking: true,
          restrooms: true,
          water: true,
        }),
      },
    });

    placeId = place.id;

    // Create more places for pagination tests
    for (let i = 0; i < 25; i++) {
      await prisma.place.create({
        data: {
          name: `Test Place ${i + 2}`,
          description: `Test description ${i + 2}`,
          type: i % 2 === 0 ? 'mountain' : 'forest',
          difficulty: i % 3 === 0 ? 'easy' : i % 3 === 1 ? 'moderate' : 'hard',
          coordinates: JSON.stringify({ lat: 40 + i * 0.1, lon: -74 + i * 0.1 }),
        },
      });
    }

    // Create reviews for the first place
    for (let i = 1; i <= 3; i++) {
      await prisma.review.create({
        data: {
          place_id: placeId,
          user_id: userId,
          rating: 3 + i,
          text: `Great place! Rating ${3 + i}`,
          visibility: 'public',
        },
      });
    }
  });

  afterAll(async () => {
    // Cleanup
    await prisma.review.deleteMany({ where: { place_id: placeId } });
    await prisma.place.deleteMany({});
    await prisma.user.delete({ where: { id: userId } });
  });

  describe('GET /places', () => {
    test('should return paginated list of places', async () => {
      const response = await request(app)
        .get('/places')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('data');
      expect(response.body).toHaveProperty('pagination');
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.pagination).toHaveProperty('page', 1);
      expect(response.body.pagination).toHaveProperty('limit', 20);
      expect(response.body.pagination).toHaveProperty('total');
      expect(response.body.pagination).toHaveProperty('pages');
    });

    test('should return first page with 20 items by default', async () => {
      const response = await request(app)
        .get('/places')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data.length).toBeLessThanOrEqual(20);
      expect(response.body.pagination.page).toBe(1);
    });

    test('should respect custom limit parameter', async () => {
      const response = await request(app)
        .get('/places?limit=5')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data.length).toBeLessThanOrEqual(5);
      expect(response.body.pagination.limit).toBe(5);
    });

    test('should cap limit at 100', async () => {
      const response = await request(app)
        .get('/places?limit=500')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.pagination.limit).toBeLessThanOrEqual(100);
    });

    test('should support pagination', async () => {
      const page1 = await request(app)
        .get('/places?page=1&limit=10')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      const page2 = await request(app)
        .get('/places?page=2&limit=10')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(page1.body.pagination.page).toBe(1);
      expect(page2.body.pagination.page).toBe(2);

      // Different pages should have different data (unless very few items)
      if (page1.body.data.length > 0 && page2.body.data.length > 0) {
        const page1Ids = page1.body.data.map((p: any) => p.id);
        const page2Ids = page2.body.data.map((p: any) => p.id);
        expect(page1Ids).not.toEqual(page2Ids);
      }
    });

    test('should filter by difficulty', async () => {
      const response = await request(app)
        .get('/places?difficulty=easy')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data.length).toBeGreaterThan(0);
      response.body.data.forEach((place: any) => {
        expect(place.difficulty).toBe('easy');
      });
    });

    test('should filter by search text', async () => {
      const response = await request(app)
        .get(`/places?search=Test`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data.length).toBeGreaterThan(0);
      response.body.data.forEach((place: any) => {
        expect(
          place.name.toLowerCase().includes('test') ||
            place.description.toLowerCase().includes('test')
        ).toBe(true);
      });
    });

    test('should include rating in response', async () => {
      const response = await request(app)
        .get('/places')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data.length).toBeGreaterThan(0);
      response.body.data.forEach((place: any) => {
        expect(place).toHaveProperty('rating');
        expect(place).toHaveProperty('reviewCount');
      });
    });

    test('should require authentication', async () => {
      await request(app).get('/places').expect(401);
    });

    test('should handle invalid token', async () => {
      await request(app)
        .get('/places')
        .set('Authorization', 'Bearer invalid_token')
        .expect(401);
    });

    test('should handle invalid difficulty filter', async () => {
      const response = await request(app)
        .get('/places?difficulty=invalid')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      // Should return all places when invalid difficulty (filter is skipped)
      expect(response.body.data.length).toBeGreaterThan(0);
    });

    test('should filter by type', async () => {
      const response = await request(app)
        .get('/places?type=mountain')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data.length).toBeGreaterThan(0);
      response.body.data.forEach((place: any) => {
        expect(place.type).toBe('mountain');
      });
    });

    test('should filter by facilities', async () => {
      const response = await request(app)
        .get('/places?facilities=parking,restrooms')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data.length).toBeGreaterThan(0);
      response.body.data.forEach((place: any) => {
        expect(place.facilities).toEqual(
          expect.arrayContaining(['parking', 'restrooms'])
        );
      });
    });

    test('should sort by rating desc', async () => {
      const response = await request(app)
        .get('/places?sort=rating:desc&limit=5')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      const ratings = response.body.data.map((p: any) => p.rating);
      const sorted = [...ratings].sort((a: number, b: number) => b - a);
      expect(ratings).toEqual(sorted);
    });

    test('should support geo filtering', async () => {
      const response = await request(app)
        .get(
          '/places?lat=40.1234&lon=-74.5678&radius=5'
        )
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data.length).toBeGreaterThan(0);
      // All returned places should have coordinates object
      response.body.data.forEach((place: any) => {
        expect(place.coordinates).toBeTruthy();
        expect(place.coordinates).toHaveProperty('lat');
        expect(place.coordinates).toHaveProperty('lon');
      });
    });
  });

  describe('GET /places/:id', () => {
    test('should return place details', async () => {
      const response = await request(app)
        .get(`/places/${placeId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body.data).toHaveProperty('id', placeId);
      expect(response.body.data).toHaveProperty('name');
      expect(response.body.data).toHaveProperty('description');
      expect(response.body.data).toHaveProperty('difficulty');
    });

    test('should include related reviews', async () => {
      const response = await request(app)
        .get(`/places/${placeId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data).toHaveProperty('reviews');
      expect(Array.isArray(response.body.data.reviews)).toBe(true);
    });

    test('should include rating and review count', async () => {
      const response = await request(app)
        .get(`/places/${placeId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data).toHaveProperty('rating');
      expect(response.body.data).toHaveProperty('totalReviews');
      expect(response.body.data.totalReviews).toBeGreaterThan(0);
    });

    test('should include related routes', async () => {
      const response = await request(app)
        .get(`/places/${placeId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data).toHaveProperty('routes');
      expect(Array.isArray(response.body.data.routes)).toBe(true);
    });

    test('should include related events', async () => {
      const response = await request(app)
        .get(`/places/${placeId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data).toHaveProperty('events');
      expect(Array.isArray(response.body.data.events)).toBe(true);
    });

    test('should return 404 for non-existent place', async () => {
      await request(app)
        .get('/places/non_existent_id')
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(404);
    });

    test('should require authentication', async () => {
      await request(app).get(`/places/${placeId}`).expect(401);
    });

    test('should handle invalid token', async () => {
      await request(app)
        .get(`/places/${placeId}`)
        .set('Authorization', 'Bearer invalid_token')
        .expect(401);
    });
  });
});
