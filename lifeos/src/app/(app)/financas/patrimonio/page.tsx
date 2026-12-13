"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { LineChart } from "@/components/charts";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { Badge, Button, Card, CardTitle, Empty, Loading, Notice, PageHeader, Stat } from "@/components/ui";
import { cn } from "@/lib/cn";
import { rpc } from "@/lib/data";
import { fmtDate, fmtMonthShort, money, pct, todayISO } from "@/lib/format";
import { useLifeData } from "@/lib/life-data";
import { ACCOUNT_TYPE, ASSET_TYPE, opts } from "@/lib/labels";
import type { Account, Asset, Debt } from "@/lib/types";
import { FinanceNav } from "../nav";

const ACCOUNT_FIELDS: FieldDef[] = [
  { name: "name", label: "Nome", type: "text", required: true, maxLength: 60 },
  { name: "type", label: "Tipo", type: "select", options: opts(ACCOUNT_TYPE), required: true, half: true },
  { name: "initial_balance", label: "Saldo inicial", type: "money", half: true, hint: "Saldo no dia em que começou a registrar." },
  { name: "include_in_balance", label: "Somar no saldo geral", type: "toggle" },
  { name: "color", label: "Cor", type: "color" },
  { name: "archived", label: "Arquivada", type: "toggle" },
];
const ASSET_FIELDS: FieldDef[] = [
  { name: "name", label: "Nome", type: "text", required: true, maxLength: 80, placeholder: "Ex.: Tesouro Selic 2029" },
  { name: "type", label: "Tipo", type: "select", options: opts(ASSET_TYPE), required: true, half: true },
  { name: "institution", label: "Instituição", type: "text", maxLength: 60, half: true },
  { name: "invested", label: "Valor aplicado", type: "money", required: true, min: 0, half: true },
  { name: "current_value", label: "Valor atual", type: "money", required: true, min: 0, half: true },
  { name: "value_date", label: "Valor atual em", type: "date", required: true, half: true, hint: "Data em que você conferiu o valor." },
  { name: "maturity_date", label: "Vencimento", type: "date", half: true },
  { name: "liquidity", label: "Liquidez", type: "text", maxLength: 40, placeholder: "Ex.: diária, no vencimento" },
  { name: "notes", label: "Observações", type: "textarea", maxLength: 1000 },
];
const DEBT_FIELDS: FieldDef[] = [
  { name: "name", label: "Nome", type: "text", required: true, maxLength: 80 },
  { name: "creditor", label: "Credor", type: "text", maxLength: 60, half: true },
  { name: "status", label: "Situação", type: "select", options: [{ value: "active", label: "Ativa" }, { value: "negotiating", label: "Negociando" }, { value: "paid", label: "Quitada" }], required: true, half: true },
  { name: "original_amount", label: "Valor original", type: "money", min: 0, half: true },
  { name: "balance", label: "Saldo devedor", type: "money", required: true, min: 0, half: true },
  { name: "monthly_rate", label: "Juros ao mês (%)", type: "number", min: 0, max: 100, step: 0.01, required: true, half: true },
  { name: "min_payment", label: "Parcela mínima", type: "money", min: 0, half: true },
  { name: "due_day", label: "Dia do vencimento", type: "number", integer: true, min: 1, max: 31, half: true },
  { name: "notes", label: "Observações", type: "textarea", maxLength: 1000 },
];

