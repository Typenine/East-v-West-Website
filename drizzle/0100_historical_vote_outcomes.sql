-- Imported results remain immutable; only commissioner-assigned outcomes are stored here.
CREATE TABLE IF NOT EXISTS historical_vote_outcomes (
  question_id text PRIMARY KEY,
  outcome text NOT NULL CHECK (outcome IN ('unmarked', 'passed', 'failed', 'not_applicable')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
