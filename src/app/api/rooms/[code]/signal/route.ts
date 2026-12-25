import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/ensure";
import { participants, signals } from "@/db/schema";
import { validCode } from "@/lib/room";

export const dynamic = "force-dynamic";

const TYPES = new Set(["offer", "answer", "candidate"]);

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  await ensureSchema();
  const { code } = await ctx.params;
  if (!validCode(code)) return NextResponse.json({ error: "bad code" }, { status: 400 });

  const body = (await req.json().catch(() => null)) as {
    from?: string;
    to?: string;
    type?: string;
    payload?: string;
  } | null;
  if (!body?.from || !body.to || !body.type || typeof body.payload !== "string" || !TYPES.has(body.type)) {
    return NextResponse.json({ error: "bad request" }, { status: 400 });
  }

  const [target] = await db
    .select({ id: participants.id })
    .from(participants)
    .where(and(eq(participants.id, body.to), eq(participants.roomCode, code)));
  if (!target) return NextResponse.json({ ok: false });

  await db.insert(signals).values({
    roomCode: code,
    fromId: body.from,
    toId: body.to,
    type: body.type,
    payload: body.payload.slice(0, 20000),
  });
  return NextResponse.json({ ok: true });
}
