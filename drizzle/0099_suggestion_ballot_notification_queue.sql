-- A fresh queue only: do not backfill or resend historical notifications.
CREATE TABLE IF NOT EXISTS suggestion_ballot_notification_queue (
  suggestion_id uuid PRIMARY KEY REFERENCES suggestions(id) ON DELETE CASCADE,
  eligible_count integer NOT NULL,
  queued_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  claim_token uuid,
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz,
  last_error text
);

CREATE OR REPLACE FUNCTION record_suggestion_ballot_endorsement(p_id uuid, p_team varchar)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
  proposal suggestions%ROWTYPE;
  eligible integer;
BEGIN
  -- Serialize competing endorsements on this suggestion. Each subsequent
  -- statement sees committed endorsements plus this transaction's insert.
  SELECT * INTO proposal FROM suggestions WHERE id = p_id FOR UPDATE;
  IF NOT FOUND OR proposal.archived_at IS NOT NULL OR COALESCE(proposal.vague, 0) = 1
     OR proposal.vote_tag IS NOT NULL OR proposal.proposer_team = p_team THEN
    RETURN false;
  END IF;
  INSERT INTO suggestion_endorsements (suggestion_id, team)
  VALUES (p_id, p_team) ON CONFLICT DO NOTHING;

  SELECT count(*)::integer INTO eligible FROM suggestion_endorsements
  WHERE suggestion_id = p_id AND (proposal.proposer_team IS NULL OR team <> proposal.proposer_team);
  IF eligible >= 3 AND COALESCE(proposal.ballot_eligible_notified, 0) = 0 THEN
    INSERT INTO suggestion_ballot_notification_queue (suggestion_id, eligible_count)
    VALUES (p_id, eligible) ON CONFLICT (suggestion_id) DO NOTHING;
    UPDATE suggestions SET ballot_eligible_at = COALESCE(ballot_eligible_at, now())
    WHERE id = p_id;
  END IF;
  RETURN true;
END;
$$;
