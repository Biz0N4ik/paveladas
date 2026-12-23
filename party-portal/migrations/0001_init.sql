-- Кабинет партии: схема, права и игровые операции.
-- Подходит любой Postgres 15+. Всё лежит в отдельной схеме portal, чужие данные закрывает RLS.

-- Все запросы сайта идут от роли portal_user: у неё нет прав в обход RLS.
do $$ begin
  if not exists (select from pg_roles where rolname = 'portal_user') then create role portal_user nologin; end if;
  execute format('grant portal_user to %I', current_user);
end $$;

create schema portal;
revoke all on schema portal from public;
grant usage on schema portal to portal_user;

-- Кто сейчас открыл сайт. Значение ставит сервер внутри транзакции, после проверки ключа из ссылки.
create function portal.uid() returns uuid language sql stable set search_path = '' as $$
  select nullif(current_setting('portal.user', true), '')::uuid
$$;

-- ───────────────────────── Люди и ссылки ─────────────────────────

create table portal.profiles (
  user_id      uuid primary key default gen_random_uuid(),
  display_name text not null default '',
  -- off: ссылка есть, но не открывается
  role         text not null default 'player' check (role in ('off', 'player', 'gm'))
);

-- Личная ссылка: /k/<key>. Таблица отдельная, чтобы ключи не попадали в журнал изменений и резервную копию.
create table portal.links (
  user_id uuid primary key references portal.profiles (user_id) on delete cascade,
  key     text not null unique check (length(key) >= 22)
);

create table portal.campaign (
  id          boolean primary key default true check (id),
  title       text not null,
  subtitle    text not null default '',
  ruleset     text not null default 'D&D 5e, 2014',
  progression text not null default 'milestone' check (progression in ('milestone', 'xp')),
  next_game   date -- ближайшая игра
);

create table portal.homebrew_rules (
  id      uuid primary key default gen_random_uuid(),
  title   text not null,
  body    text not null default '',
  enabled boolean not null default false,
  hp_costs jsonb not null default '[]' -- [{"name": "Шёпот", "hp": 1}]: режимы, за которые платят текущими хитами
);

-- ───────────────────────── Изображения ─────────────────────────
-- Хранятся в базе, а не в public/: адрес картинки проверяет те же права.

create table portal.media (
  id    uuid primary key default gen_random_uuid(),
  title text not null default '',
  mime  text not null check (mime in ('image/webp', 'image/jpeg', 'image/png', 'image/avif')),
  bytes bytea not null check (octet_length(bytes) <= 4194304)
);

-- ───────────────────────── Персонажи ─────────────────────────
-- null везде означает «не указано»: сайт это показывает и ничего не додумывает.

create table portal.characters (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  owner_user_id     uuid references portal.profiles (user_id) on delete set null,
  sort              int not null default 0,
  name              text not null,
  species           text,
  class_key         text,
  class_name        text,
  subclass          text,
  level             int not null default 1 check (level between 1 and 20),
  background        text,
  age               text,
  appearance        text,
  backstory         text,
  goals             text,
  plans             text,
  handout           text, -- персональная памятка целиком (Markdown)
  portrait_media_id uuid references portal.media (id) on delete set null, -- лицо крупно, для списков
  art_media_id      uuid references portal.media (id) on delete set null  -- герой в полный рост
);
create index on portal.characters (owner_user_id);

-- null: правило для всех; иначе его видит только владелец героя.
alter table portal.homebrew_rules add column character_id uuid references portal.characters (id) on delete cascade;

create table portal.character_stats (
  character_id     uuid primary key references portal.characters (id) on delete cascade,
  str int check (str between 1 and 30), dex int check (dex between 1 and 30),
  con int check (con between 1 and 30), int int check (int between 1 and 30),
  wis int check (wis between 1 and 30), cha int check (cha between 1 and 30),
  ac               int check (ac between 0 and 40),
  hp_max           int check (hp_max between 1 and 999),
  hp_current       int check (hp_current between 0 and 999),
  hp_temp          int not null default 0 check (hp_temp between 0 and 999),
  speed            int check (speed between 0 and 200),
  initiative       int check (initiative between -10 and 30),
  prof_bonus       int check (prof_bonus between 2 and 6),
  hit_die          int check (hit_die in (6, 8, 10, 12)),
  hit_dice_used    int not null default 0 check (hit_dice_used between 0 and 20),
  saves            jsonb not null default '[]',
  skills           jsonb not null default '{}',
  languages        text,
  proficiencies    text,
  xp               int check (xp >= 0),
  inspiration      boolean not null default false,
  death_success    int not null default 0 check (death_success between 0 and 3),
  death_fail       int not null default 0 check (death_fail between 0 and 3),
  cp int check (cp >= 0), sp int check (sp >= 0), ep int check (ep >= 0),
  gp int check (gp >= 0), pp int check (pp >= 0),
  check (hp_max is null or hp_current is null or hp_current <= hp_max)
);

