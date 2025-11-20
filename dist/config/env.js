// Environment configuration with validation
import dotenv from 'dotenv';
import path from 'path';
// Load environment-specific .env file
const nodeEnv = process.env.NODE_ENV || 'development';
const envFile = nodeEnv === 'test' ? '.env.test' : '.env';
dotenv.config({ path: path.resolve(process.cwd(), envFile) });
const requiredEnvVars = [
    'DATABASE_URL',
    'REDIS_URL',
    'JWT_SECRET',
    'FRONTEND_ORIGIN',
];
const optionalEnvVars = {
    PORT: '3000',
    NODE_ENV: 'development',
    LOG_LEVEL: 'debug',
    JWT_ACCESS_EXPIRY: '3600',
    JWT_REFRESH_EXPIRY: '604800',
};
// Validate required variables
const missingVars = requiredEnvVars.filter((v) => !process.env[v]);
if (missingVars.length > 0) {
    throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
}
export const config = {
    // Server
    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    // Database
    databaseUrl: process.env.DATABASE_URL,
    // Redis
    redisUrl: process.env.REDIS_URL,
    // JWT
    jwtSecret: process.env.JWT_SECRET,
    jwtAccessExpiry: parseInt(process.env.JWT_ACCESS_EXPIRY || '3600', 10),
    jwtRefreshExpiry: parseInt(process.env.JWT_REFRESH_EXPIRY || '604800', 10),
    // CORS
    frontendOrigin: process.env.FRONTEND_ORIGIN,
    // Logging
    logLevel: process.env.LOG_LEVEL || 'debug',
    // Helpers
    isDevelopment: process.env.NODE_ENV === 'development',
    isProduction: process.env.NODE_ENV === 'production',
};
export default config;
//# sourceMappingURL=env.js.map