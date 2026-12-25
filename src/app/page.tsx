"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Icon from "@/components/Icon";

function extractCode(input: string) {
  const v = input.trim().toLowerCase();
  const m = v.match(/room\/([a-z0-9-]{3,40})/);
  if (m) return m[1];
  return v.replace(/[^a-z0-9-]/g, "");
}

export default function Home() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function createMeeting() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/rooms", { method: "POST" });
      const data = (await res.json()) as { code: string };
      router.push(`/room/${data.code}`);
    } catch {
      setError("ساخت جلسه ناموفق بود. دوباره تلاش کنید.");
      setBusy(false);
    }
  }

  function joinMeeting(e: React.FormEvent) {
    e.preventDefault();
    const c = extractCode(code);
    if (c.length < 3) {
      setError("کد یا لینک جلسه را درست وارد کنید.");
      return;
    }
    router.push(`/room/${c}`);
  }

  return (
    <main className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between px-5 py-4 sm:px-10">
        <div className="flex items-center gap-2 text-xl font-semibold text-slate-700">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
            <Icon name="video" className="h-5 w-5" />
          </span>
          میت‌لایت
        </div>
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs text-emerald-700">
          نمونه اولیه
        </span>
      </header>

      <section className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-12 px-5 pb-16 pt-6 sm:px-10 lg:grid-cols-2">
        <div>
          <h1 className="text-3xl font-bold leading-snug text-slate-900 sm:text-5xl sm:leading-tight">
            تماس ویدیویی گروهی،
            <br />
            <span className="text-emerald-600">ساده و سریع</span>
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-8 text-slate-600">
            با یک کلیک جلسه بسازید، لینک را برای دیگران بفرستید و تا ۸ نفر با هم صحبت کنید. اشتراک
            صفحه، چت متنی و بالا بردن دست هم دارد.
          </p>

          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
            <button
              onClick={createMeeting}
              disabled={busy}
              className="flex items-center justify-center gap-2 rounded-full bg-emerald-600 px-6 py-3.5 font-medium text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
            >
              <Icon name="plus" className="h-5 w-5" />
              {busy ? "در حال ساخت..." : "جلسه جدید"}
            </button>

            <form onSubmit={joinMeeting} className="flex flex-1 items-center gap-2">
              <div className="relative flex-1">
                <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-slate-400">
                  <Icon name="keyboard" className="h-5 w-5" />
                </span>
                <input
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value);
                    setError("");
                  }}
                  dir="ltr"
                  placeholder="کد یا لینک جلسه"
                  className="w-full rounded-full border border-slate-300 py-3.5 ps-11 pe-4 text-left outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                />
              </div>
              <button
                type="submit"
                disabled={code.trim().length < 3}
                className="rounded-full px-4 py-3 font-medium text-emerald-700 transition hover:bg-emerald-50 disabled:text-slate-400 disabled:hover:bg-transparent"
              >
                ورود
              </button>
            </form>
          </div>
          {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

          <ul className="mt-10 grid gap-3 text-sm text-slate-600 sm:grid-cols-2">
            {[
              "تماس صوتی و تصویری چندنفره (WebRTC)",
              "اشتراک‌گذاری صفحه نمایش",
              "چت متنی درون جلسه",
              "بدون نیاز به ثبت‌نام",
            ].map((t) => (
              <li key={t} className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="relative mx-auto w-full max-w-md" aria-hidden="true">
          <div className="grid grid-cols-2 gap-3 rounded-3xl bg-[#202124] p-3 shadow-2xl">
            {[
              ["ن", "bg-rose-600", "نیلوفر"],
              ["ا", "bg-indigo-600", "امیر"],
              ["س", "bg-emerald-600", "سارا"],
              ["ر", "bg-amber-600", "رضا"],
            ].map(([c, color, n]) => (
              <div
                key={n}
                className="relative flex aspect-video items-center justify-center rounded-2xl bg-[#3c4043]"
              >
                <div
                  className={`flex h-14 w-14 items-center justify-center rounded-full text-2xl text-white ${color}`}
                >
                  {c}
                </div>
                <span className="absolute bottom-2 start-2 rounded-md bg-black/50 px-2 py-0.5 text-xs text-white">
                  {n}
                </span>
              </div>
            ))}
            <div className="col-span-2 flex items-center justify-center gap-3 py-1">
              {(["mic", "video", "screen"] as const).map((i) => (
                <span
                  key={i}
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-[#3c4043] text-white"
                >
                  <Icon name={i} className="h-5 w-5" />
                </span>
              ))}
              <span className="flex h-10 w-14 items-center justify-center rounded-full bg-red-600 text-white">
                <Icon name="callEnd" className="h-5 w-5" />
              </span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
