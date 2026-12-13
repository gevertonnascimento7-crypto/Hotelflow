-- LifeOS — parte 13 de 13. Execute as partes em ordem (01, 02, ...).
-- Supabase → SQL Editor → New query → cole TODO o conteúdo → Run → deve aparecer "Success".

-- Correção: excluir a conta (ou o usuário pelo painel) falhava quando havia projetos,
-- porque o histórico tentava gravar uma linha para um usuário que estava sendo apagado.
create or replace function lifeos_private.log_activity() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  rec jsonb;
  old_rec jsonb;
  diff jsonb := '{}'::jsonb;
  k text;
  label text;
  proj uuid;
begin
  -- Exclusões em cascata (ex.: conta excluída) não geram histórico
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then return old; end if;
  -- Exclusão da conta: o usuário já não existe, então não há histórico a gravar
  if tg_op = 'DELETE' and not exists (select 1 from auth.users u where u.id = old.user_id) then return old; end if;
  if tg_op = 'DELETE' then rec := to_jsonb(old); else rec := to_jsonb(new); end if;
  if tg_op = 'UPDATE' then
    old_rec := to_jsonb(old);
    for k in select jsonb_object_keys(rec) loop
      if k not in ('updated_at', 'created_at', 'position') and (rec -> k) is distinct from (old_rec -> k) then
        diff := diff || jsonb_build_object(k, jsonb_build_object('de', old_rec -> k, 'para', rec -> k));
      end if;
    end loop;
    if diff = '{}'::jsonb then return new; end if;
  end if;
  label := coalesce(rec ->> 'name', rec ->> 'title', '');
  proj := case when tg_table_name = 'projects' then (rec ->> 'id')::uuid else (rec ->> 'project_id')::uuid end;
  if tg_table_name = 'tasks' and proj is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  insert into public.activity_log (user_id, entity, entity_id, project_id, action, summary, changes)
  values ((rec ->> 'user_id')::uuid, tg_table_name, (rec ->> 'id')::uuid,
          case when tg_op = 'DELETE' and tg_table_name = 'projects' then null else proj end,
          lower(tg_op), left(label, 300), diff);
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;
