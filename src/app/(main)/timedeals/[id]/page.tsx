"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import api from "@/lib/axios";
import LoadError from "@/components/ui/LoadError";
import { getErrorMessage, isNotFound } from "@/lib/apiError";
import { useHydrated } from "@/hooks/useRequireAuth";
import { useAuthStore } from "@/store/authStore";
import { useCountdown } from "@/hooks/useCountdown";
import { useToast } from "@/components/ui/Toast";
import InterestToggle from "@/components/timedeal/InterestToggle";
import type { ProductDetail, ShippingAddress, TimeDealDetail } from "@/types";

interface QueueStatus {
  token: string;
  rank: number | null;
  status: "WAITING" | "ACTIVE" | string;
}

interface OrderSaga {
  status: "RUNNING" | "WAITING" | "COMPLETED" | "FAILED" | "COMPENSATING" | "COMPENSATED";
  orderId: string | null;
  errorMessage: string | null;
}

export default function TimeDealDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const hydrated = useHydrated();
  const storedUser = useAuthStore((s) => s.user);
  const user = hydrated ? storedUser : null;
  const [queueToken, setQueueToken] = useState<string | null>(null);
  const [sagaId, setSagaId] = useState<string | null>(null);
  const [selectedStockId, setSelectedStockId] = useState("");
  const [pointInput, setPointInput] = useState("");
  const [quantity, setQuantity] = useState(1);
  const { toast } = useToast();

  const { data: dealData, isLoading, error, refetch } = useQuery({
    queryKey: ["timedeal", id],
    queryFn: async () => (await api.get<TimeDealDetail>(`/api/v1/timedeals/${id}`)).data,
    // 시작·품절·남은 수량이 화면에 반영되도록 끝나기 전까지 주기적으로 다시 읽는다
    refetchInterval: (query) =>
      query.state.data && query.state.data.timeDeal.status !== "ENDED" ? 10_000 : false,
  });

  const addressQuery = useQuery<ShippingAddress[]>({
    queryKey: ["shipping-addresses"],
    queryFn: async () => {
      const res = await api.get("/api/v1/users/me/addresses");
      return res.data;
    },
    enabled: !!user,
  });

  const pointQuery = useQuery({
    queryKey: ["point-balance"],
    queryFn: async () => {
      const res = await api.get<{ balance: number }>("/api/v1/points/balance");
      return res.data;
    },
    enabled: !!user,
  });

  const timeDeal = dealData?.timeDeal;
  const dealProducts = dealData?.timeDealProdutResultList ?? [];
  const productId = dealProducts[0]?.productId ?? "";

  const productQuery = useQuery({
    queryKey: ["product", productId],
    queryFn: async () => (await api.get<ProductDetail>(`/api/v1/products/${productId}`)).data,
    enabled: !!user && !!productId,
  });

  const addresses = addressQuery.data;
  const pointData = pointQuery.data;
  const product = productQuery.data;
  // 주문에 필요한 정보 중 불러오지 못한 것
  const failedInfo = [
    { name: "배송지", query: addressQuery },
    { name: "포인트", query: pointQuery },
    { name: "옵션", query: productQuery },
  ].filter(({ query }) => query.isError && !query.data);

  const title = timeDeal?.timeDealInfo.title ?? "";
  const description = timeDeal?.timeDealInfo.description ?? "";
  const discountPrice = timeDeal?.price.amount ?? 0;
  const limitQty = timeDeal?.limitQuantity?.quantity ?? null;
  const endAt = timeDeal?.period.endAt ?? "";
  const startAt = timeDeal?.period.startAt ?? "";
  const status = timeDeal?.status ?? "";
  const imageUrl = timeDeal?.imageUrl ?? null;

  const isActive = status === "IN_PROGRESS";
  const isSoldOut = status === "SOLD_OUT";
  // 대기열과 주문은 일반 회원만 이용할 수 있다
  const canBuy = !user || user.role === "USER";

  const options = dealProducts.map((p, i) => {
    const option = product?.productOptionsResult.find((o) => o.optionId === p.productOptionId);
    return {
      stockId: p.stockId,
      available: p.stockId ? p.availableStock : 0,
      label: option ? `${option.size} / ${option.color}` : `옵션 ${i + 1}`,
    };
  });
  const selected =
    options.find((o) => o.stockId && o.stockId === selectedStockId && o.available > 0) ??
    options.find((o) => o.available > 0) ??
    null;
  const maxQuantity = Math.max(1, Math.min(limitQty ?? Infinity, selected?.available ?? 1));
  const orderQuantity = Math.min(quantity, maxQuantity);

  const pointBalance = pointData?.balance ?? 0;
  const defaultAddress = addresses?.find((a) => a.isDefault) ?? addresses?.[0] ?? null;

  const countdown = useCountdown(endAt);

  const totalPrice = discountPrice * orderQuantity;
  const pointUsed = Math.min(
    Math.max(0, parseInt(pointInput || "0", 10) || 0),
    pointBalance,
    totalPrice
  );
  const finalAmount = Math.max(0, totalPrice - pointUsed);

  const enterQueue = useMutation({
    mutationFn: async () => {
      const res = await api.post<{ data: QueueStatus }>("/api/v1/queues/enter", { productId });
      return res.data.data;
    },
    onSuccess: (data) => {
      setQueueToken(data.token);
      toast("대기열에 진입했습니다", "success");
    },
    onError: (e) => toast(getErrorMessage(e, "대기열 진입에 실패했습니다"), "error"),
  });

  // 3초마다 순위를 조회한다. 입장한 뒤에도 자리가 만료되는지 보려고 간격을 늘려 계속 확인한다.
  const { data: queue, error: queueError } = useQuery({
    queryKey: ["queue-rank", id, queueToken],
    queryFn: async () => {
      const res = await api.get<{ data: QueueStatus }>(
        `/api/v1/queues/rank?productId=${productId}`,
        { headers: { "X-Queue-Token": queueToken } }
      );
      return res.data.data;
    },
    enabled: !!queueToken && !!productId && !sagaId,
    refetchInterval: (query) => {
      if (query.state.status === "error") return false;
      return query.state.data?.status === "ACTIVE" ? 15_000 : 3_000;
    },
  });

  const createOrder = useMutation({
    mutationFn: async () => {
      if (!selected?.stockId || !defaultAddress) throw new Error("not ready");
      const res = await api.post<{ data: { sagaId: string } }>(
        "/api/v1/orders",
        {
          timeDealId: id,
          productId,
          orderItems: [{ timeDealStockId: selected.stockId, quantity: orderQuantity }],
          pointUsed,
          shippingInfo: {
            recipientName: defaultAddress.recipientName,
            recipientPhone: defaultAddress.recipientPhone,
            zipCode: defaultAddress.zipCode,
            addressBase: defaultAddress.addressBase,
            addressDetail: defaultAddress.addressDetail,
            deliveryMessage: defaultAddress.deliveryMessage ?? "",
          },
        },
        { headers: { "X-Queue-Token": queueToken } }
      );
      return res.data.data;
    },
    onSuccess: (data) => setSagaId(data.sagaId),
    onError: (e) => toast(getErrorMessage(e, "주문 생성에 실패했습니다"), "error"),
  });

  // 주문은 접수된 뒤 서버에서 이어서 처리된다. 끝날 때까지 결과를 확인한다.
  const { data: saga } = useQuery({
    queryKey: ["order-saga", sagaId],
    queryFn: async () =>
      (await api.get<{ data: OrderSaga }>(`/api/v1/orders/saga/${sagaId}`)).data.data,
    enabled: !!sagaId,
    refetchInterval: (query) => {
      const s = query.state.data?.status;
      return s === "COMPLETED" || s === "FAILED" || s === "COMPENSATED" ? false : 1_000;
    },
  });
  const orderFailed = !!saga && ["FAILED", "COMPENSATING", "COMPENSATED"].includes(saga.status);

  const step = sagaId ? "ordered" : queueToken && !queueError ? "queue" : "detail";

  const restart = () => {
    setSagaId(null);
    setQueueToken(null);
    queryClient.invalidateQueries({ queryKey: ["timedeal", id] });
    queryClient.invalidateQueries({ queryKey: ["point-balance"] });
  };

  if (isLoading) {
    return (
      <div className="max-w-2xl mx-auto">
        <div className="h-5 w-32 bg-gray-100 animate-pulse mb-6" />
        <div className="h-80 bg-gray-100 animate-pulse" />
      </div>
    );
  }

  if (!timeDeal) {
    return isNotFound(error) ? (
      <div className="text-center py-20 text-zinc-400 text-sm">타임딜을 찾을 수 없습니다</div>
    ) : (
      <LoadError what="타임딜을" onRetry={() => refetch()} />
    );
  }

  const pad = (n: number) => String(n).padStart(2, "0");
  const canOrder = queue?.status === "ACTIVE";

  return (
    <div className="max-w-2xl mx-auto">
      <button
        onClick={() => router.back()}
        className="text-xs text-zinc-400 hover:text-zinc-700 mb-6 tracking-wide transition-colors"
      >
        ← 목록으로
      </button>

      <div className="bg-white border border-gray-200">
        <div className="aspect-video bg-gray-50 flex items-center justify-center overflow-hidden">
          {imageUrl ? (
            <img src={imageUrl} alt={title} className="w-full h-full object-cover" />
          ) : (
            <span className="text-6xl select-none">⏰</span>
          )}
        </div>

        <div className="p-6">
          {/* 상태 + 타이머 */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className={`w-1.5 h-1.5 rounded-full ${isActive ? "bg-blue-500" : "bg-zinc-300"}`} />
              <span className="text-xs text-zinc-500 font-medium">
                {isActive ? "진행중" : status === "SCHEDULED" ? "진행예정" : isSoldOut ? "품절" : "종료"}
              </span>
            </div>
            {isActive && !countdown.done ? (
              <span className="text-sm font-mono font-bold text-blue-600 tabular-nums">
                {countdown.hours > 0 ? `${pad(countdown.hours)}:` : ""}
                {pad(countdown.minutes)}:{pad(countdown.seconds)}
              </span>
            ) : (
              <span className="text-xs text-zinc-400">
                {new Date(endAt).toLocaleString("ko-KR")} 마감
              </span>
            )}
          </div>

          <div className="flex items-start justify-between gap-3 mb-1">
            <h1 className="text-xl font-bold tracking-tight">{title}</h1>
            <InterestToggle timeDealId={id} size="md" />
          </div>
          <p className="text-sm text-zinc-500 mb-6 leading-relaxed">{description}</p>

          <div className="flex items-baseline gap-3 pb-6 border-b border-gray-100">
            <span className="text-3xl font-bold tracking-tight">
              {discountPrice.toLocaleString()}
              <span className="text-lg font-normal text-zinc-400 ml-0.5">원</span>
            </span>
            <span className="text-xs text-zinc-400">{limitQty ? `1인 최대 ${limitQty}개` : "구매 수량 제한 없음"}</span>
          </div>

          <div className="pt-6 flex flex-col gap-3">
            {/* 배송지 없음 경고 */}
            {step !== "ordered" && isActive && canBuy && addresses?.length === 0 && (
              <div className="px-4 py-3 border-l-2 border-amber-400 bg-amber-50 text-xs text-amber-700 flex items-center justify-between">
                <span>배송지를 등록해야 주문할 수 있습니다</span>
                <button onClick={() => router.push("/mypage")} className="font-semibold underline">
                  등록하기
                </button>
              </div>
            )}

            {step !== "ordered" && isActive && canBuy && failedInfo.length > 0 && (
              <div role="alert" className="px-4 py-3 border-l-2 border-amber-400 bg-amber-50 text-xs text-amber-700 flex items-center justify-between">
                <span>{failedInfo.map((f) => f.name).join("·")} 정보를 불러오지 못했습니다</span>
                <button onClick={() => failedInfo.forEach((f) => f.query.refetch())} className="font-semibold underline">
                  다시 시도
                </button>
              </div>
            )}

            {queueError && (
              <p className="px-4 py-3 border border-red-200 bg-red-50 text-xs text-red-600">
                {getErrorMessage(queueError, "대기열 정보를 확인하지 못했습니다.")} 다시 진입해주세요.
              </p>
            )}

            {isActive && !canBuy && (
              <p className="py-3 text-center text-xs text-zinc-400 bg-gray-50">
                일반 회원만 주문할 수 있습니다
              </p>
            )}

            {/* 대기열 진입 버튼 */}
            {step === "detail" && isActive && canBuy && (
              <button
                onClick={() => {
                  if (!user) { router.push("/login"); return; }
                  enterQueue.mutate();
                }}
                disabled={enterQueue.isPending || !productId}
                className="w-full py-3.5 bg-gray-900 text-white text-sm font-semibold tracking-wide hover:bg-gray-700 transition-colors disabled:opacity-40"
              >
                {enterQueue.isPending ? "진입 중..." : "대기열 진입"}
              </button>
            )}

            {/* 대기열 진입 후 */}
            {step === "queue" && (
              <div className="flex flex-col gap-3">
                {/* 순위 표시 */}
                <div className="border border-gray-200 p-4 text-center">
                  {canOrder ? (
                    <p className="font-bold text-blue-600 text-sm">활성화 — 지금 바로 주문 가능합니다</p>
                  ) : queue?.rank != null ? (
                    <>
                      <p className="text-xs text-zinc-400 mb-1">현재 대기 순위</p>
                      <p className="text-2xl font-bold text-gray-900">
                        <span className="text-blue-600">{queue.rank}</span>
                        <span className="text-sm font-normal text-zinc-400 ml-1">번</span>
                      </p>
                      <p className="text-xs text-zinc-400 mt-1">순위는 자동으로 업데이트됩니다</p>
                    </>
                  ) : (
                    <p className="text-xs text-zinc-400">대기 순위 조회 중...</p>
                  )}
                </div>

                {/* 배송지 */}
                {defaultAddress && (
                  <div className="bg-gray-50 px-4 py-3 text-xs text-zinc-500">
                    <span className="font-medium text-zinc-700">배송지 </span>
                    {defaultAddress.addressBase} {defaultAddress.addressDetail}
                  </div>
                )}

                {/* 활성화 시 주문 섹션 */}
                {canOrder && (
                  <>
                    {/* 옵션 선택 */}
                    <div className="border border-gray-200 p-4 flex items-center justify-between gap-4">
                      <label htmlFor="option" className="text-sm font-medium shrink-0">옵션</label>
                      <select
                        id="option"
                        value={selected?.stockId ?? ""}
                        onChange={(e) => {
                          setSelectedStockId(e.target.value);
                          setQuantity(1);
                        }}
                        className="min-w-0 border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-gray-900 transition-colors"
                      >
                        {!selected && <option value="">구매할 수 있는 옵션이 없습니다</option>}
                        {options.map((o, i) => (
                          <option key={o.stockId ?? i} value={o.stockId ?? ""} disabled={o.available <= 0}>
                            {o.label} {o.available > 0 ? `(${o.available}개 남음)` : "(품절)"}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* 수량 선택 */}
                    <div className="border border-gray-200 p-4 flex items-center justify-between">
                      <span className="text-sm font-medium">수량</span>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => setQuantity(Math.max(1, orderQuantity - 1))}
                          className="w-8 h-8 border border-gray-300 flex items-center justify-center hover:border-gray-900 transition-colors text-lg leading-none"
                        >
                          −
                        </button>
                        <span className="w-6 text-center text-sm font-bold tabular-nums">{orderQuantity}</span>
                        <button
                          onClick={() => setQuantity(Math.min(maxQuantity, orderQuantity + 1))}
                          className="w-8 h-8 border border-gray-300 flex items-center justify-center hover:border-gray-900 transition-colors text-lg leading-none"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* 포인트 사용 */}
                    <div className="border border-gray-200 p-4">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-sm font-medium">포인트 사용</span>
                        <span className="text-xs text-zinc-400">
                          보유 <span className="font-semibold text-zinc-700">{pointBalance.toLocaleString()}</span>P
                        </span>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          min={0}
                          max={Math.min(pointBalance, totalPrice)}
                          value={pointInput}
                          onChange={(e) => setPointInput(e.target.value)}
                          placeholder="0"
                          className="flex-1 border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:border-gray-900 transition-colors"
                        />
                        <button
                          onClick={() => setPointInput(String(Math.min(pointBalance, totalPrice)))}
                          className="px-3 py-2 text-xs font-medium border border-gray-300 hover:border-gray-900 transition-colors whitespace-nowrap"
                        >
                          전액
                        </button>
                      </div>
                      <div className="flex justify-between mt-2 text-xs text-zinc-400">
                        <span>포인트 -{pointUsed.toLocaleString()}P</span>
                        <span>
                          결제{" "}
                          <span className="font-semibold text-gray-900">{finalAmount.toLocaleString()}원</span>
                        </span>
                      </div>
                    </div>

                    {/* 주문 버튼 */}
                    <button
                      onClick={() => createOrder.mutate()}
                      disabled={createOrder.isPending || !selected || !defaultAddress}
                      className="w-full py-3.5 bg-gray-900 text-white text-sm font-semibold hover:bg-gray-700 transition-colors disabled:opacity-40"
                    >
                      {createOrder.isPending
                        ? "처리 중..."
                        : `${finalAmount.toLocaleString()}원 주문 (${orderQuantity}개)`}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* 주문 처리 결과 */}
            {step === "ordered" && (
              <div className="flex flex-col gap-3 text-center py-4">
                {orderFailed ? (
                  <>
                    <p className="text-sm font-semibold text-red-600">주문하지 못했습니다</p>
                    <p className="text-xs text-zinc-500">
                      {saga?.errorMessage ?? "잠시 후 다시 시도해주세요."}
                    </p>
                    <button
                      onClick={restart}
                      className="w-full py-3.5 bg-gray-900 text-white text-sm font-semibold hover:bg-gray-700 transition-colors"
                    >
                      다시 시도하기
                    </button>
                  </>
                ) : saga?.status === "COMPLETED" ? (
                  <>
                    <p className="text-sm font-semibold text-gray-900">주문이 접수되었습니다</p>
                    <p className="text-xs text-zinc-400">
                      결제를 마쳐야 주문이 확정됩니다. 시간 안에 결제하지 않으면 자동으로 취소됩니다.
                    </p>
                    <button
                      onClick={() => router.push(`/payment/${saga.orderId}`)}
                      className="w-full py-3.5 bg-gray-900 text-white text-sm font-semibold hover:bg-gray-700 transition-colors"
                    >
                      결제하러 가기
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-gray-900">주문을 처리하고 있습니다</p>
                    <p className="text-xs text-zinc-400">재고를 확인하는 중입니다. 잠시만 기다려주세요.</p>
                  </>
                )}
              </div>
            )}

            {/* 비활성 상태 */}
            {!isActive && (
              <div className="py-3 text-center text-sm text-zinc-400 bg-gray-50">
                {status === "SCHEDULED" ? `${new Date(startAt).toLocaleString("ko-KR")} 시작 예정` : isSoldOut ? "품절된 타임딜입니다" : "종료된 타임딜입니다"}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
