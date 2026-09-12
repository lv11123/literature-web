-- The unique constraints from the base schema prevent duplicate favorites and
-- enforce same-user tag/note relationships. Add only the missing access indexes.
drop index if exists public.paper_sources_paper_id_idx;
drop index if exists public.notes_user_library_item_idx;

create index if not exists library_items_paper_user_idx
  on public.library_items (paper_id, user_id);

create index if not exists library_item_tags_user_tag_item_idx
  on public.library_item_tags (user_id, tag_id, library_item_id);

revoke all on table public.papers from anon;
revoke all on table public.paper_sources from anon;
revoke all on table public.library_items from anon;
revoke all on table public.tags from anon;
revoke all on table public.library_item_tags from anon;
revoke all on table public.notes from anon;
revoke all on table public.saved_searches from anon;

revoke insert, update, delete on table public.papers from authenticated;
revoke insert, update, delete on table public.paper_sources from authenticated;
grant select on table public.papers to authenticated;
grant select on table public.paper_sources to authenticated;
grant select, insert, update, delete on table public.library_items to authenticated;
grant select, insert, update, delete on table public.tags to authenticated;
grant select, insert, update, delete on table public.library_item_tags to authenticated;
grant select, insert, update, delete on table public.notes to authenticated;
grant select, insert, update, delete on table public.saved_searches to authenticated;

drop policy if exists "Users can view papers in their library" on public.papers;
create policy "Users can view papers in their library"
  on public.papers for select
  to authenticated
  using (
    exists (
      select 1
      from public.library_items
      where library_items.paper_id = papers.id
        and library_items.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can view source records in their library"
  on public.paper_sources;
create policy "Users can view source records in their library"
  on public.paper_sources for select
  to authenticated
  using (
    exists (
      select 1
      from public.library_items
      where library_items.paper_id = paper_sources.paper_id
        and library_items.user_id = (select auth.uid())
    )
  );

drop policy if exists "Users can manage their library items"
  on public.library_items;
create policy "Users can manage their library items"
  on public.library_items for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can manage their tags" on public.tags;
create policy "Users can manage their tags"
  on public.tags for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can manage their library item tags"
  on public.library_item_tags;
create policy "Users can manage their library item tags"
  on public.library_item_tags for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can manage their notes" on public.notes;
create policy "Users can manage their notes"
  on public.notes for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can manage their saved searches"
  on public.saved_searches;
create policy "Users can manage their saved searches"
  on public.saved_searches for all
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