export default function NetWorthPage() {
  const d = useLifeData();
  const accCrud = useCrud("accounts");
  const assetCrud = useCrud("assets");
  const debtCrud = useCrud("debts");
  const [acc, setAcc] = useState<Account | null | undefined>();
  const [asset, setAsset] = useState<Asset | null | undefined>();
  const [debt, setDebt] = useState<Debt | null | undefined>();
  if (d.loading) return <><PageHeader title="Patrimônio" /><Loading /></>;
  const cash = d.balances.filter((b) => d.accounts.find((a) => a.id === b.account_id)?.include_in_balance).reduce((s, b) => s + Number(b.balance), 0);
  const inv = d.assets.reduce((s, a) => s + Number(a.current_value), 0);
  const invested = d.assets.reduce((s, a) => s + Number(a.invested), 0);
  const debts = d.debts.filter((x) => x.status !== "paid").reduce((s, x) => s + Number(x.balance), 0);
  const net = cash + inv - debts;
  const hist = d.netWorth.slice(-24);
  const after = (fn: () => Promise<boolean>) => async () => {
    const ok = await fn();
    if (ok) await rpc("snapshot_net_worth").catch(() => undefined);
    return ok;
  };
  return (
    <div>
      <PageHeader title="Patrimônio" />
      <FinanceNav />
      <div className="space-y-3">
        <Card>
          <p className="text-xs text-muted">Patrimônio líquido</p>
          <p className={cn("text-3xl font-semibold tabular tracking-tight", net < 0 && "text-bad")}>{money(net)}</p>
          <div className="mt-3 grid grid-cols-3 gap-3">
            <Stat label="Em contas" value={money(cash, { compact: true })} />
            <Stat label="Investimentos" value={money(inv, { compact: true })} hint={invested > 0 ? `${inv >= invested ? "+" : ""}${pct(((inv - invested) / invested) * 100, 1)} sobre aplicado` : undefined} />
            <Stat label="Dívidas" value={money(debts, { compact: true })} tone={debts > 0 ? "bad" : undefined} />
          </div>
        </Card>
        {hist.length >= 2 && (
          <Card>
            <CardTitle>Evolução mensal</CardTitle>
            <LineChart labels={hist.map((h) => fmtMonthShort(h.month))} series={[{ name: "Patrimônio líquido", values: hist.map((h) => Number(h.net_worth)) }]} format={(v) => money(v, { compact: true })} />
            <p className="mt-1 text-xs text-muted">Um registro por mês, atualizado automaticamente quando você abre o app.</p>
          </Card>
        )}
        <Section title="Contas" onAdd={() => setAcc(null)}>
          {d.accounts.map((a) => {
            const b = d.balances.find((x) => x.account_id === a.id);
            return (
              <Row key={a.id} onClick={() => setAcc(a)} title={a.name} sub={`${ACCOUNT_TYPE[a.type]}${a.include_in_balance ? "" : " · fora do saldo"}${a.archived ? " · arquivada" : ""}`} value={money(b?.balance ?? a.initial_balance)} color={a.color} bad={Number(b?.balance) < 0} />
            );
          })}
        </Section>
        <Section title="Investimentos e bens" onAdd={() => setAsset(null)} empty="Cadastre aplicações, previdência, imóveis ou veículos. Os valores são os que você informar.">
          {d.assets.map((a) => (
            <Row key={a.id} onClick={() => setAsset(a)} title={a.name} sub={`${ASSET_TYPE[a.type] ?? a.type}${a.institution ? ` · ${a.institution}` : ""} · valor de ${fmtDate(a.value_date)}`} value={money(a.current_value)} />
          ))}
        </Section>
        <Section title="Dívidas" onAdd={() => setDebt(null)} empty="Sem dívidas cadastradas.">
          {d.debts.map((x) => (
            <Row key={x.id} onClick={() => setDebt(x)} title={x.name} sub={<>{pct(Number(x.monthly_rate), 2)} a.m.{x.creditor ? ` · ${x.creditor}` : ""} {x.status === "paid" ? <Badge tone="good">quitada</Badge> : Number(x.monthly_rate) >= 2 ? <Badge tone="bad">juros altos</Badge> : null}</>} value={money(x.balance)} />
          ))}
          {d.debts.some((x) => x.status !== "paid") && <a href="/financas/simuladores?tab=debts" className="block px-4 py-2 text-xs text-muted underline">Simular quitação (avalanche × bola de neve)</a>}
        </Section>
        <Notice>O LifeOS não se conecta a bancos nem corretoras e nunca pede senhas bancárias. Atualize os valores manualmente.</Notice>
      </div>
      <EntitySheet open={acc !== undefined} onClose={() => setAcc(undefined)} title={acc ? "Editar conta" : "Nova conta"} fields={ACCOUNT_FIELDS}
        initial={acc ?? { type: "checking", initial_balance: 0, include_in_balance: true, color: "#3b82f6", archived: false }}
        onSubmit={(v) => after(() => accCrud.save(acc, v))()}
        onDelete={acc ? after(() => accCrud.remove(acc.id, "a conta", "Lançamentos ligados a ela ficam sem conta. Prefira arquivar.")) : undefined} />
      <EntitySheet open={asset !== undefined} onClose={() => setAsset(undefined)} title={asset ? "Editar ativo" : "Novo ativo"} fields={ASSET_FIELDS}
        initial={asset ?? { type: "tesouro", value_date: todayISO(), invested: 0, current_value: 0 }}
        onSubmit={(v) => after(() => assetCrud.save(asset, v))()}
        onDelete={asset ? after(() => assetCrud.remove(asset.id, "o ativo")) : undefined} />
      <EntitySheet open={debt !== undefined} onClose={() => setDebt(undefined)} title={debt ? "Editar dívida" : "Nova dívida"} fields={DEBT_FIELDS}
        initial={debt ?? { status: "active", monthly_rate: 0, balance: 0 }}
        onSubmit={(v) => after(() => debtCrud.save(debt, v))()}
        onDelete={debt ? after(() => debtCrud.remove(debt.id, "a dívida")) : undefined} />
    </div>
  );
}

function Section({ title, onAdd, children, empty }: { title: string; onAdd: () => void; children: React.ReactNode[] | React.ReactNode; empty?: string }) {
  const has = Array.isArray(children) ? children.some(Boolean) && children.flat().filter(Boolean).length > 0 : !!children;
  return (
    <Card className="p-0">
      <div className="flex items-center justify-between px-4 pt-4"><h2 className="text-sm font-medium">{title}</h2><Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={onAdd}>Adicionar</Button></div>
      {has ? <div className="divide-y divide-border">{children}</div> : empty ? <div className="px-4 pb-4"><Empty title="Nada por aqui" text={empty} /></div> : null}
    </Card>
  );
}

function Row({ title, sub, value, onClick, color, bad }: { title: string; sub: React.ReactNode; value: string; onClick: () => void; color?: string; bad?: boolean }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3 text-left">
      {color && <span className="size-2.5 rounded-full" style={{ background: color }} />}
      <span className="min-w-0 flex-1"><span className="block truncate text-sm">{title}</span><span className="text-xs text-muted">{sub}</span></span>
      <span className={cn("text-sm tabular", bad && "text-bad")}>{value}</span>
    </button>
  );
}
