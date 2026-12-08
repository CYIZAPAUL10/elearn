/*
  Warnings:

  - You are about to drop the column `audio_description` on the `user` table. All the data in the column will be lost.
  - You are about to drop the column `captions` on the `user` table. All the data in the column will be lost.
  - You are about to drop the column `transcript` on the `user` table. All the data in the column will be lost.
  - You are about to drop the column `visual_description` on the `user` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "user" DROP COLUMN "audio_description",
DROP COLUMN "captions",
DROP COLUMN "transcript",
DROP COLUMN "visual_description";
