import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { ensureSchema } from "@/db/ensure";
import { participants } from "@/db/schema";
import { validCode } from "@/lib/room";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ code: string }> }) {
  await ensureSchema();
  const { code } = await ctx.params;
  if (!validCode(code)) return NextResponse.json({ error: "bad code" }, { status: 400 });

  const b = (await req.json().catch(() => null)) as {
    pid?: string;
    audioOn?: boolean;
    videoOn?: boolean;
    hand?: boolean;
    sharing?: boolean;
  } | null;
  if (!b?.pid) return NextResponse.json({ error: "bad request" }, { status: 400 });

  await db
    .update(participants)
    .set({
      audioOn: !!b.audioOn,
      videoOn: !!b.videoOn,
      hand: !!b.hand,
      sharing: !!b.sharing,
    })
    .where(and(eq(participants.id, b.pid), eq(participants.roomCode, code)));
  return NextResponse.json({ ok: true });
}
