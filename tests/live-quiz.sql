-- Run after the migration on a disposable development database only.
begin;
do $$
declare
  h uuid:=gen_random_uuid();
  u uuid;
  players uuid[]:='{}';
  game jsonb;
  pin text;
  reject boolean;
begin
  perform set_config('request.jwt.claim.sub',h::text,true);
  game:=public.live_quiz('create','','{"title":"SQL test","deck":[{"text":"1+1","options":["1","2"],"correct":1,"seconds":15},{"text":"future","options":["Y","N"],"correct":0,"seconds":10}]}');
  pin:=game->>'code';
  assert game->>'question' is null;
  for i in 1..100 loop
    u:=gen_random_uuid();
    players:=array_append(players,u);
    perform set_config('request.jwt.claim.sub',u::text,true);
    perform public.live_quiz('join',pin,jsonb_build_object('name','P'||i));
  end loop;
  perform set_config('request.jwt.claim.sub',gen_random_uuid()::text,true);
  reject:=false;
  begin
    perform public.live_quiz('join',pin,'{"name":"overflow"}');
  exception when raise_exception then reject:=sqlerrm='房間已滿'; end;
  assert reject;
  perform set_config('request.jwt.claim.sub',h::text,true);
  game:=public.live_quiz('next',pin,'{"idx":-1}');
  assert game->>'correct' is null and (game->>'total')::int=100;
  assert position('future' in game::text)=0;
  update live_quiz.rooms set starts_at=now()-interval '1 second',ends_at=now()+interval '14 seconds' where code=pin;
  for i in 1..100 loop
    perform set_config('request.jwt.claim.sub',players[i]::text,true);
    game:=public.live_quiz('answer',pin,jsonb_build_object('idx',0,'choice',i%2));
    assert game->>'score' is null and game->>'correct' is null;
    game:=public.live_quiz('answer',pin,jsonb_build_object('idx',0,'choice',1-i%2));
    assert (game->>'choice')::int=i%2;
  end loop;
  reject:=false;
  begin
    perform public.live_quiz('close',pin,'{"idx":0}');
  exception when raise_exception then reject:=sqlerrm='限主持人操作'; end;
  assert reject;
  perform set_config('request.jwt.claim.sub',h::text,true);
  game:=public.live_quiz('close',pin,'{"idx":0}');
  assert game->'counts'='[50,50]'::jsonb and game->>'correct'='1';
  perform set_config('request.jwt.claim.sub',players[1]::text,true);
  game:=public.live_quiz('read',pin);
  assert game->>'score'='1000' and game->>'rank'='1';
  reject:=false;
  begin
    perform public.live_quiz('answer',pin,'{"idx":0,"choice":1}');
  exception when raise_exception then reject:=sqlerrm='尚未開始或已截止'; end;
  assert reject;
  perform set_config('request.jwt.claim.sub',h::text,true);
  perform public.live_quiz('next',pin,'{"idx":0}');
  update live_quiz.rooms set ends_at=now()-interval '1 second' where code=pin;
  game:=public.live_quiz('finish',pin,'{"idx":1}');
  assert game->>'phase'='done';
  game:=public.live_quiz('export',pin,'{"idx":1}');
  assert jsonb_array_length(game->'details')=100;
end $$;
rollback;
