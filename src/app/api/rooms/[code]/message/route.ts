import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/ensure";
import { messages, participants } from "@/db/schema";
import { validCode } from "@/lib/room";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  await ensureSchema();
  const { code } = await ctx.params;
  if (!validCode(code)) return NextResponse.json({ error: "bad code" }, { status: 400 });

  const body = (await req.json().catch(() => null)) as { pid?: string; text?: string } | null;
  const text = (body?.text ?? "").trim().slice(0, 1000);
  if (!body?.pid || !text) return NextResponse.json({ error: "bad request" }, { status: 400 });

  const [p] = await db
    .select({ name: participants.name })
    .from(participants)
    .where(and(eq(participants.id, body.pid), eq(participants.roomCode, code)));
  if (!p) return NextResponse.json({ error: "not in room" }, { status: 403 });

  await db.insert(messages).values({ roomCode: code, senderId: body.pid, name: p.name, text });
  return NextResponse.json({ ok: true });
}
