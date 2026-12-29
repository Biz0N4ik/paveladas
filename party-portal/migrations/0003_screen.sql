-- Экран для телевизора: Мастер выбирает, что показать, а отдельная ссылка видит только это.
-- Экрану не нужен доступ к партии: текст выбранной записи отдаёт portal.screen_view, а картинки — portal.can_see_media.

alter table portal.profiles drop constraint profiles_role_check;
alter table portal.profiles add constraint profiles_role_check check (role in ('off', 'player', 'gm', 'screen'));

create function portal.is_screen() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from portal.profiles where user_id = portal.uid() and role = 'screen')
$$;

-- Одна строка: что сейчас на экране. ref — id героя, NPC, записи или картинки.
create table portal.screen (
  id         boolean primary key default true check (id),
  kind       text not null default 'blank' check (kind in ('blank', 'hero', 'npc', 'entry', 'media')),
  ref        uuid,
  updated_at timestamptz not null default now(),
  check ((kind = 'blank') = (ref is null))
);
insert into portal.screen (id) values (true);

-- Картинки, которые экран может показать прямо сейчас: только те, что относятся к выбранному.
create function portal.screen_media() returns uuid[]
language sql stable security definer set search_path = '' as $$
  select case s.kind
    when 'hero' then array(select m from portal.characters c, unnest(array[c.portrait_media_id, c.art_media_id]) as m where c.id = s.ref)
    when 'npc' then array(select m from portal.npcs n, unnest(array[n.media_id]) as m where n.id = s.ref)
    when 'entry' then array(select m from portal.campaign_entries e, unnest(array[e.media_id]) as m where e.id = s.ref)
    when 'media' then array[s.ref]
    else '{}'::uuid[]
  end
  from portal.screen s where s.id
$$;

-- Что сейчас на экране. Экран и Мастер видят только выбранную запись, больше ничего; остальным — null.
create function portal.screen_view() returns jsonb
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
  end if;
  if not ok then v := jsonb_build_object('kind', 'blank'); end if;
  return v || jsonb_build_object('campaign', (select title from portal.campaign));
end $$;

-- Картинка видна экрану только когда она на экране; остальные правила не меняются.
create or replace function portal.can_see_media(p_media uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal.is_gm() or (portal.is_member() and (
    exists (select from portal.characters c left join portal.character_shares s on s.character_id = c.id
            where p_media in (c.portrait_media_id, c.art_media_id) and (c.owner_user_id = portal.uid() or s.portrait))
    or exists (select from portal.campaign_entries e where e.media_id = p_media and portal.can_see(e.visibility, e.character_id))
    or exists (select from portal.inventory i where i.media_id = p_media and (i.character_id is null or portal.owns(i.character_id)))
    or exists (select from portal.npcs n where n.media_id = p_media and portal.can_see(n.visibility, n.character_id))
    or exists (select from portal.comic_panels p where p.media_id = p_media and portal.sees_comic(p.comic_id))))
  or (portal.is_screen() and p_media = any(coalesce(portal.screen_media(), '{}'::uuid[])))
$$;

revoke execute on function portal.is_screen(), portal.screen_media(), portal.screen_view() from public;
grant execute on function portal.is_screen(), portal.screen_media(), portal.screen_view() to portal_user;

alter table portal.screen enable row level security;
create policy gm_all on portal.screen for all to portal_user using (portal.is_gm()) with check (portal.is_gm());
grant select, update on portal.screen to portal_user;
