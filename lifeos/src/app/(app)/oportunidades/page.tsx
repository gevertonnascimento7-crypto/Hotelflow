"use client";

import { ArrowRightCircle, Calculator, Pencil, Plus } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { useAction, useConfirm } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Empty, Fab, Field, Input, Loading, Notice, PageHeader, Progress, Segmented, Sheet, Stat } from "@/components/ui";
import { opportunityScore, viability } from "@/lib/calc/business";
import { insertRow, updateRow, useRows } from "@/lib/data";
import { parseNumber } from "@/lib/format";
const parseNumberSafe = (s: string) => parseNumber(s) ?? 0;
import { money, pct, todayISO } from "@/lib/format";
import { OPP_CATEGORY, OPP_STATUS, opts } from "@/lib/labels";
import type { Opportunity } from "@/lib/types";

const RATING = ["Muito baixo", "Baixo", "Médio", "Alto", "Muito alto"];
const FIELDS: FieldDef[] = [
  { name: "title", label: "Oportunidade", type: "text", required: true, maxLength: 120, placeholder: "Ex.: Tradução freelancer para pousadas" },
  { name: "category", label: "Categoria", type: "select", options: opts(OPP_CATEGORY), required: true, half: true },
  { name: "status", label: "Situação", type: "select", options: opts(OPP_STATUS).filter((o) => o.value !== "converted"), required: true, half: true },
  { name: "description", label: "Descrição", type: "textarea", maxLength: 3000, rows: 3 },
  { name: "initial_investment", label: "Investimento inicial", type: "money", min: 0, half: true },
  { name: "monthly_costs", label: "Custos mensais", type: "money", min: 0, half: true },
  { name: "expected_monthly_revenue", label: "Receita mensal que você estima", type: "money", min: 0, half: true, hint: "Sua estimativa; o app não inventa valores." },
  { name: "hours_per_week", label: "Horas por semana", type: "number", min: 0, max: 100, half: true },
  { name: "difficulty", label: "Dificuldade", type: "rating", max: 5, labels: RATING, half: true },
  { name: "risk", label: "Risco", type: "rating", max: 5, labels: RATING, half: true },
  { name: "growth", label: "Potencial de crescimento", type: "rating", max: 5, labels: RATING, half: true },
  { name: "competition", label: "Concorrência", type: "rating", max: 5, labels: RATING, half: true },
  { name: "knowledge_required", label: "Conhecimentos necessários", type: "textarea", maxLength: 2000, rows: 2 },
  { name: "sources", label: "De onde vieram as informações", type: "textarea", maxLength: 2000, rows: 2, hint: "Anote fontes para conferir depois." },
];

