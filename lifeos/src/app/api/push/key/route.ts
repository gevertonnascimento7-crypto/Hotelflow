import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Chave pública VAPID (é pública por definição). Vazia = push não configurado. */
export function GET() {
  return NextResponse.json({ key: process.env.VAPID_PUBLIC_KEY?.trim() || null }, { headers: { "cache-control": "no-store" } });
}
