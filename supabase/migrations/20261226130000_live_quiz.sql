-- Apply once in Supabase SQL Editor. Only the RPC is exposed to a signed-in browser.
begin;
create schema if not exists live_quiz;
revoke all on schema live_quiz from public, anon, authenticated;

create table live_quiz.rooms (
  code text primary key,
  owner_id uuid not null,
  title text not null,
  speed boolean not null,
  deck jsonb not null,
  idx int not null default -1,
  phase text not null default 'lobby',
  starts_at timestamptz,
  ends_at timestamptz,
  snapshot jsonb, -- current sealed question only, cleared on next
  expires timestamptz not null default now()+interval '6 hours'
);
create index on live_quiz.rooms(expires);
create index on live_quiz.rooms(owner_id);
create table live_quiz.players (
  room text references live_quiz.rooms on delete cascade,
  uid uuid not null,
  nickname text not null,
  primary key(room,uid), unique(room,nickname)
);
create table live_quiz.answers (
  room text,
  uid uuid,
  idx int,
  choice int not null,
  points int not null,
  primary key(room,uid,idx),
  foreign key(room,uid) references live_quiz.players on delete cascade
);
create index on live_quiz.answers(room,idx);
alter table live_quiz.rooms enable row level security;
alter table live_quiz.players enable row level security;
alter table live_quiz.answers enable row level security;
revoke all on all tables in schema live_quiz from public, anon, authenticated;

create function public.live_quiz(action text, pin text default '', payload jsonb default '{}')
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  who uuid := auth.uid();
  r live_quiz.rooms;
  q jsonb;
  t timestamptz;
  nick text;
  host boolean;
  shown boolean;
  pick int;
  pts int := 0;
  board jsonb;
  counts jsonb;
  total int;
  received int;
  myrank int;
  myscore int;
  details jsonb;
  requested_idx int;
  personal jsonb;