create table portal.attacks (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references portal.characters (id) on delete cascade,
  sort         int not null default 0,
  name         text not null,
  to_hit       text,
  damage       text,
  notes        text not null default '',
  confirmed    boolean not null default true
);

create table portal.features (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references portal.characters (id) on delete cascade,
  sort         int not null default 0,
  name         text not null,
  origin       text not null default 'class' check (origin in ('class', 'species', 'background', 'other')),
  level        int not null default 1,
  body         text not null default '',
  confirmed    boolean not null default true
);

create table portal.spells (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references portal.characters (id) on delete cascade,
  name         text not null,
  level        int not null default 0 check (level between 0 and 9),
  body         text not null default '',
  confirmed    boolean not null default true
);

create table portal.resources (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references portal.characters (id) on delete cascade,
  sort         int not null default 0,
  name         text not null,
  kind         text not null default 'pool' check (kind in ('pool', 'slot')),
  slot_level   int check (slot_level between 1 and 9),
  max          int not null check (max between 0 and 99),
  used         int not null default 0,
  recharge     text not null default 'long' check (recharge in ('short', 'long', 'manual')),
  confirmed    boolean not null default true,
  check (used between 0 and max)
);

create table portal.inventory (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid references portal.characters (id) on delete cascade, -- null: общая добыча партии
  sort         int not null default 0,
  name         text not null,
  qty          int not null default 1 check (qty between 0 and 9999),
  weight       numeric(7,2) check (weight >= 0),
  body         text not null default '',
  equipped     boolean not null default false,
  consumable   boolean not null default false,
  media_id     uuid references portal.media (id) on delete set null,
  confirmed    boolean not null default true
);

create table portal.conditions (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references portal.characters (id) on delete cascade,
  key          text not null check (key in ('blinded','charmed','deafened','frightened','grappled','incapacitated',
    'invisible','paralyzed','petrified','poisoned','prone','restrained','stunned','unconscious','exhaustion')),
  level        int check (level between 1 and 6),
  unique (character_id, key),
  check ((key = 'exhaustion') = (level is not null))
);

create table portal.player_notes (
  character_id uuid primary key references portal.characters (id) on delete cascade,
  body         text not null default '' check (length(body) <= 20000),
  updated_at   timestamptz not null default now()
);

create index on portal.attacks (character_id);
create index on portal.features (character_id);
create index on portal.spells (character_id);
create index on portal.resources (character_id);
create index on portal.inventory (character_id);

-- Что из карточки видит вся партия. По умолчанию ничего.
create table portal.character_shares (
  character_id uuid primary key references portal.characters (id) on delete cascade,
  name       boolean not null default false,
  portrait   boolean not null default false,
  class      boolean not null default false,
  level      boolean not null default false,
  background boolean not null default false,
  goals      boolean not null default false,
  health     boolean not null default false
);

-- ───────────────────────── Кампания ─────────────────────────

create table portal.campaign_entries (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null default 'session' check (kind in ('session', 'event', 'clue', 'place')),
  session_no   int check (session_no between 0 and 999),
  happened_on  date,
  title        text not null,
  summary      text not null default '',
  body         text not null default '',
  media_id     uuid references portal.media (id) on delete set null,
  visibility   text not null default 'gm' check (visibility in ('party', 'character', 'gm')),
  character_id uuid references portal.characters (id) on delete cascade,
  created_at   timestamptz not null default now(),
  check ((visibility = 'character') = (character_id is not null))
);

