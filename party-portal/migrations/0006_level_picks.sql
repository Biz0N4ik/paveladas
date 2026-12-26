-- Выбор игрока при повышении уровня: подкласс, варианты умений, заклинания, характеристики.
-- Хранится отдельно от value (та колонка ограничена 200 символами и нужна для правок листа).
alter table portal.change_requests add column picks jsonb;

create function portal.request_level_up(p_character uuid, p_picks jsonb, p_message text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform portal.assert_can_play(p_character);
  if (select count(*) from portal.change_requests where character_id = p_character and status = 'pending') >= 20 then
    raise exception 'Слишком много открытых запросов: дождитесь ответа Мастера';
  end if;
  insert into portal.change_requests (character_id, requested_by, kind, picks, message)
  values (p_character, portal.uid(), 'level_up', coalesce(p_picks, '{}'::jsonb), coalesce(trim(p_message), ''));
end;
$$;

grant execute on function portal.request_level_up(uuid, jsonb, text) to portal_user;
