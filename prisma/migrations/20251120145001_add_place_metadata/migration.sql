-- AlterTable
ALTER TABLE "places" ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "type" TEXT NOT NULL DEFAULT 'other';
