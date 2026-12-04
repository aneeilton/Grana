import { shiftCompetencia } from "@/lib/format";
import type { Investimento } from "@/lib/types";

/**
 * Premissas de mercado usadas nas estimativas da aba Investimentos.
 * São hipóteses (não garantias): Selic média de cada mês seguindo o
 * Focus (13,75% hoje, 13,25% no fim de 2026, 11,75% no fim de 2027),
 * IPCA de 4,5% a.a. e retorno esperado da renda variável vindo da taxa
 * cadastrada em cada ETF. Atualize aqui quando o cenário mudar.
 */
export const PREMISSAS = {
  atualizadoEm: "dez/2026",
  ipcaAnual: 4.5,
  /** Selic média do mês (% a.a.), por competência YYYY-MM */
  selicPorMes: {
    "2026-12": 13.5,
    "2027-01": 13.25,
    "2027-02": 13.0,
    "2027-03": 12.75,
    "2027-04": 12.75,
    "2027-05": 12.5,
    "2027-06": 12.25,
    "2027-07": 12.25,
    "2027-08": 12.0,
    "2027-09": 12.0,
    "2027-10": 11.75,
    "2027-11": 11.75,
    "2027-12": 11.75,
  } as Record<string, number>,
  selicPadrao: 11.75,
  /** CDI fica, na prática, 0,10 p.p. abaixo da Selic */
  cdiSpread: -0.1,
  custodiaB3: 0.2,
  /** Tesouro Selic: custódia só sobre o que passa de R$ 10 mil */
  custodiaIsencaoSelic: 10000,
};

export const INDEXADOR_LABEL: Record<Investimento["indexador"], string> = {
  selic: "Pós (Selic)",
  cdi: "Pós (CDI)",
  pre: "Prefixado",
  ipca: "Inflação (IPCA+)",
  rv: "Renda variável",
};

export const GARANTIA_LABEL: Record<Investimento["garantia"], string> = {
  governo: "Governo",
  fgc: "FGC",
  nenhuma: "Sem garantia",
};

export function selicDoMes(competencia: string): number {
  return PREMISSAS.selicPorMes[competencia.slice(0, 7)] ?? PREMISSAS.selicPadrao;
}

/** Taxa anual efetiva (% a.a.) do investimento num mês. */
export function taxaAnualNoMes(inv: Investimento, competencia: string): number {
  const taxa = Number(inv.taxa);
  switch (inv.indexador) {
    case "selic":
      return selicDoMes(competencia) + taxa;
    case "cdi":
      return (selicDoMes(competencia) + PREMISSAS.cdiSpread) * (taxa / 100);
    case "pre":
      return taxa;
    case "ipca":
      return ((1 + PREMISSAS.ipcaAnual / 100) * (1 + taxa / 100) - 1) * 100;
    case "rv":
      return taxa;
  }
}

export function rotuloTaxa(inv: Investimento): string {
  const t = Number(inv.taxa).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  switch (inv.indexador) {
    case "selic":
      return Number(inv.taxa) ? `Selic + ${t}%` : "100% Selic";
    case "cdi":
      return `${t}% do CDI`;
    case "pre":
      return `${t}% a.a.`;
    case "ipca":
      return `IPCA + ${t}%`;
    case "rv":
      return `Variável (premissa ${t}% a.a.)`;
  }
}

function fatorMensal(taxaAnualPct: number): number {
  return Math.pow(1 + taxaAnualPct / 100, 1 / 12);
}

/** IR regressivo da renda fixa pelo tempo aplicado; ETF paga 15% na venda. */
export function aliquotaIR(inv: Investimento, dias: number): number {
  if (inv.isento) return 0;
  if (inv.indexador === "rv") return 0.15;
  if (dias <= 180) return 0.225;
  if (dias <= 360) return 0.2;
  if (dias <= 720) return 0.175;
  return 0.15;
}

function diasEntre(a: Date, b: Date): number {
  return Math.max(0, Math.round((b.getTime() - a.getTime()) / 86400000));
}

function dataLocal(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d || 1);
}

/** Último dia da competência (YYYY-MM-01). */
function fimDoMes(competencia: string): Date {
  const [y, m] = competencia.split("-").map(Number);
  return new Date(y, m, 0);
}

/**
 * Valor bruto estimado do investimento numa data, rendendo mês a mês pela
 * taxa de cada mês (pro rata nos meses incompletos). Para no vencimento.
 */
