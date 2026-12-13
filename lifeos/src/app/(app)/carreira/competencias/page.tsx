"use client";

import { FileText, Paperclip, Plus } from "lucide-react";
import { useState } from "react";
import { EntitySheet, type FieldDef } from "@/components/entity-form";
import { useCrud } from "@/components/forms";
import { useAction, useAuth } from "@/components/providers";
import { Badge, Button, Card, CardTitle, Empty, Loading, PageHeader, Progress } from "@/components/ui";
import { updateRow, useRows } from "@/lib/data";
import { fmtDate, todayISO } from "@/lib/format";
import { opts, SKILL_CATEGORY, SKILL_LEVEL } from "@/lib/labels";
import { removeFiles, signedUrl, uploadFile } from "@/lib/storage";
import type { Certificate, Skill } from "@/lib/types";
import { CareerNav } from "../nav";

const LEVELS = SKILL_LEVEL.map((l, i) => ({ value: String(i + 1), label: l }));
const SKILL_FIELDS: FieldDef[] = [
  { name: "name", label: "Competência", type: "text", required: true, maxLength: 60, placeholder: "Ex.: Atendimento ao cliente, Excel, Inglês" },
  { name: "category", label: "Tipo", type: "select", options: opts(SKILL_CATEGORY), required: true, half: true },
  { name: "level", label: "Nível atual", type: "select", options: LEVELS, required: true, half: true },
  { name: "target_level", label: "Nível desejado", type: "select", options: LEVELS, allowEmpty: "—", half: true },
];
const CERT_FIELDS: FieldDef[] = [
  { name: "name", label: "Curso/certificado", type: "text", required: true, maxLength: 120 },
  { name: "issuer", label: "Instituição", type: "text", maxLength: 80, half: true },
  { name: "hours", label: "Carga horária", type: "number", min: 0, max: 10000, half: true },
  { name: "issued_on", label: "Concluído em", type: "date", half: true },
  { name: "expires_on", label: "Validade", type: "date", half: true },
  { name: "url", label: "Link de verificação", type: "url", maxLength: 500 },
];

export default function SkillsPage() {
  const { session } = useAuth();
  const action = useAction();
  const skillCrud = useCrud("skills");
  const certCrud = useCrud("certificates");
  const [skill, setSkill] = useState<Skill | null | undefined>();
  const [cert, setCert] = useState<Certificate | null | undefined>();
  const { data: skills = [], isLoading } = useRows<Skill>("skills", { order: [["category"], ["level", false]] });
  const { data: certs = [] } = useRows<Certificate>("certificates", { order: [["issued_on", false]] });
  const today = todayISO();

  async function attach(c: Certificate, file: File) {
    await action(async () => {
      const path = await uploadFile(session!.user.id, "certificados", file);
      await updateRow("certificates", c.id, { file_path: path });
      if (c.file_path) await removeFiles([c.file_path]).catch(() => undefined);
    }, "Arquivo anexado.");
  }
  async function open(path: string) {
    const url = await action(() => signedUrl(path));
    if (url) window.open(url, "_blank", "noopener");
  }

  return (
    <div>
      <PageHeader title="Competências" />
      <CareerNav />
      <div className="space-y-3">
        <Card>
          <CardTitle action={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setSkill(null)}>Adicionar</Button>}>Competências</CardTitle>
          {isLoading ? <Loading /> : !skills.length ? <p className="text-sm text-muted">Liste habilidades técnicas, comportamentais, ferramentas e idiomas, com o nível atual e o desejado.</p> : (
            <div className="space-y-3">
              {skills.map((s) => (
                <button key={s.id} className="block w-full text-left" onClick={() => setSkill(s)}>
                  <div className="flex justify-between text-sm"><span>{s.name} <span className="text-xs text-muted">· {SKILL_CATEGORY[s.category]}</span></span><span className="text-xs text-muted">{SKILL_LEVEL[s.level - 1]}{s.target_level && s.target_level > s.level ? ` → ${SKILL_LEVEL[s.target_level - 1]}` : ""}</span></div>
                  <Progress className="mt-1" value={(s.level / 5) * 100} />
                </button>
              ))}
            </div>
          )}
        </Card>
        <Card>
          <CardTitle action={<Button size="sm" variant="ghost" icon={<Plus className="size-4" />} onClick={() => setCert(null)}>Adicionar</Button>}>Cursos e certificados</CardTitle>
          {!certs.length ? <Empty title="Nenhum certificado" text="Registre cursos concluídos; eles aparecem no currículo." /> : certs.map((c) => (
            <div key={c.id} className="flex items-center gap-2 border-t border-border py-2 first:border-0">
              <button className="min-w-0 flex-1 text-left" onClick={() => setCert(c)}>
                <p className="truncate text-sm">{c.name}</p>
                <p className="text-xs text-muted">{c.issuer ?? ""}{c.issued_on ? ` · ${fmtDate(c.issued_on)}` : ""}{c.hours ? ` · ${c.hours}h` : ""} {c.expires_on && c.expires_on < today && <Badge tone="warn">vencido</Badge>}</p>
              </button>
              {c.file_path ? (
                <button className="p-2 text-muted" aria-label="Abrir arquivo" onClick={() => open(c.file_path!)}><FileText className="size-4" /></button>
              ) : null}
              <label className="cursor-pointer p-2 text-muted" aria-label="Anexar arquivo">
                <Paperclip className="size-4" />
                <input type="file" className="sr-only" accept="application/pdf,image/*" onChange={(e) => { const f = e.target.files?.[0]; if (f) void attach(c, f); e.target.value = ""; }} />
              </label>
            </div>
          ))}
          <p className="mt-2 text-xs text-muted">Arquivos ficam em armazenamento privado da sua conta (até 10 MB) e abrem por link temporário.</p>
        </Card>
      </div>
      <EntitySheet open={skill !== undefined} onClose={() => setSkill(undefined)} title={skill ? "Editar competência" : "Nova competência"} fields={SKILL_FIELDS}
        initial={skill ? { ...skill, level: String(skill.level), target_level: skill.target_level ? String(skill.target_level) : null } : { category: "technical", level: "2" }}
        onSubmit={(v) => skillCrud.save(skill, { ...v, level: Number(v.level), target_level: v.target_level ? Number(v.target_level) : null })}
        onDelete={skill ? () => skillCrud.remove(skill.id, "a competência") : undefined} />
      <EntitySheet open={cert !== undefined} onClose={() => setCert(undefined)} title={cert ? "Editar certificado" : "Novo certificado"} fields={CERT_FIELDS}
        initial={cert ?? {}}
        onSubmit={(v) => certCrud.save(cert, v)}
        onDelete={cert ? async () => { const ok = await certCrud.remove(cert.id, "o certificado"); if (ok && cert.file_path) await removeFiles([cert.file_path]).catch(() => undefined); return ok; } : undefined} />
    </div>
  );
}
