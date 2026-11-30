create table if not exists public.papers (
    id uuid primary key default gen_random_uuid(),
    paper_key text not null unique,
    pmid text,
    pmcid text,
    doi text,
    title text not null,
    abstract text,
    authors text[] not null default '{}',
    journal text,
    publication_year integer,
    publication_date text,
    publication_types text[] not null default '{}',
    keywords text[] not null default '{}',
    mesh_terms text[] not null default '{}',
    source text not null default 'Europe PMC',
    open_access boolean not null default false,
    in_pmc boolean not null default false,
    cited_by_count integer not null default 0,
    url text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.retrievals (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    query text not null,
    created_at timestamptz not null default now()
);

create index if not exists retrievals_user_created_at_idx
    on public.retrievals (user_id, created_at desc);

create table if not exists public.retrieval_papers (
    retrieval_id uuid not null references public.retrievals(id) on delete cascade,
    paper_id uuid not null references public.papers(id) on delete cascade,
    position integer not null check (position >= 0),
    primary key (retrieval_id, paper_id),
    unique (retrieval_id, position)
);

alter table public.papers enable row level security;
alter table public.retrievals enable row level security;
alter table public.retrieval_papers enable row level security;

drop policy if exists "Authenticated users can read shared papers"
    on public.papers;
create policy "Authenticated users can read shared papers"
    on public.papers for select to authenticated
    using (true);

drop policy if exists "Users can read their own retrievals"
    on public.retrievals;
create policy "Users can read their own retrievals"
    on public.retrievals for select to authenticated
    using (auth.uid() = user_id);

drop policy if exists "Users can read papers from their own retrievals"
    on public.retrieval_papers;
create policy "Users can read papers from their own retrievals"
    on public.retrieval_papers for select to authenticated
    using (
        exists (
            select 1
            from public.retrievals
            where retrievals.id = retrieval_papers.retrieval_id
              and retrievals.user_id = auth.uid()
        )
    );

grant select on public.papers to authenticated;
grant select on public.retrievals to authenticated;
grant select on public.retrieval_papers to authenticated;
grant all on public.papers to service_role;
grant all on public.retrievals to service_role;
grant all on public.retrieval_papers to service_role;

create or replace function public.record_literature_retrieval(
    p_user_id uuid,
    p_query text,
    p_papers jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
    new_retrieval_id uuid;
    paper_data jsonb;
    paper_uuid uuid;
    paper_position integer;
begin
    insert into public.retrievals (user_id, query)
    values (p_user_id, p_query)
    returning id into new_retrieval_id;

    for paper_data, paper_position in
        select paper_item.value, (paper_item.ordinality - 1)::integer
        from jsonb_array_elements(coalesce(p_papers, '[]'::jsonb))
            with ordinality as paper_item(value, ordinality)
    loop
        insert into public.papers (
            paper_key,
            pmid,
            pmcid,
            doi,
            title,
            abstract,
            authors,
            journal,
            publication_year,
            publication_date,
            publication_types,
            keywords,
            mesh_terms,
            source,
            open_access,
            in_pmc,
            cited_by_count,
            url
        )
        values (
            paper_data ->> 'paper_key',
            nullif(paper_data ->> 'pmid', ''),
            nullif(paper_data ->> 'pmcid', ''),
            nullif(paper_data ->> 'doi', ''),
            coalesce(paper_data ->> 'title', ''),
            nullif(paper_data ->> 'abstract', ''),
            array(select jsonb_array_elements_text(
                coalesce(paper_data -> 'authors', '[]'::jsonb)
            )),
            nullif(paper_data ->> 'journal', ''),
            nullif(paper_data ->> 'publication_year', '')::integer,
            nullif(paper_data ->> 'publication_date', ''),
            array(select jsonb_array_elements_text(
                coalesce(paper_data -> 'publication_types', '[]'::jsonb)
            )),
            array(select jsonb_array_elements_text(
                coalesce(paper_data -> 'keywords', '[]'::jsonb)
            )),
            array(select jsonb_array_elements_text(
                coalesce(paper_data -> 'mesh_terms', '[]'::jsonb)
            )),
            coalesce(nullif(paper_data ->> 'source', ''), 'Europe PMC'),
            coalesce((paper_data ->> 'open_access')::boolean, false),
            coalesce((paper_data ->> 'in_pmc')::boolean, false),
            coalesce(nullif(paper_data ->> 'cited_by_count', '')::integer, 0),
            nullif(paper_data ->> 'url', '')
        )
        on conflict (paper_key) do update set
            pmid = coalesce(excluded.pmid, papers.pmid),
            pmcid = coalesce(excluded.pmcid, papers.pmcid),
            doi = coalesce(excluded.doi, papers.doi),
            title = coalesce(nullif(excluded.title, ''), papers.title),
            abstract = coalesce(excluded.abstract, papers.abstract),
            authors = case when cardinality(excluded.authors) > 0
                then excluded.authors else papers.authors end,
            journal = coalesce(excluded.journal, papers.journal),
            publication_year = coalesce(
                excluded.publication_year, papers.publication_year
            ),
            publication_date = coalesce(
                excluded.publication_date, papers.publication_date
            ),
            publication_types = case
                when cardinality(excluded.publication_types) > 0
                    then excluded.publication_types
                else papers.publication_types
            end,
            keywords = case when cardinality(excluded.keywords) > 0
                then excluded.keywords else papers.keywords end,
            mesh_terms = case when cardinality(excluded.mesh_terms) > 0
                then excluded.mesh_terms else papers.mesh_terms end,
            source = coalesce(excluded.source, papers.source),
            open_access = papers.open_access or excluded.open_access,
            in_pmc = papers.in_pmc or excluded.in_pmc,
            cited_by_count = greatest(
                papers.cited_by_count, excluded.cited_by_count
            ),
            url = coalesce(excluded.url, papers.url),
            updated_at = now()
        returning id into paper_uuid;

        insert into public.retrieval_papers (
            retrieval_id, paper_id, position
        )
        values (new_retrieval_id, paper_uuid, paper_position)
        on conflict do nothing;
    end loop;

    return new_retrieval_id;
end;
$$;

revoke all on function public.record_literature_retrieval(uuid, text, jsonb)
    from public, anon, authenticated;
grant execute on function public.record_literature_retrieval(uuid, text, jsonb)
    to service_role;
