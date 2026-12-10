begin;

alter table public.erp_work_items
  add column task_priority text not null default 'Medium',
  add column task_points smallint not null default 0,
  add constraint erp_operation_task_priority check (task_priority in ('Low','Medium','High','Urgent')),
  add constraint erp_operation_task_points check (task_points between 0 and 999);

-- Replace the original module/kind allowlist while retaining all existing kinds.
do $$
declare old_name name;
begin
  select conname into strict old_name
  from pg_constraint
  where conrelid = 'public.erp_work_items'::regclass and contype = 'c'
    and pg_get_constraintdef(oid) like '%Keputusan%'
    and pg_get_constraintdef(oid) like '%Antrean render%';
  execute format('alter table public.erp_work_items drop constraint %I', old_name);
end $$;

alter table public.erp_work_items add constraint erp_work_items_module_kind check (
  (module = 'finance' and kind in ('Invoice','Anggaran','Biaya')) or
  (module = 'sales' and kind in ('Peluang','RFQ','BOQ')) or
  (module = 'marketing' and kind in ('Prospek','Kampanye')) or
  (module = 'technology' and kind in ('Kuota','Antrean render')) or
  (module = 'operations' and kind in ('Keputusan','Risiko','Epic','Story','Task'))
);
alter table public.erp_work_items add constraint erp_operation_task_status check (
  module <> 'operations' or kind not in ('Epic','Story','Task') or
  status in ('Backlog','In progress','In review','Done')
);

commit;
