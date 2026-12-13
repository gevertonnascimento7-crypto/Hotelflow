"use client";

import { Camera, Lock, Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { LineChart } from "@/components/charts";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { useAction, useAuth, useConfirm } from "@/components/providers";
import { Button, Card, CardTitle, Empty, IconButton, Loading, Notice, PageHeader, Segmented, Stat } from "@/components/ui";
import { deleteRow, insertRow, useRows } from "@/lib/data";
import { fmtDate, num, todayISO } from "@/lib/format";
import { removeFiles, signedUrl, uploadFile } from "@/lib/storage";
import type { BodyMeasurement, ProgressPhoto } from "@/lib/types";
import { HealthNav } from "../nav";

const FIELDS: FieldDef[] = [
  { name: "date", label: "Data", type: "date", required: true, half: true },
  { name: "weight_kg", label: "Peso (kg)", type: "number", min: 20, max: 400, step: 0.1, half: true },
  { name: "body_fat_pct", label: "% de gordura", type: "number", min: 1, max: 70, step: 0.1, half: true },
  { name: "waist_cm", label: "Cintura (cm)", type: "number", min: 20, max: 300, step: 0.1, half: true },
  { name: "chest_cm", label: "Peito (cm)", type: "number", min: 20, max: 300, step: 0.1, half: true },
  { name: "hip_cm", label: "Quadril (cm)", type: "number", min: 20, max: 300, step: 0.1, half: true },
  { name: "arm_cm", label: "Braço (cm)", type: "number", min: 5, max: 100, step: 0.1, half: true },
  { name: "thigh_cm", label: "Coxa (cm)", type: "number", min: 10, max: 150, step: 0.1, half: true },
  { name: "notes", label: "Observações", type: "text", maxLength: 300 },
];
const METRICS = [
  ["weight_kg", "Peso", "kg"],
  ["waist_cm", "Cintura", "cm"],
  ["body_fat_pct", "% gordura", "%"],
  ["arm_cm", "Braço", "cm"],
] as const;

export default function BodyPage() {
  const crud = useCrud("body_measurements");
  const [edit, setEdit] = useState<BodyMeasurement | null | undefined>();
  const [metric, setMetric] = useState<(typeof METRICS)[number][0]>("weight_kg");
  const { data: list = [], isLoading } = useRows<BodyMeasurement>("body_measurements", { order: [["date"]] });
  if (isLoading) return <><PageHeader title="Corpo" /><Loading /></>;
  const m = METRICS.find((x) => x[0] === metric)!;
  const pts = list.filter((x) => x[metric] != null);
  const first = pts[0]?.[metric];
  const last = pts[pts.length - 1]?.[metric];
  return (
    <div>
      <PageHeader title="Corpo" />
      <HealthNav />
      <div className="space-y-3">
        <Card>
          <Segmented size="sm" value={metric} onChange={setMetric} options={METRICS.map(([value, label]) => ({ value, label }))} />
          {pts.length >= 1 && (
            <div className="mt-3 grid grid-cols-3 gap-3">
              <Stat label="Atual" value={`${num(Number(last))} ${m[2]}`} />
              <Stat label="Inicial" value={`${num(Number(first))} ${m[2]}`} hint={fmtDate(pts[0].date)} />
              <Stat label="Variação" value={`${Number(last) - Number(first) > 0 ? "+" : ""}${num(Number(last) - Number(first))} ${m[2]}`} />
            </div>
          )}
          <div className="mt-3">
            {pts.length >= 2 ? <LineChart labels={pts.map((p) => fmtDate(p.date).slice(0, 5))} series={[{ name: m[1], values: pts.map((p) => Number(p[metric])) }]} format={(v) => `${num(v)} ${m[2]}`} zeroBased={false} /> : <p className="py-4 text-center text-sm text-muted">Registre ao menos duas medidas para ver o gráfico.</p>}
          </div>
        </Card>
        <Card className="p-0">
          <div className="flex items-center justify-between px-4 pt-4"><h2 className="text-sm font-medium">Registros</h2><Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setEdit(null)}>Medidas</Button></div>
          {!list.length ? <div className="px-4 pb-4"><Empty title="Nenhuma medida" text="Registre peso e medidas a cada 1–2 semanas, no mesmo horário." /></div> : (
            <div className="divide-y divide-border">
              {[...list].reverse().map((x) => (
                <button key={x.id} onClick={() => setEdit(x)} className="flex w-full justify-between px-4 py-2.5 text-left text-sm">
                  <span>{fmtDate(x.date)}</span>
                  <span className="text-muted tabular">{[x.weight_kg != null && `${num(Number(x.weight_kg))} kg`, x.waist_cm != null && `cintura ${num(Number(x.waist_cm))}`, x.body_fat_pct != null && `${num(Number(x.body_fat_pct))}%`].filter(Boolean).join(" · ")}</span>
                </button>
              ))}
            </div>
          )}
        </Card>
        <Photos />
      </div>
      <EntitySheet open={edit !== undefined} onClose={() => setEdit(undefined)} title={edit ? "Editar medidas" : "Novas medidas"} fields={FIELDS}
        initial={edit ?? { date: todayISO() }}
        onSubmit={(v) => crud.save(edit, v)}
        onDelete={edit ? () => crud.remove(edit.id, "o registro") : undefined} />
    </div>
  );
}

