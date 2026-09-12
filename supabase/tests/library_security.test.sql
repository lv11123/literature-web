begin;

create extension if not exists pgtap with schema extensions;

select extensions.plan(12);

insert into auth.users (id, email)
values
  ('10000000-0000-0000-0000-000000000001', 'owner@example.test'),
  ('20000000-0000-0000-0000-000000000002', 'other@example.test');

insert into public.papers (id, title, identifier)
values
  ('30000000-0000-0000-0000-000000000001', 'Owner paper', '10.1000/owner'),
  ('30000000-0000-0000-0000-000000000002', 'Other paper', '10.1000/other');

insert into public.paper_sources (id, paper_id, source)
values
  (
    '31000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000001',
    'Crossref'
  ),
  (
    '31000000-0000-0000-0000-000000000002',
    '30000000-0000-0000-0000-000000000002',
    'OpenAlex'
  );

insert into public.library_items (id, user_id, paper_id)
values
  (
    '40000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    '30000000-0000-0000-0000-000000000001'
  ),
  (
    '40000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000002',
    '30000000-0000-0000-0000-000000000002'
  );

insert into public.tags (id, user_id, name)
values
  (
    '50000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    'Owner tag'
  ),
  (
    '50000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000002',
    'Other tag'
  );

insert into public.library_item_tags (user_id, library_item_id, tag_id)
values
  (
    '10000000-0000-0000-0000-000000000001',
    '40000000-0000-0000-0000-000000000001',
    '50000000-0000-0000-0000-000000000001'
  ),
  (
    '20000000-0000-0000-0000-000000000002',
    '40000000-0000-0000-0000-000000000002',
    '50000000-0000-0000-0000-000000000002'
  );

insert into public.notes (id, user_id, library_item_id, content)
values
  (
    '60000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    '40000000-0000-0000-0000-000000000001',
    'Owner note'
  ),
  (
    '60000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000002',
    '40000000-0000-0000-0000-000000000002',
    'Other note'
  );

insert into public.saved_searches (
  id,
  user_id,
  keyword,
  scope,
  sources,
  year_filter,
  open_access_filter,
  sort
)
values
  (
    '70000000-0000-0000-0000-000000000001',
    '10000000-0000-0000-0000-000000000001',
    'owner keyword',
    'metadata',
    array['OpenAlex'],
    'last-5-years',
    'all',
    'relevance'
  ),
  (
    '70000000-0000-0000-0000-000000000002',
    '20000000-0000-0000-0000-000000000002',
    'other keyword',
    'metadata',
    array['Crossref'],
    'last-5-years',
    'all',
    'relevance'
  );

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '10000000-0000-0000-0000-000000000001',
  true
);

select extensions.throws_like(
  $$
    insert into public.library_items (user_id, paper_id)
    values (
      '10000000-0000-0000-0000-000000000001',
      '30000000-0000-0000-0000-000000000001'
    )
  $$,
  '%duplicate key value violates unique constraint "library_items_user_paper_unique"%',
  'a user cannot favorite the same paper twice'
);

select extensions.results_eq(
  $$ select title from public.papers order by title $$,
  $$ values ('Owner paper'::text) $$,
  'a user sees only papers in their own library'
);

select extensions.results_eq(
  $$ select source from public.paper_sources order by source $$,
  $$ values ('Crossref'::text) $$,
  'a user sees only source records for their own papers'
);

select extensions.results_eq(
  $$ select id from public.library_items order by id $$,
  $$ values ('40000000-0000-0000-0000-000000000001'::uuid) $$,
  'a user sees only their own library items'
);

select extensions.is_empty(
  $$
    update public.library_items
    set reading_status = 'read'
    where id = '40000000-0000-0000-0000-000000000002'
    returning id
  $$,
  'a user cannot update another user library item'
);

select extensions.results_eq(
  $$ select name from public.tags order by name $$,
  $$ values ('Owner tag'::text) $$,
  'a user sees only their own tags'
);

select extensions.results_eq(
  $$ select tag_id from public.library_item_tags order by tag_id $$,
  $$ values ('50000000-0000-0000-0000-000000000001'::uuid) $$,
  'a user sees only their own paper-tag relationships'
);

select extensions.results_eq(
  $$ select content from public.notes order by content $$,
  $$ values ('Owner note'::text) $$,
  'a user sees only their own notes'
);

select extensions.is_empty(
  $$
    update public.notes
    set content = 'Changed by owner'
    where id = '60000000-0000-0000-0000-000000000002'
    returning id
  $$,
  'a user cannot update another user note'
);

select extensions.results_eq(
  $$ select keyword from public.saved_searches order by keyword $$,
  $$ values ('owner keyword'::text) $$,
  'a user sees only their own saved searches'
);

select extensions.is_empty(
  $$
    delete from public.saved_searches
    where id = '70000000-0000-0000-0000-000000000002'
    returning id
  $$,
  'a user cannot delete another user saved search'
);

select extensions.throws_like(
  $$
    insert into public.library_item_tags (user_id, library_item_id, tag_id)
    values (
      '10000000-0000-0000-0000-000000000001',
      '40000000-0000-0000-0000-000000000001',
      '50000000-0000-0000-0000-000000000002'
    )
  $$,
  '%violates foreign key constraint "library_item_tags_tag_same_user_fk"%',
  'a user cannot attach another user tag to their library item'
);

select * from extensions.finish();

rollback;
