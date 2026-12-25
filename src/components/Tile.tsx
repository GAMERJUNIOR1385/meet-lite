"use client";

import { useEffect, useRef } from "react";
import Icon from "./Icon";

const COLORS = [
  "bg-rose-600",
  "bg-indigo-600",
  "bg-emerald-600",
  "bg-amber-600",
  "bg-sky-600",
  "bg-fuchsia-600",
  "bg-teal-600",
  "bg-orange-600",
];

function colorFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

export type TileProps = {
  stream: MediaStream | null;
  name: string;
  local?: boolean;
  audioOn: boolean;
  videoOn: boolean;
  hand?: boolean;
  sharing?: boolean;
  className?: string;
};

export default function Tile({
  stream,
  name,
  local,
  audioOn,
  videoOn,
  hand,
  sharing,
  className = "",
}: TileProps) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (el && el.srcObject !== stream) {
      el.srcObject = stream;
      if (stream) el.play().catch(() => {});
    }
  }, [stream]);

  const showVideo = !!stream && (videoOn || !!sharing);
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? "?";

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-[#3c4043] ${className}`}
      data-testid="tile"
    >
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={!!local}
        className={`h-full w-full ${sharing ? "object-contain bg-black" : "object-cover"} ${
          local && !sharing ? "-scale-x-100" : ""
        } ${showVideo ? "" : "hidden"}`}
      />
      {!showVideo && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className={`flex h-20 w-20 items-center justify-center rounded-full text-3xl font-medium text-white sm:h-24 sm:w-24 sm:text-4xl ${colorFor(
              name,
            )}`}
          >
            {initial}
          </div>
        </div>
      )}

      <div className="absolute bottom-2 start-2 flex max-w-[85%] items-center gap-1.5 rounded-lg bg-black/55 px-2.5 py-1 text-sm text-white">
        {!audioOn && <Icon name="micOff" className="h-4 w-4 shrink-0 text-red-400" />}
        <span className="truncate">
          {local ? `${name} (شما)` : name}
          {sharing ? " · در حال ارائه" : ""}
        </span>
      </div>

      {hand && (
        <div className="absolute end-2 top-2 rounded-full bg-amber-400 px-2 py-1 text-lg leading-none shadow">
          ✋
        </div>
      )}
    </div>
  );
}
