import { PrismaClient } from '@prisma/client';

// Prisma singleton for the entire backend
// Avoids creating multiple connections in tests and app runtime.
export const prisma = new PrismaClient();

