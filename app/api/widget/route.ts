import { createClient } from "@supabase/supabase-js";
import { buildMonthlyProjection } from "@/lib/projection";
import { currentCompetencia, formatMoney, monthYearLabel } from "@/lib/format";
import type { Conta, GastoDiario, Item, Lancamento } from "@/lib/types";

// Sempre na hora: o widget pede quando o iPhone manda atualizar.
export const dynamic = "force-dynamic";
// O cliente Supabase daqui não usa cookies, então o Next guardava a
// resposta do banco no cache de dados da Vercel: o widget mostrava os
// números da última publicação do app, não os de agora.
export const fetchCache = "force-no-store";
export const revalidate = 0;

/**
 * Resumo do mês atual pro widget da tela inicial (app Scriptable).
 * Sem sessão: a chave secreta do usuário (?k=) é conferida no banco pela
 * função widget_dados, que devolve só os dados dele. ?taxa= é o
 * rendimento mensal líquido estimado da aplicação, em % (padrão 0,8).
 *
 * As contas são as mesmas da Início: projeção do mês com o que ainda não
 * foi pago/recebido, a partir do saldo de hoje.
 *
 * ?formato=texto devolve o mesmo resumo em texto pronto, pro app Atalhos
 * (que só precisa "Obter conteúdo do URL" e "Mostrar resultado").
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("k") ?? "";
  const taxaParam = Number((url.searchParams.get("taxa") ?? "0.8").replace(",", "."));
  const taxa = Number.isFinite(taxaParam) && taxaParam >= 0 && taxaParam <= 5 ? taxaParam : 0.8;

  if (token.length < 32) {
    return Response.json({ erro: "Chave do widget ausente ou inválida" }, { status: 401 });
  }

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false },
    global: { fetch: (input, init) => fetch(input, { ...init, cache: "no-store" }) },
  });
  const { data, error } = await supabase.rpc("widget_dados", { p_token: token });
  if (error) return Response.json({ erro: error.message }, { status: 500 });
  if (!data) return Response.json({ erro: "Chave do widget não encontrada. Gere uma nova em Mais." }, { status: 401 });

  const { items, lancamentos, gastos, contas } = data as {
    items: Item[];
    lancamentos: Lancamento[];
    gastos: GastoDiario[];
    contas: Conta[];
  };

  const saldoContas = contas.reduce((s, c) => s + Number(c.saldo_corrente), 0);
  const aplicado = contas.reduce((s, c) => s + Number(c.saldo_aplicado), 0);
  const competencia = currentCompetencia();

  const serie = buildMonthlyProjection({
    saldoBase: saldoContas + aplicado,
    items,
    lancamentos,
    gastosDiarios: gastos,
    monthsBefore: 0,
    monthsAfter: 1,
  });
  const mes = serie.find((m) => m.competencia === competencia) ?? serie[0];
  const proximo = serie.find((m) => m.competencia > competencia);

  const rendimentoMensal = (aplicado * taxa) / 100;
  // Saldo do dia a dia: só conta corrente (o aplicado vem em linha própria).
  const saldoContaPrevisto = saldoContas + mes.receitaPendente - mes.despesaPendente;

  if (url.searchParams.get("formato") === "texto") {
    const texto = [
      `Grana+ · ${monthYearLabel(competencia)}`,
      `Entradas: ${formatMoney(mes.receitaTotal)}`,
      `Saídas: ${formatMoney(mes.despesaTotal)}`,
      `Saldo em conta previsto: ${formatMoney(saldoContaPrevisto)}`,
      `Aplicado: ${formatMoney(aplicado)}`,
      `Rende/mês (${String(taxa).replace(".", ",")}%): + ${formatMoney(rendimentoMensal)}`,
    ].join("\n");
    return new Response(texto, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  return Response.json(
    {
      mes: monthYearLabel(competencia),
      entradas: mes.receitaTotal,
      entradasPendentes: mes.receitaPendente,
      saidas: mes.despesaTotal,
      saidasPendentes: mes.despesaPendente,
      saldoAtual: saldoContas + aplicado,
      saldoContaPrevisto,
      saldoPrevisto: mes.saldoFinal,
      saldoPrevistoProximoMes: proximo?.saldoFinal ?? null,
      aplicado,
      taxaMensal: taxa,
      rendimentoMensal,
      atualizadoEm: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
