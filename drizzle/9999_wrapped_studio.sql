-- Isolated, additive, idempotent migration. No existing league tables are modified.
CREATE TABLE IF NOT EXISTS wrapped_editions (
  season text NOT NULL,
  edition_key text NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  updated_at timestamptz NOT NULL DEFAULT now(),
  draft jsonb NOT NULL,
  history jsonb NOT NULL DEFAULT '[]'::jsonb,
  published jsonb,
  published_at timestamptz,
  PRIMARY KEY (season, edition_key)
);
