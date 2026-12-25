import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { participants, signals } from "@/db/schema";

export const CODE_RE = /^[a-z0-9-]{3,40}$/;
export const STALE_MS = 20_000;

export function validCode(code: string) {
  return CODE_RE.test(code);
}

export function generateCode() {
  const letters = "abcdefghijklmnopqrstuvwxyz";
  const part = (n: number) =>
    Array.from({ length: n }, () => letters[Math.floor(Math.random() * letters.length)]).join("");
  return `${part(3)}-${part(4)}-${part(3)}`;
}

/** Remove participants that stopped polling and signals nobody can receive anymore. */
export async function cleanupRoom(code: string) {
  const cutoff = new Date(Date.now() - STALE_MS);
  await db
    .delete(participants)
    .where(and(eq(participants.roomCode, code), lt(participants.lastSeen, cutoff)));
  await db.delete(signals).where(
    and(
      eq(signals.roomCode, code),
      sql`${signals.toId} not in (select ${participants.id} from ${participants} where ${participants.roomCode} = ${code})`,
    ),
  );
  await db.delete(signals).where(lt(signals.createdAt, new Date(Date.now() - 5 * 60_000)));
}
