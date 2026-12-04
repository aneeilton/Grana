"use client";

import { useMemo, useState } from "react";
import { Pencil, PiggyBank, Trash2 } from "@/components/ui/icons";
import { createClient } from "@/lib/supabase/client";
import { TopHeader } from "@/components/TopHeader";
import { Card, EmptyState, SectionHeader } from "@/components/ui/Card";
import { MoneyInput } from "@/components/ui/MoneyInput";
import { Segmented } from "@/components/ui/Segmented";
import { SummaryCard } from "@/components/ui/SummaryCard";
import { currentCompetencia, formatMoney, monthLabel, monthYearLabel } from "@/lib/format";
import {
  GARANTIA_LABEL,
  INDEXADOR_LABEL,
  PREMISSAS,
  projetarInvestimentos,
  resumirInvestimentos,
  rotuloTaxa,
  selicDoMes,
} from "@/lib/investimentos";
import type { Conta, Garantia, Indexador, Investimento, Lancamento } from "@/lib/types";

type Aba = "carteira" | "projecao" | "distribuicao";

const MESES_PROJECAO = 6;

const COR_INDEXADOR: Record<Indexador, string> = {
  selic: "bg-brand-500",
  cdi: "bg-sky-500",
  pre: "bg-grape-500",
  ipca: "bg-sun-400",
  rv: "bg-coral-400",
};

const COR_GARANTIA: Record<Garantia, string> = {
  governo: "bg-brand-500",
  fgc: "bg-sky-500",
  nenhuma: "bg-coral-400",
};

const TIPOS = [
  { id: "tesouro", label: "Tesouro Direto" },
  { id: "lci", label: "LCI" },
  { id: "lca", label: "LCA" },
  { id: "cdb", label: "CDB" },
  { id: "cri", label: "CRI" },
  { id: "cra", label: "CRA" },
  { id: "debenture", label: "Debênture" },
  { id: "etf", label: "ETF" },
  { id: "fii", label: "FII" },
  { id: "acao", label: "Ação" },
  { id: "caixinha", label: "Caixinha / conta remunerada" },
  { id: "outro", label: "Outro" },
];

