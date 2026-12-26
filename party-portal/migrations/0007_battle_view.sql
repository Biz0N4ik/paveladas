-- Экран боя: кадр на паре «атакующий — цель» и кнопка «вся карта».
alter table portal.battles add column show_all boolean not null default false;

-- Назначили цель: экран переходит на атакующего, и он вместе с целью попадает в кадр.
create or replace function portal.battle_set_target(p_token uuid, p_target uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare t portal.battle_tokens; g portal.battle_tokens;
begin
  if not portal.is_gm() then raise exception 'Назначать цели может только Мастер' using errcode = '42501'; end if;
  select * into t from portal.battle_tokens where id = p_token;
  if not found then raise exception 'Фигура не найдена'; end if;
  if p_target is not null then
    select * into g from portal.battle_tokens where id = p_target;
    if not found or g.battle_id <> t.battle_id then raise exception 'Цель должна стоять на этом же поле'; end if;
    if g.id = t.id then raise exception 'Фигура не может атаковать сама себя'; end if;
  end if;
  update portal.battle_tokens set target_id = p_target where id = p_token;
  if p_target is not null then
    update portal.battles set focus_token = t.id, show_all = false where id = t.battle_id;
  end if;
end $$;

-- Центр на фишке снимает режим «вся карта».
create or replace function portal.battle_set_focus(p_battle uuid, p_token uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not portal.is_gm() then raise exception 'Центр экрана выбирает только Мастер' using errcode = '42501'; end if;
  if p_token is not null and not exists (select 1 from portal.battle_tokens where id = p_token and battle_id = p_battle) then
    raise exception 'Фишки нет на этом поле';
  end if;
  update portal.battles set focus_token = p_token, show_all = false where id = p_battle;
  if not found then raise exception 'Поле не найдено'; end if;
end $$;

-- Показать всю карту на экране (или вернуть кадр к фокусу).
create or replace function portal.battle_set_show_all(p_battle uuid, p_all boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not portal.is_gm() then raise exception 'Экран выбирает только Мастер' using errcode = '42501'; end if;
  update portal.battles set show_all = p_all where id = p_battle;
  if not found then raise exception 'Поле не найдено'; end if;
end $$;

revoke execute on function portal.battle_set_show_all(uuid, boolean) from public;
grant execute on function portal.battle_set_show_all(uuid, boolean) to portal_user;

-- Экран: как в 0005, плюс режим «вся карта» и id фокуса (чтобы найти пару на экране).
create or replace function portal.screen_view() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s portal.screen; v jsonb; ok boolean := false;
begin
  if not (portal.is_screen() or portal.is_gm()) then return null; end if;
  select * into s from portal.screen where id;
  if s.kind = 'hero' then
    select jsonb_build_object('kind', 'hero', 'name', c.name, 'species', c.species, 'class', c.class_name, 'level', c.level,
      'portrait', c.portrait_media_id, 'art', c.art_media_id, 'ac', st.ac, 'hp_current', st.hp_current, 'hp_max', st.hp_max,
      'conditions', coalesce((select jsonb_agg(k.key order by k.key) from portal.conditions k where k.character_id = c.id), '[]'::jsonb))
    into v from portal.characters c left join portal.character_stats st on st.character_id = c.id where c.id = s.ref;
    ok := found;
  elsif s.kind = 'npc' then
    select jsonb_build_object('kind', 'npc', 'name', n.name, 'role', n.role, 'place', n.place, 'body', n.body, 'media', n.media_id)
    into v from portal.npcs n where n.id = s.ref;
    ok := found;
  elsif s.kind = 'entry' then
    select jsonb_build_object('kind', 'entry', 'title', e.title, 'summary', e.summary, 'body', e.body, 'date', e.happened_on::text,
      'session', e.session_no, 'media', e.media_id)
    into v from portal.campaign_entries e where e.id = s.ref;
    ok := found;
  elsif s.kind = 'media' then
    select jsonb_build_object('kind', 'media', 'title', m.title, 'media', m.id)
    into v from portal.media m where m.id = s.ref;
    ok := found;
  elsif s.kind = 'combat' then
    select jsonb_build_object('kind', 'combat', 'title', b.title, 'cols', b.cols, 'rows', b.rows, 'map', b.media_id,
      'show_all', b.show_all, 'focus_token', b.focus_token,
      'focus_x', (select t.cell_x from portal.battle_tokens t where t.id = b.focus_token),
      'focus_y', (select t.cell_y from portal.battle_tokens t where t.id = b.focus_token),
      'tokens', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', coalesce(c.name, n.name, nullif(t.label, ''), '?'),
          'side', t.side, 'x', t.cell_x, 'y', t.cell_y, 'media', coalesce(t.media_id, c.portrait_media_id, n.media_id),
          'target', t.target_id, 'hp_current', st.hp_current, 'hp_max', st.hp_max) order by t.cell_y, t.cell_x)
        from portal.battle_tokens t
        left join portal.characters c on c.id = t.character_id
        left join portal.npcs n on n.id = t.npc_id
        left join portal.character_stats st on st.character_id = t.character_id
        where t.battle_id = b.id), '[]'::jsonb))
    into v from portal.battles b where b.id = s.ref;
    ok := found;
  end if;
  if not ok then v := jsonb_build_object('kind', 'blank'); end if;
  return v || jsonb_build_object('campaign', (select title from portal.campaign));
end $$;
