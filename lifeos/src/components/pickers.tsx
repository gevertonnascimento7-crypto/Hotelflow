"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, addMonths, fmtLongDate, fmtMonth, todayISO } from "@/lib/format";
import { IconButton } from "./ui";

export function MonthPicker({ month, onChange }: { month: string; onChange: (m: string) => void }) {
  return (
    <div className="flex items-center justify-between rounded-xl bg-subtle px-1 py-1">
      <IconButton label="Mês anterior" onClick={() => onChange(addMonths(`${month}-01`, -1).slice(0, 7))}>
        <ChevronLeft className="size-4" />
      </IconButton>
      <button type="button" className="text-sm font-medium capitalize" onClick={() => onChange(todayISO().slice(0, 7))}>
        {fmtMonth(month)}
      </button>
      <IconButton label="Próximo mês" onClick={() => onChange(addMonths(`${month}-01`, 1).slice(0, 7))}>
        <ChevronRight className="size-4" />
      </IconButton>
    </div>
  );
}

export function DayPicker({ date, onChange }: { date: string; onChange: (d: string) => void }) {
  const today = todayISO();
  return (
    <div className="flex items-center justify-between rounded-xl bg-subtle px-1 py-1">
      <IconButton label="Dia anterior" onClick={() => onChange(addDays(date, -1))}>
        <ChevronLeft className="size-4" />
      </IconButton>
      <button type="button" className="text-sm font-medium first-letter:uppercase" onClick={() => onChange(today)}>
        {date === today ? "Hoje · " : ""}
        {fmtLongDate(date)}
      </button>
      <IconButton label="Próximo dia" onClick={() => onChange(addDays(date, 1))}>
        <ChevronRight className="size-4" />
      </IconButton>
    </div>
  );
}
