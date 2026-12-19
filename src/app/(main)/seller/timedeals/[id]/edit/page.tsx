"use client";

import { useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import api from "@/lib/axios";
import LoadError from "@/components/ui/LoadError";
import type { TimeDealDetail } from "@/types";
import { getErrorMessage, isNotFound } from "@/lib/apiError";

const schema = z.object({
  title: z.string().min(1, "제목을 입력해주세요"),
  description: z.string().min(1, "설명을 입력해주세요"),
  discountPrice: z.number({ error: "할인가를 입력해주세요" }).min(1, "할인가는 1원 이상이어야 합니다"),
  limitQuantity: z.number({ error: "인당 구매 제한 수량을 입력해주세요" }).min(1, "인당 구매 제한 수량은 1 이상이어야 합니다"),
  startAt: z.string().min(1, "시작 시간을 입력해주세요"),
  endAt: z.string().min(1, "종료 시간을 입력해주세요"),
}).refine((data) => new Date(data.startAt) < new Date(data.endAt), {
  path: ["endAt"],
  message: "종료 시간은 시작 시간보다 뒤여야 합니다",
});

type FormData = z.infer<typeof schema>;

const inputCls = "w-full border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-gray-900 transition-colors bg-white";
const labelCls = "block text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-1.5";

function toLocalDatetimeValue(isoString: string) {
  const d = new Date(isoString);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function EditTimeDealPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id } = useParams<{ id: string }>();
  const user = useRequireAuth(["SELLER", "MASTER"]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["timedeal", id],
    queryFn: async () => {
      const res = await api.get<TimeDealDetail>(`/api/v1/timedeals/${id}`);
      return res.data;
    },
    enabled: !!id,
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, dirtyFields },
    setError,
  } = useForm<FormData>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (data) {
      const d = data.timeDeal;
      reset({
        title: d.timeDealInfo.title,
        description: d.timeDealInfo.description,
        discountPrice: d.price.amount,
        limitQuantity: d.limitQuantity?.quantity ?? 1,
        startAt: toLocalDatetimeValue(d.period.startAt),
        endAt: toLocalDatetimeValue(d.period.endAt),
      });
    }
  }, [data, reset]);

  const onSubmit = async (formData: FormData) => {
    try {
      // 바꾼 항목만 보낸다. 화면의 시간에는 초가 없어서 그대로 보내면 원래 시각이 달라진다.
      await api.patch(`/api/v1/timedeals/${id}`, {
        ...(dirtyFields.title && { title: formData.title }),
        ...(dirtyFields.description && { description: formData.description }),
        ...(dirtyFields.discountPrice && { discountPrice: formData.discountPrice }),
        ...(dirtyFields.limitQuantity && { limitQuantity: formData.limitQuantity }),
        ...(dirtyFields.startAt && { startAt: new Date(formData.startAt).toISOString() }),
        ...(dirtyFields.endAt && { endAt: new Date(formData.endAt).toISOString() }),
      });
      queryClient.invalidateQueries({ queryKey: ["timedeal", id] });
      queryClient.invalidateQueries({ queryKey: ["seller-timedeals"] });
      router.push("/seller/timedeals");
    } catch (e) {
      setError("root", { message: getErrorMessage(e, "타임딜 수정에 실패했습니다. 입력값을 확인해주세요.") });
    }
  };

  if (!user) return null;
  if (isLoading) return <div className="h-64 bg-gray-100 animate-pulse" />;
  if (!data) {
    return isNotFound(error) ? (
      <div className="text-center py-20 text-zinc-400 text-sm">타임딜을 찾을 수 없습니다</div>
    ) : (
      <LoadError what="타임딜을" onRetry={() => refetch()} />
    );
  }

  return (
    <div className="max-w-2xl mx-auto">
      <button onClick={() => router.back()} className="text-xs text-zinc-400 hover:text-zinc-700 mb-6 tracking-wide transition-colors">
        ← 목록으로
      </button>
      <h1 className="text-2xl font-bold tracking-tight mb-6">타임딜 수정</h1>

      <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-px bg-gray-200">
        <div className="bg-white p-6 flex flex-col gap-4">
          <div>
            <label className={labelCls}>제목</label>
            <input {...register("title")} className={inputCls} />
            {errors.title && <p className="text-red-500 text-xs mt-1">{errors.title.message}</p>}
          </div>

          <div>
            <label className={labelCls}>설명</label>
            <textarea {...register("description")} rows={3} className={inputCls + " resize-none"} />
            {errors.description && <p className="text-red-500 text-xs mt-1">{errors.description.message}</p>}
          </div>

          <div className="flex gap-4">
            <div className="flex-1">
              <label className={labelCls}>할인가 (원)</label>
              <input {...register("discountPrice", { valueAsNumber: true })} type="number" min={0} className={inputCls} />
              {errors.discountPrice && <p className="text-red-500 text-xs mt-1">{errors.discountPrice.message}</p>}
            </div>

            <div className="flex-1">
              <label className={labelCls}>인당 구매 제한</label>
              <input {...register("limitQuantity", { valueAsNumber: true })} type="number" min={1} className={inputCls} />
              {errors.limitQuantity && <p className="text-red-500 text-xs mt-1">{errors.limitQuantity.message}</p>}
            </div>
          </div>

          <div className="flex gap-4">
            <div className="flex-1">
              <label className={labelCls}>시작 시간</label>
              <input {...register("startAt")} type="datetime-local" className={inputCls} />
              {errors.startAt && <p className="text-red-500 text-xs mt-1">{errors.startAt.message}</p>}
            </div>

            <div className="flex-1">
              <label className={labelCls}>종료 시간</label>
              <input {...register("endAt")} type="datetime-local" className={inputCls} />
              {errors.endAt && <p className="text-red-500 text-xs mt-1">{errors.endAt.message}</p>}
            </div>
          </div>

          <p className="text-xs text-zinc-400">* 상품 및 상태는 수정이 불가합니다.</p>
        </div>

        {errors.root && <p className="text-red-500 text-xs text-center py-2 bg-white">{errors.root.message}</p>}

        <button type="submit" disabled={isSubmitting}
          className="w-full py-3.5 bg-gray-900 text-white text-sm font-semibold hover:bg-gray-700 transition-colors disabled:opacity-40">
          {isSubmitting ? "수정 중..." : "타임딜 수정"}
        </button>
      </form>
    </div>
  );
}
