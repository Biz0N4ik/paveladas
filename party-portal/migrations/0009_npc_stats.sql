-- Характеристики NPC для проверок: шесть характеристик, спасброски и навыки (по строке на каждый).
-- Таблица отдельная и только для Мастера: NPC может быть открыт партии, а его статы — нет.

create table portal.npc_stats (
  npc_id  uuid primary key references portal.npcs (id) on delete cascade,
  str int check (str between 1 and 30), dex int check (dex between 1 and 30),
  con int check (con between 1 and 30), int int check (int between 1 and 30),
  wis int check (wis between 1 and 30), cha int check (cha between 1 and 30),
  saves   text not null default '',
  skills  text not null default ''
);

alter table portal.npc_stats enable row level security;
create policy gm_all on portal.npc_stats for all to portal_user using (portal.is_gm()) with check (portal.is_gm());
grant select, insert, update, delete on portal.npc_stats to portal_user;
