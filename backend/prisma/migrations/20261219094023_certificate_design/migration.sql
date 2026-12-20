-- AlterTable
ALTER TABLE "certificate" ADD COLUMN     "design" JSONB;

-- AlterTable
ALTER TABLE "course" ADD COLUMN     "certificate_design" JSONB,
ADD COLUMN     "certificate_enabled" BOOLEAN NOT NULL DEFAULT true;
