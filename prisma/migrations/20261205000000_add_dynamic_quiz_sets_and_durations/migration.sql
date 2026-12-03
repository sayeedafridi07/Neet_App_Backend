-- Subject: chapter-practice set size and selectable durations
ALTER TABLE "Subject" ADD COLUMN "questionsPerSet" INTEGER NOT NULL DEFAULT 45,
ADD COLUMN "durationOptions" INTEGER[] DEFAULT ARRAY[60, 80]::INTEGER[];

-- Biology uses 70 questions per set (Physics/Chemistry keep the default 45)
UPDATE "Subject" SET "questionsPerSet" = 70
WHERE "slug" = 'biology' OR "name" ILIKE 'biology';

-- QuizAttempt: selected duration. Backfill existing attempts from the duration
-- frozen in their snapshot (falling back to the stored start/expiry window).
ALTER TABLE "QuizAttempt" ADD COLUMN "durationMinutes" INTEGER;

UPDATE "QuizAttempt"
SET "durationMinutes" = COALESCE(
  ("questionsSnapshot"->'quiz'->>'durationMinutes')::INTEGER,
  CEIL(EXTRACT(EPOCH FROM ("expiresAt" - "startedAt")) / 60)::INTEGER
);

ALTER TABLE "QuizAttempt" ALTER COLUMN "durationMinutes" SET NOT NULL;
