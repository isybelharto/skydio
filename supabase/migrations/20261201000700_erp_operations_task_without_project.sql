begin;

-- Release existing board cards from project scope without discarding their history fields.
alter table public.erp_work_items disable trigger erp_update_revision;
update public.erp_work_items
set project_id = '', revision = revision + 1
where module = 'operations' and kind in ('Epic','Story','Task') and project_id <> '';
alter table public.erp_work_items enable trigger erp_update_revision;

alter table public.erp_work_items add constraint erp_operation_task_without_project check (
  module <> 'operations' or kind not in ('Epic','Story','Task') or project_id = ''
);

commit;
