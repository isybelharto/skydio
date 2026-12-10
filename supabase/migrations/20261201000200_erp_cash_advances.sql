begin;

create table public.erp_cash_advances (
  id uuid primary key,
  manager_id uuid not null references public.erp_ceo(user_id),
  member_id uuid not null,
  requested_by uuid not null default auth.uid() references auth.users(id),
  amount_rupiah bigint not null check (amount_rupiah between 1 and 999999999999),
  purpose text not null check (char_length(btrim(purpose)) between 1 and 2000),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now()
);
create index erp_cash_advances_manager_created on public.erp_cash_advances (manager_id, created_at desc, id desc);
alter table public.erp_cash_advances enable row level security;
revoke all on public.erp_cash_advances from public, anon, authenticated;
grant select, insert (id, manager_id, member_id, amount_rupiah, purpose), update (status)
  on public.erp_cash_advances to authenticated;

create policy cash_advance_read on public.erp_cash_advances for select to authenticated using (
  manager_id = (select auth.uid()) or exists (
    select 1 from public.erp_module_grants g
    where g.manager_id = erp_cash_advances.manager_id and g.module = 'hr' and g.project_id = ''
  )
);

create policy cash_advance_submit on public.erp_cash_advances for insert to authenticated with check (
  requested_by = (select auth.uid()) and status = 'pending'
  and (manager_id = (select auth.uid()) or exists (
    select 1 from public.erp_module_grants g
    where g.manager_id = erp_cash_advances.manager_id and g.module = 'hr' and g.project_id = '' and g.can_edit
  ))
  and exists (
    select 1 from public.project_studio_documents d
    cross join lateral jsonb_array_elements(case when d.document = 'team' then d.payload else '[]'::jsonb end) as member
    where d.owner_id = erp_cash_advances.manager_id and d.document = 'team'
      and member->>'id' = erp_cash_advances.member_id::text
  )
);

create policy cash_advance_decide on public.erp_cash_advances for update to authenticated
using (manager_id = (select auth.uid()) and status = 'pending')
with check (manager_id = (select auth.uid()) and status in ('approved','rejected'));

commit;
