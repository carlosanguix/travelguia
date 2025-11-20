import request from 'supertest';
import app from '../../app';
import { prisma } from '../../config/database';
import { tokenService } from '../../services/tokenService';

describe('Reviews & Comments Routes', () => {
  let userId: string;
  let otherUserId: string;
  let accessToken: string;
  let otherAccessToken: string;
  let placeId: string;

  beforeAll(async () => {
    // Create users
    const user = await prisma.user.create({
      data: {
        email: `reviews-user-${Date.now()}@test.com`,
        password_hash: 'hashed_password',
        name: 'Reviews User',
      },
    });
    userId = user.id;
    accessToken = tokenService.generateAccessToken(user.id, user.email);

    const otherUser = await prisma.user.create({
      data: {
        email: `reviews-other-${Date.now()}@test.com`,
        password_hash: 'hashed_password',
        name: 'Other User',
      },
    });
    otherUserId = otherUser.id;
    otherAccessToken = tokenService.generateAccessToken(
      otherUser.id,
      otherUser.email
    );

    // Create place
    const place = await prisma.place.create({
      data: {
        name: 'Reviews Test Place',
        description: 'Place used for reviews tests',
        type: 'mountain',
        difficulty: 'easy',
        coordinates: JSON.stringify({ lat: 40.0, lon: -3.0 }),
      },
    });
    placeId = place.id;
  });

  afterAll(async () => {
    await prisma.comment.deleteMany({});
    await prisma.review.deleteMany({});
    await prisma.place.deleteMany({});
    await prisma.user.deleteMany({
      where: { id: { in: [userId, otherUserId] } },
    });
  });

  describe('POST /reviews', () => {
    test('creates a review for a place', async () => {
      const response = await request(app)
        .post('/reviews')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          placeId,
          rating: 5,
          text: 'Amazing place!',
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      expect(response.body.data.rating).toBe(5);
      expect(response.body.data.text).toBe('Amazing place!');
    });

    test('enforces rating bounds', async () => {
      const response = await request(app)
        .post('/reviews')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          placeId,
          rating: 6,
          text: 'Too high rating',
        })
        .expect(400);

      expect(response.body.success).toBe(false);
    });

    test('enforces daily limit of 5 reviews', async () => {
      // We already created one review in a previous test; create 4 more
      for (let i = 0; i < 4; i++) {
        await request(app)
          .post('/reviews')
          .set('Authorization', `Bearer ${accessToken}`)
          .send({
            placeId,
            rating: 4,
            text: `Extra review ${i + 1}`,
          })
          .expect(201);
      }

      // Sixth review should be rejected
      const response = await request(app)
        .post('/reviews')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          placeId,
          rating: 3,
          text: 'This should be rate limited',
        })
        .expect(429);

      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('TOO_MANY_REQUESTS');
    });
  });

  describe('GET /reviews', () => {
    test('lists reviews for a place', async () => {
      const response = await request(app)
        .get(`/reviews?placeId=${placeId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.pagination).toBeDefined();
    });
  });

  describe('PATCH /reviews/:id and DELETE /reviews/:id', () => {
    let reviewId: string;

    beforeAll(async () => {
      const review = await prisma.review.create({
        data: {
          user_id: userId,
          place_id: placeId,
          rating: 3,
          text: 'Review to edit',
          visibility: 'public',
        },
      });
      reviewId = review.id;
    });

    test('allows author to update review', async () => {
      const response = await request(app)
        .patch(`/reviews/${reviewId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ rating: 4, text: 'Updated review text' })
        .expect(200);

      expect(response.body.data.rating).toBe(4);
      expect(response.body.data.text).toBe('Updated review text');
    });

    test('forbids other users from updating review', async () => {
      await request(app)
        .patch(`/reviews/${reviewId}`)
        .set('Authorization', `Bearer ${otherAccessToken}`)
        .send({ rating: 2 })
        .expect(403);
    });

    test('allows author to delete review', async () => {
      const response = await request(app)
        .delete(`/reviews/${reviewId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data.deleted).toBe(true);
    });
  });

  describe('Comments API', () => {
    let commentId: string;

    test('creates a comment on a place', async () => {
      const response = await request(app)
        .post('/comments')
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          placeId,
          text: 'Nice place!',
        })
        .expect(201);

      expect(response.body.success).toBe(true);
      expect(response.body.data).toHaveProperty('id');
      commentId = response.body.data.id;
    });

    test('lists comments for a place', async () => {
      const response = await request(app)
        .get(`/comments?placeId=${placeId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.pagination).toBeDefined();
    });

    test('allows author to update comment', async () => {
      const response = await request(app)
        .patch(`/comments/${commentId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ text: 'Updated comment text' })
        .expect(200);

      expect(response.body.data.text).toBe('Updated comment text');
    });

    test('forbids other users from deleting comment', async () => {
      await request(app)
        .delete(`/comments/${commentId}`)
        .set('Authorization', `Bearer ${otherAccessToken}`)
        .expect(403);
    });

    test('allows author to delete comment', async () => {
      const response = await request(app)
        .delete(`/comments/${commentId}`)
        .set('Authorization', `Bearer ${accessToken}`)
        .expect(200);

      expect(response.body.data.deleted).toBe(true);
    });
  });
});

