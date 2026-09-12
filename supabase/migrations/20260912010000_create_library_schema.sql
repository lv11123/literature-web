-- Supabase Auth's auth.users is the canonical user table.

create table if not exists public.papers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  authors jsonb not null default '[]'::jsonb,
  abstract text,
  year integer,
  venue text,
  identifier text,
  citation_count integer,
  open_access_status text not null default 'unknown',
  pdf_url text,
  official_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint papers_authors_array check (jsonb_typeof(authors) = 'array'),
  constraint papers_year_range check (year is null or year between 1000 and 9999),
  constraint papers_citation_count_nonnegative check (
    citation_count is null or citation_count >= 0
  ),
  constraint papers_open_access_status check (
    open_access_status in ('open', 'closed', 'unknown')
  )
);

create table if not exists public.paper_sources (
  id uuid primary key default gen_random_uuid(),
  paper_id uuid not null references public.papers(id) on delete cascade,
  source text not null,
  source_record jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint paper_sources_source_not_blank check (btrim(source) <> ''),
  constraint paper_sources_record_object check (jsonb_typeof(source_record) = 'object'),
  constraint paper_sources_paper_source_unique unique (paper_id, source)
);

create table if not exists public.library_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  paper_id uuid not null references public.papers(id) on delete cascade,
  reading_status text not null default 'unread',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint library_items_reading_status check (
    reading_status in ('unread', 'reading', 'read')
  ),
  constraint library_items_user_paper_unique unique (user_id, paper_id),
  constraint library_items_user_id_unique unique (user_id, id)
);

create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  parent_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint tags_name_not_blank check (btrim(name) <> ''),
  constraint tags_user_id_unique unique (user_id, id),
  constraint tags_parent_same_user_fk foreign key (user_id, parent_id)
    references public.tags(user_id, id) on delete cascade
);

create unique index if not exists tags_user_name_parent_unique
  on public.tags (
    user_id,
    lower(name),
    coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid)
  );

create table if not exists public.library_item_tags (
  user_id uuid not null references auth.users(id) on delete cascade,
  library_item_id uuid not null,
  tag_id uuid not null,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, library_item_id, tag_id),
  constraint library_item_tags_item_same_user_fk foreign key (user_id, library_item_id)
    references public.library_items(user_id, id) on delete cascade,
  constraint library_item_tags_tag_same_user_fk foreign key (user_id, tag_id)
    references public.tags(user_id, id) on delete cascade
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  library_item_id uuid not null,
  content text not null default '',
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint notes_item_same_user_fk foreign key (user_id, library_item_id)
    references public.library_items(user_id, id) on delete cascade,
  constraint notes_one_per_library_item unique (user_id, library_item_id)
);

create table if not exists public.saved_searches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  keyword text not null,
  scope text not null,
  sources text[] not null,
  year_filter text not null,
  open_access_filter text not null,
  sort text not null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  constraint saved_searches_keyword_not_blank check (btrim(keyword) <> ''),
  constraint saved_searches_scope check (scope in ('metadata', 'fulltext')),
  constraint saved_searches_sources_not_empty check (cardinality(sources) > 0),
  constraint saved_searches_sources_allowed check (
    sources <@ array['OpenAlex', 'Crossref', 'arXiv']::text[]
  ),
  constraint saved_searches_year_filter check (
    year_filter in ('last-5-years', 'all')
  ),
  constraint saved_searches_open_access_filter check (
    open_access_filter in ('all', 'open-only')
  ),
  constraint saved_searches_sort check (
    sort in ('relevance', 'newest', 'citations')
  )
);

create index if not exists paper_sources_paper_id_idx
  on public.paper_sources (paper_id);
create index if not exists library_items_user_updated_at_idx
  on public.library_items (user_id, updated_at desc);
create index if not exists tags_user_parent_id_idx
  on public.tags (user_id, parent_id);
create index if not exists notes_user_library_item_idx
  on public.notes (user_id, library_item_id);
create index if not exists saved_searches_user_updated_at_idx
  on public.saved_searches (user_id, updated_at desc);

alter table public.papers enable row level security;
alter table public.paper_sources enable row level security;
alter table public.library_items enable row level security;
alter table public.tags enable row level security;
alter table public.library_item_tags enable row level security;
alter table public.notes enable row level security;
alter table public.saved_searches enable row level security;

create policy "Users can view papers in their library"
  on public.papers for select
  using (
    exists (
      select 1
      from public.library_items
      where library_items.paper_id = papers.id
        and library_items.user_id = auth.uid()
    )
  );

create policy "Users can view source records in their library"
  on public.paper_sources for select
  using (
    exists (
      select 1
      from public.library_items
      where library_items.paper_id = paper_sources.paper_id
        and library_items.user_id = auth.uid()
    )
  );

create policy "Users can manage their library items"
  on public.library_items for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Users can manage their tags"
  on public.tags for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Users can manage their library item tags"
  on public.library_item_tags for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Users can manage their notes"
  on public.notes for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "Users can manage their saved searches"
  on public.saved_searches for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