function Content() {
  const params = useSearchParams();
  const [filter, setFilter] = useState<"open" | "closed">("open");
  const [openId, setOpenId] = useState<string | null>(params.get("id"));
  const [edit, setEdit] = useState<Opportunity | null | undefined>();
  const crud = useCrud("opportunities");
  const { data = [], isLoading } = useRows<Opportunity>("opportunities", { order: [["updated_at", false]] });
  const list = data
    .filter((o) => (filter === "open" ? ["idea", "researching", "testing", "active"].includes(o.status) : ["discarded", "converted"].includes(o.status)))
    .map((o) => ({ o, s: opportunityScore(o).score }))
    .sort((a, b) => b.s - a.s);
  const opened = data.find((o) => o.id === openId);
  return (
    <div>
      <PageHeader title="Oportunidades de renda" />
      <Notice>Registre ideias e avalie com seus próprios dados. O LifeOS não pesquisa mercado nem promete rendimentos: pontuação e cálculos usam apenas o que você informar.</Notice>
      <div className="mt-3"><Segmented value={filter} onChange={setFilter} options={[{ value: "open", label: "Em análise" }, { value: "closed", label: "Descartadas/projetos" }]} /></div>
      {isLoading ? <Loading /> : !list.length ? <Empty title="Nenhuma oportunidade" text="Anote ideias de renda extra, negócios ou freelas para comparar." /> : (
        <div className="mt-3 space-y-2">
          {list.map(({ o, s }) => (
            <Card key={o.id} className="p-0">
              <button className="flex w-full items-center gap-3 p-4 text-left" onClick={() => setOpenId(o.id)}>
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-subtle text-sm font-semibold tabular" aria-label={`Pontuação ${s}`}>{s}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{o.title}</span>
                  <span className="text-xs text-muted">{OPP_CATEGORY[o.category] ?? o.category} · {OPP_STATUS[o.status]}{o.initial_investment ? ` · invest. ${money(o.initial_investment, { compact: true })}` : ""}</span>
                </span>
              </button>
            </Card>
          ))}
        </div>
      )}
      <Fab label="Oportunidade" icon={<Plus className="size-5" />} onClick={() => setEdit(null)} />
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar oportunidade" : "Nova oportunidade"} fields={FIELDS}
        initial={edit ?? { category: "freelance", status: "idea", initial_investment: 0, monthly_costs: 0, hours_per_week: 5, difficulty: 3, risk: 3, growth: 3, competition: 3 }}
        onSubmit={(v) => crud.save(edit, { ...v, initial_investment: v.initial_investment ?? 0, monthly_costs: v.monthly_costs ?? 0, hours_per_week: v.hours_per_week ?? 0 })}
        onDelete={edit ? () => crud.remove(edit.id, "a oportunidade") : undefined} />
      {opened && edit === undefined && <Detail o={opened} onClose={() => setOpenId(null)} onEdit={() => setEdit(opened)} />}
    </div>
  );
}

const PROJECT_CAT: Record<string, string> = { app_dev: "app", game_dev: "game", content: "content", digital_business: "digital_business", job: "professional" };

