import type { FieldDef } from "@/components/entity-form";
import { SCHEDULE } from "@/lib/labels";
import { opts } from "@/lib/labels";

export const JOB_FIELDS: FieldDef[] = [
  { name: "company", label: "Empresa", type: "text", required: true, maxLength: 80 },
  { name: "role", label: "Cargo", type: "text", required: true, maxLength: 80 },
  { name: "salary", label: "Salário bruto mensal", type: "money", min: 0, half: true },
  { name: "start_date", label: "Admissão", type: "date", half: true },
  { name: "schedule_type", label: "Escala", type: "select", options: opts(SCHEDULE), required: true, half: true },
  { name: "cycle_start", label: "Um dia trabalhado da escala", type: "date", half: true, hint: "Para 12x36: qualquer data em que você trabalhou.", show: (v) => v.schedule_type === "12x36" },
  { name: "work_days", label: "Dias de trabalho", type: "days", show: (v) => v.schedule_type !== "12x36" },
  { name: "start_time", label: "Entrada", type: "time", half: true },
  { name: "end_time", label: "Saída", type: "time", half: true },
  { name: "break_min", label: "Intervalo (min)", type: "number", integer: true, min: 0, max: 240, half: true },
  { name: "daily_hours", label: "Horas por dia (contrato)", type: "number", min: 0, max: 24, step: 0.01, half: true },
  { name: "monthly_hours", label: "Horas mensais (divisor)", type: "number", min: 1, max: 400, half: true, hint: "Comum: 220 (44h semanais)." },
  { name: "overtime_pct", label: "Adicional hora extra (%)", type: "number", min: 0, max: 300, half: true },
  { name: "holiday_pct", label: "Adicional feriado (%)", type: "number", min: 0, max: 300, half: true },
  { name: "night_pct", label: "Adicional noturno (%)", type: "number", min: 0, max: 300, half: true },
  { name: "night_start", label: "Noturno a partir de", type: "time", half: true },
  { name: "night_end", label: "Noturno até", type: "time", half: true },
  { name: "is_current", label: "Emprego atual", type: "toggle" },
  { name: "end_date", label: "Saída da empresa", type: "date", half: true, show: (v) => !v.is_current },
  { name: "notes", label: "Observações", type: "textarea", maxLength: 2000 },
];
