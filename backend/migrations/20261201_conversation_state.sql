create table if not exists public.conversation_states (
    conversation_id uuid primary key,
    user_id uuid not null references auth.users(id) on delete cascade,
    state jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create index if not exists conversation_states_user_updated_idx
    on public.conversation_states (user_id, updated_at desc);

create or replace function public.update_conversation_state_updated_at()
returns trigger
language plpgsql
as $$
begin
    new.updated_at = now();
    return new;
end;
$$;

drop trigger if exists conversation_states_updated_at
    on public.conversation_states;

create trigger conversation_states_updated_at
before update on public.conversation_states
for each row
execute function public.update_conversation_state_updated_at();

alter table public.conversation_states enable row level security;

grant all on public.conversation_states to service_role;
