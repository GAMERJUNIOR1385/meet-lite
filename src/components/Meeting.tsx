"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Icon, { type IconName } from "./Icon";
import Tile from "./Tile";

type P = {
  id: string;
  name: string;
  seq: number;
  audioOn: boolean;
  videoOn: boolean;
  hand: boolean;
  sharing: boolean;
};
type Msg = { id: number; senderId: string; name: string; text: string; createdAt: string };
type Sig = { id: number; fromId: string; type: "offer" | "answer" | "candidate"; payload: string };
type PeerEntry = {
  pc: RTCPeerConnection;
  remote: MediaStream;
  pending: RTCIceCandidateInit[];
  initiator: boolean;
};
type Panel = null | "chat" | "people";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
];

type Props = {
  code: string;
  name: string;
  stream: MediaStream | null;
  audioOn: boolean;
  videoOn: boolean;
  onExit: (reason?: string) => void;
};

function CtrlBtn({
  icon,
  label,
  onClick,
  off,
  active,
  disabled,
  badge,
}: {
  icon: IconName | "hand";
  label: string;
  onClick: () => void;
  off?: boolean;
  active?: boolean;
  disabled?: boolean;
  badge?: number;
}) {
  const style = disabled
    ? "bg-[#3c4043]/50 text-slate-500 cursor-not-allowed"
    : off
      ? "bg-red-600 text-white hover:bg-red-700"
      : active
        ? "bg-emerald-200 text-emerald-900 hover:bg-emerald-300"
        : "bg-[#3c4043] text-white hover:bg-[#4a4d51]";
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full transition ${style}`}
    >
      {icon === "hand" ? <span className="text-xl leading-none">✋</span> : <Icon name={icon} />}
      {!!badge && badge > 0 && (
        <span className="absolute -end-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-500 px-1 text-xs font-medium text-white">
          {badge > 9 ? "9+" : badge}
        </span>
      )}
    </button>
  );
}

export default function Meeting({ code, name, stream, audioOn: initAudio, videoOn: initVideo, onExit }: Props) {
  const [participants, setParticipants] = useState<P[]>([]);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [myId, setMyId] = useState("");
  const [joined, setJoined] = useState(false);
  const [conn, setConn] = useState<"ok" | "reconnecting">("ok");
  const [audioOn, setAudioOn] = useState(initAudio);
  const [videoOn, setVideoOn] = useState(initVideo);
  const [hand, setHand] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [unread, setUnread] = useState(0);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [clock, setClock] = useState("");

  const peersRef = useRef(new Map<string, PeerEntry>());
  const pidRef = useRef("");
  const seqRef = useRef(0);
  const sinceRef = useRef(0);
  const msgSinceRef = useRef(0);
  const screenRef = useRef<MediaStream | null>(null);
  const sendChain = useRef<Promise<unknown>>(Promise.resolve());
  const flagsRef = useRef({ audioOn: initAudio, videoOn: initVideo, hand: false, sharing: false });
  const panelRef = useRef<Panel>(null);
  const onExitRef = useRef(onExit);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onExitRef.current = onExit;
  }, [onExit]);

  const hasAudio = !!stream && stream.getAudioTracks().length > 0;
  const hasVideo = !!stream && stream.getVideoTracks().length > 0;

  const localTrack = useCallback(
    (kind: "audio" | "video") => {
      if (kind === "audio") return stream?.getAudioTracks()[0] ?? null;
      return screenRef.current?.getVideoTracks()[0] ?? stream?.getVideoTracks()[0] ?? null;
    },
    [stream],
  );

  const attachLocal = useCallback(
    (pc: RTCPeerConnection) => {
      for (const t of pc.getTransceivers()) {
        if (t.currentDirection === "stopped") continue;
        const kind = t.receiver.track.kind as "audio" | "video";
        t.direction = "sendrecv";
        t.sender.replaceTrack(localTrack(kind)).catch(() => {});
      }
    },
    [localTrack],
  );

  const replaceVideo = useCallback(() => {
    const track = localTrack("video");
    peersRef.current.forEach(({ pc }) => {
      pc.getTransceivers()
        .filter((t) => t.receiver.track.kind === "video" && t.currentDirection !== "stopped")
        .forEach((t) => t.sender.replaceTrack(track).catch(() => {}));
    });
  }, [localTrack]);

  // ---- main lifecycle: join, poll, WebRTC negotiation ----
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const peers = peersRef.current;

    const leaveRequest = (pid: string) => {
      if (!pid) return;
      fetch(`/api/rooms/${code}/leave`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pid }),
        keepalive: true,
      }).catch(() => {});
    };

    const send = (to: string, type: string, payload: string) => {
      const from = pidRef.current;
      sendChain.current = sendChain.current.then(() =>
        fetch(`/api/rooms/${code}/signal`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ from, to, type, payload }),
        }).catch(() => {}),
      );
    };

    const closePeer = (id: string) => {
      const e = peers.get(id);
      if (!e) return;
      e.pc.onicecandidate = null;
      e.pc.ontrack = null;
      e.pc.onconnectionstatechange = null;
      try {
        e.pc.close();
      } catch {
        /* ignore */
      }
      peers.delete(id);
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    };

    const createPeer = (id: string, initiator: boolean): PeerEntry => {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const remote = new MediaStream();
      const entry: PeerEntry = { pc, remote, pending: [], initiator };
      pc.onicecandidate = (ev) => {
        if (ev.candidate) send(id, "candidate", JSON.stringify(ev.candidate.toJSON()));
      };
      pc.ontrack = (ev) => {
        if (!remote.getTracks().includes(ev.track)) remote.addTrack(ev.track);
      };
      pc.onconnectionstatechange = () => {
        // The initiator re-dials on the next poll if the link failed for good.
        if (pc.connectionState === "failed" && peers.get(id) === entry && entry.initiator) {
          closePeer(id);
        }
      };
      peers.set(id, entry);
      setRemoteStreams((prev) => ({ ...prev, [id]: remote }));
      return entry;
    };

    const flushPending = async (entry: PeerEntry) => {
      const list = entry.pending.splice(0);
      for (const c of list) await entry.pc.addIceCandidate(c).catch(() => {});
    };

    const callPeer = async (id: string) => {
      const entry = createPeer(id, true);
      const pc = entry.pc;
      pc.addTransceiver("audio", { direction: "sendrecv" });
      pc.addTransceiver("video", { direction: "sendrecv" });
      attachLocal(pc);
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      send(id, "offer", JSON.stringify(pc.localDescription));
    };

    const handleSignal = async (s: Sig) => {
      if (s.type === "offer") {
        if (peers.has(s.fromId)) closePeer(s.fromId);
        const entry = createPeer(s.fromId, false);
        const pc = entry.pc;
        await pc.setRemoteDescription(JSON.parse(s.payload));
        attachLocal(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        send(s.fromId, "answer", JSON.stringify(pc.localDescription));
        await flushPending(entry);
      } else if (s.type === "answer") {
        const entry = peers.get(s.fromId);
        if (!entry || entry.pc.signalingState !== "have-local-offer") return;
        await entry.pc.setRemoteDescription(JSON.parse(s.payload));
        await flushPending(entry);
      } else if (s.type === "candidate") {
        const entry = peers.get(s.fromId);
        if (!entry) return;
        const cand = JSON.parse(s.payload) as RTCIceCandidateInit;
        if (entry.pc.remoteDescription) await entry.pc.addIceCandidate(cand).catch(() => {});
        else entry.pending.push(cand);
      }
    };

    const doJoin = async () => {
      const res = await fetch(`/api/rooms/${code}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, pid: pidRef.current || undefined, ...flagsRef.current }),
      });
      const data = (await res.json().catch(() => ({}))) as { pid?: string; seq?: number; error?: string };
      if (!res.ok || !data.pid || data.seq === undefined) {
        throw new Error(data.error || "ورود به جلسه ناموفق بود");
      }
      return { pid: data.pid, seq: data.seq };
    };

    const applyJoin = (d: { pid: string; seq: number }) => {
      pidRef.current = d.pid;
      seqRef.current = d.seq;
      sinceRef.current = 0;
      setMyId(d.pid);
    };

    const poll = async () => {
      if (cancelled) return;
      try {
        const qs = new URLSearchParams({
          pid: pidRef.current,
          since: String(sinceRef.current),
          msgSince: String(msgSinceRef.current),
        });
        const res = await fetch(`/api/rooms/${code}/poll?${qs}`, { cache: "no-store" });
        if (!res.ok) throw new Error("poll failed");
        const data = (await res.json()) as {
          gone?: boolean;
          participants: P[];
          signals: Sig[];
          messages: Msg[];
        };
        if (cancelled) return;

        if (data.gone) {
          // Timed out on the server (e.g. a long network drop): rebuild everything.
          [...peers.keys()].forEach(closePeer);
          const d = await doJoin();
          if (cancelled) {
            leaveRequest(d.pid);
            return;
          }
          applyJoin(d);
        } else {
          for (const s of data.signals) {
            sinceRef.current = Math.max(sinceRef.current, s.id);
            try {
              await handleSignal(s);
            } catch (err) {
              console.error("signal error", err);
            }
          }
          setParticipants(data.participants);

          const ids = new Set(data.participants.map((p) => p.id));
          for (const p of data.participants) {
            if (p.id !== pidRef.current && !peers.has(p.id) && p.seq < seqRef.current) {
              callPeer(p.id).catch((err) => console.error("call error", err));
            }
          }
          for (const id of [...peers.keys()]) if (!ids.has(id)) closePeer(id);

          if (data.messages.length) {
            msgSinceRef.current = Math.max(msgSinceRef.current, ...data.messages.map((m) => m.id));
            setMessages((prev) => {
              const seen = new Set(prev.map((m) => m.id));
              return [...prev, ...data.messages.filter((m) => !seen.has(m.id))];
            });
            if (panelRef.current !== "chat") {
              const n = data.messages.filter((m) => m.senderId !== pidRef.current).length;
              if (n) setUnread((u) => u + n);
            }
          }
        }
        setConn("ok");
      } catch {
        setConn("reconnecting");
      }
      if (!cancelled) timer = setTimeout(poll, 1000);
    };

    const onPageHide = () => leaveRequest(pidRef.current);
    window.addEventListener("pagehide", onPageHide);

    doJoin()
      .then((d) => {
        if (cancelled) {
          leaveRequest(d.pid);
          return;
        }
        applyJoin(d);
        setJoined(true);
        poll();
      })
      .catch((err: Error) => {
        if (!cancelled) {
          stream?.getTracks().forEach((t) => t.stop());
          onExitRef.current(err.message);
        }
      });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener("pagehide", onPageHide);
      [...peers.keys()].forEach(closePeer);
      leaveRequest(pidRef.current);
    };
  }, [code, name, stream, attachLocal]);

  // ---- push my status (mic/cam/hand/sharing) ----
  useEffect(() => {
    flagsRef.current = { audioOn, videoOn, hand, sharing };
    if (!joined || !pidRef.current) return;
    fetch(`/api/rooms/${code}/state`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pid: pidRef.current, audioOn, videoOn, hand, sharing }),
    }).catch(() => {});
  }, [audioOn, videoOn, hand, sharing, joined, code]);

  useEffect(() => {
    panelRef.current = panel;
    if (panel === "chat") setUnread(0);
  }, [panel]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, panel]);

  useEffect(() => {
    const tick = () =>
      setClock(new Date().toLocaleTimeString("fa-IR", { hour: "2-digit", minute: "2-digit" }));
    tick();
    const i = setInterval(tick, 15000);
    return () => clearInterval(i);
  }, []);

  // ---- actions ----
  const toggleMic = () => {
    if (!hasAudio) return;
    const next = !audioOn;
    stream?.getAudioTracks().forEach((t) => (t.enabled = next));
    setAudioOn(next);
  };

  const toggleCam = () => {
    if (!hasVideo) return;
    const next = !videoOn;
    stream?.getVideoTracks().forEach((t) => (t.enabled = next));
    setVideoOn(next);
  };

  const stopShare = () => {
    screenRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current = null;
    replaceVideo();
    setScreenStream(null);
    setSharing(false);
  };

  const startShare = async () => {
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      screenRef.current = s;
      s.getVideoTracks()[0].addEventListener("ended", stopShare);
      replaceVideo();
      setScreenStream(s);
      setSharing(true);
    } catch {
      /* user cancelled */
    }
  };

  const canShare = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia;

  const sendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !pidRef.current) return;
    setDraft("");
    fetch(`/api/rooms/${code}/message`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pid: pidRef.current, text }),
    }).catch(() => {});
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/room/${code}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("لینک جلسه:", `${window.location.origin}/room/${code}`);
    }
  };

  const leave = () => {
    stopShareSilently();
    stream?.getTracks().forEach((t) => t.stop());
    onExit();
  };

  function stopShareSilently() {
    screenRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current = null;
  }

  // ---- layout ----
  const others = participants.filter((p) => p.id !== myId);
  const tiles = [
    {
      key: "me",
      local: true,
      stream: sharing ? screenStream : stream,
      name,
      audioOn: audioOn && hasAudio,
      videoOn: videoOn && hasVideo,
      hand,
      sharing,
    },
    ...others.map((p) => ({
      key: p.id,
      local: false,
      stream: remoteStreams[p.id] ?? null,
      name: p.name,
      audioOn: p.audioOn,
      videoOn: p.videoOn,
      hand: p.hand,
      sharing: p.sharing,
    })),
  ];
  const presenter = tiles.find((t) => t.sharing);
  const n = tiles.length;
  const gridCols =
    n === 1
      ? "grid-cols-1"
      : n === 2
        ? "grid-cols-1 sm:grid-cols-2"
        : n <= 4
          ? "grid-cols-2"
          : n <= 6
            ? "grid-cols-2 lg:grid-cols-3"
            : "grid-cols-2 lg:grid-cols-4";
  const total = participants.length || 1;
  const fa = (x: number) => x.toLocaleString("fa-IR");

  return (
    <main className="flex h-screen flex-col bg-[#202124] text-white" style={{ height: "100dvh" }}>
      {conn === "reconnecting" && (
        <div className="bg-amber-500 px-4 py-1.5 text-center text-sm text-black">
          ارتباط با سرور قطع شد؛ در حال تلاش مجدد...
        </div>
      )}

      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 min-w-0 flex-1 p-3">
          {presenter ? (
            <div className="flex h-full flex-col gap-3 lg:flex-row">
              {(() => {
                const { key, ...rest } = presenter;
                return <Tile key={key} {...rest} className="min-h-0 flex-1" />;
              })()}
              <div className="flex shrink-0 gap-3 overflow-auto lg:w-56 lg:flex-col">
                {tiles
                  .filter((t) => t.key !== presenter.key)
                  .map(({ key, ...t }) => (
                    <Tile key={key} {...t} className="aspect-video w-44 shrink-0 lg:w-full" />
                  ))}
              </div>
            </div>
          ) : (
            <div className={`grid h-full auto-rows-fr gap-3 ${gridCols}`}>
              {tiles.map(({ key, ...t }) => (
                <Tile key={key} {...t} className="min-h-0" />
              ))}
            </div>
          )}
        </div>

        {panel && (
          <aside className="fixed inset-0 z-40 flex flex-col bg-white text-slate-900 lg:static lg:m-3 lg:ms-0 lg:w-96 lg:rounded-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-medium">
                {panel === "chat" ? "پیام‌های جلسه" : `شرکت‌کنندگان (${fa(total)})`}
              </h2>
              <button
                onClick={() => setPanel(null)}
                className="rounded-full p-2 text-slate-600 hover:bg-slate-100"
                aria-label="بستن"
              >
                <Icon name="close" className="h-5 w-5" />
              </button>
            </div>

            {panel === "chat" ? (
              <>
                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                  {messages.length === 0 && (
                    <p className="mt-10 text-center text-sm text-slate-500">
                      هنوز پیامی ارسال نشده است. پیام‌ها فقط برای حاضران جلسه نمایش داده می‌شوند.
                    </p>
                  )}
                  {messages.map((m) => {
                    const mine = m.senderId === myId;
                    return (
                      <div key={m.id} className={mine ? "text-end" : "text-start"}>
                        <div className="mb-1 text-xs text-slate-500">
                          {mine ? "شما" : m.name} ·{" "}
                          {new Date(m.createdAt).toLocaleTimeString("fa-IR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </div>
                        <div
                          dir="auto"
                          className={`inline-block max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-start text-sm ${
                            mine ? "bg-emerald-100" : "bg-slate-100"
                          }`}
                        >
                          {m.text}
                        </div>
                      </div>
                    );
                  })}
                  <div ref={chatEndRef} />
                </div>
                <form onSubmit={sendMessage} className="flex items-center gap-2 border-t border-slate-200 p-3">
                  <input
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    dir="auto"
                    maxLength={1000}
                    placeholder="ارسال پیام به همه"
                    className="flex-1 rounded-full bg-slate-100 px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-emerald-300"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="flex h-10 w-10 items-center justify-center rounded-full text-emerald-700 hover:bg-emerald-50 disabled:text-slate-300"
                    aria-label="ارسال"
                  >
                    <Icon name="send" className="h-5 w-5 -scale-x-100" />
                  </button>
                </form>
              </>
            ) : (
              <ul className="flex-1 divide-y divide-slate-100 overflow-y-auto">
                {tiles.map((t) => (
                  <li key={t.key} className="flex items-center gap-3 px-5 py-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 font-medium text-slate-700">
                      {Array.from(t.name)[0]?.toUpperCase()}
                    </span>
                    <span className="flex-1 truncate">
                      {t.name}
                      {t.local ? " (شما)" : ""}
                    </span>
                    {t.hand && <span>✋</span>}
                    {t.sharing && <Icon name="screen" className="h-5 w-5 text-emerald-600" />}
                    <Icon
                      name={t.audioOn ? "mic" : "micOff"}
                      className={`h-5 w-5 ${t.audioOn ? "text-slate-500" : "text-red-500"}`}
                    />
                  </li>
                ))}
              </ul>
            )}
          </aside>
        )}
      </div>

      <footer className="flex items-center justify-center gap-3 px-3 py-3 md:justify-between md:px-6">
        <div className="hidden min-w-0 items-center gap-3 md:flex md:w-1/4">
          <span className="text-lg tabular-nums">{clock}</span>
          <span className="text-slate-500">|</span>
          <button
            onClick={copyLink}
            className="flex items-center gap-2 truncate rounded-lg px-2 py-1 text-sm text-slate-300 hover:bg-white/10"
            title="کپی لینک جلسه"
          >
            <span dir="ltr" className="truncate font-mono">{code}</span>
            <Icon name="copy" className="h-4 w-4 shrink-0" />
            {copied && <span className="text-emerald-400">کپی شد</span>}
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <CtrlBtn
            icon={audioOn && hasAudio ? "mic" : "micOff"}
            label={audioOn ? "قطع میکروفون" : "وصل میکروفون"}
            onClick={toggleMic}
            off={!audioOn || !hasAudio}
            disabled={!hasAudio}
          />
          <CtrlBtn
            icon={videoOn && hasVideo ? "video" : "videoOff"}
            label={videoOn ? "خاموش کردن دوربین" : "روشن کردن دوربین"}
            onClick={toggleCam}
            off={!videoOn || !hasVideo}
            disabled={!hasVideo}
          />
          <CtrlBtn
            icon="screen"
            label={sharing ? "توقف اشتراک صفحه" : "اشتراک صفحه"}
            onClick={sharing ? stopShare : startShare}
            active={sharing}
            disabled={!canShare}
          />
          <CtrlBtn icon="hand" label="بالا بردن دست" onClick={() => setHand((h) => !h)} active={hand} />
          <button
            type="button"
            onClick={leave}
            title="ترک جلسه"
            aria-label="ترک جلسه"
            className="flex h-12 w-16 shrink-0 items-center justify-center rounded-full bg-red-600 text-white transition hover:bg-red-700"
          >
            <Icon name="callEnd" />
          </button>
        </div>

        <div className="flex items-center justify-end gap-2 md:w-1/4">
          <CtrlBtn
            icon="people"
            label="شرکت‌کنندگان"
            onClick={() => setPanel((p) => (p === "people" ? null : "people"))}
            active={panel === "people"}
            badge={total}
          />
          <CtrlBtn
            icon="chat"
            label="چت"
            onClick={() => setPanel((p) => (p === "chat" ? null : "chat"))}
            active={panel === "chat"}
            badge={unread}
          />
        </div>
      </footer>
    </main>
  );
}
