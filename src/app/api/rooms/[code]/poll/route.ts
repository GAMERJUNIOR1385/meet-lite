import { NextResponse } from "next/server";
import { and, asc, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/ensure";
import { messages, participants, signals } from "@/db/schema";
import { cleanupRoom, validCode } from "@/lib/room";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }) {
  await ensureSchema();
  const { code } = await ctx.params;
  if (!validCode(code)) return NextResponse.json({ error: "bad code" }, { status: 400 });

  const url = new URL(req.url);
  const pid = url.searchParams.get("pid") ?? "";
  const since = Number(url.searchParams.get("since") ?? 0) || 0;
  const msgSince = Number(url.searchParams.get("msgSince") ?? 0) || 0;

  const touched = await db
    .update(participants)
    .set({ lastSeen: new Date() })
    .where(and(eq(participants.id, pid), eq(participants.roomCode, code)))
    .returning({ id: participants.id });
  if (touched.length === 0) return NextResponse.json({ gone: true });

  await cleanupRoom(code);

  // Signals first, participants second: the participant list is then always a
  // superset of everyone who could have sent us a signal in this response.
  const sigs = await db
    .select({
      id: signals.id,
      fromId: signals.fromId,
      type: signals.type,
      payload: signals.payload,
    })
    .from(signals)
    .where(and(eq(signals.toId, pid), gt(signals.id, since)))
    .orderBy(asc(signals.id));

  const list = await db
    .select({
      id: participants.id,
      name: participants.name,
      seq: participants.seq,
      audioOn: participants.audioOn,
      videoOn: participants.videoOn,
      hand: participants.hand,
      sharing: participants.sharing,
    })
    .from(participants)
    .where(eq(participants.roomCode, code))
    .orderBy(asc(participants.seq));

  const msgs = await db
    .select({
      id: messages.id,
      senderId: messages.senderId,
      name: messages.name,
      text: messages.text,
      createdAt: messages.createdAt,
    })
    .from(messages)
    .where(and(eq(messages.roomCode, code), gt(messages.id, msgSince)))
    .orderBy(asc(messages.id))
    .limit(200);

  return NextResponse.json({ participants: list, signals: sigs, messages: msgs });
}
