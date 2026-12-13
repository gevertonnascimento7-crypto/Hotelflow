"use client";

import { Droplets, Dumbbell, Utensils } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useAction } from "@/components/providers";
import { Button, Card, CardTitle, Loading, Notice, PageHeader, Progress, Stat } from "@/components/ui";
import { HEALTH_DISCLAIMER } from "@/content/health";
import { ageFrom, bmi, bmiLabel, bmr, sumMacros, suggestTargets, tdee } from "@/lib/calc/health";
import { insertRow, upsertSingle } from "@/lib/data";
import { num } from "@/lib/format";
import { useLifeData } from "@/lib/life-data";
import { ACTIVITY, opts, PHYS_GOAL } from "@/lib/labels";
import type { HealthProfile } from "@/lib/types";
import { HealthNav } from "./nav";

const FIELDS: FieldDef[] = [
  { name: "birth_date", label: "Nascimento", type: "date", half: true },
  { name: "sex", label: "Sexo (para a fórmula)", type: "select", options: [{ value: "female", label: "Feminino" }, { value: "male", label: "Masculino" }], allowEmpty: "—", half: true },
  { name: "height_cm", label: "Altura (cm)", type: "number", min: 100, max: 250, half: true },
  { name: "training_days_week", label: "Treinos por semana", type: "number", integer: true, min: 0, max: 7, half: true },
  { name: "goal", label: "Objetivo", type: "select", options: opts(PHYS_GOAL), allowEmpty: "—" },
  { name: "activity_level", label: "Nível de atividade", type: "select", options: opts(ACTIVITY), allowEmpty: "—" },
  { name: "physical_job", label: "Trabalho fisicamente ativo", type: "toggle", description: "Ex.: fica em pé e caminhando a maior parte do turno." },
  { name: "kcal_target", label: "Meta de calorias (kcal)", type: "number", integer: true, min: 800, max: 6000, half: true },
  { name: "water_target_ml", label: "Meta de água (ml)", type: "number", integer: true, min: 500, max: 8000, half: true },
  { name: "protein_target", label: "Proteína (g)", type: "number", integer: true, min: 0, max: 500, half: true },
  { name: "carbs_target", label: "Carboidratos (g)", type: "number", integer: true, min: 0, max: 1000, half: true },
  { name: "fat_target", label: "Gorduras (g)", type: "number", integer: true, min: 0, max: 400, half: true },
];

export default function HealthPage() {
  const d = useLifeData();
  const action = useAction();
  const [edit, setEdit] = useState(false);
  if (d.loading) return <><PageHeader title="Saúde" /><Loading /></>;
  const hp: Partial<HealthProfile> = d.health ?? {};
  const weight = [...d.body].reverse().find((b) => b.weight_kg != null)?.weight_kg ?? null;
  const age = hp.birth_date ? ageFrom(hp.birth_date, d.today) : null;
  const canCalc = weight && hp.height_cm && age != null && hp.sex;
  const b = canCalc ? bmr(Number(weight), Number(hp.height_cm), age!, hp.sex!) : null;
  const t = b && hp.activity_level ? tdee(b, hp.activity_level, hp.physical_job) : null;
  const sug = t && weight && hp.goal ? suggestTargets(t, Number(weight), hp.goal) : null;
  const todayMeals = d.meals.filter((m) => m.date === d.today);
  const tot = sumMacros(todayMeals);
  const water = d.water.filter((w) => w.date === d.today).reduce((s, w) => s + w.ml, 0);
  const weekWorkouts = d.sessions.filter((s) => s.date > new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10)).length;

  return (
    <div>
      <PageHeader title="Saúde" />
      <HealthNav />
      <div className="space-y-3">
        <Card>
          <CardTitle>Hoje</CardTitle>
          <div className="space-y-3">
            <Meter icon={<Utensils className="size-4" />} label="Calorias" value={tot.kcal} target={hp.kcal_target} unit="kcal" href="/saude/alimentacao" />
            <Meter icon={<Droplets className="size-4" />} label="Água" value={water} target={hp.water_target_ml} unit="ml" />
            <div className="flex items-center justify-between text-sm"><span className="flex items-center gap-2"><Dumbbell className="size-4 text-muted" />Treinos em 7 dias</span><span className="tabular">{weekWorkouts}{hp.training_days_week ? ` / ${hp.training_days_week}` : ""}</span></div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => action(() => insertRow("water_logs", { date: d.today, ml: 250 }), "+250 ml de água")}>+250 ml água</Button>
            <Link href="/saude/treinos?start=1"><Button size="sm" variant="outline">Iniciar treino</Button></Link>
            <Link href="/saude/alimentacao?add=1"><Button size="sm" variant="outline">Registrar refeição</Button></Link>
          </div>
        </Card>
        <Card>
          <CardTitle action={<Button size="sm" variant="ghost" onClick={() => setEdit(true)}>Editar</Button>}>Perfil físico</CardTitle>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Peso atual" value={weight ? `${num(Number(weight))} kg` : "—"} hint={!weight ? "registre em Corpo" : undefined} />
            <Stat label="IMC" value={weight && hp.height_cm ? num(bmi(Number(weight), Number(hp.height_cm)), 1) : "—"} hint={weight && hp.height_cm ? bmiLabel(bmi(Number(weight), Number(hp.height_cm))) : undefined} />
            <Stat label="Metabolismo basal" value={b ? `${b} kcal` : "—"} />
            <Stat label="Gasto diário estimado" value={t ? `${t} kcal` : "—"} />
          </div>
          {!canCalc && <p className="mt-2 text-xs text-muted">Informe nascimento, sexo, altura e um peso (em Corpo) para calcular as estimativas.</p>}
          {sug && (
            <div className="mt-3 rounded-xl bg-subtle p-3 text-sm">
              <p className="font-medium">Sugestão para “{PHYS_GOAL[hp.goal!]}”</p>
              <p className="text-muted">{sug.kcal} kcal · {sug.protein} g proteína · {sug.carbs} g carboidratos · {sug.fat} g gorduras · {sug.water_ml} ml água</p>
              <Button className="mt-2" size="sm" variant="outline" onClick={() => action(() => upsertSingle("health_profile", { ...hp, kcal_target: sug.kcal, protein_target: sug.protein, carbs_target: sug.carbs, fat_target: sug.fat, water_target_ml: sug.water_ml }), "Metas aplicadas.")}>Usar como minhas metas</Button>
            </div>
          )}
        </Card>
        <Notice>{HEALTH_DISCLAIMER}</Notice>
      </div>
      <EntitySheet open={edit} onClose={() => setEdit(false)} title="Perfil físico" fields={FIELDS} initial={{ physical_job: false, ...hp }}
        onSubmit={(v) => action(() => upsertSingle("health_profile", v), "Perfil salvo.")} />
    </div>
  );
}

function Meter({ icon, label, value, target, unit, href }: { icon: React.ReactNode; label: string; value: number; target?: number | null; unit: string; href?: string }) {
  const body = (
    <>
      <div className="flex justify-between text-sm"><span className="flex items-center gap-2 text-muted">{icon}<span className="text-fg">{label}</span></span><span className="tabular">{Math.round(value)}{target ? ` / ${target}` : ""} {unit}</span></div>
      {target ? <Progress className="mt-1" value={(value / target) * 100} tone={value > target * 1.1 && unit === "kcal" ? "warn" : "accent"} /> : null}
    </>
  );
  return href ? <Link href={href} className="block">{body}</Link> : <div>{body}</div>;
}
