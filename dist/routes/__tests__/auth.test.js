import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import app from '../../app';
import { hashPassword } from '../../services/userService';
const prisma = new PrismaClient();
describe.skip('Auth Routes', () => {
    const testEmail = 'testuser@example.com';
    const testPassword = 'TestPassword123';
    const invalidPassword = 'weak';
    beforeAll(async () => {
        // Clean up test data before running tests
        await prisma.user.deleteMany({
            where: { email: { contains: 'test' } },
        });
    });
    afterAll(async () => {
        // Clean up test data after tests
        await prisma.user.deleteMany({
            where: { email: { contains: 'test' } },
        });
        await prisma.$disconnect();
    });
    describe('POST /auth/register', () => {
        it('should register a new user with valid credentials', async () => {
            const response = await request(app)
                .post('/auth/register')
                .send({
                email: testEmail,
                password: testPassword,
                name: 'Test User',
            });
            expect(response.status).toBe(201);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveProperty('user');
            expect(response.body.data).toHaveProperty('accessToken');
            expect(response.body.data).toHaveProperty('refreshToken');
            expect(response.body.data.user.email).toBe(testEmail);
            expect(response.body.data.user).not.toHaveProperty('password_hash');
        });
        it('should reject registration with invalid email', async () => {
            const response = await request(app)
                .post('/auth/register')
                .send({
                email: 'invalidemail',
                password: testPassword,
            });
            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
            expect(response.body.error.code).toBe('BAD_REQUEST');
        });
        it('should reject registration with weak password', async () => {
            const response = await request(app)
                .post('/auth/register')
                .send({
                email: 'newuser@example.com',
                password: 'weak', // Too short, no uppercase, no number
            });
            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
        });
        it('should reject duplicate email registration', async () => {
            // First registration
            await request(app)
                .post('/auth/register')
                .send({
                email: 'duplicate@example.com',
                password: testPassword,
            });
            // Second attempt with same email
            const response = await request(app)
                .post('/auth/register')
                .send({
                email: 'duplicate@example.com',
                password: testPassword,
            });
            expect(response.status).toBe(409);
            expect(response.body.success).toBe(false);
            expect(response.body.error.code).toBe('CONFLICT');
        });
        it('should reject registration without required fields', async () => {
            const response = await request(app)
                .post('/auth/register')
                .send({
                email: 'test@example.com',
            });
            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
        });
    });
    describe('POST /auth/login', () => {
        beforeEach(async () => {
            // Create test user before each login test
            await prisma.user.deleteMany({
                where: { email: 'login-test@example.com' },
            });
            const hashedPassword = await hashPassword(testPassword);
            await prisma.user.create({
                data: {
                    email: 'login-test@example.com',
                    password_hash: hashedPassword,
                    name: 'Login Test User',
                },
            });
        });
        it('should login with correct credentials', async () => {
            const response = await request(app)
                .post('/auth/login')
                .send({
                email: 'login-test@example.com',
                password: testPassword,
            });
            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveProperty('user');
            expect(response.body.data).toHaveProperty('accessToken');
            expect(response.body.data).toHaveProperty('refreshToken');
            expect(response.body.data.user.email).toBe('login-test@example.com');
        });
        it('should reject login with incorrect password', async () => {
            const response = await request(app)
                .post('/auth/login')
                .send({
                email: 'login-test@example.com',
                password: 'WrongPassword123',
            });
            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
            expect(response.body.error.code).toBe('UNAUTHORIZED');
        });
        it('should reject login with non-existent email', async () => {
            const response = await request(app)
                .post('/auth/login')
                .send({
                email: 'nonexistent@example.com',
                password: testPassword,
            });
            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
        });
        it('should reject login without required fields', async () => {
            const response = await request(app)
                .post('/auth/login')
                .send({
                email: 'login-test@example.com',
            });
            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
        });
    });
    describe('POST /auth/refresh', () => {
        let refreshToken;
        beforeEach(async () => {
            // Create test user and get tokens
            await prisma.user.deleteMany({
                where: { email: 'refresh-test@example.com' },
            });
            const hashedPassword = await hashPassword(testPassword);
            await prisma.user.create({
                data: {
                    email: 'refresh-test@example.com',
                    password_hash: hashedPassword,
                    name: 'Refresh Test User',
                },
            });
            const loginResponse = await request(app)
                .post('/auth/login')
                .send({
                email: 'refresh-test@example.com',
                password: testPassword,
            });
            refreshToken = loginResponse.body.data.refreshToken;
        });
        it('should refresh token with valid refresh token', async () => {
            const response = await request(app)
                .post('/auth/refresh')
                .send({
                refreshToken,
            });
            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveProperty('accessToken');
            expect(response.body.data).toHaveProperty('refreshToken');
            // New tokens should be different from old ones
            expect(response.body.data.refreshToken).not.toBe(refreshToken);
        });
        it('should reject refresh with invalid token', async () => {
            const response = await request(app)
                .post('/auth/refresh')
                .send({
                refreshToken: 'invalid.token.here',
            });
            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
            expect(response.body.error.code).toBe('UNAUTHORIZED');
        });
        it('should reject refresh without token', async () => {
            const response = await request(app)
                .post('/auth/refresh')
                .send({});
            expect(response.status).toBe(400);
            expect(response.body.success).toBe(false);
        });
    });
    describe('GET /auth/me', () => {
        let accessToken;
        beforeEach(async () => {
            // Create test user and get token
            await prisma.user.deleteMany({
                where: { email: 'me-test@example.com' },
            });
            const hashedPassword = await hashPassword(testPassword);
            await prisma.user.create({
                data: {
                    email: 'me-test@example.com',
                    password_hash: hashedPassword,
                    name: 'Me Test User',
                },
            });
            const loginResponse = await request(app)
                .post('/auth/login')
                .send({
                email: 'me-test@example.com',
                password: testPassword,
            });
            accessToken = loginResponse.body.data.accessToken;
        });
        it('should get current user profile with valid token', async () => {
            const response = await request(app)
                .get('/auth/me')
                .set('Authorization', `Bearer ${accessToken}`);
            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            expect(response.body.data).toHaveProperty('id');
            expect(response.body.data).toHaveProperty('email');
            expect(response.body.data.email).toBe('me-test@example.com');
            expect(response.body.data).not.toHaveProperty('password_hash');
        });
        it('should reject request without authentication', async () => {
            const response = await request(app).get('/auth/me');
            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
        });
        it('should reject request with invalid token', async () => {
            const response = await request(app)
                .get('/auth/me')
                .set('Authorization', 'Bearer invalid.token.here');
            expect(response.status).toBe(401);
            expect(response.body.success).toBe(false);
        });
    });
    describe('Rate Limiting', () => {
        it('should rate limit registration attempts', async () => {
            const email = `ratelimit-${Date.now()}@example.com`;
            // Make 6 registration attempts (limit is 5 per 15 min)
            for (let i = 0; i < 6; i++) {
                const response = await request(app)
                    .post('/auth/register')
                    .send({
                    email: `${i}-${email}`,
                    password: testPassword,
                });
                if (i < 5) {
                    expect(response.status).toBeLessThan(429);
                }
                else {
                    expect(response.status).toBe(429);
                }
            }
        });
    });
});
//# sourceMappingURL=auth.test.js.map