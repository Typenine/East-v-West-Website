CREATE TABLE IF NOT EXISTS team_prospect_draftboard_state (
 user_id varchar(64) PRIMARY KEY,
 team varchar(255) NOT NULL,
 data jsonb NOT NULL DEFAULT '{}'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_team_prospect_draftboard_team ON team_prospect_draftboard_state(team);

-- Immutable pre-migration snapshots. Repeated migration runs archive only new/changed records.
CREATE TABLE IF NOT EXISTS team_prospect_draftboard_backup (
 user_id varchar(64) NOT NULL,
 team varchar(255) NOT NULL,
 data jsonb NOT NULL,
 original_updated_at timestamptz NOT NULL,
 archived_at timestamptz NOT NULL DEFAULT now(),
 content_hash text NOT NULL,
 PRIMARY KEY(user_id,content_hash)
);
INSERT INTO team_prospect_draftboard_backup(user_id,team,data,original_updated_at,content_hash)
SELECT user_id,team,data,updated_at,md5(jsonb_build_array(team,data,updated_at)::text)
FROM team_prospect_draftboard_state
ON CONFLICT DO NOTHING;
