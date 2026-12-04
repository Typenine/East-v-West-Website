-- No changes to historical Google Forms outcomes.
ALTER TABLE polls ADD COLUMN IF NOT EXISTS published_question_ids text[];
ALTER TABLE polls ADD COLUMN IF NOT EXISTS suggestion_decisions jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE poll_questions ADD COLUMN IF NOT EXISTS linked_suggestion_id text;
ALTER TABLE poll_questions ADD COLUMN IF NOT EXISTS threshold_type text;
ALTER TABLE poll_questions ADD COLUMN IF NOT EXISTS threshold_value integer;
ALTER TABLE poll_question_options ADD COLUMN IF NOT EXISTS linked_suggestion_id text;
