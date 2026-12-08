-- Create a table for public profiles
create table profiles (
  id uuid references auth.users not null primary key,
  username text unique,
  updated_at timestamp with time zone,

  constraint username_length check (char_length(username) >= 3)
);

-- Set up Row Level Security (RLS) for profiles
alter table profiles enable row level security;

create policy "Public profiles are viewable by everyone." on profiles
  for select using (true);

create policy "Users can insert their own profile." on profiles
  for insert with check (auth.uid() = id);

create policy "Users can update own profile." on profiles
  for update using (auth.uid() = id);

-- Create a table for messages
create table messages (
  id uuid default gen_random_uuid() primary key,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  content text not null,
  user_id uuid references profiles(id) not null,
  author_name text,
  is_system_message boolean default false
);

-- Set up RLS for messages
alter table messages enable row level security;

create policy "Messages are viewable by everyone." on messages
  for select using (true);

create policy "Authenticated users can insert messages." on messages
  for insert with check (auth.uid() = user_id);

-- Create a table for user blocks
create table user_blocks (
  blocker_id uuid references profiles(id) on delete cascade not null,
  blocked_id uuid references profiles(id) on delete cascade not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,

  primary key (blocker_id, blocked_id),
  constraint cannot_block_self check (blocker_id <> blocked_id)
);

-- Set up Row Level Security (RLS) for user_blocks
alter table user_blocks enable row level security;

create policy "Users can view their own blocks." on user_blocks
  for select using (auth.uid() = blocker_id);

create policy "Users can insert their own blocks." on user_blocks
  for insert with check (auth.uid() = blocker_id);

create policy "Users can delete their own blocks." on user_blocks
  for delete using (auth.uid() = blocker_id);

-- Function to handle new user signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, username)
  values (new.id, null)
  on conflict (id) do nothing;
  return new;
end;
$$ language plpgsql security definer set search_path = public;

-- Trigger the function every time a user is created
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- Realtime subscription
begin;
  drop publication if exists supabase_realtime;
  create publication supabase_realtime;
commit;
alter publication supabase_realtime add table messages;
