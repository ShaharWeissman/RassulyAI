BEGIN;
CREATE OR REPLACE FUNCTION public.company_project_read(project_id text) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE w public.worker_workspaces;p jsonb;result_data jsonb;collection text;
BEGIN
IF public.office_billing_actor() IS NULL THEN RAISE EXCEPTION 'workspace_access_denied'; END IF;
SELECT workspace.* INTO w FROM public.worker_workspaces workspace
 WHERE workspace.worker_id IN ('shahar','nave','admin')
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(workspace.data->'projects') project WHERE project->>'id'=project_id)
 AND EXISTS(SELECT 1 FROM jsonb_array_elements(workspace.data->'project_assignments') assignment WHERE assignment->>'project_id'=project_id AND assignment->>'worker_id'=workspace.worker_id) LIMIT 1;
SELECT project INTO p FROM jsonb_array_elements(coalesce(w.data->'projects','[]')) project WHERE project->>'id'=project_id;
IF p IS NULL THEN RAISE EXCEPTION 'project_not_found'; END IF;
result_data:=jsonb_build_object('workers',w.data->'workers','projects',jsonb_build_array(p),'vehicles','[]'::jsonb,'mileage_entries','[]'::jsonb,'leave_requests','[]'::jsonb);
FOREACH collection IN ARRAY ARRAY['project_assignments','office_project_status','project_costs','requirements_tasks','protocols','project_status_updates'] LOOP
 result_data:=result_data||jsonb_build_object(collection,(SELECT coalesce(jsonb_agg(item),'[]') FROM jsonb_array_elements(w.data->collection) item WHERE item->>'project_id'=project_id));
END LOOP;
RETURN jsonb_build_object('project',jsonb_build_object('id',p->>'id','name',p->>'name','client',p->>'client','status',p->>'status','owner_id',w.worker_id,'owner_name',w.data#>>'{workers,0,name}','updated_at','','transferred_from',p->>'transferred_from'),'data',result_data);
END $$;
REVOKE ALL ON FUNCTION public.company_project_read(text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.company_project_read(text) TO authenticated;
COMMIT;
