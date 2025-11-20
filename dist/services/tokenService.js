// JWT token generation and refresh logic
import jwt from 'jsonwebtoken';
import config from '../config/env';
import { logger } from '../utils/logger';
/**
 * Generate JWT access token (short-lived, for API requests)
 */
export const generateAccessToken = (userId, email) => {
    try {
        const payload = {
            userId,
            email,
        };
        const token = jwt.sign(payload, config.jwtSecret, {
            expiresIn: config.jwtAccessExpiry,
            algorithm: 'HS256',
        });
        return token;
    }
    catch (error) {
        logger.error(error, 'Failed to generate access token');
        throw new Error('Token generation failed');
    }
};
/**
 * Generate JWT refresh token (long-lived, for token rotation)
 */
export const generateRefreshToken = (userId, email) => {
    try {
        const payload = {
            userId,
            email,
        };
        const token = jwt.sign(payload, config.jwtSecret, {
            expiresIn: config.jwtRefreshExpiry,
            algorithm: 'HS256',
        });
        return token;
    }
    catch (error) {
        logger.error(error, 'Failed to generate refresh token');
        throw new Error('Token generation failed');
    }
};
/**
 * Generate both access and refresh tokens
 */
export const generateTokenPair = (userId, email) => {
    const accessToken = generateAccessToken(userId, email);
    const refreshToken = generateRefreshToken(userId, email);
    return {
        accessToken,
        refreshToken,
    };
};
/**
 * Verify and decode JWT token
 */
export const verifyToken = (token) => {
    try {
        const decoded = jwt.verify(token, config.jwtSecret, {
            algorithms: ['HS256'],
        });
        return decoded;
    }
    catch (error) {
        if (error instanceof jwt.TokenExpiredError) {
            throw new Error('Token expired');
        }
        if (error instanceof jwt.JsonWebTokenError) {
            throw new Error('Invalid token');
        }
        throw error;
    }
};
/**
 * Extract token from Authorization header
 * Expected format: "Bearer <token>"
 */
export const extractTokenFromHeader = (authHeader) => {
    if (!authHeader)
        return null;
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
        return null;
    }
    return parts[1];
};
//# sourceMappingURL=tokenService.js.map