import type { FieldDef } from "@/components/entity-form";
import { opts, PRIORITY, PROJECT_CATEGORY, PROJECT_STATUS } from "@/lib/labels";

export const PROJECT_FIELDS: FieldDef[] = [
  { name: "name", label: "Nome", type: "text", required: true, maxLength: 120 },
  { name: "category", label: "Categoria", type: "select", options: opts(PROJECT_CATEGORY), required: true, half: true },
  { name: "status", label: "Situação", type: "select", options: opts(PROJECT_STATUS), required: true, half: true },
  { name: "description", label: "Descrição", type: "textarea", maxLength: 4000, rows: 3 },
  { name: "objective", label: "Objetivo", type: "textarea", maxLength: 2000, rows: 2 },
  { name: "start_date", label: "Início", type: "date", required: true, half: true },
  { name: "deadline", label: "Prazo", type: "date", half: true },
  { name: "budget", label: "Orçamento", type: "money", min: 0, half: true },
  { name: "priority", label: "Prioridade", type: "select", options: opts(PRIORITY), required: true, half: true },
  { name: "color", label: "Cor", type: "color" },
];
