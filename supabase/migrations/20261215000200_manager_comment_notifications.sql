BEGIN;
CREATE OR REPLACE FUNCTION public.protect_office_manager_comments()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE incoming jsonb; previous jsonb; item jsonb; rows jsonb := '[]'; is_admin boolean;
BEGIN
  IF new.data->'office_project_status' IS NOT DISTINCT FROM old.data->'office_project_status'
     OR auth.uid() IS NULL
     OR EXISTS(SELECT 1 FROM public.company_project_transfer_transactions WHERE id=txid_current())
  THEN RETURN new; END IF;
  is_admin:=coalesce(public.office_billing_actor()='admin',false);
  IF NOT is_admin AND EXISTS(
    SELECT 1 FROM jsonb_array_elements(old.data->'office_project_status') o
    WHERE jsonb_array_length(coalesce(o->'manager_comments','[]'))>0 AND NOT EXISTS(
      SELECT 1 FROM jsonb_array_elements(new.data->'office_project_status') n WHERE n->>'project_id'=o->>'project_id'
    )
  ) THEN RAISE EXCEPTION 'manager_notes_edit_denied'; END IF;
  FOR incoming IN SELECT * FROM jsonb_array_elements(new.data->'office_project_status') LOOP
    SELECT s INTO previous FROM jsonb_array_elements(old.data->'office_project_status') s WHERE s->>'project_id'=incoming->>'project_id';
    IF NOT is_admin AND coalesce(incoming->'manager_comments','[]') IS DISTINCT FROM coalesce(previous->'manager_comments','[]')
    THEN RAISE EXCEPTION 'manager_notes_edit_denied'; END IF;
    IF incoming ? 'manager_comments' THEN
      IF jsonb_typeof(incoming->'manager_comments') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid_manager_comments'; END IF;
      IF jsonb_array_length(incoming->'manager_comments')>100 THEN RAISE EXCEPTION 'invalid_manager_comments'; END IF;
      FOR item IN SELECT * FROM jsonb_array_elements(incoming->'manager_comments') LOOP
        IF jsonb_typeof(item) IS DISTINCT FROM 'object'
          OR jsonb_typeof(item->'id') IS DISTINCT FROM 'string'
          OR jsonb_typeof(item->'text') IS DISTINCT FROM 'string'
          OR jsonb_typeof(item->'created_at') IS DISTINCT FROM 'string'
          OR coalesce(length(trim(item->>'id')),0)=0 OR length(item->>'id')>200
          OR coalesce(length(trim(item->>'text')),0)=0 OR length(item->>'text')>6000
        THEN RAISE EXCEPTION 'invalid_manager_comments'; END IF;
      END LOOP;
      IF (SELECT count(*) FROM jsonb_array_elements(incoming->'manager_comments')) IS DISTINCT FROM
        (SELECT count(DISTINCT s->>'id') FROM jsonb_array_elements(incoming->'manager_comments') s)
      THEN RAISE EXCEPTION 'invalid_manager_comments'; END IF;
      incoming:=jsonb_set(incoming,'{manager_notes}',to_jsonb((SELECT coalesce(string_agg(s->>'text',E'\n\n' ORDER BY position),'') FROM jsonb_array_elements(incoming->'manager_comments') WITH ORDINALITY AS comments(s,position))));
    END IF;
    rows:=rows||jsonb_build_array(incoming);
  END LOOP;
  new.data:=jsonb_set(new.data,'{office_project_status}',rows);
  RETURN new;
END $$;
REVOKE ALL ON FUNCTION public.protect_office_manager_comments() FROM public,anon,authenticated;
DROP TRIGGER IF EXISTS protect_office_manager_comments ON public.worker_workspaces;
CREATE TRIGGER protect_office_manager_comments BEFORE UPDATE OF data ON public.worker_workspaces
FOR EACH ROW EXECUTE FUNCTION public.protect_office_manager_comments();
COMMIT;
