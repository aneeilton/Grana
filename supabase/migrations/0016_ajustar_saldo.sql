-- Grana+ | ajuste de saldo sem perder atualização
--
-- Marcar pago/recebido ajusta o saldo da conta padrão. Antes o app
-- calculava "saldo que a tela tinha + valor" e gravava o resultado: se a
-- tela estivesse com um saldo antigo (outra aba, outro aparelho, tela em
-- cache), um ajuste feito no meio do caminho se perdia. Agora a soma é
-- feita no banco, em cima do saldo de verdade daquele instante.
--
-- security invoker: roda com as permissões de quem chama, então o RLS de
-- contas continua valendo (só ajusta conta do próprio usuário).

create or replace function public.ajustar_saldo(p_conta uuid, p_delta numeric)
returns public.contas
language sql
security invoker
set search_path = public
as $$
  update public.contas
  set saldo_corrente = saldo_corrente + p_delta
  where id = p_conta
  returning *;
$$;

grant execute on function public.ajustar_saldo(uuid, numeric) to authenticated;
