// User registration, login, and profile management logic
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';
import { logger, hashForLog } from '../utils/logger';
const prisma = new PrismaClient();
const BCRYPT_ROUNDS = 10;
/**
 * Hash a password using bcrypt
 */
export const hashPassword = async (password) => {
    try {
        const salt = await bcrypt.genSalt(BCRYPT_ROUNDS);
        const hash = await bcrypt.hash(password, salt);
        return hash;
    }
    catch (error) {
        logger.error(error, 'Failed to hash password');
        throw new Error('Password hashing failed');
    }
};
/**
 * Compare password with hash
 */
export const verifyPassword = async (password, hash) => {
    try {
        const isMatch = await bcrypt.compare(password, hash);
        return isMatch;
    }
    catch (error) {
        logger.error(error, 'Failed to verify password');
        throw new Error('Password verification failed');
    }
};
/**
 * Register a new user
 * Throws if email already exists
 */
export const registerUser = async (email, password, name) => {
    try {
        // Validate email format (basic)
        if (!email || !email.includes('@')) {
            throw new Error('Invalid email format');
        }
        // Validate password strength (minimum 8 chars, mixed case, number)
        if (password.length < 8) {
            throw new Error('Password must be at least 8 characters');
        }
        if (!/[A-Z]/.test(password)) {
            throw new Error('Password must contain uppercase letter');
        }
        if (!/[a-z]/.test(password)) {
            throw new Error('Password must contain lowercase letter');
        }
        if (!/[0-9]/.test(password)) {
            throw new Error('Password must contain number');
        }
        // Check if user already exists
        const existingUser = await prisma.user.findUnique({
            where: { email: email.toLowerCase() },
        });
        if (existingUser) {
            throw new Error('Email already registered');
        }
        // Hash password
        const passwordHash = await hashPassword(password);
        // Create user
        const user = await prisma.user.create({
            data: {
                email: email.toLowerCase(),
                password_hash: passwordHash,
                name: name || email.split('@')[0], // Use email prefix as default name
            },
            select: {
                id: true,
                email: true,
                name: true,
                created_at: true,
            },
        });
        logger.info({ userId: user.id, email: hashForLog(user.email) }, 'User registered successfully');
        return user;
    }
    catch (error) {
        if (error instanceof Error) {
            logger.warn({ email: hashForLog(email), error: error.message }, 'Registration failed');
            throw error;
        }
        logger.error(error, 'Unexpected error during registration');
        throw new Error('Registration failed');
    }
};
/**
 * Login user with email and password
 * Returns user if credentials are valid
 */
export const loginUser = async (email, password) => {
    try {
        if (!email || !password) {
            throw new Error('Email and password required');
        }
        // Find user by email
        const user = await prisma.user.findUnique({
            where: { email: email.toLowerCase() },
            select: {
                id: true,
                email: true,
                name: true,
                password_hash: true,
                created_at: true,
            },
        });
        if (!user) {
            logger.warn({ email: hashForLog(email) }, 'Login attempt for non-existent user');
            throw new Error('Invalid credentials');
        }
        // Verify password
        const isPasswordValid = await verifyPassword(password, user.password_hash);
        if (!isPasswordValid) {
            logger.warn({ userId: user.id, email: hashForLog(user.email) }, 'Login attempt with invalid password');
            throw new Error('Invalid credentials');
        }
        logger.info({ userId: user.id, email: hashForLog(user.email) }, 'User logged in successfully');
        // Return user data without password hash
        const { password_hash, ...userWithoutPassword } = user;
        return userWithoutPassword;
    }
    catch (error) {
        if (error instanceof Error) {
            throw error;
        }
        logger.error(error, 'Unexpected error during login');
        throw new Error('Login failed');
    }
};
/**
 * Get user by ID
 */
export const getUserById = async (userId) => {
    try {
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                name: true,
                bio: true,
                profile_photo_url: true,
                privacy_setting: true,
                created_at: true,
                updated_at: true,
            },
        });
        if (!user) {
            throw new Error('User not found');
        }
        return user;
    }
    catch (error) {
        if (error instanceof Error) {
            throw error;
        }
        logger.error(error, 'Unexpected error fetching user');
        throw new Error('Failed to fetch user');
    }
};
/**
 * Update user profile
 */
export const updateUserProfile = async (userId, data) => {
    try {
        // Verify user exists
        const user = await prisma.user.findUnique({
            where: { id: userId },
        });
        if (!user) {
            throw new Error('User not found');
        }
        // Update profile
        const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: {
                ...(data.name !== undefined && { name: data.name }),
                ...(data.bio !== undefined && { bio: data.bio }),
                ...(data.profile_photo_url !== undefined && {
                    profile_photo_url: data.profile_photo_url,
                }),
                ...(data.privacy_setting !== undefined && {
                    privacy_setting: data.privacy_setting,
                }),
            },
            select: {
                id: true,
                email: true,
                name: true,
                bio: true,
                profile_photo_url: true,
                privacy_setting: true,
                updated_at: true,
            },
        });
        logger.info({ userId: updatedUser.id, email: hashForLog(updatedUser.email) }, 'User profile updated');
        return updatedUser;
    }
    catch (error) {
        if (error instanceof Error) {
            logger.warn({ userId, error: error.message }, 'Failed to update user profile');
            throw error;
        }
        logger.error(error, 'Unexpected error updating profile');
        throw new Error('Failed to update profile');
    }
};
//# sourceMappingURL=userService.js.map