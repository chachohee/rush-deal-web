"use client";

import { useEffect } from "react";

/** 화면을 그리다 예상하지 못한 오류가 났을 때 보인다. */
export default function ErrorPage({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main role="alert" className="flex-1 flex flex-col items-center justify-center px-4 py-24 text-center">
      <h1 className="text-xl font-bold tracking-tight mb-2">화면을 표시하지 못했습니다</h1>
      <p className="text-sm text-zinc-500 mb-6">잠시 후 다시 시도해주세요.</p>
      <button
        type="button"
        onClick={() => unstable_retry()}
        className="px-8 py-2.5 bg-gray-900 text-white text-sm font-semibold hover:bg-gray-700 transition-colors"
      >
        다시 시도
      </button>
    </main>
  );
}
