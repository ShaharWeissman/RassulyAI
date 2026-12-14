BEGIN;

-- Keep existing status records and legacy notes intact. The same workspace
-- revision / ownership rules continue to apply to every status update.
CREATE OR REPLACE FUNCTION public.protect_office_status_fields()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  previous jsonb;
  incoming jsonb;
  changed_rows jsonb := '[]'::jsonb;
  is_admin boolean;
  field_name text;
  input_source record;
BEGIN
  IF new.data->'office_project_status' IS NOT DISTINCT FROM old.data->'office_project_status'
     OR auth.uid() IS NULL
     OR EXISTS (SELECT 1 FROM public.company_project_transfer_transactions WHERE id = txid_current())
  THEN RETURN new; END IF;

  is_admin := public.office_billing_actor() = 'admin';
  IF jsonb_typeof(new.data->'office_project_status') IS DISTINCT FROM 'array'
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(new.data->'office_project_status') s
                GROUP BY s->>'project_id' HAVING count(*) > 1)
  THEN RAISE EXCEPTION 'invalid_office_status'; END IF;

  -- A client cannot evade the note guard by deleting a record.
  IF NOT coalesce(is_admin,false) AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(old.data->'office_project_status') o
    WHERE coalesce(o->>'manager_notes','') <> ''
      AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(new.data->'office_project_status') n
        WHERE n->>'project_id'=o->>'project_id'
          AND coalesce(n->>'manager_notes','')=coalesce(o->>'manager_notes',''))
  ) THEN RAISE EXCEPTION 'manager_notes_edit_denied'; END IF;

  FOR incoming IN SELECT * FROM jsonb_array_elements(new.data->'office_project_status') LOOP
    SELECT s INTO previous FROM jsonb_array_elements(old.data->'office_project_status') s
      WHERE s->>'project_id'=incoming->>'project_id';
    IF incoming IS DISTINCT FROM previous THEN
      IF NOT coalesce(is_admin,false)
         AND coalesce(incoming->>'manager_notes','') IS DISTINCT FROM coalesce(previous->>'manager_notes','')
      THEN RAISE EXCEPTION 'manager_notes_edit_denied'; END IF;
      IF incoming ? 'blockers' THEN
        IF jsonb_typeof(incoming->'blockers') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid_status_blockers'; END IF;
        IF jsonb_array_length(incoming->'blockers') > 2
           OR EXISTS (SELECT 1 FROM jsonb_array_elements(incoming->'blockers') b
             WHERE jsonb_typeof(b) <> 'string' OR (length(b#>>'{}') > 1000 AND (b#>>'{}') IS DISTINCT FROM previous->>'major_issues'))
        THEN RAISE EXCEPTION 'invalid_status_blockers'; END IF;
      END IF;
      IF incoming ? 'budget_source' AND incoming->>'budget_source' NOT IN ('ראשוני','מפורט','אומדן למכרז','חוזה','טבלת עלויות','אחר')
      THEN RAISE EXCEPTION 'invalid_financial_source'; END IF;
      FOREACH field_name IN ARRAY ARRAY['schedule_notes','proposed_solution'] LOOP
        IF incoming ? field_name AND (jsonb_typeof(incoming->field_name) IS DISTINCT FROM 'string' OR length(incoming->>field_name)>6000)
        THEN RAISE EXCEPTION 'invalid_office_status'; END IF;
      END LOOP;
      IF incoming ? 'financial_inputs' THEN
        IF jsonb_typeof(incoming->'financial_inputs') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid_financial_input'; END IF;
        FOR input_source IN SELECT * FROM jsonb_each(incoming->'financial_inputs') LOOP
          IF input_source.key NOT IN ('ראשוני','מפורט','אומדן למכרז','חוזה','טבלת עלויות','אחר')
             OR jsonb_typeof(input_source.value) IS DISTINCT FROM 'object'
             OR jsonb_typeof(input_source.value->'amount') IS DISTINCT FROM 'number'
             OR jsonb_typeof(input_source.value->'filename') IS DISTINCT FROM 'string'
             OR jsonb_typeof(input_source.value->'imported_at') IS DISTINCT FROM 'string'
          THEN RAISE EXCEPTION 'invalid_financial_input'; END IF;
          IF (input_source.value->>'amount')::numeric < 0 OR (input_source.value->>'amount')::numeric > 1e15
          THEN RAISE EXCEPTION 'invalid_financial_input'; END IF;
        END LOOP;
      END IF;
      incoming := jsonb_set(incoming,'{updated_at}',to_jsonb(to_char(now() AT TIME ZONE 'Asia/Jerusalem','YYYY-MM-DD')));
    END IF;
    changed_rows := changed_rows || jsonb_build_array(incoming);
  END LOOP;
  new.data := jsonb_set(new.data,'{office_project_status}',changed_rows);
  RETURN new;
END $$;
REVOKE ALL ON FUNCTION public.protect_office_status_fields() FROM public,anon,authenticated;
DROP TRIGGER IF EXISTS protect_office_status_fields ON public.worker_workspaces;
CREATE TRIGGER protect_office_status_fields BEFORE UPDATE OF data ON public.worker_workspaces
FOR EACH ROW EXECUTE FUNCTION public.protect_office_status_fields();

COMMIT;
