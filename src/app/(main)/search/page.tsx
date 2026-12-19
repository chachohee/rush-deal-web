"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import api from "@/lib/axios";
import LoadError from "@/components/ui/LoadError";
import Highlight from "@/components/timedeal/Highlight";
import TimeDealCard from "@/components/timedeal/TimeDealCard";
import type { TimeDealSummary } from "@/types";

type SearchHit = TimeDealSummary & { highlights?: Record<string, string[]> };

const PAGE_SIZE = 12;

const FIELD_LABEL: Record<string, string> = {
  title: "타임딜명",
  productName: "상품명",
  companyName: "회사명",
  description: "설명",
};

// useSearchParams 를 쓰는 부분은 Suspense 안에 있어야 배포용 빌드가 된다
export default function SearchPage() {
  return (
    <Suspense fallback={null}>
      <SearchResults />
    </Suspense>
  );
}

function SearchResults() {
  const searchParams = useSearchParams();
  const q = (searchParams.get("q") ?? "").trim();

  const {
    data,
    isLoading,
    isError,
    refetch,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["timedeal-search", q],
    queryFn: async ({ pageParam = 0 }) => {
      const params = new URLSearchParams({
        q,
        page: String(pageParam),
        size: String(PAGE_SIZE),
      });
      const res = await api.get(`/api/v1/timedeals/search?${params}`);
      return res.data;
    },
    getNextPageParam: (lastPage) => {
      const page = lastPage?.data ?? lastPage;
      if (page?.last) return undefined;
      const current = page?.number ?? page?.pageable?.pageNumber ?? 0;
      return current + 1;
    },
    initialPageParam: 0,
    enabled: !!q,
  });

  const results: SearchHit[] = data?.pages.flatMap(
    (p) => p?.content ?? p?.data?.content ?? []
  ) ?? [];

  const totalElements: number =
    data?.pages[0]?.totalElements ??
    data?.pages[0]?.data?.totalElements ??
    results.length;

  const loadFailed = isError && !data;

  return (
    <div>
      <div className="flex items-end justify-between mb-8 pb-4 border-b border-gray-200">
        <div>
          <p className="text-xs text-zinc-400 uppercase tracking-wider mb-1">검색 결과</p>
          <h1 className="text-2xl font-bold tracking-tight">
            &quot;<span className="text-blue-600">{q}</span>&quot;
          </h1>
        </div>
        {!loadFailed && (
          <p className="text-xs text-zinc-400 tabular-nums">{totalElements}개</p>
        )}
      </div>

      {!q ? (
        <div className="text-center text-zinc-400 py-24 text-sm">검색어를 입력해주세요</div>
      ) : isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {Array.from({ length: PAGE_SIZE }).map((_, i) => (
            <div key={i} className="aspect-square bg-gray-100 animate-pulse" />
          ))}
        </div>
      ) : loadFailed ? (
        <LoadError what="검색 결과를" onRetry={() => refetch()} />
      ) : results.length === 0 ? (
        <div className="text-center text-zinc-400 py-24 text-sm">검색 결과가 없습니다</div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {results.map((hit) => {
              const highlights = hit.highlights ?? {};
              const matched = Object.entries(highlights).filter(([f]) => f !== "description");
              return (
                <div key={hit.id} className="flex flex-col">
                  <TimeDealCard deal={hit} />
                  {matched.length > 0 && (
                    <div className="px-4 py-2 -mt-px border border-t-0 border-gray-200 bg-white text-xs text-zinc-500 flex flex-col gap-0.5 [&_mark]:bg-yellow-200 [&_mark]:text-gray-900 [&_mark]:px-0.5">
                      {matched.map(([field, snippets]) => (
                        <span key={field} className="truncate">
                          <span className="text-zinc-400 mr-1.5">{FIELD_LABEL[field] ?? field}</span>
                          <Highlight html={snippets[0] ?? ""} />
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {hasNextPage && (
            <div className="mt-8 text-center">
              <button
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="px-8 py-2.5 border border-gray-300 text-sm font-medium text-zinc-600 hover:border-gray-900 hover:text-gray-900 transition-colors disabled:opacity-40"
              >
                {isFetchingNextPage ? "불러오는 중..." : "더보기"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
