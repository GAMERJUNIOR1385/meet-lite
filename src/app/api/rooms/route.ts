import { NextResponse } from "next/server";
import { db } from "@/db";
import { ensureSchema } from "@/db/ensure";
import { rooms } from "@/db/schema";
import { generateCode } from "@/lib/room";

export const dynamic = "force-dynamic";

export async function POST() {
  await ensureSchema();
  const code = generateCode();
  await db.insert(rooms).values({ code }).onConflictDoNothing();
  return NextResponse.json({ code });
}
