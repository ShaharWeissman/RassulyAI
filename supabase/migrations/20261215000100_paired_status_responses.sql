BEGIN;
CREATE OR REPLACE FUNCTION public.protect_office_status_pairs()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE incoming jsonb; previous jsonb; pair jsonb; rows jsonb := '[]'; problems jsonb; solutions text; issues text;
BEGIN
  IF new.data->'office_project_status' IS NOT DISTINCT FROM old.data->'office_project_status'
    OR auth.uid() IS NULL
    OR EXISTS (SELECT 1 FROM public.company_project_transfer_transactions WHERE id=txid_current())
  THEN RETURN new; END IF;
  FOR incoming IN SELECT * FROM jsonb_array_elements(new.data->'office_project_status') LOOP
    SELECT item INTO previous FROM jsonb_array_elements(old.data->'office_project_status') item WHERE item->>'project_id'=incoming->>'project_id';
    IF incoming IS DISTINCT FROM previous THEN
      IF previous ? 'blocker_responses' AND NOT incoming ? 'blocker_responses'
      THEN RAISE EXCEPTION 'status_response_required'; END IF;
      IF NOT incoming ? 'blocker_responses'
         AND ((incoming->'blockers') IS DISTINCT FROM previous->'blockers'
           OR coalesce(incoming->>'major_issues','') IS DISTINCT FROM coalesce(previous->>'major_issues','')
           OR coalesce(incoming->>'proposed_solution','') IS DISTINCT FROM coalesce(previous->>'proposed_solution',''))
      THEN RAISE EXCEPTION 'status_response_required'; END IF;
      IF incoming ? 'blocker_responses' THEN
        IF jsonb_typeof(incoming->'blocker_responses') IS DISTINCT FROM 'array'
        THEN RAISE EXCEPTION 'invalid_status_responses'; END IF;
        IF jsonb_array_length(incoming->'blocker_responses') > 2 THEN RAISE EXCEPTION 'invalid_status_responses'; END IF;
        FOR pair IN SELECT * FROM jsonb_array_elements(incoming->'blocker_responses') LOOP
          IF jsonb_typeof(pair) IS DISTINCT FROM 'object'
            OR jsonb_typeof(pair->'problem') IS DISTINCT FROM 'string'
            OR jsonb_typeof(pair->'solution') IS DISTINCT FROM 'string'
            OR coalesce(length(trim(pair->>'problem')),0)=0
            OR coalesce(length(trim(pair->>'solution')),0)=0
            OR (length(pair->>'problem')>1000 AND pair->>'problem' IS DISTINCT FROM previous->>'major_issues')
            OR length(pair->>'solution')>1000
          THEN RAISE EXCEPTION 'invalid_status_responses'; END IF;
        END LOOP;
        -- Maintain legacy reader/export fields from the canonical paired records.
        SELECT coalesce(jsonb_agg(item->>'problem' ORDER BY position),'[]'),
          coalesce(string_agg(item->>'problem',E'\n\n' ORDER BY position),''),
          coalesce(string_agg(position::text||'. '||(item->>'solution'),E'\n\n' ORDER BY position),'')
        INTO problems,issues,solutions
        FROM jsonb_array_elements(incoming->'blocker_responses') WITH ORDINALITY AS pairs(item,position);
        incoming := incoming || jsonb_build_object('blockers',problems,'major_issues',issues,'proposed_solution',solutions);
      END IF;
      IF incoming ? 'budget_mode' AND coalesce(incoming->>'budget_mode','') NOT IN ('manual','source')
        OR incoming ? 'remaining_mode' AND coalesce(incoming->>'remaining_mode','') NOT IN ('automatic','manual')
      THEN RAISE EXCEPTION 'invalid_status_amount_mode'; END IF;
      IF incoming->>'budget_mode'='manual' AND coalesce(incoming->'budget','null'::jsonb) IS DISTINCT FROM 'null'::jsonb THEN
        IF jsonb_typeof(incoming->'budget') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'invalid_manual_scope'; END IF;
        IF (incoming->>'budget')::numeric < 0 OR (incoming->>'budget')::numeric > 1e15 THEN RAISE EXCEPTION 'invalid_manual_scope'; END IF;
      END IF;
      IF incoming->>'remaining_mode'='manual' AND coalesce(incoming->'remaining_amount','null'::jsonb) IS DISTINCT FROM 'null'::jsonb THEN
        IF jsonb_typeof(incoming->'remaining_amount') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'invalid_manual_remaining'; END IF;
        IF abs((incoming->>'remaining_amount')::numeric) > 1e15 THEN RAISE EXCEPTION 'invalid_manual_remaining'; END IF;
      END IF;
    END IF;
    rows := rows || jsonb_build_array(incoming);
  END LOOP;
  new.data := jsonb_set(new.data,'{office_project_status}',rows);
  RETURN new;
END $$;
REVOKE ALL ON FUNCTION public.protect_office_status_pairs() FROM public,anon,authenticated;
DROP TRIGGER IF EXISTS protect_office_status_pairs ON public.worker_workspaces;
CREATE TRIGGER protect_office_status_pairs BEFORE UPDATE OF data ON public.worker_workspaces
FOR EACH ROW EXECUTE FUNCTION public.protect_office_status_pairs();
COMMIT;
