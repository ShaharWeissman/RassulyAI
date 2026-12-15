BEGIN;
CREATE OR REPLACE FUNCTION public.executive_office_read()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF public.office_billing_actor() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'executive_access_denied'; END IF;
 RETURN jsonb_build_object('synced_at',now(),'workspaces',(
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'workers',w.data->'workers',
    'projects',(SELECT coalesce(jsonb_agg(p - 'quality_reports' - 'quality_checklist' - 'contract_checklists'),'[]') FROM jsonb_array_elements(w.data->'projects') p),
    'project_assignments',w.data->'project_assignments',
    'office_project_status',w.data->'office_project_status',
    'project_costs',w.data->'project_costs'
  ) ORDER BY w.worker_id),'[]')
  FROM public.worker_workspaces w
  WHERE w.worker_id<>'admin' OR jsonb_array_length(w.data->'projects')>0
 ));
END $$;
REVOKE ALL ON FUNCTION public.executive_office_read() FROM public,anon;
GRANT EXECUTE ON FUNCTION public.executive_office_read() TO authenticated;

CREATE OR REPLACE FUNCTION public.executive_comment_add(target_project_id text, comment_id uuid, body text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE w public.worker_workspaces; s jsonb; comments jsonb; existing jsonb; added jsonb; author text;
BEGIN
 IF public.office_billing_actor() IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'executive_access_denied'; END IF;
 IF comment_id IS NULL OR body IS NULL OR length(trim(body))=0 OR length(body)>6000 THEN RAISE EXCEPTION 'invalid_comment'; END IF;
 SELECT workspace.* INTO w FROM public.worker_workspaces workspace
 WHERE EXISTS(SELECT 1 FROM jsonb_array_elements(workspace.data->'projects') p WHERE p->>'id'=target_project_id)
   AND EXISTS(SELECT 1 FROM jsonb_array_elements(workspace.data->'project_assignments') a WHERE a->>'project_id'=target_project_id AND a->>'worker_id'=workspace.worker_id)
 ORDER BY workspace.worker_id LIMIT 1 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'project_not_found'; END IF;
 SELECT item INTO s FROM jsonb_array_elements(w.data->'office_project_status') item WHERE item->>'project_id'=target_project_id;
 IF s IS NULL THEN s:=jsonb_build_object('project_id',target_project_id,'condition','לא סווג','updated_at','','short_status','','detailed_status','','stage_due_date','','budget',null,'budget_notes','','update_owner','','major_issues','','manager_issue','','followup_date','','manager_notes','','source',jsonb_build_object('workbook','','sheet','','row',0)); END IF;
 comments:=s->'manager_comments';
 IF comments IS NULL THEN
  comments:=CASE WHEN coalesce(trim(s->>'manager_notes'),'')='' THEN '[]'::jsonb ELSE jsonb_build_array(jsonb_build_object('id','legacy-'||target_project_id,'text',s->>'manager_notes','created_at',s->>'updated_at')) END;
 END IF;
 SELECT item INTO existing FROM jsonb_array_elements(comments) item WHERE item->>'id'=comment_id::text;
 IF existing IS NOT NULL THEN
  IF existing->>'text' IS DISTINCT FROM trim(body) THEN RAISE EXCEPTION 'comment_id_conflict'; END IF;
  RETURN jsonb_build_object('status',s,'owner_id',w.worker_id);
 END IF;
 IF jsonb_array_length(comments)>=100 THEN RAISE EXCEPTION 'comment_limit_reached'; END IF;
 SELECT data#>>'{workers,0,name}' INTO author FROM public.worker_workspaces WHERE worker_id='admin';
 added:=jsonb_build_object('id',comment_id::text,'text',trim(body),'created_at',now(),'author_id',auth.uid(),'author_name',coalesce(author,'מנהל מערכת'));
 comments:=comments||jsonb_build_array(added);
 s:=s||jsonb_build_object('report_updated_at',coalesce(s->>'report_updated_at',s->>'updated_at',''),'manager_comments',comments,'manager_notes',(SELECT string_agg(item->>'text',E'\n\n' ORDER BY n) FROM jsonb_array_elements(comments) WITH ORDINALITY AS notes(item,n)),'updated_at',to_char(now() AT TIME ZONE 'Asia/Jerusalem','YYYY-MM-DD'));
 UPDATE public.worker_workspaces SET data=jsonb_set(data,'{office_project_status}',
   CASE WHEN EXISTS(SELECT 1 FROM jsonb_array_elements(data->'office_project_status') item WHERE item->>'project_id'=target_project_id)
   THEN (SELECT jsonb_agg(CASE WHEN item->>'project_id'=target_project_id THEN s ELSE item END ORDER BY n) FROM jsonb_array_elements(data->'office_project_status') WITH ORDINALITY AS statuses(item,n))
   ELSE coalesce(data->'office_project_status','[]')||jsonb_build_array(s) END),
   revision=revision+1,updated_at=now()
 WHERE worker_id=w.worker_id;
 RETURN jsonb_build_object('status',s,'owner_id',w.worker_id);
END $$;
REVOKE ALL ON FUNCTION public.executive_comment_add(text,uuid,text) FROM public,anon;
GRANT EXECUTE ON FUNCTION public.executive_comment_add(text,uuid,text) TO authenticated;

-- Existing server-side spreadsheet imports run without auth.uid(). Preserve
-- comments by project ID, never by the position of an Excel/status row.
CREATE OR REPLACE FUNCTION public.preserve_office_comments_during_import()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE incoming jsonb; previous jsonb; comments jsonb; result jsonb:='[]';
BEGIN
 IF auth.uid() IS NOT NULL OR new.data->'office_project_status' IS NOT DISTINCT FROM old.data->'office_project_status' THEN RETURN new; END IF;
 FOR incoming IN SELECT * FROM jsonb_array_elements(new.data->'office_project_status') LOOP
  SELECT item INTO previous FROM jsonb_array_elements(old.data->'office_project_status') item WHERE item->>'project_id'=incoming->>'project_id';
  IF previous IS NOT NULL AND (previous ? 'manager_comments' OR coalesce(trim(previous->>'manager_notes'),'')<>'') THEN
   comments:=coalesce(previous->'manager_comments',jsonb_build_array(jsonb_build_object('id','legacy-'||(previous->>'project_id'),'text',previous->>'manager_notes','created_at',previous->>'updated_at')));
   IF coalesce(trim(incoming->>'manager_notes'),'')<>'' AND incoming->>'manager_notes' IS DISTINCT FROM previous->>'manager_notes'
    AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(comments) item WHERE item->>'text'=incoming->>'manager_notes')
   THEN comments:=comments||jsonb_build_array(jsonb_build_object('id','import-'||md5((incoming->>'project_id')||(incoming->>'manager_notes')),'text',incoming->>'manager_notes','created_at',now(),'author_name','הערה מיובאת')); END IF;
   incoming:=incoming||jsonb_build_object('manager_comments',comments,'manager_notes',(SELECT coalesce(string_agg(item->>'text',E'\n\n' ORDER BY n),'') FROM jsonb_array_elements(comments) WITH ORDINALITY AS notes(item,n)));
  END IF;
  result:=result||jsonb_build_array(incoming);
 END LOOP;
 new.data:=jsonb_set(new.data,'{office_project_status}',result);
 RETURN new;
