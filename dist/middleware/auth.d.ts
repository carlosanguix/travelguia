import { Request, Response, NextFunction } from 'express';
/**
 * Extend Express Request type to include authenticated user data
 */
declare global {
    namespace Express {
        interface Request {
            user?: {
                userId: string;
                email: string;
            };
        }
    }
}
/**
 * Middleware to verify JWT token from Authorization header
 * Attaches user data to req.user if token is valid
 * Responds with 401 if token is missing or invalid
 */
export declare const authMiddleware: (req: Request, res: Response, next: NextFunction) => void;
/**
 * Optional auth middleware: attaches user data if token is valid,
 * but allows request to proceed even if token is missing or invalid
 */
export declare const optionalAuthMiddleware: (req: Request, res: Response, next: NextFunction) => void;
//# sourceMappingURL=auth.d.ts.map