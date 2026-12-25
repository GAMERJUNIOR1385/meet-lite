import Link from "next/link";
import RoomClient from "@/components/RoomClient";
import { validCode } from "@/lib/room";

export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const normalized = decodeURIComponent(code).toLowerCase();

  if (!validCode(normalized)) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
        <h1 className="text-2xl font-semibold">کد جلسه نامعتبر است</h1>
        <Link href="/" className="rounded-full bg-emerald-600 px-6 py-3 text-white">
          بازگشت به صفحه اصلی
        </Link>
      </main>
    );
  }

  return <RoomClient code={normalized} />;
}
