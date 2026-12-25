import { NextResponse } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/ensure";
import { MAX_PARTICIPANTS, participants, rooms, signals } from "@/db/schema";
import { cleanupRoom, validCode } from "@/lib/room";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  await ensureSchema();
  const { code } = await ctx.params;
  if (!validCode(code)) return NextResponse.json({ error: "کد جلسه نامعتبر است" }, { status: 400 });

  const body = (await req.json().catch(() => ({}))) as {
    name?: string;
    pid?: string;
    audioOn?: boolean;
    videoOn?: boolean;
    hand?: boolean;
    sharing?: boolean;
  };
  const name = (body.name ?? "").toString().trim().slice(0, 40) || "مهمان";
  const pid = body.pid && /^[\w-]{8,64}$/.test(body.pid) ? body.pid : crypto.randomUUID();

  await db.insert(rooms).values({ code }).onConflictDoNothing();
  await cleanupRoom(code);

  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(participants)
    .where(and(eq(participants.roomCode, code), ne(participants.id, pid)));
  if (count >= MAX_PARTICIPANTS) {
    return NextResponse.json(
      { error: `ظرفیت این جلسه (${MAX_PARTICIPANTS} نفر) تکمیل است` },
      { status: 403 },
    );
  }

  // Re-joining with the same id: start from a clean slate.
  await db.delete(participants).where(eq(participants.id, pid));
  await db.delete(signals).where(eq(signals.toId, pid));

  const [row] = await db
    .insert(participants)
    .values({
      id: pid,
      roomCode: code,
      name,
      audioOn: body.audioOn ?? true,
      videoOn: body.videoOn ?? true,
      hand: body.hand ?? false,
      sharing: body.sharing ?? false,
    })
    .returning({ seq: participants.seq });

  return NextResponse.json({ pid, seq: row.seq });
}
