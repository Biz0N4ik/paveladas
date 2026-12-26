-- Противники: карточки врагов для боя (хиты, КД, атаки). Видит и меняет только Мастер.

create table portal.foes (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(name) between 1 and 120),
  ac          int check (ac between 0 and 40),
  hp_max      int not null check (hp_max between 1 and 999),
  hp_current  int not null check (hp_current between 0 and hp_max),
  initiative  int check (initiative between -10 and 20),
  speed       text not null default '' check (length(speed) <= 200),
  -- по одной атаке в строке: название | бонус | урон
  attacks     text not null default '' check (length(attacks) <= 2000),
  notes       text not null default '' check (length(notes) <= 4000),
  media_id    uuid references portal.media (id) on delete set null,
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);

alter table portal.foes enable row level security;
create policy gm_all on portal.foes for all to portal_user using (portal.is_gm()) with check (portal.is_gm());
grant select, insert, update, delete on portal.foes to portal_user;
