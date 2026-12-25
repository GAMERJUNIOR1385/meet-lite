import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/ensure";
import { participants, signals } from "@/db/schema";
import { validCode } from "@/lib/room";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  await ensureSchema();
  const { code } = await ctx.params;
  if (!validCode(code)) return NextResponse.json({ error: "bad code" }, { status: 400 });

  const b = (await req.json().catch(() => null)) as { pid?: string } | null;
  if (!b?.pid) return NextResponse.json({ error: "bad request" }, { status: 400 });

  await db
    .delete(participants)
    .where(and(eq(participants.id, b.pid), eq(participants.roomCode, code)));
  await db.delete(signals).where(eq(signals.toId, b.pid));
  return NextResponse.json({ ok: true });
}
