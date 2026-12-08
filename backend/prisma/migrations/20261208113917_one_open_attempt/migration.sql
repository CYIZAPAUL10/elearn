-- This is an empty migration.-- Keep the newest if a learner somehow has two open attempts for one quiz.
DELETE FROM quiz_attempt a
USING quiz_attempt b
WHERE a.status = 'in_progress'
  AND b.status = 'in_progress'
  AND a.quiz_id = b.quiz_id
  AND a.user_id = b.user_id
  AND a.number < b.number;

-- At most one attempt in progress per learner per quiz.
CREATE UNIQUE INDEX quiz_attempt_one_open ON quiz_attempt (quiz_id, user_id) WHERE status = 'in_progress';