function formatData(iso: string | null): string {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function pct(v: number): string {
  return `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

function Barras({ linhas, total }: { linhas: { id: string; label: string; valor: number; cor: string }[]; total: number }) {
  return (
    <Card>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-ink-100">
        {linhas.map((l) => (
          <div key={l.id} className={l.cor} style={{ width: `${total > 0 ? (l.valor / total) * 100 : 0}%` }} />
        ))}
      </div>
      <ul className="mt-3 space-y-2">
        {linhas.map((l) => (
          <li key={l.id} className="flex items-center justify-between gap-3 text-[14px]">
            <span className="flex min-w-0 items-center gap-2 text-ink-700">
              <span aria-hidden className={`h-2.5 w-2.5 shrink-0 rounded-full ${l.cor}`} />
              <span className="truncate">{l.label}</span>
            </span>
            <span className="shrink-0 text-right">
              <span className="font-semibold text-ink-900">{formatMoney(l.valor)}</span>
              <span className="ml-2 text-[12px] text-ink-400">{pct(total > 0 ? (l.valor / total) * 100 : 0)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function InvestimentosScreen({
  initialInvestimentos,
  contas,
  retiradas,
}: {
  initialInvestimentos: Investimento[];
  contas: Conta[];
  retiradas: Lancamento[];
}) {
  const supabase = createClient();
  const [investimentos, setInvestimentos] = useState(initialInvestimentos);
  const [aba, setAba] = useState<Aba>("carteira");

  const competencia = useMemo(() => currentCompetencia(), []);
  const hoje = useMemo(() => new Date(), []);
  const nomeConta = useMemo(() => new Map(contas.map((c) => [c.id, c.nome])), [contas]);

  const linhas = useMemo(
    () => resumirInvestimentos(investimentos, hoje, competencia).sort((a, b) => b.valorAtual - a.valorAtual),
    [investimentos, hoje, competencia]
  );
  const totalAplicado = linhas.reduce((s, l) => s + Number(l.inv.valor_aplicado), 0);
  const totalAtual = linhas.reduce((s, l) => s + l.valorAtual, 0);
  const lucroMes = linhas.reduce((s, l) => s + l.lucroMesLiquido, 0);

  const retiradaPorMes = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const l of retiradas) mapa.set(l.competencia, (mapa.get(l.competencia) ?? 0) + Number(l.valor));
    return (comp: string) => mapa.get(comp) ?? 0;
  }, [retiradas]);

  const projecao = useMemo(
    () => projetarInvestimentos(investimentos, competencia, MESES_PROJECAO, retiradaPorMes),
    [investimentos, competencia, retiradaPorMes]
  );
  const lucroProjecao = projecao.reduce((s, m) => s + m.lucroLiquido, 0);
  const retiradaProjecao = projecao.reduce((s, m) => s + m.retirada, 0);
  const saldoFinal = projecao.at(-1)?.saldoLiquido ?? totalAtual;

  const porInstituicao = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const l of linhas) {
      const nome = (l.inv.conta_id && nomeConta.get(l.inv.conta_id)) || "Sem instituição";
      mapa.set(nome, (mapa.get(nome) ?? 0) + l.valorAtual);
    }
    const cores = ["bg-accent", "bg-grape-500", "bg-sky-500", "bg-sun-400", "bg-coral-400", "bg-brand-500"];
    return [...mapa.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([label, valor], i) => ({ id: label, label, valor, cor: cores[i % cores.length] }));
  }, [linhas, nomeConta]);

  const porIndexador = useMemo(() => {
    const mapa = new Map<Indexador, number>();
    for (const l of linhas) mapa.set(l.inv.indexador, (mapa.get(l.inv.indexador) ?? 0) + l.valorAtual);
    return [...mapa.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, valor]) => ({ id, label: INDEXADOR_LABEL[id], valor, cor: COR_INDEXADOR[id] }));
  }, [linhas]);

  const porGarantia = useMemo(() => {
    const mapa = new Map<Garantia, number>();
    for (const l of linhas) mapa.set(l.inv.garantia, (mapa.get(l.inv.garantia) ?? 0) + l.valorAtual);
    return [...mapa.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id, valor]) => ({ id, label: GARANTIA_LABEL[id], valor, cor: COR_GARANTIA[id] }));
  }, [linhas]);

  const porLiquidez = useMemo(() => {
    let diaria = 0;
    let travado = 0;
    for (const l of linhas) {
      if (/di[áa]ria|imediat|d\+/i.test(l.inv.liquidez ?? "")) diaria += l.valorAtual;
      else travado += l.valorAtual;
    }
    return [
      { id: "diaria", label: "Resgate a qualquer dia", valor: diaria, cor: "bg-brand-500" },
      { id: "travado", label: "Só no vencimento", valor: travado, cor: "bg-ink-400" },
    ].filter((l) => l.valor > 0);
  }, [linhas]);

  // ---- cadastro / edição ----
  const [form, setForm] = useState<{ id: string | null } | null>(null);
  const [campos, setCampos] = useState({
    nome: "",
    conta_id: "",
    tipo: "lci",
    indexador: "pre" as Indexador,
    taxa: "",
    isento: false,
    valor: "",
    data_aplicacao: "",
    vencimento: "",
    liquidez: "",
    garantia: "fgc" as Garantia,
    juros: "",
    custodia: false,
  });
  const [saving, setSaving] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  function abrir(inv?: Investimento) {
    setErro(null);
    setForm({ id: inv?.id ?? null });
    setCampos({
      nome: inv?.nome ?? "",
      conta_id: inv?.conta_id ?? "",
      tipo: inv?.tipo ?? "lci",
      indexador: inv?.indexador ?? "pre",
      taxa: inv ? String(inv.taxa) : "",
      isento: inv?.isento ?? false,
      valor: inv ? String(inv.valor_aplicado) : "",
      data_aplicacao: inv?.data_aplicacao ?? new Date().toISOString().slice(0, 10),
      vencimento: inv?.vencimento ?? "",
      liquidez: inv?.liquidez ?? "",
      garantia: inv?.garantia ?? "fgc",
      juros: inv?.juros ?? "",
      custodia: inv?.custodia ?? false,
    });
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!campos.nome.trim()) return setErro("Informe o nome");
    if (!Number(campos.valor)) return setErro("Informe o valor aplicado");
    if (!campos.data_aplicacao) return setErro("Informe a data da aplicação");
    setSaving(true);
    setErro(null);
    const dados = {
      nome: campos.nome.trim(),
      conta_id: campos.conta_id || null,
      tipo: campos.tipo,
      indexador: campos.indexador,
      taxa: Number(String(campos.taxa).replace(",", ".")) || 0,
      isento: campos.isento,
      valor_aplicado: Number(campos.valor),
      data_aplicacao: campos.data_aplicacao,
      vencimento: campos.vencimento || null,
      liquidez: campos.liquidez.trim() || null,
      garantia: campos.garantia,
      juros: campos.juros || null,
      custodia: campos.custodia,
    };
    if (form?.id) {
      const { data, error } = await supabase.from("investimentos").update(dados).eq("id", form.id).select().single();
      setSaving(false);
      if (error) return setErro(error.message);
      setInvestimentos((prev) => prev.map((i) => (i.id === form.id ? (data as Investimento) : i)));
    } else {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setSaving(false);
        return setErro("Sessão não encontrada");
      }
      const { data, error } = await supabase
        .from("investimentos")
        .insert({ ...dados, user_id: user.id })
        .select()
        .single();
      setSaving(false);
      if (error) return setErro(error.message);
      setInvestimentos((prev) => [...prev, data as Investimento]);
    }
    setForm(null);
  }

  async function remover(inv: Investimento) {
    if (!window.confirm(`Remover "${inv.nome}" da carteira?`)) return;
    const { error } = await supabase.from("investimentos").delete().eq("id", inv.id);
    if (error) return window.alert(`Não foi possível remover: ${error.message}`);
    setInvestimentos((prev) => prev.filter((i) => i.id !== inv.id));
  }

  // Leva o valor estimado de hoje pro "aplicado" de cada conta em
  // Patrimônio, pra os dois lugares contarem o mesmo dinheiro.
  async function sincronizarPatrimonio() {
    setSyncMsg(null);
    const porConta = new Map<string, number>();
    for (const l of linhas) {
      if (!l.inv.conta_id) continue;
      porConta.set(l.inv.conta_id, (porConta.get(l.inv.conta_id) ?? 0) + l.valorAtual);
    }
    for (const [contaId, valor] of porConta) {
      const { error } = await supabase
        .from("contas")
        .update({ saldo_aplicado: Math.round(valor * 100) / 100 })
        .eq("id", contaId);
      if (error) return setSyncMsg(`Erro ao atualizar: ${error.message}`);
    }
    setSyncMsg("Saldo aplicado das contas atualizado em Patrimônio.");
  }

  const formulario = form && (
    <form onSubmit={salvar} className="space-y-2 rounded-3xl bg-surface p-4 shadow-card">
      <p className="text-[13px] font-semibold text-ink-400">{form.id ? "Editar investimento" : "Novo investimento"}</p>
      <input
        autoFocus
        placeholder="Nome (ex: LCI Pré 360 dias)"
        value={campos.nome}
        onChange={(e) => setCampos({ ...campos, nome: e.target.value })}
        className="field"
      />
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="field-label">Onde está</span>
          <select value={campos.conta_id} onChange={(e) => setCampos({ ...campos, conta_id: e.target.value })} className="field">
            <option value="">—</option>
            {contas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="field-label">Tipo</span>
          <select value={campos.tipo} onChange={(e) => setCampos({ ...campos, tipo: e.target.value })} className="field">
            {TIPOS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="field-label">Rende por</span>
          <select
            value={campos.indexador}
            onChange={(e) => setCampos({ ...campos, indexador: e.target.value as Indexador })}
            className="field"
          >
            <option value="selic">Selic (+ spread)</option>
            <option value="cdi">% do CDI</option>
            <option value="pre">Prefixado (% a.a.)</option>
            <option value="ipca">IPCA + %</option>
            <option value="rv">Renda variável</option>
          </select>
        </label>
        <label className="block">
          <span className="field-label">
            {campos.indexador === "cdi"
              ? "% do CDI"
              : campos.indexador === "selic"
                ? "Spread (% a.a.)"
                : campos.indexador === "ipca"
                  ? "IPCA + (% a.a.)"
                  : campos.indexador === "rv"
                    ? "Retorno esperado (% a.a.)"
                    : "Taxa (% a.a.)"}
          </span>
          <input
            inputMode="decimal"
            placeholder="ex: 11,88"
            value={campos.taxa}
            onChange={(e) => setCampos({ ...campos, taxa: e.target.value })}
            className="field"
          />
        </label>
        <label className="block">
          <span className="field-label">Valor aplicado</span>
          <MoneyInput
            placeholder="0,00"
            value={campos.valor}
            onValueChange={(v) => setCampos({ ...campos, valor: v })}
            className="field"
          />
        </label>
        <label className="block">
          <span className="field-label">Data da aplicação</span>
          <input
            type="date"
            value={campos.data_aplicacao}
            onChange={(e) => setCampos({ ...campos, data_aplicacao: e.target.value })}
            className="field"
          />
        </label>
        <label className="block">
          <span className="field-label">Vencimento</span>
          <input
            type="date"
            value={campos.vencimento}
            onChange={(e) => setCampos({ ...campos, vencimento: e.target.value })}
            className="field"
          />
        </label>
        <label className="block">
          <span className="field-label">Garantia</span>
          <select
            value={campos.garantia}
            onChange={(e) => setCampos({ ...campos, garantia: e.target.value as Garantia })}
            className="field"
          >
            <option value="governo">Governo</option>
            <option value="fgc">FGC</option>
            <option value="nenhuma">Sem garantia</option>
          </select>
        </label>
        <label className="block">
          <span className="field-label">Liquidez</span>
          <input
            placeholder="ex: Diária (D+1)"
            value={campos.liquidez}
            onChange={(e) => setCampos({ ...campos, liquidez: e.target.value })}
            className="field"
          />
        </label>
        <label className="block">
          <span className="field-label">Pagamento de juros</span>
          <select value={campos.juros} onChange={(e) => setCampos({ ...campos, juros: e.target.value })} className="field">
            <option value="">No vencimento</option>
            <option value="mensal">Mensal</option>
            <option value="semestral">Semestral</option>
          </select>
        </label>
      </div>
      <label className="flex items-center gap-2 px-0.5 text-[15px] text-ink-700">
        <input type="checkbox" checked={campos.isento} onChange={(e) => setCampos({ ...campos, isento: e.target.checked })} />
        Isento de IR
      </label>
      <label className="flex items-center gap-2 px-0.5 text-[15px] text-ink-700">
        <input
          type="checkbox"
          checked={campos.custodia}
          onChange={(e) => setCampos({ ...campos, custodia: e.target.checked })}
        />
        Cobra custódia B3 (Tesouro Direto)
      </label>
      {erro && <p className="text-xs font-medium text-coral-500">Erro: {erro}</p>}
      <div className="flex gap-2 pt-1">
        <button type="button" onClick={() => setForm(null)} className="btn-secondary flex-1">
          Cancelar
        </button>
        <button type="submit" disabled={saving} className="btn-primary flex-1">
          Salvar
        </button>
      </div>
    </form>
  );

  return (
    <div>
      <TopHeader icon={PiggyBank} title="Investimentos" subtitle={`Estimativas com premissas de ${PREMISSAS.atualizadoEm}`} />

      <div className="space-y-4 px-4 pt-1">
        <SummaryCard
          tone="brand"
          title="Total investido hoje (estimado)"
          value={formatMoney(totalAtual)}
          subtitle={`Aplicado ${formatMoney(totalAplicado)} · rendeu ${formatMoney(totalAtual - totalAplicado)} bruto`}
        >
          <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-white/15 pt-2">
            <div className="min-w-0">
              <dt className="text-[13px] font-medium text-white/75">Lucro em {monthLabel(competencia)} (líquido)</dt>
              <dd className="truncate text-[15px] font-semibold">{formatMoney(lucroMes)}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[13px] font-medium text-white/75">Em {MESES_PROJECAO} meses (líquido)</dt>
              <dd className="truncate text-[15px] font-semibold">{formatMoney(saldoFinal)}</dd>
            </div>
          </dl>
        </SummaryCard>

        <Segmented
          label="Visão dos investimentos"
          value={aba}
          onChange={setAba}
          options={[
            { value: "carteira", label: "Carteira" },
            { value: "projecao", label: "Projeção" },
            { value: "distribuicao", label: "Onde está" },
          ]}
        />
      </div>

      <div className="space-y-4 px-4 pb-6 pt-4">
        {aba === "carteira" && (
          <>
            {linhas.length === 0 ? (
              <EmptyState icon={PiggyBank} title="Nenhum investimento cadastrado" hint="Adicione sua primeira aplicação" />
            ) : (
              <Card className="p-0">
                <ul className="divide-y divide-ink-100">
                  {linhas.map(({ inv, valorAtual, lucroMesLiquido }) => (
                    <li key={inv.id} className="px-4 py-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-medium text-ink-900">{inv.nome}</p>
                          <p className="caption">
                            {(inv.conta_id && nomeConta.get(inv.conta_id)) || "—"} · {rotuloTaxa(inv)}
                            {inv.isento ? " · isento" : ""}
                          </p>
                          <p className="caption">
                            {inv.vencimento ? `Vence ${formatData(inv.vencimento)}` : "Sem vencimento"}
                            {inv.liquidez ? ` · ${inv.liquidez}` : ""} · {GARANTIA_LABEL[inv.garantia]}
                            {inv.juros ? ` · juros ${inv.juros}` : ""}
                          </p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[15px] font-semibold text-ink-900">{formatMoney(valorAtual)}</p>
                          <p className="text-[12px] text-brand-700">+{formatMoney(lucroMesLiquido)} no mês</p>
                        </div>
                      </div>
                      <div className="mt-1 flex justify-end gap-4">
                        <button onClick={() => abrir(inv)} className="icon-btn" aria-label={`Editar ${inv.nome}`}>
                          <Pencil size={16} strokeWidth={2} aria-hidden />
                        </button>
                        <button onClick={() => remover(inv)} className="icon-btn hover:text-coral-500" aria-label={`Remover ${inv.nome}`}>
                          <Trash2 size={16} strokeWidth={2} aria-hidden />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {formulario || (
              <button onClick={() => abrir()} className="btn-add">
                + Adicionar investimento
              </button>
            )}
            {linhas.length > 0 && (
              <div className="space-y-1">
                <button onClick={sincronizarPatrimonio} className="btn-secondary w-full">
                  Atualizar &quot;aplicado&quot; das contas em Patrimônio
                </button>
                {syncMsg && <p className="caption px-1">{syncMsg}</p>}
              </div>
            )}
          </>
        )}

        {aba === "projecao" && (
          <>
            <Card className="p-0">
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 border-b border-ink-100 px-4 py-2 text-[12px] font-medium text-ink-400">
                <span>Mês</span>
                <span className="text-right">Lucro líq.</span>
                <span className="text-right">Retirada</span>
                <span className="text-right">Saldo líq.</span>
              </div>
              <ul className="divide-y divide-ink-100">
                {projecao.map((m) => (
                  <li key={m.competencia} className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 px-4 py-2.5 text-[14px]">
                    <span className="text-ink-700">
                      {monthLabel(m.competencia)}
                      <span className="block text-[11px] text-ink-400">Selic {pct(selicDoMes(m.competencia))}</span>
                    </span>
                    <span className="text-right font-medium text-brand-700">{formatMoney(m.lucroLiquido)}</span>
                    <span className="text-right text-ink-500">{m.retirada ? `−${formatMoney(m.retirada)}` : "—"}</span>
                    <span className="text-right font-semibold text-ink-900">{formatMoney(m.saldoLiquido)}</span>
                  </li>
                ))}
              </ul>
              <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 border-t border-ink-100 px-4 py-2.5 text-[14px] font-semibold">
                <span className="text-ink-900">Total</span>
                <span className="text-right text-brand-700">{formatMoney(lucroProjecao)}</span>
                <span className="text-right text-ink-500">{retiradaProjecao ? `−${formatMoney(retiradaProjecao)}` : "—"}</span>
                <span className="text-right text-ink-900">{formatMoney(saldoFinal)}</span>
              </div>
            </Card>
            <Card>
              <p className="text-[13px] font-semibold text-ink-500">Premissas ({PREMISSAS.atualizadoEm})</p>
              <ul className="mt-1 space-y-1 text-[13px] text-ink-500">
                <li>· Selic média de cada mês na tabela (Focus: 13,25% no fim de 2026, 11,75% no fim de 2027).</li>
                <li>· IPCA de {pct(PREMISSAS.ipcaAnual)} ao ano. ETFs pelo retorno esperado cadastrado (não é garantia).</li>
                <li>· Saldo líquido = como se resgatasse no fim do mês: já sem IR e custódia.</li>
                <li>· Retiradas vêm do item &quot;Retirada da carteira&quot; do Fluxo.</li>
                <li>· Juros semestrais (CRI) aparecem como rendimento acumulado.</li>
              </ul>
              <p className="caption mt-2">Período: {monthYearLabel(projecao[0]?.competencia ?? competencia)} a {monthYearLabel(projecao.at(-1)?.competencia ?? competencia)}.</p>
            </Card>
          </>
        )}

        {aba === "distribuicao" && linhas.length > 0 && (
          <>
            <section>
              <SectionHeader title="Por instituição" />
              <Barras linhas={porInstituicao} total={totalAtual} />
            </section>
            <section>
              <SectionHeader title="Por tipo de rendimento" />
              <Barras linhas={porIndexador} total={totalAtual} />
            </section>
            <section>
              <SectionHeader title="Por garantia" />
              <Barras linhas={porGarantia} total={totalAtual} />
            </section>
            <section>
              <SectionHeader title="Por liquidez" />
              <Barras linhas={porLiquidez} total={totalAtual} />
            </section>
          </>
        )}
      </div>
    </div>
  );
}
