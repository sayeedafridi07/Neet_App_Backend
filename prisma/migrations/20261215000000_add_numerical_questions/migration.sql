-- CreateEnum
CREATE TYPE "QuestionType" AS ENUM ('MCQ', 'NUMERICAL');

-- AlterTable: existing questions become MCQ through the default
ALTER TABLE "Question" ADD COLUMN "type" "QuestionType" NOT NULL DEFAULT 'MCQ',
ADD COLUMN "numericalAnswer" DECIMAL(18,6),
ADD COLUMN "numericalTolerance" DECIMAL(18,6);

-- AlterTable
ALTER TABLE "QuizAttemptAnswer" ADD COLUMN "numericalAnswer" TEXT;
