-- Student performance analytics: supports filtering a student's finalized
-- attempts (status IN SUBMITTED/AUTO_SUBMITTED) by a submittedAt range.
--
-- A plain CREATE INDEX takes a SHARE lock on "QuizAttempt" (blocks writes,
-- i.e. quiz start/submit) for the duration of the build. That is negligible
-- at the current table size. If the table is large when this is deployed,
-- replace the statement with the CONCURRENTLY variant below; it must be the
-- only statement in this file because it cannot run inside a transaction:
--
--   CREATE INDEX CONCURRENTLY IF NOT EXISTS "QuizAttempt_userId_status_submittedAt_idx"
--     ON "QuizAttempt"("userId", "status", "submittedAt");

-- CreateIndex
CREATE INDEX "QuizAttempt_userId_status_submittedAt_idx" ON "QuizAttempt"("userId", "status", "submittedAt");
