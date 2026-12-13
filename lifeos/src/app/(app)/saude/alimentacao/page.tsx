"use client";

import { Droplets, Plus, Trash2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { DayPicker } from "@/components/pickers";
import { useAction } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Fab, Field, IconButton, Input, Loading, Notice, PageHeader, Progress, Segmented, Select, Sheet } from "@/components/ui";
import { REFERENCE_FOODS } from "@/content/health";
import { scaleFood, sumMacros } from "@/lib/calc/health";
import { deleteRow, insertRow, insertRows, useRows } from "@/lib/data";
import { nowTime, num, parseNumber, todayISO } from "@/lib/format";
import { MEAL_TYPE } from "@/lib/labels";
import type { Food, HealthProfile, Meal, MealType, WaterLog } from "@/lib/types";
import { HealthNav } from "../nav";

function defaultMealType(): MealType {
  const h = Number(nowTime().slice(0, 2));
  return h < 10 ? "breakfast" : h < 12 ? "morning_snack" : h < 15 ? "lunch" : h < 18 ? "afternoon_snack" : h < 21 ? "dinner" : "supper";
}

function Content() {
  const params = useSearchParams();
  const today = todayISO();
  const action = useAction();
  const [date, setDate] = useState(today);
  const [adding, setAdding] = useState(params.get("add") === "1");
  const [foodsOpen, setFoodsOpen] = useState(false);
  const { data: meals = [], isLoading } = useRows<Meal>("meals", { filters: [["date", "eq", date]], order: [["created_at"]] });
  const { data: water = [] } = useRows<WaterLog>("water_logs", { filters: [["date", "eq", date]], order: [["created_at"]] });
  const { data: hp = [] } = useRows<HealthProfile>("health_profile", {});
  const { data: foods = [] } = useRows<Food>("foods", { order: [["name"]] });
  const p = hp[0];
  const tot = sumMacros(meals);
  const ml = water.reduce((s, w) => s + w.ml, 0);
  const groups = Object.keys(MEAL_TYPE).map((k) => [k, meals.filter((m) => m.meal_type === k)] as const).filter(([, l]) => l.length);
  return (
    <div>
      <PageHeader title="Alimentação" actions={<Button size="sm" variant="ghost" onClick={() => setFoodsOpen(true)}>Alimentos</Button>} />
      <HealthNav />
      <DayPicker date={date} onChange={setDate} />
      <Card className="mt-3 space-y-2">
        <Macro label="Calorias" v={tot.kcal} t={p?.kcal_target} unit="kcal" />
        <Macro label="Proteínas" v={tot.protein} t={p?.protein_target} unit="g" />
        <Macro label="Carboidratos" v={tot.carbs} t={p?.carbs_target} unit="g" />
        <Macro label="Gorduras" v={tot.fat} t={p?.fat_target} unit="g" />
        {!p?.kcal_target && <p className="text-xs text-muted">Defina metas em Saúde → Perfil e metas.</p>}
      </Card>
      <Card className="mt-3">
        <CardTitle icon={<Droplets className="size-4" />}>Água: {ml} ml{p?.water_target_ml ? ` de ${p.water_target_ml}` : ""}</CardTitle>
        {p?.water_target_ml ? <Progress value={(ml / p.water_target_ml) * 100} /> : null}
        <div className="mt-3 flex flex-wrap gap-2">
          {[200, 250, 500].map((v) => <Button key={v} size="sm" variant="outline" onClick={() => action(() => insertRow("water_logs", { date, ml: v }))}>+{v} ml</Button>)}
          {water.length > 0 && <Button size="sm" variant="ghost" onClick={() => action(() => deleteRow("water_logs", water[water.length - 1].id), "Último registro removido.")}>Desfazer</Button>}
        </div>
      </Card>
      {isLoading ? <Loading /> : (
        <div className="mt-3 space-y-3">
          {!groups.length && <p className="py-4 text-center text-sm text-muted">Nenhuma refeição registrada neste dia.</p>}
          {groups.map(([k, list]) => (
            <Card key={k} className="p-0">
              <div className="flex justify-between px-4 pt-3 text-sm font-medium"><span>{MEAL_TYPE[k]}</span><span className="tabular text-muted">{num(sumMacros(list).kcal, 0)} kcal</span></div>
              <div className="divide-y divide-border">
                {list.map((m) => (
                  <div key={m.id} className="flex items-center gap-2 px-4 py-2">
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm">{m.name}{m.quantity_g ? ` · ${num(Number(m.quantity_g))} g` : ""}</span><span className="text-xs text-muted">P {num(Number(m.protein), 0)} · C {num(Number(m.carbs), 0)} · G {num(Number(m.fat), 0)} {m.source === "estimate" && <Badge>estimado</Badge>}{m.source === "reference" && <Badge>aprox.</Badge>}</span></span>
                    <span className="text-sm tabular">{num(Number(m.kcal), 0)}</span>
                    <IconButton label="Excluir" onClick={() => action(() => deleteRow("meals", m.id))}><Trash2 className="size-4" /></IconButton>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
      <Fab label="Refeição" icon={<Plus className="size-5" />} onClick={() => setAdding(true)} />
      {adding && <AddMeal date={date} foods={foods} onClose={() => setAdding(false)} />}
      {foodsOpen && <FoodsSheet foods={foods} onClose={() => setFoodsOpen(false)} />}
    </div>
  );
}

function Macro({ label, v, t, unit }: { label: string; v: number; t?: number | null; unit: string }) {
  return (
    <div>
      <div className="flex justify-between text-sm"><span>{label}</span><span className="tabular">{num(v, 0)}{t ? ` / ${t}` : ""} {unit}</span></div>
      {t ? <Progress className="mt-1" value={(v / t) * 100} tone={v > t * 1.1 ? "warn" : "accent"} /> : null}
    </div>
  );
}

function AddMeal({ date, foods, onClose }: { date: string; foods: Food[]; onClose: () => void }) {
  const action = useAction();
  const [mode, setMode] = useState<"food" | "manual">(foods.length ? "food" : "manual");
  const [type, setType] = useState<MealType>(defaultMealType());
  const [q, setQ] = useState("");
  const [foodKey, setFoodKey] = useState("");
  const [grams, setGrams] = useState("");
  const [m, setM] = useState({ name: "", kcal: "", protein: "", carbs: "", fat: "", source: "estimate" as "estimate" | "label" });
  const options = useMemo(() => [
    ...foods.map((f) => ({ key: f.id, food: f, ref: false })),
    ...REFERENCE_FOODS.filter((r) => !foods.some((f) => f.name === r.name)).map((r) => ({ key: `ref:${r.name}`, food: { ...r, id: "", source: "reference" as const }, ref: true })),
  ].filter((o) => !q || o.food.name.toLowerCase().includes(q.toLowerCase())), [foods, q]);
  const chosen = options.find((o) => o.key === foodKey);
  const g = parseNumber(grams) ?? chosen?.food.portion_g ?? 0;
  const scaled = chosen ? scaleFood(chosen.food, g) : null;

  async function save() {
    if (mode === "food") {
      if (!chosen || !scaled || g <= 0) return;
      const ok = await action(() => insertRow("meals", { date, meal_type: type, food_id: chosen.ref ? null : chosen.food.id, name: chosen.food.name, quantity_g: g, ...scaled, source: chosen.ref ? "reference" : chosen.food.source === "label" ? "label" : "user" }), "Refeição registrada.");
      if (ok !== false) onClose();
    } else {
      const kcal = parseNumber(m.kcal);
      if (!m.name.trim() || kcal == null) return;
      const ok = await action(() => insertRow("meals", { date, meal_type: type, name: m.name.trim(), kcal, protein: parseNumber(m.protein) ?? 0, carbs: parseNumber(m.carbs) ?? 0, fat: parseNumber(m.fat) ?? 0, source: m.source }), "Refeição registrada.");
      if (ok !== false) onClose();
    }
  }
  return (
    <Sheet open onClose={onClose} title="Registrar refeição" footer={<Button onClick={save} className="w-full">Salvar</Button>}>
      <div className="space-y-3">
        <Field label="Refeição"><Select value={type} onChange={(e) => setType(e.target.value as MealType)}>{Object.entries(MEAL_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</Select></Field>
        <Segmented value={mode} onChange={setMode} options={[{ value: "food", label: "Da lista" }, { value: "manual", label: "Informar valores" }]} />
        {mode === "food" ? (
          <>
            <Input placeholder="Buscar alimento" value={q} onChange={(e) => setQ(e.target.value)} />
            <div className="max-h-56 overflow-y-auto rounded-xl border border-border">
              {options.map((o) => (
                <button key={o.key} onClick={() => { setFoodKey(o.key); setGrams(String(o.food.portion_g)); }} className={`flex w-full justify-between px-3 py-2 text-left text-sm ${foodKey === o.key ? "bg-accent-soft" : ""}`}>
                  <span>{o.food.name} {o.ref && <Badge>aprox.</Badge>}</span><span className="text-xs text-muted">{o.food.portion_label ?? `${o.food.portion_g} g`}</span>
                </button>
              ))}
              {!options.length && <p className="p-3 text-sm text-muted">Nada encontrado. Use “Informar valores”.</p>}
            </div>
            {chosen && (
              <>
                <Field label="Quantidade (g ou ml)"><Input inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} /></Field>
                {scaled && <p className="text-sm">{num(scaled.kcal, 0)} kcal · P {num(scaled.protein, 1)} g · C {num(scaled.carbs, 1)} g · G {num(scaled.fat, 1)} g</p>}
                {chosen.ref && <p className="text-xs text-muted">Valores aproximados de referência; podem variar conforme marca e preparo.</p>}
              </>
            )}
          </>
        ) : (
          <>
            <Field label="O que comeu"><Input value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} maxLength={120} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Calorias (kcal)"><Input inputMode="decimal" value={m.kcal} onChange={(e) => setM({ ...m, kcal: e.target.value })} /></Field>
              <Field label="Proteínas (g)"><Input inputMode="decimal" value={m.protein} onChange={(e) => setM({ ...m, protein: e.target.value })} /></Field>
              <Field label="Carboidratos (g)"><Input inputMode="decimal" value={m.carbs} onChange={(e) => setM({ ...m, carbs: e.target.value })} /></Field>
              <Field label="Gorduras (g)"><Input inputMode="decimal" value={m.fat} onChange={(e) => setM({ ...m, fat: e.target.value })} /></Field>
            </div>
            <Segmented value={m.source} onChange={(s) => setM({ ...m, source: s })} options={[{ value: "estimate", label: "Estimativa minha" }, { value: "label", label: "Do rótulo" }]} />
          </>
        )}
      </div>
    </Sheet>
  );
}

function FoodsSheet({ foods, onClose }: { foods: Food[]; onClose: () => void }) {
  const crud = useCrud("foods");
  const action = useAction();
  const [edit, setEdit] = useState<Food | null | undefined>();
  const missing = REFERENCE_FOODS.filter((r) => !foods.some((f) => f.name === r.name));
  const FIELDS: FieldDef[] = [
    { name: "name", label: "Alimento", type: "text", required: true, maxLength: 80 },
    { name: "portion_g", label: "Porção (g ou ml)", type: "number", min: 1, max: 5000, required: true, half: true },
    { name: "portion_label", label: "Descrição da porção", type: "text", maxLength: 60, half: true, placeholder: "1 unidade" },
    { name: "kcal", label: "Calorias", type: "number", min: 0, max: 10000, required: true, half: true },
    { name: "protein", label: "Proteínas (g)", type: "number", min: 0, max: 1000, required: true, half: true },
    { name: "carbs", label: "Carboidratos (g)", type: "number", min: 0, max: 1000, required: true, half: true },
    { name: "fat", label: "Gorduras (g)", type: "number", min: 0, max: 1000, required: true, half: true },
    { name: "source", label: "Origem dos valores", type: "select", options: [{ value: "label", label: "Rótulo do produto" }, { value: "user", label: "Informado por mim" }, { value: "reference", label: "Tabela de referência" }], required: true },
  ];
  return (
    <Sheet open onClose={onClose} title="Meus alimentos" footer={<Button icon={<Plus className="size-4" />} onClick={() => setEdit(null)}>Novo alimento</Button>}>
      <div className="space-y-3">
        {missing.length > 0 && (
          <Notice>
            {missing.length} alimentos comuns com valores aproximados disponíveis.{" "}
            <button className="underline" onClick={() => action(() => insertRows("foods", missing.map((r) => ({ ...r, source: "reference" }))), "Alimentos importados.")}>Importar para editar</button>
          </Notice>
        )}
        {foods.map((f) => (
          <button key={f.id} onClick={() => setEdit(f)} className="flex w-full justify-between border-b border-border py-2 text-left text-sm">
            <span>{f.name} {f.source === "reference" && <Badge>aprox.</Badge>}</span><span className="text-xs text-muted">{num(Number(f.kcal), 0)} kcal / {f.portion_label ?? `${f.portion_g} g`}</span>
          </button>
        ))}
      </div>
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar alimento" : "Novo alimento"} fields={FIELDS}
        initial={edit ?? { portion_g: 100, source: "label" }}
        onSubmit={(v) => crud.save(edit, v)}
        onDelete={edit ? () => crud.remove(edit.id, "o alimento", "Refeições já registradas não mudam.") : undefined} />
    </Sheet>
  );
}

export default function FoodPage() {
  return <Suspense fallback={<Loading />}><Content /></Suspense>;
}
