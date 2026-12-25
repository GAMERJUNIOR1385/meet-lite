"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Icon from "./Icon";
import Tile from "./Tile";

type Props = {
  code: string;
  notice?: string;
  onJoin: (info: {
    name: string;
    stream: MediaStream | null;
    audioOn: boolean;
    videoOn: boolean;
  }) => void;
};

async function acquireMedia(): Promise<{ stream: MediaStream | null; error: string }> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return {
      stream: null,
      error: "مرورگر شما دسترسی به دوربین/میکروفون را پشتیبانی نمی‌کند (یا صفحه با HTTPS باز نشده است).",
    };
  }
  const attempts: MediaStreamConstraints[] = [
    { video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: { echoCancellation: true, noiseSuppression: true } },
    { video: false, audio: true },
    { video: true, audio: false },
  ];
  for (const c of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(c);
      let error = "";
      if (stream.getVideoTracks().length === 0) error = "دوربین در دسترس نیست؛ فقط با صدا وارد می‌شوید.";
      if (stream.getAudioTracks().length === 0) error = "میکروفون در دسترس نیست؛ دیگران صدای شما را نمی‌شنوند.";
      return { stream, error };
    } catch {
      /* try next */
    }
  }
  return {
    stream: null,
    error: "دسترسی به دوربین و میکروفون داده نشد. می‌توانید به‌صورت شنونده وارد شوید.",
  };
}

export default function Lobby({ code, notice, onJoin }: Props) {
  const [name, setName] = useState("");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [mediaError, setMediaError] = useState("");
  const [loading, setLoading] = useState(true);
  const [audioOn, setAudioOn] = useState(true);
  const [videoOn, setVideoOn] = useState(true);
  const handedOff = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const saved = localStorage.getItem("meet-name");
    if (saved) setName(saved);

    let cancelled = false;
    acquireMedia().then(({ stream: s, error }) => {
      if (cancelled) {
        s?.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = s;
      setStream(s);
      setMediaError(error);
      setLoading(false);
      if (s && s.getAudioTracks().length === 0) setAudioOn(false);
      if (s && s.getVideoTracks().length === 0) setVideoOn(false);
    });
    return () => {
      cancelled = true;
      if (!handedOff.current) streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const hasAudio = !!stream && stream.getAudioTracks().length > 0;
  const hasVideo = !!stream && stream.getVideoTracks().length > 0;

  function toggle(kind: "audio" | "video") {
    if (!stream) return;
    if (kind === "audio" && hasAudio) {
      const next = !audioOn;
      stream.getAudioTracks().forEach((t) => (t.enabled = next));
      setAudioOn(next);
    }
    if (kind === "video" && hasVideo) {
      const next = !videoOn;
      stream.getVideoTracks().forEach((t) => (t.enabled = next));
      setVideoOn(next);
    }
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    localStorage.setItem("meet-name", n);
    handedOff.current = true;
    stream?.getAudioTracks().forEach((t) => (t.enabled = audioOn));
    stream?.getVideoTracks().forEach((t) => (t.enabled = videoOn));
    onJoin({ name: n, stream, audioOn: hasAudio && audioOn, videoOn: hasVideo && videoOn });
  }

  const roundBtn = (on: boolean, disabled: boolean) =>
    `flex h-12 w-12 items-center justify-center rounded-full border transition ${
      disabled
        ? "cursor-not-allowed border-slate-600 bg-slate-700 text-slate-400"
        : on
          ? "border-white/40 bg-black/30 text-white hover:bg-black/50"
          : "border-red-600 bg-red-600 text-white hover:bg-red-700"
    }`;

  return (
    <main className="flex min-h-screen flex-col bg-white">
      <header className="flex items-center justify-between px-5 py-4 sm:px-10">
        <Link href="/" className="flex items-center gap-2 text-xl font-semibold text-slate-700">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Icon name="video" className="h-5 w-5" />
          </span>
          میت‌لایت
        </Link>
      </header>

      <section className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-5 pb-12 lg:grid-cols-[1.4fr_1fr]">
        <div className="relative">
          <Tile
            stream={stream}
            name={name || "شما"}
            local
            audioOn={audioOn && hasAudio}
            videoOn={videoOn && hasVideo}
            className="aspect-video w-full !rounded-2xl"
          />
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-[#3c4043]/90 text-white">
              در حال دسترسی به دوربین و میکروفون...
            </div>
          )}
          <div className="absolute inset-x-0 bottom-12 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => toggle("audio")}
              disabled={!hasAudio}
              className={roundBtn(audioOn && hasAudio, !hasAudio)}
              aria-label="میکروفون"
            >
              <Icon name={audioOn && hasAudio ? "mic" : "micOff"} />
            </button>
            <button
              type="button"
              onClick={() => toggle("video")}
              disabled={!hasVideo}
              className={roundBtn(videoOn && hasVideo, !hasVideo)}
              aria-label="دوربین"
            >
              <Icon name={videoOn && hasVideo ? "video" : "videoOff"} />
            </button>
          </div>
        </div>

        <form onSubmit={join} className="flex flex-col items-center gap-5 text-center lg:items-stretch lg:text-start">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">آماده ورود هستید؟</h1>
            <p className="mt-2 text-sm text-slate-500">
              کد جلسه: <span dir="ltr" className="font-mono text-slate-700">{code}</span>
            </p>
          </div>

          {notice && (
            <p className="w-full rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{notice}</p>
          )}
          {mediaError && (
            <p className="w-full rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">{mediaError}</p>
          )}

          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            placeholder="نام شما"
            className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
            autoFocus
          />
          <button
            type="submit"
            disabled={!name.trim() || loading}
            className="w-full rounded-full bg-emerald-600 px-6 py-3.5 font-medium text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300"
          >
            همین حالا بپیوند
          </button>
        </form>
      </section>
    </main>
  );
}
