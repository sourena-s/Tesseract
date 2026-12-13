-- After the security review of 13 December 2026.

-- ------------------------------------------------------------------ who follows whom stays between the two
-- follow_accepted(a, b) answered for any two members, to anyone signed in (also someone who is not a member): whether
-- a follows b. It now answers only about the caller's own requests, which is all the follows_add policy asks.
create or replace function public.follow_accepted(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(a = auth.uid(), false)
     and exists (select 1 from public.follow_requests q where q.requester = a and q.target = b and q.accepted);
$$;
revoke all on function public.follow_accepted(uuid, uuid) from public, anon;
grant execute on function public.follow_accepted(uuid, uuid) to authenticated;

-- ------------------------------------------------------------------ limits that hold when requests arrive together
-- The server function counted an address's hits and then added one, in two steps: requests sent at the same moment
-- all read the count before any had added to it, and all went through. take_hit counts and adds in one step, one
-- caller at a time for each key: true when the hit was taken, false when the key already has `most` in the hour.
create or replace function public.take_hit(who text, most integer, at timestamptz default now()) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare n integer;
begin
  if who is null or most is null or at is null then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('lookup_hits:' || who, 0));
  select count(*) into n from public.lookup_hits h where h.ip = take_hit.who and h.at > take_hit.at - interval '1 hour';
  if n >= most then return false; end if;
  insert into public.lookup_hits (ip, at) values (take_hit.who, take_hit.at);
  -- now and then, forget hits older than a day
  if random() < 0.02 then delete from public.lookup_hits h where h.at < take_hit.at - interval '1 day'; end if;
  return true;
end $$;
revoke all on function public.take_hit(text, integer, timestamptz) from public, anon, authenticated;
grant execute on function public.take_hit(text, integer, timestamptz) to service_role;

-- ------------------------------------------------------------------ accounts whose address was proved by a code
-- Anyone can sign up with a password for an address that is not theirs and wait for its owner to join. The first time
-- an account signs in with an emailed code, the server function replaces whatever password it had and ends its other
-- sessions (action first_proof), and notes the account here so that this happens once. Only the function reads this.
create table if not exists public.proved_accounts (
  user_id uuid primary key references auth.users (id) on delete cascade,
  at      timestamptz not null default now()
);
alter table public.proved_accounts enable row level security;
revoke all on public.proved_accounts from anon, authenticated;
-- the members so far proved their address when they joined: their passwords are their own
insert into public.proved_accounts (user_id) select id from public.members on conflict do nothing;

-- ------------------------------------------------------------------ functions left open to people not signed in
-- (they answered nothing without a member's sign-in; closed like every other function)
revoke all on function public.my_paper_name(), public.set_name(text), public.name_change_ok(text, text) from public, anon;
grant execute on function public.my_paper_name(), public.set_name(text) to authenticated;

-- ------------------------------------------------------------------ reports: at most 20 a day from one member
create or replace function public.report(target uuid, message_id bigint default null, reason text default null) returns boolean
language plpgsql volatile security definer set search_path = public as $$
declare copy text;
begin
  if not public.is_member() then return false; end if;
  if (select count(*) from public.reports r where r.reporter = auth.uid() and r.created > now() - interval '1 day') >= 20 then
    raise exception 'Too many reports today' using errcode = 'P0001';
  end if;
  if message_id is not null then
    select x.body into copy from public.messages x where x.id = report.message_id and x.sender = report.target and x.recipient = auth.uid();
  end if;
  insert into public.reports (reporter, target, message_id, body, reason)
  values (auth.uid(), report.target, case when copy is null then null else report.message_id end, copy, left(reason, 500));
  return true;
end $$;

-- ------------------------------------------------------------------ a declined follow request: asked again after a week
-- (it could be sent again at once, as often as the other declined it)
create or replace function public.request_follow(member_id uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not public.is_member() then raise exception 'Not a verified member' using errcode = 'P0001'; end if;
  if member_id is null or member_id = me then raise exception 'Not someone else' using errcode = 'P0001'; end if;
  if public.blocked_with(member_id) or not public.takes_followers(member_id) then raise exception 'They do not take new followers' using errcode = 'P0001'; end if;
  if exists (select 1 from public.follows where follower = me and followee = member_id) then return jsonb_build_object('state', 'following'); end if;
  if exists (select 1 from public.follow_requests q where q.requester = me and q.target = member_id
             and q.accepted = false and q.answered > now() - interval '7 days') then
    raise exception 'You can ask again a week after your last request' using errcode = 'P0001';
  end if;
  if (select count(*) from public.follow_requests where requester = me and created > now() - interval '1 day') >= 200 then
    raise exception 'Too many follows today' using errcode = 'P0001';
  end if;
  insert into public.follow_requests (requester, target) values (me, member_id)
    on conflict (requester, target) do update set created = now(), answered = null, accepted = null;
  return jsonb_build_object('state', 'pending');
end $$;
