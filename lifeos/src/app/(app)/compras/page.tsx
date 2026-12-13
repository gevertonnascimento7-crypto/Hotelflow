"use client";

import { ExternalLink, Pencil, Plus, ShoppingBag, Target } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { LineChart } from "@/components/charts";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { TransactionSheet, useCrud } from "@/components/forms";
import { useAction, useAuth } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Empty, Fab, Loading, Notice, PageHeader, Segmented, Sheet, Stat } from "@/components/ui";
import { financePlan } from "@/lib/assistant/engine";
import { cashVsInstallments } from "@/lib/calc/simulators";
import { cn } from "@/lib/cn";
import { insertRow, updateRow, useRows } from "@/lib/data";
import { addMonths, fmtDate, money, pct, todayISO } from "@/lib/format";
import { useLifeData } from "@/lib/life-data";
import { PRIORITY, opts, WISH_STATUS } from "@/lib/labels";
import type { PriceRecord, WishlistItem } from "@/lib/types";

const FIELDS: FieldDef[] = [
  { name: "name", label: "Item", type: "text", required: true, maxLength: 120 },
  { name: "category", label: "Categoria", type: "text", maxLength: 40, half: true, placeholder: "Eletrônicos, casa…" },
  { name: "priority", label: "Prioridade", type: "select", options: opts(PRIORITY), required: true, half: true },
  { name: "target_price", label: "Quanto quer pagar", type: "money", min: 0, half: true },
  { name: "status", label: "Situação", type: "select", options: opts(WISH_STATUS), required: true, half: true },
  { name: "url", label: "Link", type: "url", maxLength: 500 },
  { name: "notes", label: "Observações", type: "textarea", maxLength: 2000 },
];
const PRICE_FIELDS: FieldDef[] = [
  { name: "store", label: "Loja", type: "text", required: true, maxLength: 80, half: true },
  { name: "recorded_on", label: "Data", type: "date", required: true, half: true },
  { name: "price", label: "Preço à vista", type: "money", required: true, min: 0, half: true },
  { name: "shipping", label: "Frete", type: "money", min: 0, half: true },
  { name: "installments", label: "Parcelas", type: "number", integer: true, min: 1, max: 48, half: true },
  { name: "installment_value", label: "Valor da parcela", type: "money", min: 0, half: true },
  { name: "url", label: "Link da oferta", type: "url", maxLength: 500 },
  { name: "notes", label: "Observações", type: "text", maxLength: 300 },
];

function Content() {
  const params = useSearchParams();
  const [status, setStatus] = useState<"open" | "bought" | "dropped">("open");
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const [edit, setEdit] = useState<WishlistItem | null | undefined>();
  const crud = useCrud("wishlist_items");
  const { data: items = [], isLoading } = useRows<WishlistItem>("wishlist_items", { order: [["priority"], ["created_at", false]] });
  const { data: prices = [] } = useRows<PriceRecord>("price_records", { order: [["recorded_on"], ["created_at"]] });
  const best = (id: string) => {
    const ps = prices.filter((p) => p.item_id === id);
    return ps.length ? Math.min(...ps.map((p) => Number(p.price) + Number(p.shipping))) : null;
  };
  const list = items.filter((i) => (status === "open" ? ["wanted", "planned"].includes(i.status) : i.status === status));
  const opened = items.find((i) => i.id === openId);
  return (
    <div>
      <PageHeader title="Compras inteligentes" />
      <Segmented value={status} onChange={setStatus} options={[{ value: "open", label: "Lista de desejos" }, { value: "bought", label: "Compradas" }, { value: "dropped", label: "Desisti" }]} />
      {isLoading ? <Loading /> : !list.length ? <Empty title="Nada aqui" text="Adicione itens que deseja comprar, registre preços que encontrar e veja o impacto no orçamento antes de decidir." /> : (
        <div className="mt-3 space-y-2">
          {list.map((i) => {
            const b = best(i.id);
            return (
              <Card key={i.id} className="p-0">
                <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpenId(i.id)}>
                  <ShoppingBag className="size-5 text-muted" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{i.name}</span>
                    <span className="text-xs text-muted">{i.category ? `${i.category} · ` : ""}prioridade {PRIORITY[String(i.priority)].toLowerCase()}{i.status === "bought" && i.bought_price ? ` · pago ${money(i.bought_price)}` : ""}</span>
                  </span>
                  <span className="text-right text-sm tabular">{b != null ? money(b) : i.target_price ? <span className="text-muted">alvo {money(i.target_price)}</span> : "—"}{b != null && i.target_price && b <= Number(i.target_price) && <Badge tone="good" className="ml-1">no alvo</Badge>}</span>
                </button>
              </Card>
            );
          })}
        </div>
      )}
      <Fab label="Item" icon={<Plus className="size-5" />} onClick={() => setEdit(null)} />
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar item" : "Novo item"} fields={FIELDS}
        initial={edit ? { ...edit, priority: String(edit.priority) } : { priority: "2", status: "wanted" }}
        onSubmit={(v) => crud.save(edit, { ...v, priority: Number(v.priority) })}
        onDelete={edit ? () => crud.remove(edit.id, "o item", "O histórico de preços também será apagado.") : undefined} />
      {opened && edit === undefined && <Detail item={opened} prices={prices.filter((p) => p.item_id === opened.id)} onClose={() => setOpenId(null)} onEdit={() => setEdit(opened)} />}
    </div>
  );
}

