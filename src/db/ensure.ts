import { pool } from "@/db";

/**
 * Idempotent schema bootstrap.
 *
 * Running the app against a fresh database should not require a manual
 * migration step, so the tables are created on first use. Every statement is
 * IF NOT EXISTS, which makes repeated calls (once per serverless cold start)
 * cheap and safe.
 */
const DDL = `
CREATE TABLE IF NOT EXISTS rooms (
  code text PRIMARY KEY,
  created_at timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS participants (
  id text PRIMARY KEY,
  room_code text NOT NULL,
  seq serial NOT NULL,
  name text NOT NULL,
  audio_on boolean DEFAULT true NOT NULL,
  video_on boolean DEFAULT true NOT NULL,
  hand boolean DEFAULT false NOT NULL,
  sharing boolean DEFAULT false NOT NULL,
  last_seen timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS participants_room_idx ON participants (room_code);

CREATE TABLE IF NOT EXISTS signals (
  id serial PRIMARY KEY,
  room_code text NOT NULL,
  from_id text NOT NULL,
  to_id text NOT NULL,
  type text NOT NULL,
  payload text NOT NULL,
  created_at timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS signals_to_idx ON signals (to_id, id);

CREATE TABLE IF NOT EXISTS messages (
  id serial PRIMARY KEY,
  room_code text NOT NULL,
  sender_id text NOT NULL,
  name text NOT NULL,
  text text NOT NULL,
  created_at timestamp DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_room_idx ON messages (room_code, id);
`;

let promise: Promise<void> | null = null;

export function ensureSchema(): Promise<void> {
  promise ??= pool.query(DDL).then(() => undefined);
  // A failed attempt must not be cached forever; the next call can retry.
  promise.catch(() => {
    promise = null;
  });
  return promise;
}
