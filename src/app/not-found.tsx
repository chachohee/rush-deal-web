import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex-1 flex flex-col items-center justify-center px-4 py-24 text-center">
      <h1 className="text-xl font-bold tracking-tight mb-2">페이지를 찾을 수 없습니다</h1>
      <p className="text-sm text-zinc-500 mb-6">주소가 바뀌었거나 없는 페이지입니다.</p>
      <Link
        href="/timedeals"
        className="px-8 py-2.5 bg-gray-900 text-white text-sm font-semibold hover:bg-gray-700 transition-colors"
      >
        타임딜 보러가기
      </Link>
    </main>
  );
}
