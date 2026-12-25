-- Grana+ | foto diária dos saldos
--
-- Todo dia às 23h55 (Brasília) o próprio banco registra, para cada
-- usuário com contas, o total em conta corrente, o total aplicado e o
-- saldo de cada conta. Não depende de abrir o app. Uma foto por dia: se
-- rodar de novo no mesmo dia, substitui (fica a última do dia).
--
-- Os valores são os que estão cadastrados em Patrimônio -> Contas: o
-- aplicado só muda na foto quando o saldo da aplicação é atualizado no app.

create extension if not exists pg_cron;

create table if not exists public.saldos_diarios (
  user_id uuid not null references auth.users(id) on delete cascade,
  data date not null,
  saldo_corrente numeric(14,2) not null,
  saldo_aplicado numeric(14,2) not null,
  contas jsonb not null default '[]'::jsonb, -- [{nome, corrente, aplicado}]
  created_at timestamptz not null default now(),
  primary key (user_id, data)
);

alter table public.saldos_diarios enable row level security;

create policy "select_own_saldos_diarios" on public.saldos_diarios for select using (auth.uid() = user_id);

create or replace function public.registrar_saldos_diarios()
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.saldos_diarios (user_id, data, saldo_corrente, saldo_aplicado, contas)
  select
    c.user_id,
    (now() at time zone 'America/Sao_Paulo')::date,
    sum(c.saldo_corrente),
    sum(c.saldo_aplicado),
    jsonb_agg(jsonb_build_object('nome', c.nome, 'corrente', c.saldo_corrente, 'aplicado', c.saldo_aplicado) order by c.nome)
  from public.contas c
  group by c.user_id
  on conflict (user_id, data) do update
    set saldo_corrente = excluded.saldo_corrente,
        saldo_aplicado = excluded.saldo_aplicado,
        contas = excluded.contas,
        created_at = now();
$$;

revoke all on function public.registrar_saldos_diarios() from public, anon, authenticated;

-- 23h55 em Brasília = 02h55 UTC
select cron.schedule('grana-saldos-diarios', '55 2 * * *', $$select public.registrar_saldos_diarios()$$);
