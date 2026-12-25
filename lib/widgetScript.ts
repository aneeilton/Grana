/**
 * Script do widget pro app Scriptable (iPhone). Gerado já com o endereço
 * do Grana+ e a chave do usuário; a pessoa só cola num script novo do
 * Scriptable e adiciona o widget na tela inicial.
 *
 * Tamanhos: pequeno mostra entradas, saídas e saldo previsto; médio e
 * grande acrescentam o aplicado com o rendimento estimado.
 */
export function scriptDoWidget(origem: string, token: string, taxa = 0.8): string {
  return `// Grana+ — widget da tela inicial
// Cole este script inteiro num script novo do app Scriptable.
// TAXA = rendimento mensal líquido estimado da aplicação, em %.
const TAXA = ${taxa};
const API = "${origem}/api/widget?k=${token}&taxa=" + TAXA;
const APP = "${origem}/";

const C = {
  fundo: new Color("#1C1C1E"),
  texto: Color.white(),
  cinza: new Color("#98989F"),
  verde: new Color("#30D158"),
  vermelho: new Color("#FF453A"),
  roxo: new Color("#BF5AF2"),
};

function brl(v) {
  const n = Math.abs(v).toFixed(2).split(".");
  const inteiro = n[0].replace(/\\B(?=(\\d{3})+(?!\\d))/g, ".");
  return (v < 0 ? "-" : "") + "R$ " + inteiro + "," + n[1];
}

function linha(w, rotulo, valor, cor, tamanho) {
  const s = w.addStack();
  s.centerAlignContent();
  const r = s.addText(rotulo);
  r.font = Font.mediumSystemFont(tamanho - 2);
  r.textColor = C.cinza;
  s.addSpacer();
  const t = s.addText(valor);
  t.font = Font.semiboldSystemFont(tamanho);
  t.textColor = cor;
  t.minimumScaleFactor = 0.6;
  t.lineLimit = 1;
  w.addSpacer(4);
}

async function montar() {
  const w = new ListWidget();
  w.backgroundColor = C.fundo;
  w.url = APP;
  w.setPadding(14, 14, 14, 14);
  w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);

  let d;
  try {
    d = await new Request(API).loadJSON();
  } catch (e) {
    d = { erro: "Sem conexão" };
  }

  const titulo = w.addText("Grana+" + (d.mes ? " · " + d.mes : ""));
  titulo.font = Font.boldSystemFont(13);
  titulo.textColor = C.texto;
  titulo.lineLimit = 1;
  titulo.minimumScaleFactor = 0.7;
  w.addSpacer(8);

  if (d.erro) {
    const e = w.addText(d.erro);
    e.font = Font.systemFont(12);
    e.textColor = C.vermelho;
    return w;
  }

  const pequeno = config.widgetFamily === "small";
  const tam = pequeno ? 13 : 15;

  linha(w, "Entradas", brl(d.entradas), C.verde, tam);
  linha(w, "Saídas", brl(d.saidas), C.vermelho, tam);
  w.addSpacer(2);
  const saldo = d.saldoContaPrevisto ?? d.saldoPrevisto;
  linha(w, pequeno ? "Conta prev." : "Saldo em conta prev.", brl(saldo), saldo < 0 ? C.vermelho : C.texto, tam + 1);

  if (!pequeno) {
    w.addSpacer(4);
    linha(w, "Aplicado", brl(d.aplicado), C.texto, tam);
    linha(w, "Rende/mês (" + String(d.taxaMensal).replace(".", ",") + "%)", "+" + brl(d.rendimentoMensal), C.roxo, tam);
  }

  w.addSpacer();
  const hora = new Date(d.atualizadoEm);
  const rodape = w.addText("Atualizado " + hora.getHours().toString().padStart(2, "0") + ":" + hora.getMinutes().toString().padStart(2, "0"));
  rodape.font = Font.systemFont(10);
  rodape.textColor = C.cinza;
  return w;
}

const widget = await montar();
if (config.runsInWidget) {
  Script.setWidget(widget);
} else {
  await widget.presentMedium();
}
Script.complete();
`;
}
