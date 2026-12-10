CREATE TABLE IF NOT EXISTS team_prospect_draftboard_state (
 user_id varchar(64) PRIMARY KEY,
 team varchar(255) NOT NULL,
 data jsonb NOT NULL DEFAULT '{}'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_team_prospect_draftboard_team ON team_prospect_draftboard_state(team);
