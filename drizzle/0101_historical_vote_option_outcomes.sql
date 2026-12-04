-- Keep all existing question-level outcomes intact.
CREATE TABLE IF NOT EXISTS historical_vote_option_outcomes (
  question_id text NOT NULL,
  option_index integer NOT NULL CHECK (option_index >= 0),
  outcome text NOT NULL CHECK (outcome IN ('unmarked', 'passed', 'failed', 'not_applicable')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (question_id, option_index)
);
