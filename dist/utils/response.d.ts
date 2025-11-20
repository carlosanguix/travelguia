import { Response } from 'express';
export interface ApiResponse<T = unknown> {
    success: boolean;
    data?: T;
    error?: {
        message: string;
        code?: string;
        details?: unknown;
    };
}
/**
 * Send a success response
 */
export declare const sendSuccess: <T>(res: Response, data: T, statusCode?: number) => Response;
/**
 * Send a created response (201)
 */
export declare const sendCreated: <T>(res: Response, data: T) => Response;
/**
 * Send an error response
 */
export declare const sendError: (res: Response, message: string, statusCode?: number, code?: string, details?: unknown) => Response;
/**
 * Common error responses
 */
export declare const sendBadRequest: (res: Response, message: string, details?: unknown) => Response;
export declare const sendUnauthorized: (res: Response, message?: string) => Response;
export declare const sendForbidden: (res: Response, message?: string) => Response;
export declare const sendNotFound: (res: Response, message?: string) => Response;
export declare const sendConflict: (res: Response, message: string) => Response;
export declare const sendTooManyRequests: (res: Response, message?: string) => Response;
export declare const sendInternalError: (res: Response, message?: string, details?: unknown) => Response;
//# sourceMappingURL=response.d.ts.map