END $$;
REVOKE ALL ON FUNCTION public.preserve_office_comments_during_import() FROM public,anon,authenticated;
DROP TRIGGER IF EXISTS a_preserve_office_comments_during_import ON public.worker_workspaces;
CREATE TRIGGER a_preserve_office_comments_during_import BEFORE UPDATE OF data ON public.worker_workspaces FOR EACH ROW EXECUTE FUNCTION public.preserve_office_comments_during_import();

-- Keep the date of the employee report distinct from a management response.
CREATE OR REPLACE FUNCTION public.track_office_report_date()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE incoming jsonb; previous jsonb; result jsonb:='[]'; ignored text[]:=ARRAY['manager_notes','manager_comments','updated_at','report_updated_at'];
BEGIN
 IF new.data->'office_project_status' IS NOT DISTINCT FROM old.data->'office_project_status'
 OR EXISTS(SELECT 1 FROM public.company_project_transfer_transactions WHERE id=txid_current()) THEN RETURN new; END IF;
 FOR incoming IN SELECT * FROM jsonb_array_elements(new.data->'office_project_status') LOOP
  SELECT item INTO previous FROM jsonb_array_elements(old.data->'office_project_status') item WHERE item->>'project_id'=incoming->>'project_id';
  IF previous IS NULL AND coalesce(trim(incoming->>'short_status'),'')='' AND coalesce(trim(incoming->>'detailed_status'),'')='' THEN
   incoming:=incoming||jsonb_build_object('report_updated_at','');
  ELSIF (incoming-ignored) IS DISTINCT FROM (previous-ignored) THEN
   incoming:=incoming||jsonb_build_object('report_updated_at',CASE WHEN auth.uid() IS NULL THEN coalesce(incoming->>'updated_at','') ELSE to_char(now() AT TIME ZONE 'Asia/Jerusalem','YYYY-MM-DD') END);
  ELSE
   incoming:=incoming||jsonb_build_object('report_updated_at',coalesce(previous->>'report_updated_at',previous->>'updated_at',''));
  END IF;
  result:=result||jsonb_build_array(incoming);
 END LOOP;
 new.data:=jsonb_set(new.data,'{office_project_status}',result);
 RETURN new;
END $$;
REVOKE ALL ON FUNCTION public.track_office_report_date() FROM public,anon,authenticated;
DROP TRIGGER IF EXISTS z_track_office_report_date ON public.worker_workspaces;
CREATE TRIGGER z_track_office_report_date BEFORE UPDATE OF data ON public.worker_workspaces FOR EACH ROW EXECUTE FUNCTION public.track_office_report_date();

COMMIT;