function Detail({ o, onClose, onEdit }: { o: Opportunity; onClose: () => void; onEdit: () => void }) {
  const action = useAction();
  const confirm = useConfirm();
  const router = useRouter();
  const sc = opportunityScore(o);
  const v0 = o.viability ?? {};
  const [vi, setVi] = useState({
    fixed_costs: String(v0.fixed_costs ?? o.monthly_costs ?? 0),
    variable_cost_unit: String(v0.variable_cost_unit ?? 0),
    price_unit: String(v0.price_unit ?? 0),
    units_month: String(v0.units_month ?? 0),
    tax_pct: String(v0.tax_pct ?? 6),
  });
  const num = (k: keyof typeof vi) => parseNumberSafe(vi[k]);
  const res = viability({ initial_investment: Number(o.initial_investment), fixed_costs: num("fixed_costs"), variable_cost_unit: num("variable_cost_unit"), price_unit: num("price_unit"), units_month: num("units_month"), tax_pct: num("tax_pct") });
  const hourly = o.hours_per_week > 0 ? res.profit / (o.hours_per_week * 4.33) : null;

  async function convert() {
    if (!(await confirm({ title: "Transformar em projeto?", text: "Cria um projeto com nome, descrição e orçamento desta oportunidade.", confirm: "Criar projeto" }))) return;
    const p = await action(async () => {
      const project = await insertRow<{ id: string }>("projects", { name: o.title.slice(0, 120), description: o.description, category: PROJECT_CAT[o.category] ?? "other", objective: o.expected_monthly_revenue ? `Receita mensal estimada: ${money(o.expected_monthly_revenue)}` : null, start_date: todayISO(), budget: Number(o.initial_investment) || null, status: "planning", priority: 2, color: "#10b981", links: o.links ?? [] });
      await updateRow("opportunities", o.id, { status: "converted", project_id: project.id });
      return project;
    }, "Projeto criado.");
    if (p) router.push(`/projetos/${p.id}`);
  }

  return (
    <Sheet open onClose={onClose} title={o.title} wide footer={<div className="flex flex-wrap gap-2"><Button variant="outline" icon={<Pencil className="size-4" />} onClick={onEdit}>Editar</Button>{o.status !== "converted" ? <Button icon={<ArrowRightCircle className="size-4" />} onClick={convert}>Virar projeto</Button> : o.project_id ? <Button variant="outline" onClick={() => router.push(`/projetos/${o.project_id}`)}>Abrir projeto</Button> : null}</div>}>
      <div className="space-y-4">
        {o.description && <p className="whitespace-pre-wrap text-sm text-muted">{o.description}</p>}
        <div>
          <p className="mb-2 text-sm font-medium">Pontuação {sc.score}/100 <span className="text-xs font-normal text-muted">(com base nas suas notas)</span></p>
          {Object.entries(sc.parts).map(([k, v]) => (
            <div key={k} className="mb-1.5"><div className="flex justify-between text-xs"><span className="capitalize">{k === "concorrencia" ? "Baixa concorrência" : k === "risco" ? "Baixo risco" : k === "dificuldade" ? "Facilidade" : "Crescimento"}</span><span className="text-muted">peso {Math.round(sc.weights[k as keyof typeof sc.weights] * 100)}%</span></div><Progress value={v * 100} /></div>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 text-sm">
          <Stat label="Investimento" value={money(o.initial_investment)} />
          <Stat label="Horas/semana" value={String(o.hours_per_week)} />
          <Stat label="Receita estimada (sua)" value={o.expected_monthly_revenue != null ? money(o.expected_monthly_revenue) : "—"} />
          <Stat label="Custos mensais" value={money(o.monthly_costs)} />
        </div>
        {o.knowledge_required && <p className="text-sm"><span className="text-muted">Conhecimentos: </span>{o.knowledge_required}</p>}
        {o.sources && <p className="text-sm"><span className="text-muted">Fontes: </span>{o.sources}</p>}
        <Card className="bg-subtle">
          <CardTitle icon={<Calculator className="size-4" />}>Calculadora de viabilidade</CardTitle>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Preço por venda/serviço"><Input inputMode="decimal" value={vi.price_unit} onChange={(e) => setVi({ ...vi, price_unit: e.target.value })} /></Field>
            <Field label="Vendas por mês"><Input inputMode="decimal" value={vi.units_month} onChange={(e) => setVi({ ...vi, units_month: e.target.value })} /></Field>
            <Field label="Custo variável por venda"><Input inputMode="decimal" value={vi.variable_cost_unit} onChange={(e) => setVi({ ...vi, variable_cost_unit: e.target.value })} /></Field>
            <Field label="Custos fixos/mês"><Input inputMode="decimal" value={vi.fixed_costs} onChange={(e) => setVi({ ...vi, fixed_costs: e.target.value })} /></Field>
            <Field label="Impostos e taxas (%)" hint="Ex.: MEI tem guia fixa; plataformas cobram comissão."><Input inputMode="decimal" value={vi.tax_pct} onChange={(e) => setVi({ ...vi, tax_pct: e.target.value })} /></Field>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <Stat label="Receita/mês" value={money(res.revenue)} />
            <Stat label="Lucro/mês" value={money(res.profit)} tone={res.profit < 0 ? "bad" : res.profit > 0 ? "good" : undefined} />
            <Stat label="Margem" value={pct(res.margin, 1)} />
            <Stat label="Ponto de equilíbrio" value={res.breakEvenUnits != null ? `${res.breakEvenUnits} vendas/mês` : "—"} />
            <Stat label="Retorno do investimento" value={res.paybackMonths != null ? `${res.paybackMonths} meses` : "—"} />
            <Stat label="Lucro por hora" value={hourly != null ? money(hourly) : "—"} />
          </div>
          <Button className="mt-3" size="sm" variant="outline" onClick={() => action(() => updateRow("opportunities", o.id, { viability: Object.fromEntries(Object.keys(vi).map((k) => [k, num(k as keyof typeof vi)])), payback_months: res.paybackMonths }), "Cenário salvo.")}>Salvar cenário</Button>
          <p className="mt-2 text-xs text-muted">Simulação com os números que você digitou; não é previsão de resultado.</p>
        </Card>
        <Badge>{OPP_STATUS[o.status]}</Badge>
      </div>
    </Sheet>
  );
}

export default function OpportunitiesPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
