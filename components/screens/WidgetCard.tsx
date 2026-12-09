"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/Card";
import { scriptDoWidget } from "@/lib/widgetScript";

function novaChave(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Widget da tela inicial do iPhone (app Scriptable): gera a chave secreta
 * do widget e copia o script pronto, já com o endereço do Grana+ e a
 * chave. Gerar de novo invalida o widget antigo.
 */
export function WidgetCard() {
  const supabase = createClient();
  const [token, setToken] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [taxa, setTaxa] = useState("0,8");
  const [copiado, setCopiado] = useState(false);
  const [linkCopiado, setLinkCopiado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from("widget_tokens")
      .select("token")
      .maybeSingle()
      .then(({ data }) => {
        setToken(data?.token ?? null);
        setCarregando(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function gerar() {
    if (token && !window.confirm("Gerar uma nova chave? O widget que já está no iPhone para de funcionar até você colar o script novo.")) return;
    setErro(null);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return setErro("Sessão não encontrada");
    const nova = novaChave();
    const { error } = await supabase.from("widget_tokens").upsert({ user_id: user.id, token: nova, created_at: new Date().toISOString() });
    if (error) return setErro(error.message);
    setToken(nova);
  }

  async function copiar() {
    if (!token) return;
    const t = Number(taxa.replace(",", "."));
    const script = scriptDoWidget(window.location.origin, token, Number.isFinite(t) ? t : 0.8);
    try {
      await navigator.clipboard.writeText(script);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      setErro("Não deu pra copiar automaticamente. Tente de novo no Safari.");
    }
  }

  // Plano B sem Scriptable: link que devolve o resumo em texto pro app
  // Atalhos (URL → Obter Conteúdo do URL → Mostrar Resultado).
  async function copiarLinkAtalhos() {
    if (!token) return;
    const t = Number(taxa.replace(",", "."));
    const link = `${window.location.origin}/api/widget?k=${token}&taxa=${Number.isFinite(t) ? t : 0.8}&formato=texto`;
    try {
      await navigator.clipboard.writeText(link);
      setLinkCopiado(true);
      setTimeout(() => setLinkCopiado(false), 2000);
    } catch {
      setErro("Não deu pra copiar automaticamente. Tente de novo no Safari.");
    }
  }

  return (
    <Card>
      <p className="text-[15px] font-semibold text-ink-900">Widget no iPhone</p>
      <p className="caption mt-0.5">
        Entradas, saídas e saldo previsto do mês, mais o aplicado e o rendimento, na tela inicial.
      </p>

      {carregando ? null : !token ? (
        <button onClick={gerar} className="btn-primary mt-3 w-full">
          Ativar widget
        </button>
      ) : (
        <div className="mt-3 space-y-2">
          <label className="block space-y-1">
            <span className="field-label">Rendimento mensal estimado da aplicação (%)</span>
            <input inputMode="decimal" value={taxa} onChange={(e) => setTaxa(e.target.value)} className="field" />
          </label>
          <button onClick={copiar} className="btn-primary w-full">
            {copiado ? "Script copiado!" : "Copiar script do widget"}
          </button>
          <ol className="caption list-decimal space-y-1 pl-5 pt-1">
            <li>Instale o app Scriptable (grátis) na App Store.</li>
            <li>No Scriptable, toque em + , cole o script e renomeie para &quot;Grana+&quot;.</li>
            <li>Na tela inicial, segure o dedo, toque em + , escolha Scriptable e o tamanho (pequeno ou médio).</li>
            <li>Segure o widget → Editar widget → Script: Grana+.</li>
          </ol>
          <div className="border-t border-ink-100 pt-3">
            <p className="text-[13px] font-semibold text-ink-700">Sem o Scriptable? Use o app Atalhos</p>
            <button onClick={copiarLinkAtalhos} className="btn-secondary mt-2 w-full">
              {linkCopiado ? "Link copiado!" : "Copiar link para o Atalhos"}
            </button>
            <ol className="caption list-decimal space-y-1 pl-5 pt-2">
              <li>No app Atalhos, toque em + e adicione a ação &quot;URL&quot;; cole o link.</li>
              <li>Adicione &quot;Obter Conteúdo do URL&quot; e depois &quot;Mostrar Resultado&quot;.</li>
              <li>Renomeie o atalho para &quot;Grana+&quot; e adicione o widget do Atalhos na tela inicial.</li>
            </ol>
          </div>
          <button onClick={gerar} className="btn-secondary min-h-10 w-full text-[13px]">
            Gerar nova chave
          </button>
        </div>
      )}
      {erro && <p className="mt-2 text-xs font-medium text-coral-500">Erro: {erro}</p>}
    </Card>
  );
}
