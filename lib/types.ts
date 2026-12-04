export type Conta = {
  id: string;
  user_id: string;
  nome: string;
  saldo_corrente: number;
  saldo_aplicado: number;
  limite: number | null; // limite da conta (cheque especial), opcional
  created_at: string;
};

export type DividaTipo = "curto" | "longo";

export type Divida = {
  id: string;
  user_id: string;
  nome: string;
  valor: number;
  tipo: DividaTipo;
  created_at: string;
};

export type Bem = {
  id: string;
  user_id: string;
  nome: string;
  valor: number;
  created_at: string;
};

export type ItemTipo = "receita" | "despesa";

export type Item = {
  id: string;
  user_id: string;
  tipo: ItemTipo;
  nome: string;
  dia_vencimento: number | null;
  expectativa: boolean;
  fixo: boolean;
  competencia_unica: string | null;
  cartao: boolean;
  limite: number | null;
  parcelas_total: number | null;
  cartao_id: string | null; // compra feita nesse cartão (soma na fatura dele)
  meses_recorrencia: number[] | null; // anual/sazonal: meses do ano (1-12) em que o item ocorre
  consorcio_id: string | null; // parcela (ou lance) de um consórcio
  emprestimo_id?: string | null; // parcela de um empréstimo
  created_at: string;
};

export type Lancamento = {
  id: string;
  item_id: string;
  user_id: string;
  competencia: string; // YYYY-MM-01
  valor: number;
  pago: boolean;
  created_at: string;
};

export type Config = {
  user_id: string;
  variaveis: number;
  conta_padrao_id: string | null;
};

export type GastoDiario = {
  id: string;
  user_id: string;
  data: string; // YYYY-MM-DD
  categoria: string;
  descricao: string | null;
  valor: number;
  created_at: string;
};

export type LanceStatus = "intencao" | "aceito";

export type Consorcio = {
  id: string;
  user_id: string;
  nome: string;
  carta: number;
  taxa_adm: number | null;
  contemplado: boolean;
  lance_valor: number | null;
  lance_competencia: string | null; // YYYY-MM-01
  lance_parcela: number | null; // parcela depois do lance
  lance_status: LanceStatus | null;
  created_at: string;
};

export type Emprestimo = {
  id: string;
  user_id: string;
  nome: string;
  valor: number; // valor recebido
  taxa_juros: number | null; // % ao mês, opcional
  consorcio_id: string | null; // cota em que o dinheiro foi usado (lance)
  created_at: string;
};

export type Indexador = "selic" | "cdi" | "pre" | "ipca" | "rv";
export type Garantia = "governo" | "fgc" | "nenhuma";

export type Investimento = {
  id: string;
  user_id: string;
  conta_id: string | null; // instituição onde está aplicado
  nome: string;
  tipo: string; // tesouro, lci, lca, cdb, cri, cra, etf, fii, outro
  indexador: Indexador;
  taxa: number; // ver supabase/migrations/0015_investimentos.sql
  isento: boolean;
  valor_aplicado: number;
  data_aplicacao: string; // YYYY-MM-DD
  vencimento: string | null;
  liquidez: string | null;
  garantia: Garantia;
  juros: "mensal" | "semestral" | null;
  custodia: boolean;
  created_at: string;
};
