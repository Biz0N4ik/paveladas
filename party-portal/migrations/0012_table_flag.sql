-- Что стоит на столе Мастера сейчас. Карточка живёт в библиотеке и при уборке со стола не удаляется.
-- Уже существующие противники остаются на столе; новые и все NPC добавляются туда вручную.
alter table portal.foes add column on_table boolean not null default true;
alter table portal.foes alter column on_table set default false;
alter table portal.npcs add column on_table boolean not null default false;
