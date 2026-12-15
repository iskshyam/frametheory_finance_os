alter table activity_log alter column record_id type text;
create or replace function log_activity() returns trigger language plpgsql as $$
begin
  insert into activity_log(actor, action, table_name, record_id, before, after)
  values (coalesce(current_setting('app.actor', true), 'unknown'), tg_op, tg_table_name,
    case when tg_op = 'DELETE' then to_jsonb(old)->>'id' else to_jsonb(new)->>'id' end,
    case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