function Detail({ item, prices, onClose, onEdit }: { item: WishlistItem; prices: PriceRecord[]; onClose: () => void; onEdit: () => void }) {
  const d = useLifeData();
  const { settings } = useAuth();
  const action = useAction();
  const priceCrud = useCrud("price_records");
  const [price, setPrice] = useState<PriceRecord | null | undefined>();
  const [buy, setBuy] = useState(false);
  const [expense, setExpense] = useState<{ amount: number; date: string; stage: "ask" | "form" } | null>(null);
  const sorted = [...prices].sort((a, b) => Number(a.price) + Number(a.shipping) - (Number(b.price) + Number(b.shipping)));
  const best = sorted[0];
  const bestTotal = best ? Number(best.price) + Number(best.shipping) : item.target_price ? Number(item.target_price) : null;
  const plan = d.loading ? null : financePlan(d, settings);
  const rate = settings.finance?.expected_return_yearly ?? null;
  const inst = best && best.installments > 1 && best.installment_value ? cashVsInstallments(Number(best.price), best.installments, Number(best.installment_value), rate ?? 0) : null;
  const monthsToSave = bestTotal && plan && plan.suggestedSavings > 0 ? Math.ceil(bestTotal / plan.suggestedSavings) : null;

  async function toGoal() {
    if (!bestTotal) return;
    const months = monthsToSave ?? 6;
    await action(async () => {
      const g = await insertRow<{ id: string }>("goals", { title: `Comprar: ${item.name}`.slice(0, 120), area: "financial", horizon: months <= 1 ? "30d" : months <= 3 ? "90d" : "1y", unit: "R$", start_value: 0, current_value: 0, target_value: bestTotal, start_date: todayISO(), deadline: addMonths(todayISO(), Math.max(1, months)), status: "active", color: "#3b82f6" });
      await updateRow("wishlist_items", item.id, { goal_id: g.id, status: "planned" });
    }, "Meta criada em Metas.");
  }

  return (
    <Sheet open onClose={onClose} title={item.name} wide footer={<div className="flex flex-wrap gap-2"><Button variant="outline" icon={<Pencil className="size-4" />} onClick={onEdit}>Editar</Button>{item.status !== "bought" && <Button onClick={() => setBuy(true)}>Marcar como comprado</Button>}</div>}>
      <div className="space-y-4">
        {item.url && <a href={item.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-sm text-muted underline">Abrir link <ExternalLink className="size-3" /></a>}
        <div>
          <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-medium">Preços encontrados</h3><Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setPrice(null)}>Registrar preço</Button></div>
          {!prices.length ? <p className="text-sm text-muted">Registre os preços que você pesquisar para comparar lojas e acompanhar o histórico.</p> : sorted.map((p, idx) => (
            <button key={p.id} onClick={() => setPrice(p)} className="flex w-full items-center justify-between border-t border-border py-2 text-left text-sm first:border-0">
              <span>{p.store} <span className="text-xs text-muted">· {fmtDate(p.recorded_on)}{p.installments > 1 ? ` · ${p.installments}× ${money(p.installment_value)}` : ""}</span></span>
              <span className={cn("tabular", idx === 0 && "font-medium text-good")}>{money(Number(p.price) + Number(p.shipping))}</span>
            </button>
          ))}
          {prices.length >= 2 && <div className="mt-2"><LineChart labels={prices.map((p) => fmtDate(p.recorded_on).slice(0, 5))} series={[{ name: "Preço + frete", values: prices.map((p) => Number(p.price) + Number(p.shipping)) }]} format={(v) => money(v)} zeroBased={false} /></div>}
        </div>
        {bestTotal != null && plan && (
          <Card className="bg-subtle">
            <CardTitle>Impacto no orçamento</CardTitle>
            <div className="grid grid-cols-2 gap-3">
              <Stat label="Livre neste mês" value={money(Math.max(0, plan.free))} />
              <Stat label="Preço sobre o livre" value={plan.free > 0 ? pct((bestTotal / plan.free) * 100, 0) : "—"} tone={plan.free <= 0 || bestTotal > plan.free ? "warn" : undefined} />
              <Stat label="Guardando o sugerido" value={monthsToSave ? `${monthsToSave} mês(es)` : "—"} hint={plan.suggestedSavings > 0 ? `${money(plan.suggestedSavings)}/mês` : undefined} />
              <Stat label="Reserva de emergência" value={pct(plan.emergencyProgress, 0)} tone={plan.emergencyProgress < 100 ? "warn" : "good"} />
            </div>
            {plan.emergencyProgress < 100 && <p className="mt-2 text-xs text-muted">Sua reserva ainda não está completa: considere se a compra é necessária agora.</p>}
          </Card>
        )}
        {inst && (
          <Card className="bg-subtle">
            <CardTitle>À vista × parcelado ({best.store})</CardTitle>
            <p className="text-sm">À vista {money(inst.cashPrice)} · parcelado {money(inst.totalInstallments)} ({best.installments}×). Juros embutidos ≈ {pct(inst.implicitMonthlyRate, 2)} a.m.</p>
            <p className="mt-1 text-sm font-medium">{rate == null ? (inst.implicitMonthlyRate > 0 ? "Há juros no parcelamento: à vista tende a ser melhor." : "Sem juros: parcelar preserva seu caixa.") : inst.best === "cash" ? "À vista sai melhor pelo rendimento que você configurou." : "Parcelar sai melhor, considerando o rendimento que você configurou."}</p>
            {rate == null && <p className="mt-1 text-xs text-muted">Configure um rendimento esperado em Finanças → Planejamento para comparar com custo de oportunidade.</p>}
          </Card>
        )}
        {item.status !== "bought" && !item.goal_id && bestTotal != null && <Button variant="outline" icon={<Target className="size-4" />} onClick={toGoal}>Criar meta para juntar o valor</Button>}
        {item.goal_id && <a className="block text-sm text-muted underline" href={`/metas?goal=${item.goal_id}`}>Ver meta ligada</a>}
        {item.status === "bought" && <Notice tone="good">Comprado em {item.bought_on ? fmtDate(item.bought_on) : "—"} por {money(item.bought_price)}{item.store ? ` (${item.store})` : ""}{item.warranty_until ? ` · garantia até ${fmtDate(item.warranty_until)}` : ""}.</Notice>}
      </div>
      <EntitySheet open={price !== undefined} onClose={() => setPrice(undefined)} title={price ? "Editar preço" : "Registrar preço"} fields={PRICE_FIELDS}
        initial={price ?? { recorded_on: todayISO(), installments: 1, shipping: 0 }}
        onSubmit={(v) => priceCrud.save(price, { ...v, item_id: item.id, shipping: v.shipping ?? 0, installments: v.installments ?? 1 })}
        onDelete={price ? () => priceCrud.remove(price.id, "o preço") : undefined} />
      <EntitySheet open={buy} onClose={() => setBuy(false)} title="Registrar compra" submitLabel="Confirmar compra"
        fields={[{ name: "bought_on", label: "Data", type: "date", required: true, half: true }, { name: "bought_price", label: "Valor pago", type: "money", required: true, min: 0, half: true }, { name: "store", label: "Loja", type: "text", maxLength: 80, half: true }, { name: "warranty_until", label: "Garantia até", type: "date", half: true }]}
        initial={{ bought_on: todayISO(), bought_price: bestTotal, store: best?.store ?? null }}
        onSubmit={async (v) => {
          const ok = await action(() => updateRow("wishlist_items", item.id, { ...v, status: "bought" }), "Compra registrada.");
          if (ok !== false) setExpense({ amount: Number(v.bought_price), date: String(v.bought_on), stage: "ask" });
          return ok;
        }} />
      {expense?.stage === "ask" && (
        <Sheet open onClose={() => setExpense(null)} title="Lançar nas finanças?">
          <p className="mb-3 text-sm text-muted">Deseja registrar esta compra como despesa? Você poderá escolher conta, categoria e parcelamento.</p>
          <div className="flex gap-2"><Button variant="outline" onClick={() => setExpense(null)}>Agora não</Button><Button onClick={() => setExpense({ ...expense, stage: "form" })}>Registrar despesa</Button></div>
        </Sheet>
      )}
      {expense?.stage === "form" && <TransactionSheet open kind="expense" defaults={{ description: item.name.slice(0, 120), amount: expense.amount, date: expense.date, wishlist_id: item.id }} onClose={() => setExpense(null)} />}
    </Sheet>
  );
}

export default function ShoppingPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
