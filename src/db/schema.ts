import {
  boolean,
  index,
  pgTable,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export const rooms = pgTable("rooms", {
  code: text("code").primaryKey(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const participants = pgTable(
  "participants",
  {
    id: text("id").primaryKey(),
    roomCode: text("room_code").notNull(),
    // Monotonic join order; the newer participant always initiates the WebRTC offer.
    seq: serial("seq").notNull(),
    name: text("name").notNull(),
    audioOn: boolean("audio_on").notNull().default(true),
    videoOn: boolean("video_on").notNull().default(true),
    hand: boolean("hand").notNull().default(false),
    sharing: boolean("sharing").notNull().default(false),
    lastSeen: timestamp("last_seen").defaultNow().notNull(),
  },
  (t) => [index("participants_room_idx").on(t.roomCode)],
);

export const signals = pgTable(
  "signals",
  {
    id: serial("id").primaryKey(),
    roomCode: text("room_code").notNull(),
    fromId: text("from_id").notNull(),
    toId: text("to_id").notNull(),
    type: text("type").notNull(),
    payload: text("payload").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("signals_to_idx").on(t.toId, t.id)],
);

export const messages = pgTable(
  "messages",
  {
    id: serial("id").primaryKey(),
    roomCode: text("room_code").notNull(),
    senderId: text("sender_id").notNull(),
    name: text("name").notNull(),
    text: text("text").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => [index("messages_room_idx").on(t.roomCode, t.id)],
);

export const MAX_PARTICIPANTS = 8;
