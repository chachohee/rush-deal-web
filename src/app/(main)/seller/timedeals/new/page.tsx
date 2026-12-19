"use client";

import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import api from "@/lib/axios";
import type { Product } from "@/types";
import { getErrorMessage } from "@/lib/apiError";

const schema = z.object({
  title: z.string().min(1, "제목을 입력해주세요"),
  description: z.string().min(1, "설명을 입력해주세요"),
  discountPrice: z.number({ error: "할인가를 입력해주세요" }).min(1, "할인가는 1원 이상이어야 합니다"),
  limitQuantity: z.number({ error: "인당 구매 제한 수량을 입력해주세요" }).min(1, "인당 구매 제한 수량은 1 이상이어야 합니다"),
  startAt: z.string(),
  endAt: z.string().min(1, "종료 시간을 입력해주세요"),
  status: z.enum(["SCHEDULED", "IN_PROGRESS"]),
  productId: z.string().min(1, "상품을 선택해주세요"),
}).superRefine((data, ctx) => {
  const startNow = data.status === "IN_PROGRESS";
  if (!startNow && !data.startAt) {
    ctx.addIssue({ code: "custom", path: ["startAt"], message: "시작 시간을 입력해주세요" });
    return;
  }
  const start = startNow ? Date.now() : new Date(data.startAt).getTime();
  if (!startNow && start <= Date.now()) {
    ctx.addIssue({ code: "custom", path: ["startAt"], message: "시작 시간은 지금보다 뒤여야 합니다" });
  }
  if (data.endAt && new Date(data.endAt).getTime() <= start) {
    ctx.addIssue({ code: "custom", path: ["endAt"], message: "종료 시간은 시작 시간보다 뒤여야 합니다" });
  }
});

type FormData = z.infer<typeof schema>;

const inputCls = "w-full border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-gray-900 transition-colors bg-white";
const labelCls = "block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5";

const secondsFromNow = (seconds: number) => new Date(Date.now() + seconds * 1000);

export default function NewTimeDealPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useRequireAuth(["SELLER", "MASTER"]);

  const { data: productsData, isError: productsError, refetch: refetchProducts } = useQuery({
    queryKey: ["seller-products"],
    queryFn: async () => {
      const res = await api.get("/api/v1/products/seller/me?size=100");
      return res.data;
    },
    enabled: !!user,
  });

  // 판매를 멈춘 상품으로는 타임딜을 열지 않는다
  const products = ((productsData?.content ?? []) as Product[]).filter((p) => p.isActive);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    setError,
    control,
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { status: "SCHEDULED", startAt: "" },
  });

  const startNow = useWatch({ control, name: "status" }) === "IN_PROGRESS";

  const onSubmit = async (data: FormData) => {
    try {
      // 서버는 미래 시각만 받으므로 "즉시 시작"은 10초 뒤로 예약한다
      const { status, ...body } = data;
      const startAt =
        status === "IN_PROGRESS" ? secondsFromNow(10) : new Date(data.startAt);
      await api.post("/api/v1/timedeals", {
        ...body,
        startAt: startAt.toISOString(),
        endAt: new Date(data.endAt).toISOString(),
      });
      queryClient.invalidateQueries({ queryKey: ["seller-timedeals"] });
      router.push("/seller/timedeals");
    } catch (e) {
      setError("root", { message: getErrorMessage(e, "타임딜 등록에 실패했습니다. 입력값을 확인해주세요.") });
    }
  };

  if (!user) return null;

  return (
    <div className="max-w-2xl mx-auto">
      <button onClick={() => router.back()} className="text-xs text-zinc-400 hover:text-zinc-700 mb-6 tracking-wide transition-colors">
        ← 목록으로
      </button>
      <h1 className="text-2xl font-bold tracking-tight mb-6">타임딜 등록</h1>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-px bg-gray-200">
        <div className="bg-white p-6 flex flex-col gap-4">
          <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider">기본 정보</p>

          <div>
            <label className={labelCls}>상품 선택</label>
            <select {...register("productId")} className={inputCls}>
              <option value="">상품을 선택해주세요</option>
              {products.map((p) => (
                <option key={p.productId} value={p.productId}>
                  {p.productName} ({p.companyName}) - {p.price?.toLocaleString()}원
                </option>
              ))}
            </select>
            {productsError && !productsData && (
              <p role="alert" className="text-xs text-zinc-500 mt-1">
                상품 목록을 불러오지 못했습니다.{" "}
                <button type="button" onClick={() => refetchProducts()} className="font-semibold underline">
                  다시 시도
                </button>
              </p>
            )}
            {errors.productId && <p className="text-red-500 text-xs mt-1">{errors.productId.message}</p>}
          </div>

          <div>
            <label className={labelCls}>타임딜 제목</label>
            <input {...register("title")} placeholder="타임딜 제목을 입력해주세요" className={inputCls} />
            {errors.title && <p className="text-red-500 text-xs mt-1">{errors.title.message}</p>}
          </div>

          <div>
            <label className={labelCls}>설명</label>
            <textarea {...register("description")} rows={3} placeholder="타임딜 설명을 입력해주세요"
              className={inputCls + " resize-none"} />
            {errors.description && <p className="text-red-500 text-xs mt-1">{errors.description.message}</p>}
          </div>

          <div className="flex gap-4">
            <div className="flex-1">
              <label className={labelCls}>할인가 (원)</label>
              <input {...register("discountPrice", { valueAsNumber: true })} type="number" min={0} placeholder="0" className={inputCls} />
              {errors.discountPrice && <p className="text-red-500 text-xs mt-1">{errors.discountPrice.message}</p>}
            </div>

            <div className="flex-1">
              <label className={labelCls}>인당 구매 제한</label>
              <input {...register("limitQuantity", { valueAsNumber: true })} type="number" min={1} placeholder="1" className={inputCls} />
              {errors.limitQuantity && <p className="text-red-500 text-xs mt-1">{errors.limitQuantity.message}</p>}
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex-1">
              <label className={labelCls}>시작 시간</label>
              <input {...register("startAt")} type="datetime-local" readOnly={startNow}
                className={inputCls + (startNow ? " opacity-40" : "")} />
              {errors.startAt && <p className="text-red-500 text-xs mt-1">{errors.startAt.message}</p>}
            </div>

            <div className="flex-1">
              <label className={labelCls}>종료 시간</label>
              <input {...register("endAt")} type="datetime-local" className={inputCls} />
              {errors.endAt && <p className="text-red-500 text-xs mt-1">{errors.endAt.message}</p>}
            </div>
          </div>

          <div>
            <label className={labelCls}>시작 방식</label>
            <select {...register("status")} className={inputCls}>
              <option value="SCHEDULED">예정 (등록 후 시작 시간에 자동 시작)</option>
              <option value="IN_PROGRESS">즉시 시작 (등록하고 약 10초 뒤)</option>
            </select>
          </div>
        </div>

        {errors.root && <p className="text-red-500 text-xs text-center py-2 bg-white">{errors.root.message}</p>}

        <button type="submit" disabled={isSubmitting}
          className="w-full py-3.5 bg-gray-900 text-white text-sm font-semibold hover:bg-gray-700 transition-colors disabled:opacity-40">
          {isSubmitting ? "등록 중..." : "타임딜 등록"}
        </button>
      </form>
    </div>
  );
}
