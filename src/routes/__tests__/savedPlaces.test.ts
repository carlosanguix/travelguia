import request from 'supertest';
import app from '../../app';
import { prisma } from '../../config/database';
import { tokenService } from '../../services/tokenService';

describe('Saved Places Routes', () => {
  let userId: string;
  let otherUserId: string;
  let accessToken: string;
  let otherAccessToken: string;
  let placeId: string;
  let savedPlaceId: string;

  beforeAll(async () => {
    const user = await prisma.user.create({
      data: {
        email: `saved-user-${Date.now()}@test.com`,
        password_hash: 'hashed_password',
        name: 'Saved User',
      },
    });
    userId = user.id;
    accessToken = tokenService.generateAccessToken(user.id, user.email);

    const otherUser = await prisma.user.create({
      data: {
        email: `saved-other-${Date.now()}@test.com`,
        password_hash: 'hashed_password',
        name: 'Other User',
      },
    });
    otherUserId = otherUser.id;
    otherAccessToken = tokenService.generateAccessToken(
      otherUser.id,
      otherUser.email
    );

    const place = await prisma.place.create({
      data: {
        name: 'Saved Place Test',
        description: 'Used for saved places tests',
        type: 'mountain',
        difficulty: 'easy',
        coordinates: JSON.stringify({ lat: 40, lon: -3 }),
      },
    });
    placeId = place.id;
  });

  afterAll(async () => {
    await prisma.savedPlace.deleteMany({});
    await prisma.place.deleteMany({});
    await prisma.user.deleteMany({
      where: { id: { in: [userId, otherUserId] } },
    });
  });

  test('should save a place for current user', async () => {
    const response = await request(app)
      .post('/saved-places')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ placeId })
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data).toHaveProperty('id');
    expect(response.body.data.place.id).toBe(placeId);
    savedPlaceId = response.body.data.id;
  });

  test('GET /saved-places should list user saved places', async () => {
    const response = await request(app)
      .get('/saved-places')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(Array.isArray(response.body.data)).toBe(true);
    expect(response.body.data.length).toBeGreaterThanOrEqual(1);
  });

  test('GET /saved-places?placeId should indicate if place is saved', async () => {
    const response = await request(app)
      .get(`/saved-places?placeId=${placeId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.pagination.total).toBe(1);
  });

  test('should not allow other user to delete saved place', async () => {
    await request(app)
      .delete(`/saved-places/${savedPlaceId}`)
      .set('Authorization', `Bearer ${otherAccessToken}`)
      .expect(400);
  });

  test('should allow owner to delete saved place', async () => {
    const response = await request(app)
      .delete(`/saved-places/${savedPlaceId}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(response.body.data.deleted).toBe(true);
  });
});