export function valorBrutoEm(inv: Investimento, ate: Date): number {
  const inicio = dataLocal(inv.data_aplicacao);
  const fim = inv.vencimento ? new Date(Math.min(ate.getTime(), dataLocal(inv.vencimento).getTime())) : ate;
  let valor = Number(inv.valor_aplicado);
  let cursor = inicio;
  while (cursor < fim) {
    const comp = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, "0")}-01`;
    const proximoMes = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
    const ateAqui = proximoMes < fim ? proximoMes : fim;
    const diasNoMes = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
    const fracao = diasEntre(cursor, ateAqui) / diasNoMes;
    valor *= Math.pow(fatorMensal(taxaAnualNoMes(inv, comp)), fracao);
    cursor = ateAqui;
  }
  return valor;
}

/** Valor líquido se resgatado na data: desconta IR sobre o ganho e custódia. */
export function valorLiquidoEm(inv: Investimento, ate: Date): number {
  const bruto = valorBrutoEm(inv, ate);
  const aplicado = Number(inv.valor_aplicado);
  const dias = diasEntre(dataLocal(inv.data_aplicacao), ate);
  const ganho = Math.max(0, bruto - aplicado);
  let custodia = 0;
  if (inv.custodia) {
    const base = inv.indexador === "selic" ? Math.max(0, bruto - PREMISSAS.custodiaIsencaoSelic) : bruto;
    custodia = base * (PREMISSAS.custodiaB3 / 100) * (dias / 365);
  }
  return bruto - ganho * aliquotaIR(inv, dias) - custodia;
}

export type LinhaInvestimento = {
  inv: Investimento;
  valorAtual: number;
  lucroMesBruto: number;
  lucroMesLiquido: number;
  taxaAnualMes: number;
};

/** Resumo de cada investimento hoje + lucro estimado no mês corrente. */
export function resumirInvestimentos(invs: Investimento[], hoje: Date, competenciaAtual: string): LinhaInvestimento[] {
  const inicioMes = dataLocal(competenciaAtual);
  const fim = fimDoMes(competenciaAtual);
  return invs.map((inv) => {
    const inicio = dataLocal(inv.data_aplicacao) > inicioMes ? dataLocal(inv.data_aplicacao) : inicioMes;
    const brutoIni = valorBrutoEm(inv, inicio);
    const brutoFim = valorBrutoEm(inv, fim);
    const liqIni = valorLiquidoEm(inv, inicio);
    const liqFim = valorLiquidoEm(inv, fim);
    return {
      inv,
      valorAtual: valorBrutoEm(inv, hoje),
      lucroMesBruto: brutoFim - brutoIni,
      lucroMesLiquido: liqFim - liqIni,
      taxaAnualMes: taxaAnualNoMes(inv, competenciaAtual),
    };
  });
}

export type MesProjecao = {
  competencia: string;
  saldoBruto: number;
  lucroLiquido: number;
  retirada: number;
  saldoLiquido: number;
};

/**
 * Projeção dos próximos meses (fim de cada mês). O lucro é a variação do
 * valor líquido (já descontado IR e custódia, como se resgatasse). Retiradas
 * mensais saem do saldo pós-fixado (Tesouro Selic) e deixam de render.
 */
export function projetarInvestimentos(
  invs: Investimento[],
  competenciaAtual: string,
  meses: number,
  retiradaPorMes: (competencia: string) => number
): MesProjecao[] {
  const resultado: MesProjecao[] = [];
  let retiradoAcumulado = 0;
  let rendimentoPerdido = 0;
  let liquidoAnterior = invs.reduce(
    (s, i) => s + valorLiquidoEm(i, new Date(Math.max(dataLocal(i.data_aplicacao).getTime(), dataLocal(competenciaAtual).getTime()))),
    0
  );
  for (let k = 0; k < meses; k++) {
    const comp = shiftCompetencia(competenciaAtual, k);
    const fim = fimDoMes(comp);
    const retirada = retiradaPorMes(comp);
    // o dinheiro retirado deixa de render pelo líquido aproximado do Selic
    const taxaLiqMes = (fatorMensal(selicDoMes(comp) + 0.11) - 1) * (1 - 0.2);
    rendimentoPerdido = rendimentoPerdido * (1 + taxaLiqMes) + retiradoAcumulado * taxaLiqMes;
    const bruto = invs.reduce((s, i) => s + valorBrutoEm(i, fim), 0);
    const liquidoSemRetirada = invs.reduce((s, i) => s + valorLiquidoEm(i, fim), 0);
    const liquidoAntes = liquidoSemRetirada - retiradoAcumulado - rendimentoPerdido;
    const lucro = liquidoAntes - liquidoAnterior;
    retiradoAcumulado += retirada;
    const liquido = liquidoAntes - retirada;
    resultado.push({
      competencia: comp,
      saldoBruto: bruto - retiradoAcumulado - rendimentoPerdido,
      lucroLiquido: lucro,
      retirada,
      saldoLiquido: liquido,
    });
    liquidoAnterior = liquido;
  }
  return resultado;
}
