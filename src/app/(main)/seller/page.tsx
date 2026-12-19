"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import api from "@/lib/axios";
import type { Product, TimeDealSummary } from "@/types";

interface Stock {
  stockId: string;
  productId: string;
  optionId: string;
  availableStock: number;
  reservedStock: number;
  soldStock: number;
  status: string;
  updatedAt: string;
}

interface OrderSummary {
  totalOrders: number;
  totalRevenue: number | string;
  ordersLast7Days: number;
  revenueLast7Days: number | string;
}

function fetchTimedealCount(status: string) {
  const qs = status ? `?status=${status}&size=1` : "?size=1";
  return api.get(`/api/v1/timedeals/seller/me${qs}`).then((r) => {
    const page = r.data?.data ?? r.data;
    return page?.totalElements ?? 0;
  });
}

/** 목록이 비었을 때의 문구. 아직 못 불러온 것과 정말 없는 것을 구분한다 */
function emptyText(query: { data: unknown; isError: boolean }, empty: string) {
  if (query.data) return empty;
  return query.isError ? "불러오지 못했습니다" : "불러오는 중...";
}

function KpiCard({
  label,
  value,
  href,
  hint,
  tone = "neutral",
}: {
  label: string;
  value: string | number;
  href?: string;
  hint?: string;
  tone?: "neutral" | "blue" | "amber" | "red";
}) {
  const toneCls = {
    neutral: "text-gray-900",
    blue: "text-blue-600",
    amber: "text-amber-600",
    red: "text-red-500",
  }[tone];

  const inner = (
    <div className="bg-white border border-gray-200 p-5 hover:border-gray-400 transition-colors">
      <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">{label}</p>
      <p className={`text-3xl font-bold tabular-nums ${toneCls}`}>{value}</p>
      {hint && <p className="text-xs text-zinc-400 mt-1">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{inner}</Link> : inner;
}

export default function SellerDashboardPage() {
  const user = useRequireAuth(["SELLER", "MASTER"]);

  const enabled = !!user;

  const inProgress = useQuery({
    queryKey: ["seller-kpi-inprogress"],
    queryFn: () => fetchTimedealCount("IN_PROGRESS"),
    enabled,
  });
  const scheduled = useQuery({
    queryKey: ["seller-kpi-scheduled"],
    queryFn: () => fetchTimedealCount("SCHEDULED"),
    enabled,
  });
  const ended = useQuery({
    queryKey: ["seller-kpi-ended"],
    queryFn: () => fetchTimedealCount("ENDED"),
    enabled,
  });

  const products = useQuery({
    queryKey: ["seller-recent-products"],
    queryFn: async () => {
      const r = await api.get("/api/v1/products/seller/me?size=5&sort=createdAt,desc");
      return r.data?.data ?? r.data;
    },
    enabled,
  });
  const recentProducts: Product[] = products.data?.content ?? [];
  const totalProducts: number | undefined = products.data && (products.data.totalElements ?? 0);

  const timedeals = useQuery({
    queryKey: ["seller-recent-timedeals"],
    queryFn: async () => {
      const r = await api.get("/api/v1/timedeals/seller/me?size=5&sort=createdAt,desc");
      return r.data?.data ?? r.data;
    },
    enabled,
  });
  const recentDeals: TimeDealSummary[] = timedeals.data?.content ?? [];

  const stocks = useQuery<Stock[]>({
    queryKey: ["seller-low-stock"],
    queryFn: async () => {
      const r = await api.get("/api/v1/stocks/seller/me/low?threshold=10&limit=5");
      return r.data?.data ?? r.data;
    },
    enabled,
  });

  const lowStock = stocks.data ?? [];

  const orders = useQuery<OrderSummary>({
    queryKey: ["seller-order-summary"],
    queryFn: async () => {
      const r = await api.get("/api/v1/orders/seller/me/summary");
      return r.data?.data ?? r.data;
    },
    enabled,
  });

  const orderSummary = orders.data;

  // 관심 등록자 합계: 최근 타임딜에 대한 카운트 sum
  const interests = useQuery<number[]>({
    queryKey: ["seller-interest-counts", recentDeals.map((d) => d.id).join(",")],
    queryFn: async () => {
      if (recentDeals.length === 0) return [];
      const results = await Promise.all(
        recentDeals.map((d) =>
          api
            .get(`/api/v1/timedeals/${d.id}/interest/count`)
            .then((r) => r.data?.count ?? r.data?.data?.count ?? 0)
        )
      );
      return results;
    },
    enabled: enabled && recentDeals.length > 0,
  });
  const interestCounts = interests.data;
  // 타임딜이 하나도 없으면 조회하지 않고 0으로 본다
  const totalInterests =
    timedeals.data && recentDeals.length === 0 ? 0 : interestCounts?.reduce((a, b) => a + b, 0);

  const failed = [inProgress, scheduled, ended, products, timedeals, stocks, orders, interests].filter(
    (q) => q.isError && !q.data
  );

  if (!user) return null;

  return (
    <div>
      <div className="flex items-end justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">대시보드</h1>
          <p className="text-xs text-zinc-400 mt-1">
            {user.name} 판매자 · 한눈에 보는 운영 현황
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/seller/products/new"
            className="px-3 py-2 text-xs border border-gray-300 hover:border-gray-900 transition-colors"
          >
            + 상품 등록
          </Link>
          <Link
            href="/seller/timedeals/new"
            className="px-3 py-2 bg-gray-900 text-white text-xs font-semibold hover:bg-gray-700 transition-colors"
          >
            + 타임딜 등록
          </Link>
        </div>
      </div>

      {failed.length > 0 && (
        <div role="alert" className="mb-6 px-4 py-3 border-l-2 border-amber-400 bg-amber-50 text-xs text-amber-700 flex items-center justify-between">
          <span>일부 정보를 불러오지 못했습니다. 불러오지 못한 값은 &quot;-&quot;로 표시됩니다.</span>
          <button onClick={() => failed.forEach((q) => q.refetch())} className="font-semibold underline">
            다시 시도
          </button>
        </div>
      )}

      {/* KPI Row 1: 타임딜 상태 */}
      <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">타임딜</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-gray-200 mb-8">
        <KpiCard label="진행 중" value={inProgress.data ?? "-"} tone="blue" href="/seller/timedeals" />
        <KpiCard label="예정" value={scheduled.data ?? "-"} tone="neutral" href="/seller/timedeals" />
        <KpiCard label="마감" value={ended.data ?? "-"} tone="neutral" href="/seller/timedeals" />
        <KpiCard label="등록 상품" value={totalProducts ?? "-"} href="/seller/products" />
      </div>

      {/* KPI Row 2: 매출/주문 */}
      <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">매출 · 주문</p>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-gray-200 mb-8">
        <KpiCard
          label="누적 매출"
          value={orderSummary ? `${Number(orderSummary.totalRevenue ?? 0).toLocaleString()}원` : "-"}
          tone="blue"
        />
        <KpiCard
          label="누적 주문"
          value={orderSummary ? `${(orderSummary.totalOrders ?? 0).toLocaleString()}건` : "-"}
        />
        <KpiCard
          label="최근 7일 매출"
          value={orderSummary ? `${Number(orderSummary.revenueLast7Days ?? 0).toLocaleString()}원` : "-"}
          hint={`7일 ${orderSummary ? (orderSummary.ordersLast7Days ?? 0).toLocaleString() : "-"}건`}
        />
        <KpiCard
          label="관심 등록자"
          value={totalInterests?.toLocaleString() ?? "-"}
          hint="최근 타임딜 5개 합산"
        />
      </div>

      {/* 재고 부족 알림 */}
      <div className="mb-8">
        <div className="flex items-end justify-between mb-3">
          <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">
            재고 부족 · 품절 임박
          </p>
          {lowStock.length > 0 && (
            <span className="text-xs text-amber-600 font-semibold">
              {lowStock.length}개 항목 주의
            </span>
          )}
        </div>
        {lowStock.length === 0 ? (
          <div className="bg-white border border-gray-200 p-6 text-center text-xs text-zinc-400">
            {emptyText(stocks, "재고가 부족한 항목이 없습니다 (기준: 10개 미만)")}
          </div>
        ) : (
          <div className="bg-white border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-zinc-500 text-xs">
                <tr>
                  <th className="px-4 py-2.5 text-left font-semibold uppercase tracking-wider">재고 ID</th>
                  <th className="px-4 py-2.5 text-left font-semibold uppercase tracking-wider">상품 ID</th>
                  <th className="px-4 py-2.5 text-right font-semibold uppercase tracking-wider">남은 재고</th>
                  <th className="px-4 py-2.5 text-right font-semibold uppercase tracking-wider">예약</th>
                  <th className="px-4 py-2.5 text-right font-semibold uppercase tracking-wider">판매</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {lowStock.map((s) => (
                  <tr key={s.stockId} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-2.5 font-mono text-xs text-zinc-500">
                      {s.stockId.slice(0, 8)}…
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-zinc-500">
                      {s.productId.slice(0, 8)}…
                    </td>
                    <td className={`px-4 py-2.5 text-right font-bold tabular-nums ${
                      s.availableStock === 0 ? "text-red-500" : "text-amber-600"
                    }`}>
                      {s.availableStock}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-zinc-500">
                      {s.reservedStock}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-zinc-500">
                      {s.soldStock}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 최근 등록 타임딜 / 상품 */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div>
          <div className="flex items-end justify-between mb-3">
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">최근 타임딜</p>
            <Link href="/seller/timedeals" className="text-xs text-zinc-400 hover:text-zinc-700">
              전체 보기 →
            </Link>
          </div>
          {recentDeals.length === 0 ? (
            <div className="bg-white border border-gray-200 p-6 text-center text-xs text-zinc-400">
              {emptyText(timedeals, "등록된 타임딜이 없습니다")}
            </div>
          ) : (
            <div className="bg-white border border-gray-200 flex flex-col divide-y divide-gray-100">
              {recentDeals.map((d, i) => (
                <Link
                  key={d.id}
                  href={`/timedeals/${d.id}`}
                  className="flex items-center gap-3 p-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="w-12 h-12 bg-gray-50 flex items-center justify-center overflow-hidden flex-shrink-0">
                    {d.imageUrl ? (
                      <img src={d.imageUrl} alt={d.title} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-zinc-300">⏰</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{d.title}</p>
                    <p className="text-xs text-zinc-400 truncate">
                      {d.price?.toLocaleString()}원 · 관심 {interestCounts?.[i] ?? "-"}
                    </p>
                  </div>
                  <span className="text-xs text-zinc-400 tracking-wide flex-shrink-0">{d.status}</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div>
          <div className="flex items-end justify-between mb-3">
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">최근 상품</p>
            <Link href="/seller/products" className="text-xs text-zinc-400 hover:text-zinc-700">
              전체 보기 →
            </Link>
          </div>
          {recentProducts.length === 0 ? (
            <div className="bg-white border border-gray-200 p-6 text-center text-xs text-zinc-400">
              {emptyText(products, "등록된 상품이 없습니다")}
            </div>
          ) : (
            <div className="bg-white border border-gray-200 flex flex-col divide-y divide-gray-100">
              {recentProducts.map((p) => (
                <Link
                  key={p.productId}
                  href={`/seller/products/${p.productId}/edit`}
                  className="flex items-center gap-3 p-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="w-12 h-12 bg-gray-50 flex items-center justify-center overflow-hidden flex-shrink-0">
                    {p.imageUrl ? (
                      <img src={p.imageUrl} alt={p.productName} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-zinc-300 text-lg">·</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{p.productName}</p>
                    <p className="text-xs text-zinc-400 truncate">
                      {p.companyName} · {p.price?.toLocaleString()}원
                    </p>
                  </div>
                  <span className="text-xs text-zinc-400 flex-shrink-0">{p.category}</span>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
