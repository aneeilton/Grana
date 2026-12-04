-- Grana+ | investimentos
--
-- Cada aplicação (título, LCI, CRI, ETF...) vira uma linha com onde está
-- (conta/instituição), como rende (indexador + taxa) e quando vence. O app
-- estima o valor atual, o lucro do mês e a projeção dos próximos meses a
-- partir de premissas de mercado (Selic, IPCA) definidas no código.
--
-- taxa: depende do indexador
--   selic -> spread sobre a Selic, % a.a. (ex: 0.11 = Selic + 0,11%)
--   cdi   -> % do CDI (ex: 95 = 95% do CDI)
--   pre   -> % a.a. (ex: 11.88)
--   ipca  -> spread real, % a.a. (ex: 9.27 = IPCA + 9,27%)
--   rv    -> retorno esperado, % a.a. (premissa; renda variável)

create table if not exists public.investimentos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  conta_id uuid references public.contas(id) on delete set null,
  nome text not null,
  tipo text not null default 'outro',
  indexador text not null check (indexador in ('selic', 'cdi', 'pre', 'ipca', 'rv')),
  taxa numeric(8,3) not null default 0,
  isento boolean not null default false,
  valor_aplicado numeric(14,2) not null,
  data_aplicacao date not null,
  vencimento date,
  liquidez text,
  garantia text not null default 'fgc' check (garantia in ('governo', 'fgc', 'nenhuma')),
  juros text check (juros is null or juros in ('mensal', 'semestral')),
  custodia boolean not null default false, -- taxa B3 0,20% a.a. (Tesouro Direto)
  created_at timestamptz not null default now()
);

alter table public.investimentos enable row level security;

create policy "select_own_investimentos" on public.investimentos for select using (auth.uid() = user_id);
create policy "insert_own_investimentos" on public.investimentos for insert with check (auth.uid() = user_id);
create policy "update_own_investimentos" on public.investimentos for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "delete_own_investimentos" on public.investimentos for delete using (auth.uid() = user_id);

create index if not exists investimentos_user_idx on public.investimentos (user_id);
