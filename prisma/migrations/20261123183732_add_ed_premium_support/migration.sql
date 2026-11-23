/*
  Warnings:

  - Added the required column `validityType` to the `SubscriptionPlan` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "PlanValidityType" AS ENUM ('DURATION', 'FIXED_DATE');

-- AlterTable
ALTER TABLE "AcademicClass" ADD COLUMN     "isPremium" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "SubscriptionPlan" ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "offerValidTill" TIMESTAMP(3),
ADD COLUMN     "validityType" "PlanValidityType" NOT NULL,
ALTER COLUMN "durationDays" DROP NOT NULL;