function Photos() {
  const { session } = useAuth();
  const action = useAction();
  const confirm = useConfirm();
  const [show, setShow] = useState(false);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const { data: photos = [] } = useRows<ProgressPhoto>("progress_photos", { order: [["date", false]] }, { enabled: show });
  useEffect(() => {
    if (!show) return;
    let alive = true;
    void (async () => {
      const out: Record<string, string> = {};
      for (const p of photos) out[p.id] = await signedUrl(p.path, 300).catch(() => "");
      if (alive) setUrls(out);
    })();
    return () => {
      alive = false;
    };
  }, [show, photos]);
  async function add(file: File) {
    setBusy(true);
    await action(async () => {
      const path = await uploadFile(session!.user.id, "fotos-corpo", file);
      await insertRow("progress_photos", { path, date: todayISO(), pose: "front" });
    }, "Foto salva com privacidade.");
    setBusy(false);
  }
  return (
    <Card>
      <CardTitle icon={<Lock className="size-4" />}>Fotos de evolução (privadas)</CardTitle>
      {!show ? (
        <>
          <p className="text-sm text-muted">As fotos ficam ocultas até você pedir para exibir. São guardadas em armazenamento privado da sua conta e não ficam no cache offline.</p>
          <Button className="mt-3" variant="outline" onClick={() => setShow(true)}>Mostrar fotos</Button>
        </>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {photos.map((p) => (
              <figure key={p.id} className="relative">
                {urls[p.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={urls[p.id]} alt={`Foto de ${fmtDate(p.date)}`} className="aspect-[3/4] w-full rounded-lg object-cover" />
                ) : <div className="aspect-[3/4] w-full animate-pulse rounded-lg bg-subtle" />}
                <figcaption className="mt-1 flex items-center justify-between text-xs text-muted">{fmtDate(p.date)}
                  <IconButton label="Excluir foto" onClick={async () => { if (await confirm({ title: "Excluir foto?", confirm: "Excluir", danger: true })) await action(async () => { await removeFiles([p.path]); await deleteRow("progress_photos", p.id); }, "Foto excluída."); }}><Trash2 className="size-3.5" /></IconButton>
                </figcaption>
              </figure>
            ))}
          </div>
          {!photos.length && <p className="text-sm text-muted">Nenhuma foto ainda.</p>}
          <div className="mt-3 flex gap-2">
            <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl bg-accent px-4 text-sm font-medium text-accent-fg">
              <Camera className="size-4" />{busy ? "Enviando…" : "Adicionar foto"}
              <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void add(f); e.target.value = ""; }} />
            </label>
            <Button variant="ghost" onClick={() => { setShow(false); setUrls({}); }}>Ocultar</Button>
          </div>
          <div className="mt-3"><Notice>Os links das fotos expiram em 5 minutos.</Notice></div>
        </>
      )}
    </Card>
  );
}