create table portal.quests (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  body         text not null default '',
  status       text not null default 'active' check (status in ('active', 'paused', 'done', 'failed')),
  visibility   text not null default 'gm' check (visibility in ('party', 'character', 'gm')),
  character_id uuid references portal.characters (id) on delete cascade,
  created_at   timestamptz not null default now(),
  check ((visibility = 'character') = (character_id is not null))
);

create table portal.npcs (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  role         text not null default '',
  place        text not null default '',
  body         text not null default '',
  media_id     uuid references portal.media (id) on delete set null,
  visibility   text not null default 'gm' check (visibility in ('party', 'character', 'gm')),
  character_id uuid references portal.characters (id) on delete cascade,
  created_at   timestamptz not null default now(),
  check ((visibility = 'character') = (character_id is not null))
);

-- Мастерские материалы: отдельная таблица без единой игроковой политики.
create table portal.gm_secrets (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  body         text not null default '',
  character_id uuid references portal.characters (id) on delete set null,
  created_at   timestamptz not null default now()
);

-- ───────────────────────── Запросы и журнал изменений ─────────────────────────

create table portal.change_requests (
  id           uuid primary key default gen_random_uuid(),
  character_id uuid not null references portal.characters (id) on delete cascade,
  requested_by uuid references portal.profiles (user_id) on delete set null,
  kind         text not null check (kind in ('change', 'level_up')),
  field        text check (field in ('str','dex','con','int','wis','cha','ac','hp_max','speed','cp','sp','ep','gp','pp','xp','item','other')),
  value        text check (length(value) <= 200),
  message      text not null default '' check (length(message) <= 2000),
  status       text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  gm_comment   text not null default '',
  created_at   timestamptz not null default now(),
  resolved_by  uuid references portal.profiles (user_id) on delete set null,
  resolved_at  timestamptz
);
create unique index one_pending_level_up on portal.change_requests (character_id)
  where kind = 'level_up' and status = 'pending';

create sequence portal.audit_batch_seq;
create table portal.audit_log (
  id           bigint generated always as identity primary key,
  batch        bigint not null, -- все правки одного действия: их и откатываем вместе
  at           timestamptz not null default now(),
  actor        uuid references portal.profiles (user_id) on delete set null,
  entity       text not null,
  entity_id    text not null,
  character_id uuid,
  action       text not null check (action in ('insert', 'update', 'delete')),
  reason       text not null default '',
  before       jsonb,
  after        jsonb,
  reverted_at  timestamptz
);
create index on portal.audit_log (character_id, id desc);
create index on portal.audit_log (batch);

-- ───────────────────────── Кто есть кто ─────────────────────────

create function portal.is_gm() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from portal.profiles where user_id = portal.uid() and role = 'gm')
$$;

create function portal.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from portal.profiles where user_id = portal.uid() and role in ('player', 'gm'))
$$;

