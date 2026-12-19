"use client";

import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import api from "@/lib/axios";
import LoadError from "@/components/ui/LoadError";
import { useToast } from "@/components/ui/Toast";
import type { Product } from "@/types";
import { getErrorMessage } from "@/lib/apiError";

export default function SellerProductsPage() {
  const user = useRequireAuth(["SELLER", "MASTER"]);
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["seller-products"],
    queryFn: async () => {
      const res = await api.get("/api/v1/products/seller/me?size=100&sort=createdAt,desc");
      return res.data;
    },
    enabled: !!user,
  });

  const disableMutation = useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/products/${id}/disable`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["seller-products"] }),
    onError: (e) => toast(getErrorMessage(e, "비활성화하지 못했습니다"), "error"),
  });

  const enableMutation = useMutation({
    mutationFn: (id: string) => api.post(`/api/v1/products/${id}/enable`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["seller-products"] }),
    onError: (e) => toast(getErrorMessage(e, "활성화하지 못했습니다"), "error"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/api/v1/products/${id}`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["seller-products"] }),
    onError: (e) => toast(getErrorMessage(e, "삭제하지 못했습니다"), "error"),
  });

  if (!user) return null;

  const products: Product[] = data?.content ?? data?.data?.content ?? [];

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold tracking-tight">상품 관리</h1>
        <Link
          href="/seller/products/new"
          className="px-4 py-2 bg-gray-900 text-white text-sm font-semibold hover:bg-gray-700 transition-colors"
        >
          + 상품 등록
        </Link>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-px bg-gray-200">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-16 bg-gray-100 animate-pulse" />
          ))}
        </div>
      ) : isError && !data ? (
        <LoadError what="상품을" onRetry={() => refetch()} />
      ) : products.length === 0 ? (
        <div className="text-center py-20 text-zinc-400 text-sm">
          <p className="mb-4">등록된 상품이 없어요</p>
          <Link href="/seller/products/new" className="text-blue-600 font-medium hover:underline">
            첫 상품 등록하기
          </Link>
        </div>
      ) : (
        <div className="bg-white border border-gray-200 overflow-x-auto">
          <table className="w-full text-sm min-w-[600px]">
            <thead className="bg-gray-50 text-zinc-500 text-xs">
              <tr>
                <th className="px-3 py-3 text-left font-semibold uppercase tracking-wider w-16">이미지</th>
                <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider">상품명</th>
                <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider">회사명</th>
                <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider">가격</th>
                <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider">카테고리</th>
                <th className="px-5 py-3 text-left font-semibold uppercase tracking-wider">액션</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {products.map((p) => (
                <tr key={p.productId} className="hover:bg-gray-50 transition-colors">
                  <td className="px-3 py-2">
                    <div className="w-12 h-12 bg-gray-50 overflow-hidden flex items-center justify-center">
                      {p.imageUrl ? (
                        <img src={p.imageUrl} alt={p.productName} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-zinc-300 text-lg">·</span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-3 font-medium">{p.productName}</td>
                  <td className="px-5 py-3 text-zinc-600">{p.companyName}</td>
                  <td className="px-5 py-3 font-semibold tabular-nums">
                    {p.price?.toLocaleString()}원
                  </td>
                  <td className="px-5 py-3 text-zinc-600">{p.category}</td>
                  <td className="px-5 py-3">
                    <div className="flex gap-2">
                      <Link
                        href={`/seller/products/${p.productId}/edit`}
                        className="text-xs px-3 py-1.5 border border-gray-300 text-zinc-600 hover:border-gray-900 hover:text-gray-900 transition-colors"
                      >
                        수정
                      </Link>
                      {!p.isActive ? (
                        <button
                          onClick={() => enableMutation.mutate(p.productId)}
                          disabled={enableMutation.isPending}
                          className="text-xs px-3 py-1.5 border border-gray-300 text-blue-600 hover:border-blue-600 transition-colors disabled:opacity-40"
                        >
                          활성화
                        </button>
                      ) : (
                        <button
                          onClick={() => disableMutation.mutate(p.productId)}
                          disabled={disableMutation.isPending}
                          className="text-xs px-3 py-1.5 border border-gray-300 text-zinc-600 hover:border-gray-900 hover:text-gray-900 transition-colors disabled:opacity-40"
                        >
                          비활성화
                        </button>
                      )}
                      <button
                        onClick={() => {
                          if (confirm("상품을 삭제하시겠습니까?")) {
                            deleteMutation.mutate(p.productId);
                          }
                        }}
                        disabled={deleteMutation.isPending}
                        className="text-xs px-3 py-1.5 border border-gray-300 text-red-400 hover:border-red-400 hover:text-red-600 transition-colors disabled:opacity-40"
                      >
                        삭제
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
