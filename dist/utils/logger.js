// Structured logging utility using Pino
import pino from 'pino';
import pinoHttp from 'pino-http';
import config from '../config/env';
// Create base logger
export const logger = pino({
    level: config.logLevel,
    transport: config.isDevelopment
        ? {
            target: 'pino-pretty',
            options: {
                colorize: true,
                translateTime: 'SYS:standard',
                ignore: 'pid,hostname',
            },
        }
        : undefined,
    formatters: {
        level: (label) => {
            return { level: label };
        },
    },
});
// HTTP request logger middleware
export const httpLogger = pinoHttp({
    logger,
    // Custom serializers to exclude sensitive data
    serializers: {
        req: (req) => {
            return {
                method: req.method,
                url: req.url,
                headers: {
                    host: req.headers.host,
                    'user-agent': req.headers['user-agent'],
                },
            };
        },
        res: (res) => {
            return {
                statusCode: res.statusCode,
            };
        },
        err: (err) => {
            return {
                message: err.message,
                stack: err.stack,
            };
        },
    },
});
// Hash sensitive data (user_id, email, etc.) for logging
export const hashForLog = (value) => {
    if (!value)
        return '***';
    // Simple obfuscation: show first 3 chars, rest as asterisks
    return value.substring(0, 3) + '*'.repeat(Math.max(0, value.length - 3));
};
export default logger;
//# sourceMappingURL=logger.js.map