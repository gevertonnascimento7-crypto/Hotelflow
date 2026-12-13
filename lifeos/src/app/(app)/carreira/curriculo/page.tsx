"use client";

import { Pencil, Plus, Printer } from "lucide-react";
import { useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { useAction } from "@/components/providers";
import { Button, Card, CardTitle, Loading, Notice, PageHeader } from "@/components/ui";
import { upsertSingle, useRows } from "@/lib/data";
import { fmtMonth } from "@/lib/format";
import { SKILL_LEVEL } from "@/lib/labels";
import type { Certificate, Experience, ResumeProfile, Skill } from "@/lib/types";
import { CareerNav } from "../nav";

const PROFILE_FIELDS: FieldDef[] = [
  { name: "full_name", label: "Nome completo", type: "text", maxLength: 120 },
  { name: "headline", label: "Título profissional", type: "text", maxLength: 120, placeholder: "Ex.: Recepcionista de hotel bilíngue" },
  { name: "email", label: "E-mail", type: "email", maxLength: 120, half: true },
  { name: "phone", label: "Telefone", type: "tel", maxLength: 30, half: true },
  { name: "city", label: "Cidade/UF", type: "text", maxLength: 80 },
  { name: "summary", label: "Resumo profissional", type: "textarea", maxLength: 1500, rows: 4 },
  { name: "education_txt", label: "Formação (uma por linha)", type: "textarea", maxLength: 3000, rows: 3, hint: "Formato: Curso ; Instituição ; Início ; Fim" },
  { name: "languages_txt", label: "Idiomas (um por linha)", type: "textarea", maxLength: 1000, rows: 2, hint: "Formato: Idioma ; Nível" },
  { name: "links_txt", label: "Links (um por linha)", type: "textarea", maxLength: 1000, rows: 2, hint: "Formato: Título ; https://…" },
];
const EXP_FIELDS: FieldDef[] = [
  { name: "role", label: "Cargo", type: "text", required: true, maxLength: 80 },
  { name: "company", label: "Empresa", type: "text", required: true, maxLength: 80, half: true },
  { name: "location", label: "Local", type: "text", maxLength: 80, half: true },
  { name: "start_date", label: "Início", type: "date", half: true },
  { name: "end_date", label: "Fim", type: "date", half: true, show: (v) => !v.is_current },
  { name: "is_current", label: "Trabalho aqui atualmente", type: "toggle" },
  { name: "description", label: "Atividades e resultados", type: "textarea", maxLength: 2000, rows: 4 },
];

const split = (line: string) => line.split(";").map((s) => s.trim());
const lines = (s: unknown) => String(s ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
const period = (s: string | null, e: string | null, cur: boolean) => `${s ? fmtMonth(s.slice(0, 7)) : ""}${s || e ? " – " : ""}${cur ? "atual" : e ? fmtMonth(e.slice(0, 7)) : ""}`;

export default function ResumePage() {
  const action = useAction();
  const expCrud = useCrud("experiences");
  const [editProfile, setEditProfile] = useState(false);
  const [exp, setExp] = useState<Experience | null | undefined>();
  const { data: profiles = [], isLoading } = useRows<ResumeProfile>("resume_profile", {});
  const { data: exps = [] } = useRows<Experience>("experiences", { order: [["is_current", false], ["start_date", false]] });
  const { data: skills = [] } = useRows<Skill>("skills", { order: [["level", false]] });
  const { data: certs = [] } = useRows<Certificate>("certificates", { order: [["issued_on", false]] });
  if (isLoading) return <><PageHeader title="Currículo" /><Loading /></>;
  const p: ResumeProfile = profiles[0] ?? { user_id: "", full_name: null, headline: null, email: null, phone: null, city: null, summary: null, education: [], languages: [], links: [] };

  return (
    <div>
      <div className="no-print">
        <PageHeader title="Currículo" actions={<Button size="sm" icon={<Printer className="size-4" />} onClick={() => window.print()}>Gerar PDF</Button>} />
        <CareerNav />
        <div className="mb-3"><Notice>“Gerar PDF” abre a impressão do navegador: escolha “Salvar como PDF”. Nada é enviado a serviços externos.</Notice></div>
        <div className="mb-3 flex flex-wrap gap-2">
          <Button variant="outline" size="sm" icon={<Pencil className="size-4" />} onClick={() => setEditProfile(true)}>Dados e formação</Button>
          <Button variant="outline" size="sm" icon={<Plus className="size-4" />} onClick={() => setExp(null)}>Experiência</Button>
        </div>
      </div>
      {/* Pré-visualização = o próprio documento impresso */}
      <Card className="print-card bg-white text-[13px] leading-relaxed text-neutral-900 dark:bg-white">
        <header className="border-b border-neutral-300 pb-3">
          <h1 className="text-2xl font-semibold">{p.full_name || "Seu nome"}</h1>
          {p.headline && <p className="text-neutral-700">{p.headline}</p>}
          <p className="mt-1 text-xs text-neutral-600">{[p.email, p.phone, p.city].filter(Boolean).join(" · ")}</p>
          {p.links?.length ? <p className="text-xs text-neutral-600">{p.links.map((l) => `${l.title}: ${l.url}`).join(" · ")}</p> : null}
        </header>
        {p.summary && <Sec title="Resumo"><p>{p.summary}</p></Sec>}
        {exps.length > 0 && (
          <Sec title="Experiência profissional">
            {exps.map((e) => (
              <button key={e.id} className="block w-full py-1 text-left" onClick={() => setExp(e)}>
                <p className="font-medium">{e.role} — {e.company}{e.location ? `, ${e.location}` : ""}</p>
                <p className="text-xs text-neutral-600">{period(e.start_date, e.end_date, e.is_current)}</p>
                {e.description && <p className="whitespace-pre-wrap">{e.description}</p>}
              </button>
            ))}
          </Sec>
        )}
        {p.education?.length ? (
          <Sec title="Formação">
            {p.education.map((e, i) => <p key={i}><span className="font-medium">{e.course}</span>{e.institution ? ` — ${e.institution}` : ""}{e.start || e.end ? <span className="text-neutral-600"> ({[e.start, e.end].filter(Boolean).join(" – ")})</span> : null}</p>)}
          </Sec>
        ) : null}
        {skills.length > 0 && <Sec title="Competências"><p>{skills.map((s) => `${s.name} (${SKILL_LEVEL[s.level - 1] ?? ""})`).join(" · ")}</p></Sec>}
        {p.languages?.length ? <Sec title="Idiomas"><p>{p.languages.map((l) => `${l.language}${l.level ? ` — ${l.level}` : ""}`).join(" · ")}</p></Sec> : null}
        {certs.length > 0 && (
          <Sec title="Cursos e certificações">
            {certs.map((c) => <p key={c.id}>{c.name}{c.issuer ? ` — ${c.issuer}` : ""}{c.issued_on ? ` (${c.issued_on.slice(0, 4)})` : ""}{c.hours ? `, ${c.hours}h` : ""}</p>)}
          </Sec>
        )}
        {!p.full_name && !exps.length && <p className="no-print mt-4 text-neutral-500">Preencha seus dados e experiências para montar o currículo. Competências e certificados vêm da aba Competências.</p>}
      </Card>
      <EntitySheet open={editProfile} onClose={() => setEditProfile(false)} title="Dados do currículo" fields={PROFILE_FIELDS}
        initial={{ ...p, education_txt: (p.education ?? []).map((e) => [e.course, e.institution, e.start ?? "", e.end ?? ""].join(" ; ")).join("\n"), languages_txt: (p.languages ?? []).map((l) => `${l.language} ; ${l.level}`).join("\n"), links_txt: (p.links ?? []).map((l) => `${l.title} ; ${l.url}`).join("\n") }}
        onSubmit={(v) => {
          const links = lines(v.links_txt).map(split).map(([title, url]) => ({ title, url: url ?? "" })).filter((l) => /^https?:\/\//.test(l.url));
          return action(() => upsertSingle("resume_profile", {
            full_name: v.full_name ?? null, headline: v.headline ?? null, email: v.email ?? null, phone: v.phone ?? null, city: v.city ?? null, summary: v.summary ?? null,
            education: lines(v.education_txt).map(split).map(([course, institution, start, end]) => ({ course, institution: institution ?? "", start: start || undefined, end: end || undefined })),
            languages: lines(v.languages_txt).map(split).map(([language, level]) => ({ language, level: level ?? "" })),
            links,
          }), "Currículo salvo.");
        }} />
      <EntitySheet open={exp !== undefined} onClose={() => setExp(undefined)} title={exp ? "Editar experiência" : "Nova experiência"} fields={EXP_FIELDS}
        initial={exp ?? { is_current: false }}
        onSubmit={(v) => expCrud.save(exp, { ...v, end_date: v.is_current ? null : v.end_date ?? null })}
        onDelete={exp ? () => expCrud.remove(exp.id, "a experiência") : undefined} />
    </div>
  );
}

function Sec({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-4">
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wider text-neutral-500">{title}</h2>
      <div className="space-y-1">{children}</div>
    </section>
  );
}
