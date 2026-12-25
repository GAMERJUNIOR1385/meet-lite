"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Lobby from "./Lobby";
import Meeting from "./Meeting";

type JoinInfo = {
  name: string;
  stream: MediaStream | null;
  audioOn: boolean;
  videoOn: boolean;
};

export default function RoomClient({ code }: { code: string }) {
  const router = useRouter();
  const [info, setInfo] = useState<JoinInfo | null>(null);
  const [notice, setNotice] = useState("");

  if (!info) {
    return <Lobby code={code} notice={notice} onJoin={(i) => { setNotice(""); setInfo(i); }} />;
  }

  return (
    <Meeting
      code={code}
      {...info}
      onExit={(reason) => {
        setInfo(null);
        if (reason) setNotice(reason);
        else router.push("/");
      }}
    />
  );
}
