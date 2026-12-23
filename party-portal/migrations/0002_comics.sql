-- Комиксы: обложка и кадры отдельными картинками, реплики текстом поверх них.

create table portal.comics (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  subtitle     text not null default '',
  visibility   text not null default 'gm' check (visibility in ('party', 'character', 'gm')),
  character_id uuid references portal.characters (id) on delete cascade,
  created_at   timestamptz not null default now(),
  check ((visibility = 'character') = (character_id is not null))
);

create table portal.comic_panels (
  id       uuid primary key default gen_random_uuid(),
  comic_id uuid not null references portal.comics (id) on delete cascade,
  sort     int not null default 0, -- 0: обложка
  wide     boolean not null default false,
  body     text not null default '', -- разбирает lib/comic.ts
  sketch   text not null default '', -- что нарисовать; игрокам не показываем
  media_id uuid references portal.media (id) on delete set null
);
create index on portal.comic_panels (comic_id, sort);

create function portal.sees_comic(p_comic uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select from portal.comics c where c.id = p_comic and portal.can_see(c.visibility, c.character_id))
$$;

create or replace function portal.can_see_media(p_media uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select portal.is_gm() or (portal.is_member() and (
    exists (select from portal.characters c left join portal.character_shares s on s.character_id = c.id
            where p_media in (c.portrait_media_id, c.art_media_id) and (c.owner_user_id = portal.uid() or s.portrait))
    or exists (select from portal.campaign_entries e where e.media_id = p_media and portal.can_see(e.visibility, e.character_id))
    or exists (select from portal.inventory i where i.media_id = p_media and (i.character_id is null or portal.owns(i.character_id)))
    or exists (select from portal.npcs n where n.media_id = p_media and portal.can_see(n.visibility, n.character_id))
    or exists (select from portal.comic_panels p where p.media_id = p_media and portal.sees_comic(p.comic_id))))
$$;

do $$ declare t text; begin
  foreach t in array array['comics', 'comic_panels'] loop
    execute format('alter table portal.%I enable row level security', t);
    execute format('create policy gm_all on portal.%I for all to portal_user using (portal.is_gm()) with check (portal.is_gm())', t);
    execute format('grant select, insert, update, delete on portal.%I to portal_user', t);
    execute format('create trigger audit after insert or update or delete on portal.%I for each row execute function portal.audit()', t);
  end loop;
end $$;
create policy read_visible on portal.comics for select to portal_user using (portal.can_see(visibility, character_id));
-- Описания ненарисованных кадров до игроков не доходят: строка появляется вместе с картинкой, а сам столбец sketch приложение игрокам не отдаёт.
create policy read_drawn on portal.comic_panels for select to portal_user using (media_id is not null and portal.sees_comic(comic_id));

revoke execute on function portal.sees_comic(uuid) from public;
grant execute on function portal.sees_comic(uuid) to portal_user;
