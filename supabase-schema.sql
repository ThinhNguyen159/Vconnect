-- Create tables
create table public.profiles (
  id uuid references auth.users not null primary key,
  email text,
  role text default 'creator',
  "displayName" text,
  "phoneNumber" text,
  "companyName" text,
  "socialHandle" text,
  remuneration text,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table public.site_config (
  id text primary key,
  config jsonb not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table public.campaigns (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  tag text,
  count integer default 0,
  date text,
  "startDate" text,
  "endDate" text,
  img text,
  images text[],
  description text,
  requirements text[],
  budget text,
  status text default 'upcoming',
  "registeredCreators" integer default 0,
  "approvedCreators" integer default 0,
  "authorId" uuid references public.profiles(id),
  industry text,
  platforms text[],
  "minFollowers" integer,
  "minEngagement" numeric,
  location text[],
  "rewardType" text,
  tasks jsonb,
  "budgetPerKoc" numeric,
  "expectedKocs" integer,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

create table public.creators (
  id text primary key,
  name text not null,
  handle text,
  avatar text,
  category text,
  followers text,
  engagement text,
  platform text,
  location text,
  bio text,
  tags text[],
  "isFeatured" boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Turn on RLS
alter table public.profiles enable row level security;
alter table public.site_config enable row level security;
alter table public.campaigns enable row level security;
alter table public.creators enable row level security;

-- Setup basic policies
create policy "Public read access for profiles" on profiles for select using (true);
create policy "Users can update own profile" on profiles for update using (auth.uid() = id);

create policy "Public read access for site_config" on site_config for select using (true);
create policy "Authenticated users update site_config" on site_config for ALL using (auth.role() = 'authenticated');

create policy "Public read access for campaigns" on campaigns for select using (true);
create policy "Authenticated can create campaigns" on campaigns for insert with check (auth.role() = 'authenticated');
create policy "Author can update campaigns" on campaigns for update using (auth.uid() = "authorId");

create policy "Public read access for creators" on creators for select using (true);
create policy "Authenticated users can manage creators" on creators for ALL using (auth.role() = 'authenticated');

-- Trigger to create profile on sign up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
