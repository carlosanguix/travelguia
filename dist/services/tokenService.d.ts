export interface TokenPayload {
    userId: string;
    email: string;
    iat?: number;
    exp?: number;
}
export interface TokenPair {
    accessToken: string;
    refreshToken: string;
}
/**
 * Generate JWT access token (short-lived, for API requests)
 */
export declare const generateAccessToken: (userId: string, email: string) => string;
/**
 * Generate JWT refresh token (long-lived, for token rotation)
 */
export declare const generateRefreshToken: (userId: string, email: string) => string;
/**
 * Generate both access and refresh tokens
 */
export declare const generateTokenPair: (userId: string, email: string) => TokenPair;
/**
 * Verify and decode JWT token
 */
export declare const verifyToken: (token: string) => TokenPayload;
/**
 * Extract token from Authorization header
 * Expected format: "Bearer <token>"
 */
export declare const extractTokenFromHeader: (authHeader: string | undefined) => string | null;
//# sourceMappingURL=tokenService.d.ts.map