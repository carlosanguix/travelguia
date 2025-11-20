/**
 * Send a success response
 */
export const sendSuccess = (res, data, statusCode = 200) => {
    return res.status(statusCode).json({
        success: true,
        data,
    });
};
/**
 * Send a created response (201)
 */
export const sendCreated = (res, data) => {
    return sendSuccess(res, data, 201);
};
/**
 * Send an error response
 */
export const sendError = (res, message, statusCode = 400, code, details) => {
    return res.status(statusCode).json({
        success: false,
        error: {
            message,
            code,
            details: process.env.NODE_ENV === 'development' ? details : undefined,
        },
    });
};
/**
 * Common error responses
 */
export const sendBadRequest = (res, message, details) => {
    return sendError(res, message, 400, 'BAD_REQUEST', details);
};
export const sendUnauthorized = (res, message = 'Authentication failed') => {
    return sendError(res, message, 401, 'UNAUTHORIZED');
};
export const sendForbidden = (res, message = 'Access denied') => {
    return sendError(res, message, 403, 'FORBIDDEN');
};
export const sendNotFound = (res, message = 'Resource not found') => {
    return sendError(res, message, 404, 'NOT_FOUND');
};
export const sendConflict = (res, message) => {
    return sendError(res, message, 409, 'CONFLICT');
};
export const sendTooManyRequests = (res, message = 'Too many requests') => {
    return sendError(res, message, 429, 'TOO_MANY_REQUESTS');
};
export const sendInternalError = (res, message = 'Internal server error', details) => {
    return sendError(res, message, 500, 'INTERNAL_ERROR', details);
};
//# sourceMappingURL=response.js.map