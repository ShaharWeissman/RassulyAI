-- Remove only the original AI office-activity placeholder, including its project rows.
-- Employee records, mileage, leave requests and historical billing records are preserved.
BEGIN;
DO $$
DECLARE
  workspace record;
  cleaned jsonb;
  collection text;
BEGIN
  FOR workspace IN SELECT worker_id, data FROM public.worker_workspaces
    WHERE EXISTS (SELECT 1 FROM jsonb_array_elements(data->'projects') p
      WHERE p->>'id'='shahar-11' AND p->>'name'='AI')
    FOR UPDATE
  LOOP
    SELECT jsonb_set(workspace.data, '{projects}', coalesce(jsonb_agg(p ORDER BY ordinal), '[]'))
      INTO cleaned FROM jsonb_array_elements(workspace.data->'projects') WITH ORDINALITY items(p, ordinal)
      WHERE p->>'id' <> 'shahar-11';
    FOREACH collection IN ARRAY ARRAY['project_assignments', 'office_project_status',
      'requirements_tasks', 'project_costs', 'protocols', 'project_status_updates'] LOOP
      cleaned := jsonb_set(cleaned, ARRAY[collection], (
        SELECT coalesce(jsonb_agg(item ORDER BY ordinal), '[]')
        FROM jsonb_array_elements(coalesce(cleaned->collection,'[]')) WITH ORDINALITY items(item, ordinal)
        WHERE item->>'project_id' IS DISTINCT FROM 'shahar-11'
      ));
    END LOOP;
    UPDATE public.worker_workspaces SET data=cleaned, revision=revision+1, updated_at=now()
      WHERE worker_id=workspace.worker_id;
  END LOOP;
END $$;
COMMIT;