create function portal.owns(p_character uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal.is_member() and exists (
    select from portal.characters where id = p_character and owner_user_id = portal.uid())
$$;

create function portal.can_see(p_visibility text, p_character uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal.is_gm()
      or (p_visibility = 'party' and portal.is_member())
      or (p_visibility = 'character' and portal.owns(p_character))
$$;

-- Картинка видна, только если виден хотя бы один материал, к которому она прикреплена.
create function portal.can_see_media(p_media uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal.is_gm() or (portal.is_member() and (
    exists (select from portal.characters c left join portal.character_shares s on s.character_id = c.id
            where p_media in (c.portrait_media_id, c.art_media_id) and (c.owner_user_id = portal.uid() or s.portrait))
    or exists (select from portal.campaign_entries e where e.media_id = p_media and portal.can_see(e.visibility, e.character_id))
    or exists (select from portal.inventory i where i.media_id = p_media and (i.character_id is null or portal.owns(i.character_id)))
    or exists (select from portal.npcs n where n.media_id = p_media and portal.can_see(n.visibility, n.character_id))))
$$;

create function portal.assert_can_play(p_character uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not (portal.is_gm() or portal.owns(p_character)) then
    raise exception 'Нет доступа к этому персонажу' using errcode = '42501';
  end if;
end $$;

-- Список партии: только поля, которые Мастер открыл.
create function portal.party_roster()
returns table (id uuid, sort int, name text, class_name text, species text, level int,
               background text, goals text, portrait_media_id uuid, health text)
language sql stable security definer set search_path = '' as $$
  select c.id, c.sort,
         c.name,
         case when s.class then c.class_name end,
         case when s.class then c.species end,
         case when s.level then c.level end,
         case when s.background then c.background end,
         case when s.goals then c.goals end,
         case when s.portrait then c.portrait_media_id end,
         case when s.health and st.hp_max is not null and st.hp_current is not null then
           case when st.hp_current = 0 then 'down'
                when st.hp_current * 2 <= st.hp_max then 'bloodied'
                when st.hp_current < st.hp_max then 'hurt'
                else 'healthy' end end
  from portal.characters c
  join portal.character_shares s on s.character_id = c.id
  left join portal.character_stats st on st.character_id = c.id
  where portal.is_member() and s.name
  order by c.sort, c.name
$$;

-- ───────────────────────── Журнал изменений ─────────────────────────

create function portal.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_row jsonb := coalesce(v_new, v_old);
  v_before jsonb := v_old;
  v_after jsonb := v_new;
  v_batch bigint := nullif(current_setting('portal.batch', true), '')::bigint;
begin
  if portal.uid() is null then return null; end if; -- начальная загрузка данных

  if tg_op = 'UPDATE' then
    select jsonb_object_agg(k, v_old -> k), jsonb_object_agg(k, v_new -> k) into v_before, v_after
    from jsonb_object_keys(v_new) k where v_old -> k is distinct from v_new -> k;
    if v_after is null then return null; end if;
  end if;

  if v_batch is null then
    v_batch := nextval('portal.audit_batch_seq');
    perform set_config('portal.batch', v_batch::text, true);
  end if;

  if tg_argv[0] = 'opaque' then v_before := null; v_after := null; end if;

  insert into portal.audit_log (batch, actor, entity, entity_id, character_id, action, reason, before, after)
  values (v_batch, portal.uid(), tg_table_name,
          coalesce(v_row ->> 'id', v_row ->> 'character_id', v_row ->> 'user_id'),
          case when tg_table_name = 'characters' then (v_row ->> 'id')::uuid else (v_row ->> 'character_id')::uuid end,
          lower(tg_op), left(coalesce(current_setting('portal.reason', true), ''), 300), v_before, v_after);
  return null;
end $$;

do $$ declare t text; begin
  foreach t in array array['characters','character_stats','attacks','features','spells','resources','inventory',
    'conditions','character_shares','campaign','homebrew_rules','campaign_entries','quests','npcs','profiles']
  loop
    execute format('create trigger audit after insert or update or delete on portal.%I for each row execute function portal.audit()', t);
  end loop;
end $$;
-- Для секретов пишем только сам факт правки, без текста.
create trigger audit after insert or update or delete on portal.gm_secrets
for each row execute function portal.audit('opaque');

create function portal.revert_batch(p_batch bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r portal.audit_log;
  v_pk text;
  v_set text;
  v_count int := 0;
begin
  if not portal.is_gm() then raise exception 'Откатывать изменения может только Мастер' using errcode = '42501'; end if;
  perform set_config('portal.reason', 'Откат изменения №' || p_batch, true);

  for r in select * from portal.audit_log where batch = p_batch and reverted_at is null order by id desc for update loop
    if r.before is null and r.after is null then raise exception 'Правки секретов откатить нельзя: их текст в журнал не пишется'; end if;
    v_pk := case r.entity when 'character_stats' then 'character_id' when 'character_shares' then 'character_id'
                          when 'profiles' then 'user_id' else 'id' end;
    if r.action = 'insert' then
      execute format('delete from portal.%I where %I::text = $1', r.entity, v_pk) using r.entity_id;
    elsif r.action = 'delete' then
      execute format('insert into portal.%I select * from jsonb_populate_record(null::portal.%I, $1)', r.entity, r.entity) using r.before;
    else
      select string_agg(format('%I = (select %I from jsonb_populate_record(null::portal.%I, $1))', k, k, r.entity), ', ')
        into v_set from jsonb_object_keys(r.before) k;
      execute format('update portal.%I set %s where %I::text = $2', r.entity, v_set, v_pk) using r.before, r.entity_id;
    end if;
    v_count := v_count + 1;
  end loop;

  if v_count = 0 then raise exception 'Это изменение уже откатили'; end if;
  update portal.audit_log set reverted_at = now() where batch = p_batch;
end $$;

create function portal.keep_one_gm() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'gm' and not exists (select from portal.profiles where role = 'gm') then
    raise exception 'В кампании должен остаться хотя бы один Мастер';
  end if;
  return null;
end $$;
create trigger keep_one_gm after update of role or delete on portal.profiles
for each row execute function portal.keep_one_gm();

-- ───────────────────────── Игровые операции владельца ─────────────────────────
-- Игрок не пишет в таблицы напрямую: только через эти функции с проверкой прав.

create function portal.change_hp(p_character uuid, p_delta int, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare s portal.character_stats; v_from_temp int;
begin
  perform portal.assert_can_play(p_character);
  if p_delta is null or p_delta = 0 or abs(p_delta) > 999 then raise exception 'Укажите число от 1 до 999'; end if;
  select * into s from portal.character_stats where character_id = p_character for update;
  if s.hp_max is null or s.hp_current is null then raise exception 'Мастер ещё не указал максимум хитов'; end if;
  perform set_config('portal.reason', p_reason, true);

  if p_delta < 0 then
    v_from_temp := least(s.hp_temp, -p_delta); -- сначала сгорают временные хиты
    update portal.character_stats set
      hp_temp = hp_temp - v_from_temp,
      hp_current = greatest(0, hp_current + p_delta + v_from_temp)
    where character_id = p_character;
  else
    update portal.character_stats set
      hp_current = least(hp_max, hp_current + p_delta), death_success = 0, death_fail = 0
    where character_id = p_character;
  end if;
end $$;

-- Плата хитами по домашнему правилу: временные хиты не тратятся, это не урон.
create function portal.pay_hp(p_rule uuid, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare r portal.homebrew_rules; s portal.character_stats; v_cost int;
begin
  select * into r from portal.homebrew_rules where id = p_rule;
  if r.character_id is null then raise exception 'Нет доступа к этому правилу' using errcode = '42501'; end if;
  perform portal.assert_can_play(r.character_id);
  if not r.enabled then raise exception 'Правило сейчас выключено'; end if;
  select (c ->> 'hp')::int into v_cost from jsonb_array_elements(r.hp_costs) c where c ->> 'name' = p_name;
  if v_cost is null or v_cost < 1 then raise exception 'Такого режима в правиле нет'; end if;
  select * into s from portal.character_stats where character_id = r.character_id for update;
  if s.hp_current is null or s.hp_current < v_cost then raise exception 'Не хватает текущих хитов: нужно %', v_cost; end if;
  perform set_config('portal.reason', r.title || ': ' || p_name, true);
  update portal.character_stats set hp_current = hp_current - v_cost where character_id = r.character_id;
end $$;

create function portal.set_temp_hp(p_character uuid, p_value int, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal.assert_can_play(p_character);
  if p_value is null or p_value not between 0 and 999 then raise exception 'Укажите число от 0 до 999'; end if;
  perform set_config('portal.reason', p_reason, true);
  update portal.character_stats set hp_temp = p_value where character_id = p_character;
end $$;

create function portal.set_death_saves(p_character uuid, p_success int, p_fail int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal.assert_can_play(p_character);
  perform set_config('portal.reason', 'Спасброски от смерти', true);
  update portal.character_stats set death_success = p_success, death_fail = p_fail
  where character_id = p_character and hp_current = 0;
end $$;

create function portal.set_inspiration(p_character uuid, p_value boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal.assert_can_play(p_character);
  if p_value and not portal.is_gm() then raise exception 'Вдохновение выдаёт Мастер'; end if;
  perform set_config('portal.reason', 'Вдохновение', true);
  update portal.character_stats set inspiration = p_value where character_id = p_character;
end $$;

create function portal.use_resource(p_resource uuid, p_delta int, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare r portal.resources;
begin
  select * into r from portal.resources where id = p_resource for update;
  perform portal.assert_can_play(r.character_id);
  if p_delta is null or r.used + p_delta < 0 then raise exception 'Ресурс уже полностью восстановлен'; end if;
  if r.used + p_delta > r.max then raise exception '«%»: больше не осталось', r.name; end if;
  perform set_config('portal.reason', p_reason, true);
  update portal.resources set used = used + p_delta where id = p_resource;
end $$;

create function portal.use_item(p_item uuid, p_qty int default 1, p_reason text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare i portal.inventory;
begin
  select * into i from portal.inventory where id = p_item for update;
  perform portal.assert_can_play(i.character_id);
  if not i.consumable then raise exception 'Этот предмет не расходуется'; end if;
  if p_qty is null or p_qty < 1 then raise exception 'Укажите количество'; end if;
  if i.qty < p_qty then raise exception '«%»: больше не осталось', i.name; end if;
  perform set_config('portal.reason', p_reason, true);
  update portal.inventory set qty = qty - p_qty where id = p_item;
end $$;

create function portal.set_condition(p_character uuid, p_key text, p_on boolean, p_level int default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal.assert_can_play(p_character);
  perform set_config('portal.reason', 'Состояние', true);
  if p_on then
    insert into portal.conditions (character_id, key, level)
    values (p_character, p_key, case when p_key = 'exhaustion' then coalesce(p_level, 1) end)
    on conflict (character_id, key) do update set level = excluded.level;
  else
    delete from portal.conditions where character_id = p_character and key = p_key;
  end if;
end $$;

create function portal.save_note(p_character uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal.assert_can_play(p_character);
  insert into portal.player_notes (character_id, body) values (p_character, coalesce(p_body, ''))
  on conflict (character_id) do update set body = excluded.body, updated_at = now();
end $$;

-- Отдых по D&D 5e (2014).
create function portal.short_rest(p_character uuid, p_dice int, p_rolled int) returns void
language plpgsql security definer set search_path = '' as $$
declare s portal.character_stats; v_level int; v_heal int;
begin
  perform portal.assert_can_play(p_character);
  select * into s from portal.character_stats where character_id = p_character for update;
  select level into v_level from portal.characters where id = p_character;
  p_dice := coalesce(p_dice, 0);
  perform set_config('portal.reason', 'Короткий отдых', true);

  if p_dice > 0 then
    if s.hp_max is null or s.hp_current is null or s.hit_die is null or s.con is null then
      raise exception 'Для костей хитов нужны хиты, кость хитов и Телосложение: попросите Мастера их указать';
    end if;
    if p_dice > v_level - s.hit_dice_used then raise exception 'Костей хитов осталось: %', v_level - s.hit_dice_used; end if;
    if p_rolled is null or p_rolled not between p_dice and p_dice * s.hit_die then
      raise exception 'Сумма % кост. к% должна быть от % до %', p_dice, s.hit_die, p_dice, p_dice * s.hit_die;
    end if;
    v_heal := greatest(0, p_rolled + p_dice * floor((s.con - 10) / 2.0)::int);
    update portal.character_stats set
      hit_dice_used = hit_dice_used + p_dice,
      hp_current = least(hp_max, hp_current + v_heal),
      death_success = case when v_heal > 0 then 0 else death_success end,
      death_fail = case when v_heal > 0 then 0 else death_fail end
    where character_id = p_character;
  end if;
  update portal.resources set used = 0 where character_id = p_character and recharge = 'short' and used > 0;
end $$;

create function portal.long_rest(p_character uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s portal.character_stats; v_level int;
begin
  perform portal.assert_can_play(p_character);
  select * into s from portal.character_stats where character_id = p_character for update;
  select level into v_level from portal.characters where id = p_character;
  if s.hp_current = 0 then raise exception 'Продолжительный отдых не помогает при 0 хитов: сначала нужен хотя бы 1'; end if;
  perform set_config('portal.reason', 'Продолжительный отдых', true);
  update portal.character_stats set
    hp_current = hp_max, hp_temp = 0,
    hit_dice_used = greatest(0, hit_dice_used - greatest(1, v_level / 2))
  where character_id = p_character;
  update portal.resources set used = 0 where character_id = p_character and recharge in ('short', 'long') and used > 0;
  delete from portal.conditions where character_id = p_character and key = 'exhaustion' and level = 1;
  update portal.conditions set level = level - 1 where character_id = p_character and key = 'exhaustion';
end $$;

create function portal.request_change(p_character uuid, p_kind text, p_field text, p_value text, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal.assert_can_play(p_character);
  if (select count(*) from portal.change_requests where character_id = p_character and status = 'pending') >= 20 then
    raise exception 'Слишком много открытых запросов: дождитесь ответа Мастера';
  end if;
  if p_kind = 'change' and p_field is null then raise exception 'Выберите, что изменить'; end if;
  if p_kind = 'change' and p_field <> 'other' and coalesce(trim(p_value), '') = '' then raise exception 'Укажите новое значение'; end if;
  if p_kind = 'change' and p_field = 'other' and coalesce(trim(p_message), '') = '' then raise exception 'Опишите, что изменить'; end if;
  if p_kind = 'change' and p_field not in ('item', 'other') and trim(p_value) !~ '^\d{1,7}$' then
    raise exception 'Нужно целое число';
  end if;
  insert into portal.change_requests (character_id, requested_by, kind, field, value, message)
  values (p_character, portal.uid(), p_kind,
          case when p_kind = 'change' then p_field end, case when p_kind = 'change' then nullif(trim(p_value), '') end,
          coalesce(trim(p_message), ''));
exception when unique_violation then
  raise exception 'Запрос на повышение уровня уже отправлен';
end $$;

create function portal.cancel_request(p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update portal.change_requests set status = 'cancelled', resolved_at = now()
  where id = p_request and status = 'pending' and requested_by = portal.uid() and portal.owns(character_id);
  if not found then raise exception 'Запрос уже закрыт'; end if;
end $$;

-- ───────────────────────── RLS ─────────────────────────

do $$ declare t text; begin
  -- Личное: владелец читает, пишет только Мастер.
  foreach t in array array['character_stats','attacks','features','spells','resources','conditions','player_notes','change_requests'] loop
    execute format('create policy read_own on portal.%I for select to portal_user using (portal.is_gm() or portal.owns(character_id))', t);
  end loop;
  -- Общее: по видимости записи.
  foreach t in array array['campaign_entries','quests','npcs'] loop
    execute format('create policy read_visible on portal.%I for select to portal_user using (portal.can_see(visibility, character_id))', t);
  end loop;
  -- Мастер управляет всем игровым содержимым.
  foreach t in array array['campaign','homebrew_rules','media','characters','character_stats','attacks','features','spells',
    'resources','inventory','conditions','character_shares','campaign_entries','quests','npcs','gm_secrets','change_requests'] loop
    execute format('create policy gm_all on portal.%I for all to portal_user using (portal.is_gm()) with check (portal.is_gm())', t);
    execute format('grant select, insert, update, delete on portal.%I to portal_user', t);
  end loop;
  foreach t in array array['profiles','links','campaign','homebrew_rules','media','characters','character_stats','attacks','features','spells',
    'resources','inventory','conditions','player_notes','character_shares','campaign_entries','quests','npcs','gm_secrets','change_requests','audit_log'] loop
    execute format('alter table portal.%I enable row level security', t);
  end loop;
end $$;

grant select, insert, update (display_name, role) on portal.profiles to portal_user;
create policy read_self on portal.profiles for select to portal_user using (user_id = portal.uid() or portal.is_gm());
create policy gm_update on portal.profiles for update to portal_user using (portal.is_gm()) with check (portal.is_gm());
create policy gm_insert on portal.profiles for insert to portal_user with check (portal.is_gm());
grant select, insert, update on portal.links to portal_user;
create policy gm_all on portal.links for all to portal_user using (portal.is_gm()) with check (portal.is_gm());

create policy read_member on portal.campaign for select to portal_user using (portal.is_member());
create policy read_enabled on portal.homebrew_rules for select to portal_user
  using (enabled and portal.is_member() and (character_id is null or portal.owns(character_id)));
create policy read_own on portal.characters for select to portal_user using (portal.owns(id));
create policy read_own on portal.character_shares for select to portal_user using (portal.owns(character_id));
create policy read_linked on portal.media for select to portal_user using (portal.can_see_media(id));
create policy read_own_or_party on portal.inventory for select to portal_user
  using (portal.owns(character_id) or (character_id is null and portal.is_member()));

grant select on portal.player_notes, portal.audit_log to portal_user; -- журнал пишут только триггеры
create policy read_log on portal.audit_log for select to portal_user using (
  portal.is_gm() or (portal.owns(character_id) and entity in
    ('characters','character_stats','attacks','features','spells','resources','inventory','conditions')));

revoke execute on all functions in schema portal from public;
grant execute on all functions in schema portal to portal_user;
revoke execute on function portal.audit(), portal.keep_one_gm() from portal_user;
