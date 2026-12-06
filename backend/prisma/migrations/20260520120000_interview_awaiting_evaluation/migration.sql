ALTER TYPE "InterviewStatus" ADD VALUE 'awaiting_evaluation';

UPDATE "interviews"
SET "status" = 'awaiting_evaluation'
WHERE "status" = 'completed'
  AND NOT EXISTS (
    SELECT 1
    FROM "interview_results" AS result
    WHERE result."interview_id" = "interviews"."interview_id"
  );
