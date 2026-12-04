begin;

-- Give this progress ledger a stable row identity without disturbing its
-- existing account/profile uniqueness rules or any award history.
alter table snoozer.achievement_progress
  add column if not exists id uuid;

update snoozer.achievement_progress
set id=gen_random_uuid()
where id is null;

alter table snoozer.achievement_progress
  alter column id set default gen_random_uuid(),
  alter column id set not null;

do $primary_key$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid='snoozer.achievement_progress'::regclass
      and contype='p'
  ) then
    alter table snoozer.achievement_progress
      add constraint achievement_progress_pkey primary key (id);
  end if;
end
$primary_key$;

-- The production advisor identified 51 foreign keys whose child columns
-- have no covering leading-column index. The largest affected relation in
-- the production snapshot was under 300 kB, so normal transactional indexes
-- are appropriate here. Existing suitable indexes (including composite
-- indexes with matching leading columns) are left untouched.
do $fk_indexes$
declare
  item record;
  index_columns text;
  column_slug text;
  index_name text;
begin
  for item in
    select
      c.oid as constraint_oid,
      c.conname,
      c.conrelid,
      c.conkey,
      n.nspname as schema_name,
      cl.relname as table_name,
      cardinality(c.conkey) as key_count
    from pg_constraint c
    join pg_class cl on cl.oid=c.conrelid
    join pg_namespace n on n.oid=cl.relnamespace
    where c.contype='f'
      and n.nspname in ('public','snoozer')
      and not exists (
        select 1
        from pg_index i
        where i.indrelid=c.conrelid
          and i.indisvalid
          and i.indisready
          and i.indpred is null
          and i.indexprs is null
          and i.indnkeyatts>=cardinality(c.conkey)
          and (
            select array_agg(k.attnum order by k.ord)
            from unnest(i.indkey) with ordinality k(attnum,ord)
            where k.ord<=cardinality(c.conkey)
          )=c.conkey
      )
    order by n.nspname,cl.relname,c.conname
  loop
    select
      string_agg(format('%I',a.attname),', ' order by key_columns.ord),
      string_agg(a.attname,'_' order by key_columns.ord)
    into index_columns,column_slug
    from unnest(item.conkey) with ordinality key_columns(attnum,ord)
    join pg_attribute a
      on a.attrelid=item.conrelid
     and a.attnum=key_columns.attnum;

    index_name :=
      left('fkidx_'||item.table_name||'_'||column_slug,49)
      ||'_'||substr(md5(item.conname),1,12);

    execute format(
      'create index if not exists %I on %I.%I (%s)',
      index_name,item.schema_name,item.table_name,index_columns
    );
  end loop;
end
$fk_indexes$;

commit;
