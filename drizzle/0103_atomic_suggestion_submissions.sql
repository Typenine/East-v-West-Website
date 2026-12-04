-- New submissions only; no historical announcements are enqueued.
CREATE TABLE IF NOT EXISTS suggestion_submission_batches (
  request_id uuid PRIMARY KEY,
  payload_hash text NOT NULL,
  result jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS suggestion_submission_notification_queue (
  suggestion_id uuid PRIMARY KEY REFERENCES suggestions(id) ON DELETE CASCADE,
  queued_at timestamptz NOT NULL DEFAULT now(),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  claim_token uuid,
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0,
  sent_at timestamptz,
  last_error text
);
CREATE OR REPLACE FUNCTION save_suggestion_submission(p_request_id uuid, p_hash text, p_team text, p_items jsonb)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
  prior suggestion_submission_batches%ROWTYPE;
  item jsonb;
  saved suggestions%ROWTYPE;
  created jsonb := '[]'::jsonb;
  position integer := 0;
  next_num integer;
BEGIN
  -- Serialize new batch writes and their display-number allocation.
  PERFORM pg_advisory_xact_lock(91358021);
  SELECT * INTO prior FROM suggestion_submission_batches WHERE request_id=p_request_id;
  IF FOUND THEN
    IF prior.payload_hash <> p_hash THEN
      RETURN jsonb_build_object('conflict',true);
    END IF;
    RETURN jsonb_build_object('replayed',true,'items',prior.result);
  END IF;
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 10 THEN
    RAISE EXCEPTION 'Invalid suggestion batch';
  END IF;
  SELECT COALESCE(MAX(display_number),0) INTO next_num FROM suggestions;
  FOR item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    position := position+1;
    INSERT INTO suggestions (text,category,title,status,proposer_team,sponsor_team,group_id,group_pos,display_number)
    VALUES (item->>'content',item->>'category',item->>'title','open',p_team,
      CASE WHEN item->>'sponsor'='true' THEN p_team ELSE NULL END,
      'g-'||p_request_id::text,position,next_num+position)
    RETURNING * INTO saved;
    INSERT INTO suggestion_submission_notification_queue (suggestion_id) VALUES (saved.id);
    created := created || jsonb_build_array(jsonb_build_object(
      'id',saved.id,'title',saved.title,'content',saved.text,'category',saved.category,
      'createdAt',to_char(saved.created_at,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
      'proposerTeam',saved.proposer_team,'sponsorTeam',saved.sponsor_team,
      'groupId',saved.group_id,'groupPos',saved.group_pos,'status',saved.status,'endorsers','[]'::jsonb));
  END LOOP;
  INSERT INTO suggestion_submission_batches(request_id,payload_hash,result) VALUES(p_request_id,p_hash,created);
  RETURN jsonb_build_object('replayed',false,'items',created);
END;
$$;
