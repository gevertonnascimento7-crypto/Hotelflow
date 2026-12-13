"use client";

/**
 * Formulário declarativo com validação no cliente (o banco valida de novo com CHECKs e RLS).
 * Usado por quase todos os cadastros do LifeOS para manter consistência visual e de regras.
 */

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { parseNumber, WEEKDAYS_SHORT } from "@/lib/format";
import { Button, Field, Input, Select, Sheet, Textarea, Toggle } from "./ui";

export type FieldDef = {
  name: string;
  label: string;
  hint?: string;
  required?: boolean;
  placeholder?: string;
  half?: boolean;
  show?: (v: Record<string, unknown>) => boolean;
} & (
  | { type: "text" | "url" | "email" | "tel"; maxLength?: number }
  | { type: "textarea"; maxLength?: number; rows?: number }
  | { type: "number" | "money"; min?: number; max?: number; step?: number; integer?: boolean }
  | { type: "date" | "time" | "datetime" }
  | { type: "select"; options: { value: string; label: string }[]; allowEmpty?: string }
  | { type: "toggle"; description?: string }
  | { type: "days" }
  | { type: "color" }
  | { type: "tags" }
  | { type: "rating"; max?: number; labels?: string[] }
);

export type Values = Record<string, unknown>;

const COLORS = ["#10b981", "#3b82f6", "#8b5cf6", "#f59e0b", "#ef4444", "#ec4899", "#06b6d4", "#64748b"];

function toInput(f: FieldDef, v: unknown): string {
  if (v === null || v === undefined) return "";
  if (f.type === "money" || f.type === "number") return String(v).replace(".", ",");
  if (f.type === "time") return String(v).slice(0, 5);
  if (f.type === "datetime") {
    const d = new Date(String(v));
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  return String(v);
}

/** Valida e converte valores digitados para o formato do banco. */
export function parseValues(fields: FieldDef[], raw: Values): { values: Values; errors: Record<string, string> } {
  const values: Values = {};
  const errors: Record<string, string> = {};
  for (const f of fields) {
    if (f.show && !f.show(raw)) continue;
    const v = raw[f.name];
    const empty = v === undefined || v === null || (typeof v === "string" && v.trim() === "") || (Array.isArray(v) && f.type === "days" && v.length === 0);
    if (empty) {
      if (f.required) errors[f.name] = "Campo obrigatório.";
      values[f.name] = f.type === "toggle" ? false : f.type === "tags" ? [] : f.type === "days" ? [] : null;
      continue;
    }
    switch (f.type) {
      case "number":
      case "money": {
        const n = parseNumber(v as string);
        if (n === null) errors[f.name] = "Número inválido.";
        else if (f.min !== undefined && n < f.min) errors[f.name] = `Mínimo: ${f.min}.`;
        else if (f.max !== undefined && n > f.max) errors[f.name] = `Máximo: ${f.max}.`;
        else if (f.integer && !Number.isInteger(n)) errors[f.name] = "Use um número inteiro.";
        values[f.name] = n;
        break;
      }
      case "url": {
        const s = String(v).trim();
        const withProto = /^https?:\/\//i.test(s) ? s : `https://${s}`;
        try {
          const u = new URL(withProto);
          if (!/^https?:$/.test(u.protocol)) throw new Error();
          values[f.name] = u.toString();
        } catch {
          errors[f.name] = "Link inválido.";
        }
        break;
      }
      case "email": {
        const s = String(v).trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s)) errors[f.name] = "E-mail inválido.";
        values[f.name] = s;
        break;
      }
      case "datetime": {
        const d = new Date(String(v));
        if (Number.isNaN(d.getTime())) errors[f.name] = "Data inválida.";
        else values[f.name] = d.toISOString();
        break;
      }
      case "tags":
        values[f.name] = (Array.isArray(v) ? v : String(v).split(","))
          .map((t) => String(t).trim().toLowerCase())
          .filter(Boolean)
          .slice(0, 20);
        break;
      case "text":
      case "textarea":
      case "tel": {
        const s = String(v).trim();
        if (f.maxLength && s.length > f.maxLength) errors[f.name] = `Máximo de ${f.maxLength} caracteres.`;
        values[f.name] = s;
        break;
      }
      default:
        values[f.name] = v;
    }
  }
  return { values, errors };
}