begin
  if who is null then raise exception '請重新登入'; end if;
  if action in ('next','close','finish','export','answer') then
    -- Bound the input before casting, including oversized integers.
    if coalesce(payload->>'idx','') !~ '^-?[0-9]+$' or length(payload->>'idx') > 3 then
      raise exception '題號格式錯誤，請重新整理後再試';
    end if;
    requested_idx := (payload->>'idx')::int;
  end if;
  if action = 'create' then
    if jsonb_typeof(payload->'speed') not in ('boolean','null') then
      raise exception '競速設定須為布林值';
    end if;
    if coalesce(jsonb_typeof(payload->'deck'),'') <> 'array'
       or jsonb_array_length(payload->'deck') not between 1 and 100
       or length(payload::text) > 160000
       or coalesce(length(trim(payload->>'title')),0) not between 1 and 48
    then raise exception '請檢查活動名稱與題數'; end if;
    for q in select value from jsonb_array_elements(payload->'deck') loop
      if coalesce(length(trim(q->>'text')),0) not between 1 and 240
         or jsonb_typeof(q->'text') <> 'string'
         or coalesce(jsonb_typeof(q->'options'),'') <> 'array'
         or jsonb_array_length(q->'options') not between 2 and 4
         or exists(select from jsonb_array_elements(q->'options') o where jsonb_typeof(o) <> 'string' or length(trim(o#>>'{}')) not between 1 and 90)
         or coalesce(q->>'correct','') !~ '^[0-3]$'
         or (q->>'correct')::int >= jsonb_array_length(q->'options')
         or coalesce(q->>'seconds','') !~ '^[0-9]{1,3}$'
         or (q->>'seconds')::int not between 5 and 120
      then raise exception '題目或選項格式有誤'; end if;
    end loop;
    delete from live_quiz.rooms where expires <= now();
    perform pg_advisory_xact_lock(hashtext(who::text));
    if (select count(*) from live_quiz.rooms where owner_id=who) >= 10 then raise exception '同時最多保留十個房間'; end if;
    loop
      pin := (100000+floor(random()*900000)::int)::text;
      insert into live_quiz.rooms(code,owner_id,title,speed,deck)
      values(pin,who,trim(payload->>'title'),coalesce((payload->>'speed')::boolean,false),payload->'deck')
      on conflict do nothing returning * into r;
      exit when found;
    end loop;
  elsif action in ('join','next','close','finish') then
    select * into r from live_quiz.rooms where code=pin for update;
  elsif action='answer' then
    -- Concurrent answers coexist. Closing a question waits for accepted answers.
    select * into r from live_quiz.rooms where code=pin for share;
  elsif action in ('read','export') then
    select * into r from live_quiz.rooms where code=pin;
  else raise exception '未知操作'; end if;
  t := clock_timestamp();
  if r.code is null or r.expires <= t then raise exception '房間不存在或已到期'; end if;
  -- Wait for in-flight answers (FOR SHARE) only on a cache miss. Re-read
  -- under lock in case another reader filled the cache or the host advanced.
  if action in ('read','export') and r.snapshot is null and
      (r.phase='done' or (r.phase='open' and t>=r.ends_at)) then
    select * into r from live_quiz.rooms where code=pin for update;
    t := clock_timestamp();
    if r.code is null or r.expires <= t then raise exception '房間不存在或已到期'; end if;
  end if;
  host := r.owner_id=who;
  if action in ('next','close','finish','export') then
    if not host then raise exception '限主持人操作'; end if;
    if requested_idx is distinct from r.idx then raise exception '題目已更新'; end if;
    if action='close' and r.phase='open' and t>=r.starts_at then
      update live_quiz.rooms set ends_at=least(ends_at,t) where code=pin returning * into r;
    elsif action='next' and (r.phase='lobby' or (r.phase='open' and t>=r.ends_at))
      and r.idx+1 < jsonb_array_length(r.deck) then
      if not exists(select from live_quiz.players where room=pin) then raise exception '請先等玩家加入'; end if;
      update live_quiz.rooms set idx=idx+1,snapshot=null,phase='open',starts_at=t+interval '4 seconds',
        ends_at=t+make_interval(secs=>4+(r.deck->(r.idx+1)->>'seconds')::int)
        where code=pin returning * into r;
    elsif action='finish' and r.phase='open' and t>=r.ends_at then
      update live_quiz.rooms set phase='done' where code=pin returning * into r;
    elsif action<>'export' or r.phase<>'done' then raise exception '目前無法執行此操作'; end if;
  end if;
  select nickname into nick from live_quiz.players where room=pin and uid=who;
  if action='join' and nick is null then
    if host then raise exception '請用另一支手機或不同瀏覽器參賽'; end if;
    if r.phase<>'lobby' then raise exception '本場已開始，停止入場'; end if;
    if (select count(*) from live_quiz.players where room=pin)>=100 then raise exception '房間已滿'; end if;
    nick := trim(payload->>'name');
    if coalesce(length(nick),0) not between 1 and 16 or nick ~ '[[:cntrl:]]' then raise exception '暱稱限 1 至 16 字'; end if;
    insert into live_quiz.players values(pin,who,nick) on conflict do nothing;
    if not found then raise exception '暱稱已使用，請換一個'; end if;
  end if;
  if not host and nick is null then raise exception '請先加入房間'; end if;
  if r.idx>=0 then q:=r.deck->r.idx; else q:=null; end if;
  shown := r.phase='done' or (r.phase='open' and t>=r.ends_at);
  if action='answer' then
    if host or r.phase<>'open' or requested_idx is distinct from r.idx
       or coalesce(payload->>'choice','') !~ '^[0-3]$'
       or (payload->>'choice')::int >= jsonb_array_length(q->'options')
    then raise exception '無效的作答'; end if;
    if t<r.starts_at or t>=r.ends_at then raise exception '尚未開始或已截止'; end if;
    pick:=(payload->>'choice')::int;
    if pick=(q->>'correct')::int then
      pts:=case when r.speed then 1000-round(500*extract(epoch from (t-r.starts_at))/(q->>'seconds')::int)::int else 1000 end;
    end if;
    insert into live_quiz.answers values(pin,who,r.idx,pick,pts) on conflict do nothing;
  end if;
  if not host then
    select choice into pick from live_quiz.answers where room=pin and uid=who and idx=r.idx;
  end if;
  if shown then
    if r.snapshot is null then
      select jsonb_agg(n order by i),sum(n) into counts,received from (
        select i,count(a.choice) n from generate_series(0,jsonb_array_length(q->'options')-1) i
        left join live_quiz.answers a on a.room=pin and a.idx=r.idx and a.choice=i group by i
      ) tally;
      with scores as (
        select p.uid,p.nickname,coalesce(sum(a.points),0) score,count(a.points) filter(where a.points>0) hits
        from live_quiz.players p left join live_quiz.answers a on p.room=a.room and p.uid=a.uid and a.idx<=r.idx
        where p.room=pin group by p.uid,p.nickname
      ), ranked as (select *,rank() over(order by score desc) pos from scores)
      select jsonb_agg(jsonb_build_object('name',nickname,'score',score,'rank',pos,'hits',hits) order by pos,nickname),
             jsonb_object_agg(uid::text,jsonb_build_object('rank',pos,'score',score))
        into board,personal from ranked;
      r.snapshot := jsonb_build_object('counts',counts,'received',received,'board',board,'personal',personal,
        'top5',jsonb_path_query_array(board,'$[0 to 4]'));
      update live_quiz.rooms set snapshot=r.snapshot where code=pin;
    end if;
    counts:=r.snapshot->'counts';
    received:=(r.snapshot->>'received')::int;
    total:=jsonb_array_length(r.snapshot->'board');
    if host then
      board:=r.snapshot->'board';
    else
      board:=r.snapshot->'top5';
      personal:=r.snapshot->'personal'->(who::text);
      myrank:=(personal->>'rank')::int;
      myscore:=(personal->>'score')::int;
    end if;
  elsif host then
    select count(*) into total from live_quiz.players where room=pin;
    select count(*) into received from live_quiz.answers where room=pin and idx=r.idx;
    if r.phase='lobby' then
      select jsonb_agg(jsonb_build_object('name',nickname,'score',0,'rank',1,'hits',0) order by nickname)
        into board from live_quiz.players where room=pin;
    end if;
  end if;
  if action='export' then
    select jsonb_agg(jsonb_build_array(p.nickname,a.idx+1,a.choice,a.points) order by p.nickname,a.idx)
    into details from live_quiz.players p join live_quiz.answers a using(room,uid) where p.room=pin;
  end if;
  return jsonb_build_object('code',pin,'title',r.title,'host',host,'name',nick,'speed',r.speed,
    'phase',case when shown and r.phase='open' then 'result' else r.phase end,
    'idx',r.idx,'size',jsonb_array_length(r.deck),'now',extract(epoch from t)*1000,
    'start',extract(epoch from r.starts_at)*1000,'end',extract(epoch from r.ends_at)*1000,
    'question',case when q is not null then jsonb_build_object('text',q->>'text','options',q->'options') end,
    'correct',case when shown then (q->>'correct')::int end,'choice',pick,'counts',counts,
    'total',total,'received',received,'board',coalesce(board,'[]'::jsonb),'rank',myrank,'score',myscore,'details',details);
end $$;
revoke execute on function public.live_quiz(text,text,jsonb) from public, anon;
grant execute on function public.live_quiz(text,text,jsonb) to authenticated;
commit;
