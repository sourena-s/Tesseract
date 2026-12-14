-- Activity notes: what a member did with papers in the app (opened, PDF read, saved with stars, swiped out of scope,
-- removed, and which of the authors, journals or keywords they read brought the paper). The app keeps them on the
-- device; here a copy is kept for their owner, apart from the library copy, so that they follow the member to another
-- device. The tesseract function encrypts them (AES-256-GCM, with the server setting KEYS_SECRET, the member's id bound
-- in) before they are stored, and only it reads them back, for their owner. Nobody else can read this table, and
-- nothing on the server reads what is inside. Deleted with the account.

create table if not exists public.kept_notes (
  id      uuid primary key references auth.users (id) on delete cascade,
  iv      text not null,
  data    text not null check (char_length(data) <= 1200000),
  papers  integer not null default 0,
  updated timestamptz not null default now()
);

alter table public.kept_notes enable row level security;
revoke all on public.kept_notes from anon, authenticated;