export function FormFields({ fields, values, setValue, errors }: { fields: FieldDef[]; values: Values; setValue: (k: string, v: unknown) => void; errors: Record<string, string> }) {
  return (
    <div className="grid grid-cols-2 gap-3">
      {fields.map((f, idx) => {
        if (f.show && !f.show(values)) return null;
        const id = `f-${f.name}`;
        const err = errors[f.name];
        const raw = values[f.name];
        let control: ReactNode;
        switch (f.type) {
          case "textarea":
            control = <Textarea id={id} rows={f.rows ?? 3} maxLength={f.maxLength} placeholder={f.placeholder} value={toInput(f, raw)} onChange={(e) => setValue(f.name, e.target.value)} />;
            break;
          case "select":
            control = (
              <Select id={id} value={toInput(f, raw)} onChange={(e) => setValue(f.name, e.target.value || null)}>
                {f.allowEmpty !== undefined || !f.required ? <option value="">{f.allowEmpty ?? "—"}</option> : null}
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </Select>
            );
            break;
          case "toggle":
            return (
              <div key={`${f.name}-${idx}`} className="col-span-2">
                <Toggle checked={!!raw} onChange={(v) => setValue(f.name, v)} label={f.label} description={f.description ?? f.hint} />
              </div>
            );
          case "days": {
            const sel = (Array.isArray(raw) ? raw : []) as number[];
            control = (
              <div className="flex gap-1">
                {WEEKDAYS_SHORT.map((d, i) => (
                  <button
                    key={d}
                    type="button"
                    aria-pressed={sel.includes(i)}
                    onClick={() => setValue(f.name, sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i].sort())}
                    className={cn("h-9 flex-1 rounded-lg text-xs font-medium transition", sel.includes(i) ? "bg-accent text-accent-fg" : "bg-subtle text-muted")}
                  >
                    {d}
                  </button>
                ))}
              </div>
            );
            break;
          }
          case "color":
            control = (
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={`Cor ${c}`}
                    onClick={() => setValue(f.name, c)}
                    className={cn("size-8 rounded-full ring-offset-2 ring-offset-surface transition", raw === c && "ring-2 ring-fg")}
                    style={{ background: c }}
                  />
                ))}
              </div>
            );
            break;
          case "rating": {
            const max = f.max ?? 5;
            const cur = Number(raw ?? 0);
            control = (
              <div className="flex gap-1">
                {Array.from({ length: max }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={cur === n}
                    title={f.labels?.[n - 1]}
                    onClick={() => setValue(f.name, n)}
                    className={cn("h-9 flex-1 rounded-lg text-sm font-medium transition", cur >= n ? "bg-accent text-accent-fg" : "bg-subtle text-muted")}
                  >
                    {n}
                  </button>
                ))}
              </div>
            );
            break;
          }
          case "tags":
            control = (
              <Input
                id={id}
                placeholder={f.placeholder ?? "separe por vírgula"}
                value={Array.isArray(raw) ? (raw as string[]).join(", ") : String(raw ?? "")}
                onChange={(e) => setValue(f.name, e.target.value)}
              />
            );
            break;
          default: {
            const type =
              f.type === "money" || f.type === "number" ? "text" : f.type === "datetime" ? "datetime-local" : f.type === "url" ? "url" : f.type;
            control = (
              <Input
                id={id}
                type={type}
                inputMode={f.type === "money" || f.type === "number" ? "decimal" : undefined}
                placeholder={f.placeholder ?? (f.type === "money" ? "0,00" : undefined)}
                maxLength={"maxLength" in f ? f.maxLength : undefined}
                value={toInput(f, raw)}
                onChange={(e) => setValue(f.name, e.target.value)}
              />
            );
          }
        }
        return (
          <Field key={`${f.name}-${idx}`} htmlFor={id} label={`${f.label}${f.required ? " *" : ""}`} hint={f.hint} error={err} className={f.half ? "col-span-1" : "col-span-2"}>
            {control}
          </Field>
        );
      })}
    </div>
  );
}

export function useFormState(initial: Values) {
  const [values, setValues] = useState<Values>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const setValue = (k: string, v: unknown) => {
    setValues((x) => ({ ...x, [k]: v }));
    setErrors((e) => ({ ...e, [k]: "" }));
  };
  return { values, setValues, setValue, errors, setErrors };
}

/** Folha com formulário completo: valida, converte e chama onSubmit. */
export function EntitySheet({
  open,
  onClose,
  title,
  fields,
  initial,
  onSubmit,
  onDelete,
  submitLabel = "Salvar",
  extra,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  fields: FieldDef[];
  initial: object;
  onSubmit: (values: Values) => Promise<unknown>;
  onDelete?: () => Promise<unknown>;
  submitLabel?: string;
  extra?: ReactNode;
}) {
  return open ? <EntitySheetInner {...{ onClose, title, fields, initial: initial as Values, onSubmit, onDelete, submitLabel, extra }} /> : null;
}

function EntitySheetInner({
  onClose,
  title,
  fields,
  initial,
  onSubmit,
  onDelete,
  submitLabel,
  extra,
}: {
  onClose: () => void;
  title: string;
  fields: FieldDef[];
  initial: Values;
  onSubmit: (values: Values) => Promise<unknown>;
  onDelete?: () => Promise<unknown>;
  submitLabel: string;
  extra?: ReactNode;
}) {
  const { values, setValue, errors, setErrors } = useFormState(initial);
  const [busy, setBusy] = useState(false);
  async function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const parsed = parseValues(fields, values);
    if (Object.keys(parsed.errors).length) {
      setErrors(parsed.errors);
      return;
    }
    setBusy(true);
    try {
      const ok = await onSubmit(parsed.values);
      if (ok !== false) onClose();
    } finally {
      setBusy(false);
    }
  }
  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      footer={
        <div className="flex items-center gap-2">
          {onDelete ? (
            <Button
              variant="ghost"
              className="text-bad"
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await onDelete();
                  if (r !== false) onClose();
                } finally {
                  setBusy(false);
                }
              }}
            >
              Excluir
            </Button>
          ) : null}
          <div className="flex-1" />
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => submit()} loading={busy}>
            {submitLabel}
          </Button>
        </div>
      }
    >
      <form onSubmit={submit} noValidate>
        <FormFields fields={fields} values={values} setValue={setValue} errors={errors} />
        {extra}
        <button type="submit" className="hidden" />
      </form>
    </Sheet>
  );
}
