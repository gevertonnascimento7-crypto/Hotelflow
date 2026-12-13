import { NextResponse } from "next/server";
import { sendNotification, setVapidDetails } from "web-push";
import { adminClient } from "@/lib/server/admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Cron diário (Vercel Cron, plano gratuito = 1x por dia): gera as notificações internas de todos
 * os usuários e envia por Web Push as que ainda não foram enviadas.
 * Protegido por CRON_SECRET (a Vercel envia "Authorization: Bearer <CRON_SECRET>").
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const sb = adminClient();
  if (!sb) return NextResponse.json({ error: "SUPABASE_SERVICE_ROLE_KEY ausente" }, { status: 503 });

  const { data: created, error } = await sb.rpc("refresh_all_notifications");
  if (error) return NextResponse.json({ error: "refresh_failed" }, { status: 500 });

  const pub = process.env.VAPID_PUBLIC_KEY?.trim();
  const priv = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!pub || !priv) return NextResponse.json({ created, pushed: 0, push: "not_configured" });
  setVapidDetails(process.env.VAPID_SUBJECT?.trim() || "mailto:admin@example.com", pub, priv);

  const since = new Date(Date.now() - 36 * 3600_000).toISOString();
  const { data: pending } = await sb
    .from("notifications")
    .select("id,user_id,title,body,link,kind")
    .is("pushed_at", null)
    .gte("created_at", since)
    .limit(1000);
  const { data: profiles } = await sb.from("profiles").select("id,settings");
  const pushOn = new Set((profiles ?? []).filter((p) => (p.settings as { notifications?: { push?: boolean } })?.notifications?.push !== false).map((p) => p.id));

  // agrupa por usuário: um push com resumo, para não lotar o celular
  const byUser = new Map<string, { id: string; title: string; body: string; link: string | null }[]>();
  for (const n of pending ?? []) {
    if (!pushOn.has(n.user_id)) continue;
    byUser.set(n.user_id, [...(byUser.get(n.user_id) ?? []), n]);
  }
  let pushed = 0;
  for (const [userId, items] of byUser) {
    const { data: subs } = await sb.from("push_subscriptions").select("id,endpoint,p256dh,auth").eq("user_id", userId);
    if (!subs?.length) continue;
    const payload = JSON.stringify(
      items.length === 1
        ? { title: items[0].title, body: items[0].body, url: items[0].link ?? "/notificacoes", tag: "lifeos-daily" }
        : { title: `LifeOS: ${items.length} lembretes hoje`, body: items.slice(0, 4).map((i) => i.title).join(" · "), url: "/notificacoes", tag: "lifeos-daily" },
    );
    for (const s of subs) {
      try {
        await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600 });
        pushed++;
      } catch (err) {
        const code = (err as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sb.from("push_subscriptions").delete().eq("id", s.id);
      }
    }
    await sb.from("notifications").update({ pushed_at: new Date().toISOString() }).in("id", items.map((i) => i.id));
  }
  return NextResponse.json({ created, pushed });
}
