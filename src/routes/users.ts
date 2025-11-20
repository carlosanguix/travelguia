import { Router, Request, Response, NextFunction } from 'express';
import { authMiddleware } from '../middleware/auth';
import { prisma } from '../config/database';
import { sendSuccess } from '../utils/response';
import { logger, hashForLog } from '../utils/logger';

const router = Router();

/**
 * DELETE /users/me
 * Permanently delete current user's account and related data.
 *
 * Uses database cascades to remove related reviews, comments,
 * saved places and events created by the user.
 */
router.delete(
  '/me',
  authMiddleware,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.userId;

      if (!userId) {
        return res.status(401).json({
          success: false,
          error: { message: 'Not authenticated', code: 'UNAUTHORIZED' },
        });
      }

      await prisma.user.delete({
        where: { id: userId },
      });

      logger.info(
        { userId: hashForLog(userId) },
        'User account and related data deleted'
      );

      return sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  }
);

export default router;

