-- Grana+ | widget da tela inicial (iPhone, via app Scriptable)
--
-- O widget não tem sessão do app: ele chama /api/widget com uma chave
-- secreta própria do usuário. A chave fica aqui (uma por usuário; gerar
-- de novo invalida a anterior) e a função widget_dados devolve só os
-- dados desse usuário quando a chave confere -- sem expor nada a quem não
-- tem a chave e sem precisar da service role no servidor.

create table if not exists public.widget_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token text not null unique,
  created_at timestamptz not null default now()
);

alter table public.widget_tokens enable row level security;

create policy "select_own_widget_tokens" on public.widget_tokens for select using (auth.uid() = user_id);
create policy "insert_own_widget_tokens" on public.widget_tokens for insert with check (auth.uid() = user_id);
create policy "update_own_widget_tokens" on public.widget_tokens for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete_own_widget_tokens" on public.widget_tokens for delete using (auth.uid() = user_id);

create or replace function public.widget_dados(p_token text)
returns json
language sql
stable
security definer
set search_path = public
as $$
  with u as (
    select user_id from public.widget_tokens
    where token = p_token and length(p_token) >= 32
  )
  select case when not exists (select 1 from u) then null else json_build_object(
    'items', coalesce((select json_agg(i) from public.items i where i.user_id = (select user_id from u)), '[]'::json),
    'lancamentos', coalesce((select json_agg(l) from public.lancamentos l where l.user_id = (select user_id from u)), '[]'::json),
    'gastos', coalesce((select json_agg(g) from public.gastos_diarios g where g.user_id = (select user_id from u)), '[]'::json),
    'contas', coalesce((select json_agg(c) from public.contas c where c.user_id = (select user_id from u)), '[]'::json)
  ) end;
$$;

revoke all on function public.widget_dados(text) from public;
grant execute on function public.widget_dados(text) to anon, authenticated;
