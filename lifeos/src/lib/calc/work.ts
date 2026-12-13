/**
 * Jornada de trabalho, horas extras, adicional noturno e banco de horas.
 * Os valores são ESTIMATIVAS configuráveis (percentuais do contrato/convenção informados pelo usuário),
 * sem descontos legais (INSS, IRRF) e sem reflexos (DSR, férias, 13º). Não substituem o holerite.
 */

import { daysInRange, diffDays, endOfMonth, round2, weekday } from "../format";

export interface JobLike {
  salary: number | string | null;
  schedule_type: "5x2" | "6x1" | "12x36" | "custom";
  work_days: number[];
  cycle_start: string | null;
  daily_hours: number | string;
  monthly_hours: number | string;
  overtime_pct: number | string;
  holiday_pct: number | string;
  night_pct: number | string;
  night_start: string;
  night_end: string;
  break_min: number;
  start_time: string | null;
  end_time: string | null;
}
export interface LogLike {
  date: string;
  kind: "work" | "day_off" | "vacation" | "holiday" | "holiday_work" | "sick" | "absence" | "comp_off";
  clock_in: string | null;
  clock_out: string | null;
  break_min: number;
}

export const SCHEDULE_PRESETS: Record<string, { label: string; work_days: number[]; daily_hours: number; monthly_hours: number }> = {
  "5x2": { label: "5x2 (segunda a sexta)", work_days: [1, 2, 3, 4, 5], daily_hours: 8.8, monthly_hours: 220 },
  "6x1": { label: "6x1 (seis dias, uma folga)", work_days: [1, 2, 3, 4, 5, 6], daily_hours: 7.33, monthly_hours: 220 },
  "12x36": { label: "12x36 (dia sim, dia não)", work_days: [0, 1, 2, 3, 4, 5, 6], daily_hours: 12, monthly_hours: 180 },
  custom: { label: "Personalizada", work_days: [1, 2, 3, 4, 5], daily_hours: 8, monthly_hours: 220 },
};

export function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function isWorkDay(job: Pick<JobLike, "schedule_type" | "work_days" | "cycle_start">, date: string): boolean {
  if (job.schedule_type === "12x36") {
    if (!job.cycle_start) return false;
    const d = diffDays(date, job.cycle_start);
    return ((d % 2) + 2) % 2 === 0;
  }
  return job.work_days.includes(weekday(date));
}

/** Minutos trabalhados (suporta virada de dia). */
export function workedMinutes(clockIn: string, clockOut: string, breakMin = 0): number {
  let a = toMin(clockIn);
  let b = toMin(clockOut);
  if (b <= a) b += 24 * 60;
  return Math.max(0, b - a - breakMin);
}

/** Minutos dentro do período noturno (padrão 22h–5h). */
export function nightMinutes(clockIn: string, clockOut: string, nightStart = "22:00", nightEnd = "05:00"): number {
  let a = toMin(clockIn);
  let b = toMin(clockOut);
  if (b <= a) b += 1440;
  const ns = toMin(nightStart);
  let ne = toMin(nightEnd);
  if (ne <= ns) ne += 1440;
  let total = 0;
  // verifica as janelas noturnas do dia anterior, do dia e do seguinte
  for (const offset of [-1440, 0, 1440]) {
    const s = ns + offset;
    const e = ne + offset;
    total += Math.max(0, Math.min(b, e) - Math.max(a, s));
  }
  return total;
}

export interface DayResult {
  date: string;
  expected: number;
  worked: number;
  balance: number;
  overtime: number;
  holidayMinutes: number;
  night: number;
}

export function dayResult(job: JobLike, log: LogLike | undefined, date: string): DayResult {
  const scheduled = isWorkDay(job, date);
  const expected = scheduled ? Math.round(Number(job.daily_hours) * 60) : 0;
  const base: DayResult = { date, expected, worked: 0, balance: 0, overtime: 0, holidayMinutes: 0, night: 0 };
  if (!log) return { ...base, expected: 0 }; // sem registro: não conta como falta automaticamente
  const worked = log.clock_in && log.clock_out ? workedMinutes(log.clock_in, log.clock_out, log.break_min) : 0;
  const night = log.clock_in && log.clock_out ? nightMinutes(log.clock_in, log.clock_out, job.night_start, job.night_end) : 0;
  switch (log.kind) {
    case "work": {
      const bal = worked - expected;
      return { ...base, worked, night, balance: bal, overtime: Math.max(0, bal) };
    }
    case "holiday_work":
      return { ...base, expected: 0, worked, night, holidayMinutes: worked };
    case "absence":
    case "comp_off":
      return { ...base, balance: -expected };
    default:
      return { ...base, expected: 0 };
  }
}

export interface PeriodReport {
  days: DayResult[];
  expected: number;
  worked: number;
  balance: number;
  overtime: number;
  holidayMinutes: number;
  night: number;
  hourly: number;
  estimates: { overtimePay: number; nightPay: number; holidayPay: number; base: number; total: number };
}

/**
 * Relatório do período. mode "bank": saldo vai para banco de horas (horas extras não pagas);
 * mode "paid": horas extras positivas são pagas com o percentual configurado.
 */
export function periodReport(job: JobLike, logs: LogLike[], from: string, to: string, mode: "bank" | "paid" = "paid", reducedNightHour = true): PeriodReport {
  const byDate = new Map(logs.map((l) => [l.date, l]));
  const days = daysInRange(from, to).map((d) => dayResult(job, byDate.get(d), d));
  const sum = (f: (d: DayResult) => number) => days.reduce((a, d) => a + f(d), 0);
  const expected = sum((d) => d.expected);
  const worked = sum((d) => d.worked);
  const balance = sum((d) => d.balance);
  const overtime = sum((d) => d.overtime);
  const holidayMinutes = sum((d) => d.holidayMinutes);
  const night = sum((d) => d.night);
  const salary = Number(job.salary ?? 0);
  const hourly = Number(job.monthly_hours) > 0 ? salary / Number(job.monthly_hours) : 0;
  // hora noturna reduzida (52min30s) — CLT art. 73; desative se o contrato não aplicar
  const nightHours = (night / 60) * (reducedNightHour ? 60 / 52.5 : 1);
  const overtimePay = mode === "paid" ? (overtime / 60) * hourly * (1 + Number(job.overtime_pct) / 100) : 0;
  const nightPay = nightHours * hourly * (Number(job.night_pct) / 100);
  const holidayPay = (holidayMinutes / 60) * hourly * (1 + Number(job.holiday_pct) / 100);
  return {
    days,
    expected,
    worked,
    balance,
    overtime,
    holidayMinutes,
    night,
    hourly: round2(hourly),
    estimates: {
      base: round2(salary),
      overtimePay: round2(overtimePay),
      nightPay: round2(nightPay),
      holidayPay: round2(holidayPay),
      total: round2(salary + overtimePay + nightPay + holidayPay),
    },
  };
}

export function monthReport(job: JobLike, logs: LogLike[], month: string, mode: "bank" | "paid" = "paid") {
  return periodReport(job, logs, `${month}-01`, endOfMonth(`${month}-01`), mode);
}

/** Saldo do banco de horas acumulado (todas as datas registradas). */
export function hourBank(job: JobLike, logs: LogLike[]): number {
  return logs.reduce((a, l) => a + dayResult(job, l, l.date).balance, 0);
}
