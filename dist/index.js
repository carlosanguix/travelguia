import { PrismaClient } from '@prisma/client';
import app from './app';
import config from './config/env';
import { logger } from './utils/logger';
const prisma = new PrismaClient();
async function startServer() {
    try {
        // Test database connection
        logger.info('Testing database connection...');
        await prisma.$queryRaw `SELECT 1`;
        logger.info('✅ Database connected');
        // Start HTTP server
        const server = app.listen(config.port, '0.0.0.0', () => {
            logger.info({
                port: config.port,
                environment: config.nodeEnv,
                frontendOrigin: config.frontendOrigin,
            }, `🚀 Server running on http://0.0.0.0:${config.port}`);
        });
        // Graceful shutdown
        process.on('SIGTERM', async () => {
            logger.info('SIGTERM received, shutting down gracefully...');
            server.close(async () => {
                await prisma.$disconnect();
                logger.info('✅ Server closed');
                process.exit(0);
            });
        });
        process.on('SIGINT', async () => {
            logger.info('SIGINT received, shutting down gracefully...');
            server.close(async () => {
                await prisma.$disconnect();
                logger.info('✅ Server closed');
                process.exit(0);
            });
        });
    }
    catch (error) {
        logger.error(error, '❌ Failed to start server');
        await prisma.$disconnect();
        process.exit(1);
    }
}
startServer();
export default app;
//# sourceMappingURL=index.js.map