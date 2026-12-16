-- EXPIRED was never set by the app (only by seed data); timed-out attempts are AUTO_SUBMITTED.
UPDATE "QuizAttempt"
SET "status" = 'AUTO_SUBMITTED', "submittedAt" = COALESCE("submittedAt", "expiresAt")
WHERE "status" = 'EXPIRED';

-- AlterEnum
BEGIN;
CREATE TYPE "QuizAttemptStatus_new" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'AUTO_SUBMITTED');
ALTER TABLE "QuizAttempt" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "QuizAttempt" ALTER COLUMN "status" TYPE "QuizAttemptStatus_new" USING ("status"::text::"QuizAttemptStatus_new");
ALTER TYPE "QuizAttemptStatus" RENAME TO "QuizAttemptStatus_old";
ALTER TYPE "QuizAttemptStatus_new" RENAME TO "QuizAttemptStatus";
DROP TYPE "QuizAttemptStatus_old";
ALTER TABLE "QuizAttempt" ALTER COLUMN "status" SET DEFAULT 'IN_PROGRESS';
COMMIT;
