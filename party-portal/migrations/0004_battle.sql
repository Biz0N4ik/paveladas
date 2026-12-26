-- Бой: поле с картой, круглые фигуры в клетках и цели атак.
-- Двигает и назначает цели только Мастер (RLS и функции). Экран получает поле через portal.screen_view.

create table portal.battles (
  id       uuid primary key default gen_random_uuid(),
  title    text not null check (length(title) between 1 and 200),
  media_id uuid references portal.media (id) on delete set null,
  cols     int not null default 12 check (cols between 2 and 30),
  rows     int not null default 12 check (rows between 2 and 30),
  sort     int not null default 0
);

-- Фигура: герой, NPC или безымянный противник (label). Одна клетка — одна фигура.
create table portal.battle_tokens (
  id           uuid primary key default gen_random_uuid(),
  battle_id    uuid not null references portal.battles (id) on delete cascade,
  side         text not null default 'foe' check (side in ('party', 'foe')),
  character_id uuid references portal.characters (id) on delete cascade,
  npc_id       uuid references portal.npcs (id) on delete cascade,
  label        text not null default '' check (length(label) <= 80),
  media_id     uuid references portal.media (id) on delete set null,
  cell_x       int not null check (cell_x >= 0),
  cell_y       int not null check (cell_y >= 0),
  target_id    uuid references portal.battle_tokens (id) on delete set null,
  check (character_id is null or npc_id is null),
  check (target_id is null or target_id <> id),
  unique (battle_id, cell_x, cell_y)
);
create index on portal.battle_tokens (target_id);

-- Экран: поле боя. Ссылка на поле не имеет внешнего ключа: как и у остальных видов показа.
alter table portal.screen drop constraint screen_kind_check;
alter table portal.screen add constraint screen_kind_check check (kind in ('blank', 'hero', 'npc', 'entry', 'media', 'combat'));

create function portal.battle_add_token(p_battle uuid, p_side text, p_character uuid, p_npc uuid, p_label text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare b portal.battles; v_x int; v_y int; v_id uuid;
begin
  if not portal.is_gm() then raise exception 'Ставить фигуры может только Мастер' using errcode = '42501'; end if;
  if p_side not in ('party', 'foe') then raise exception 'Неизвестная сторона'; end if;
  if p_character is not null and p_npc is not null then raise exception 'Фигура бывает только одного вида'; end if;
  select * into b from portal.battles where id = p_battle;
  if not found then raise exception 'Поле не найдено'; end if;
  -- первая свободная клетка: сверху вниз, слева направо
  select f.x, f.y into v_x, v_y
    from (select gx.x, gy.y from generate_series(0, b.cols - 1) as gx(x), generate_series(0, b.rows - 1) as gy(y)) f
    where not exists (select from portal.battle_tokens t where t.battle_id = p_battle and t.cell_x = f.x and t.cell_y = f.y)
    order by f.y, f.x limit 1;
  if v_x is null then raise exception 'На поле нет свободных клеток'; end if;
  insert into portal.battle_tokens (battle_id, side, character_id, npc_id, label, cell_x, cell_y)
  values (p_battle, p_side, p_character, p_npc, left(coalesce(p_label, ''), 80), v_x, v_y)
  returning id into v_id;
  return v_id;
end $$;

create function portal.battle_move(p_token uuid, p_x int, p_y int) returns void
language plpgsql security definer set search_path = '' as $$
declare t portal.battle_tokens; b portal.battles;
begin
  if not portal.is_gm() then raise exception 'Двигать фигуры может только Мастер' using errcode = '42501'; end if;
  select * into t from portal.battle_tokens where id = p_token for update;
  if not found then raise exception 'Фигура не найдена'; end if;
  select * into b from portal.battles where id = t.battle_id;
  if p_x is null or p_y is null or p_x < 0 or p_y < 0 or p_x >= b.cols or p_y >= b.rows then
    raise exception 'Эта клетка за краем поля';
  end if;
  if exists (select from portal.battle_tokens where battle_id = t.battle_id and cell_x = p_x and cell_y = p_y and id <> p_token) then
    raise exception 'Клетка уже занята';
  end if;
  update portal.battle_tokens set cell_x = p_x, cell_y = p_y where id = p_token;
end $$;

create function portal.battle_set_target(p_token uuid, p_target uuid) returns void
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
end $$;

-- Картинки экрана: теперь ещё и поле боя с фишками.
create or replace function portal.screen_media() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case s.kind
    when 'hero' then array(select m from portal.characters c, unnest(array[c.portrait_media_id, c.art_media_id]) as m where c.id = s.ref and m is not null)
    when 'npc' then array(select n.media_id from portal.npcs n where n.id = s.ref and n.media_id is not null)
    when 'entry' then array(select e.media_id from portal.campaign_entries e where e.id = s.ref and e.media_id is not null)
    when 'media' then array[s.ref]
    when 'combat' then array(
      select b.media_id from portal.battles b where b.id = s.ref and b.media_id is not null
      union select t.media_id from portal.battle_tokens t where t.battle_id = s.ref and t.media_id is not null
      union select c.portrait_media_id from portal.battle_tokens t join portal.characters c on c.id = t.character_id where t.battle_id = s.ref and c.portrait_media_id is not null
      union select n.media_id from portal.battle_tokens t join portal.npcs n on n.id = t.npc_id where t.battle_id = s.ref and n.media_id is not null)
    else '{}'::uuid[]
  end
  from portal.screen s where s.id
$$;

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

revoke execute on function portal.battle_add_token(uuid, text, uuid, uuid, text), portal.battle_move(uuid, int, int), portal.battle_set_target(uuid, uuid) from public;
grant execute on function portal.battle_add_token(uuid, text, uuid, uuid, text), portal.battle_move(uuid, int, int), portal.battle_set_target(uuid, uuid) to portal_user;

alter table portal.battles enable row level security;
alter table portal.battle_tokens enable row level security;
create policy gm_all on portal.battles for all to portal_user using (portal.is_gm()) with check (portal.is_gm());
create policy gm_all on portal.battle_tokens for all to portal_user using (portal.is_gm()) with check (portal.is_gm());
grant select, insert, update, delete on portal.battles, portal.battle_tokens to portal_user;
