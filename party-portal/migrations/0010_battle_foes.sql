-- Фишка противника из готового списка связана с карточкой: хиты и атаки видит Мастер на поле.
-- Карточка остаётся в списке противников, если фишку убрали с поля.

alter table portal.battle_tokens add column foe_id uuid references portal.foes (id) on delete set null;
create index on portal.battle_tokens (foe_id);
