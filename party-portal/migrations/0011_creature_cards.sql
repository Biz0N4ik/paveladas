-- Карточка существа как у монстра: противники и NPC получают одинаковый набор полей.
-- Всё, что видит только Мастер: таблицы foes (политика Мастера) и npc_stats (тоже только Мастер).

alter table portal.foes
  add column str int check (str between 1 and 30), add column dex int check (dex between 1 and 30),
  add column con int check (con between 1 and 30), add column int int check (int between 1 and 30),
  add column wis int check (wis between 1 and 30), add column cha int check (cha between 1 and 30),
  add column saves     text not null default '',
  add column skills    text not null default '',
  add column senses    text not null default '',
  add column languages text not null default '',
  add column spells    text not null default '',
  add column roleplay  text not null default '';

alter table portal.npc_stats
  add column ac int check (ac between 0 and 40),
  add column initiative int check (initiative between -10 and 30),
  add column speed     text not null default '',
  add column senses    text not null default '',
  add column languages text not null default '',
  add column attacks   text not null default '',
  add column traits    text not null default '',
  add column spells    text not null default '',
  add column roleplay  text not null default '';
