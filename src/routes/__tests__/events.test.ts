import request from 'supertest';
import app from '../../app';
import { prisma } from '../../config/database';
import { tokenService } from '../../services/tokenService';

describe('Events Routes', () => {
  let organiserId: string;
  let userId: string;
  let organiserToken: string;
  let userToken: string;
  let placeId: string;
  let eventId: string;

  beforeAll(async () => {
    const place = await prisma.place.create({
      data: {
        name: 'Calendar Test Place',
        description: 'Used for events tests',
        type: 'forest',
        difficulty: 'easy',
        coordinates: JSON.stringify({ lat: 40, lon: -3 }),
      },
    });
    placeId = place.id;

    const organiser = await prisma.user.create({
      data: {
        email: `organiser-${Date.now()}@test.com`,
        password_hash: 'hashed_password',
        name: 'Organiser User',
        role: 'organiser',
      },
    });
    organiserId = organiser.id;
    organiserToken = tokenService.generateAccessToken(
      organiser.id,
      organiser.email
    );

    const user = await prisma.user.create({
      data: {
        email: `user-${Date.now()}@test.com`,
        password_hash: 'hashed_password',
        name: 'Regular User',
        role: 'user',
      },
    });
    userId = user.id;
    userToken = tokenService.generateAccessToken(user.id, user.email);
  });

  afterAll(async () => {
    await prisma.event.deleteMany({});
    await prisma.place.deleteMany({});
    await prisma.user.deleteMany({
      where: { id: { in: [organiserId, userId] } },
    });
  });

  describe('POST /events', () => {
    test('forbids creation for regular users', async () => {
      await request(app)
        .post('/events')
        .set('Authorization', `Bearer ${userToken}`)
        .send({
          name: 'Forbidden Event',
          description: 'Should not be created',
          placeId,
          start_time: new Date().toISOString(),
          end_time: new Date(Date.now() + 3600000).toISOString(),
        })
        .expect(403);
    });

    test('allows organisers to create events', async () => {
      const response = await request(app)
        .post('/events')
        .set('Authorization', `Bearer ${organiserToken}`)
        .send({
          name: 'Guided Hike',
          description: 'Morning hike with guide',
          placeId,
          start_time: new Date().toISOString(),
          end_time: new Date(Date.now() + 3600000).toISOString(),
          capacity: 10,
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      eventId = response.body.data.id;
    });
  });

  describe('GET /events', () => {
    test('lists events for current month', async () => {
      const now = new Date();
      const response = await request(app)
        .get(
          `/events?month=${now.getMonth() + 1}&year=${now.getFullYear()}`
        )
        .set('Authorization', `Bearer ${organiserToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.pagination).toBeDefined();
    });
  });

  describe('GET /events/:id', () => {
    test('returns event details', async () => {
      const response = await request(app)
        .get(`/events/${eventId}`)
        .set('Authorization', `Bearer ${organiserToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id', eventId);
      expect(response.body.data).toHaveProperty('name');
    });
  });

  describe('PATCH /events/:id and DELETE /events/:id', () => {
    test('forbids update/delete for non-organiser', async () => {
      await request(app)
        .patch(`/events/${eventId}`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ name: 'Updated Name' })
        .expect(403);

      await request(app)
        .delete(`/events/${eventId}`)
        .set('Authorization', `Bearer ${userToken}`)
        .expect(403);
    });

    test('allows organiser to update event', async () => {
      const response = await request(app)
        .patch(`/events/${eventId}`)
        .set('Authorization', `Bearer ${organiserToken}`)
        .send({ name: 'Updated Guided Hike' })
        .expect(200);

      expect(response.body.data.name).toBe('Updated Guided Hike');
    });

    test('allows organiser to view analytics', async () => {
      const response = await request(app)
        .get(`/events/${eventId}/analytics`)
        .set('Authorization', `Bearer ${organiserToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('eventId', eventId);
    });

    test('allows organiser to delete event', async () => {
      const response = await request(app)
        .delete(`/events/${eventId}`)
        .set('Authorization', `Bearer ${organiserToken}`)
        .expect(200);

      expect(response.body.data.deleted).toBe(true);
    });
  });
});

