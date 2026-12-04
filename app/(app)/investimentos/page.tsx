import { createClient } from "@/lib/supabase/server";
import { InvestimentosScreen } from "@/components/screens/InvestimentosScreen";
import { PageError } from "@/components/ui/PageError";
import type { Conta, Investimento, Item, Lancamento } from "@/lib/types";

export default async function InvestimentosPage() {
  const supabase = createClient();
  const [
    { data: investimentos, error: invError },
    { data: contas, error: contasError },
    { data: retiradas, error: retError },
  ] = await Promise.all([
    supabase.from("investimentos").select("*").order("data_aplicacao", { ascending: true }),
    supabase.from("contas").select("*").order("nome", { ascending: true }),
    // receita "Retirada da carteira..." no Fluxo: entra na projeção como saída
    supabase.from("items").select("id, nome").eq("tipo", "receita").ilike("nome", "Retirada da carteira%"),
  ]);

  if (invError) return <PageError error={invError} />;
  if (contasError) return <PageError error={contasError} />;
  if (retError) return <PageError error={retError} />;

  const idsRetirada = (retiradas ?? []).map((r: Pick<Item, "id">) => r.id);
  const { data: lancRetirada, error: lancError } = idsRetirada.length
    ? await supabase.from("lancamentos").select("*").in("item_id", idsRetirada)
    : { data: [], error: null };
  if (lancError) return <PageError error={lancError} />;

  return (
    <InvestimentosScreen
      initialInvestimentos={(investimentos ?? []) as Investimento[]}
      contas={(contas ?? []) as Conta[]}
      retiradas={(lancRetirada ?? []) as Lancamento[]}
    />
  );
}
