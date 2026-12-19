"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as PortOne from "@portone/browser-sdk/v2";
import api from "@/lib/axios";
import LoadError from "@/components/ui/LoadError";
import { getErrorMessage, isNotFound } from "@/lib/apiError";
import { useRequireAuth } from "@/hooks/useRequireAuth";
import type { PaymentRequest } from "@portone/browser-sdk/v2";
import { useToast } from "@/components/ui/Toast";
import type { OrderDetail } from "@/types";

const STEPS = ["주문 확인", "결제 진행", "완료"];

export default function PaymentPage() {
  const { orderId } = useParams<{ orderId: string }>();
  const router = useRouter();
  const user = useRequireAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [status, setStatus] = useState<"idle" | "preparing" | "paying" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const currentStep = status === "idle" || status === "error" ? 0 : 1;

  const { data: order, isLoading, error, refetch } = useQuery({
    queryKey: ["order", orderId],
    queryFn: async () => {
      const r = await api.get<{ data: OrderDetail }>(`/api/v1/orders/${orderId}`);
      return r.data.data;
    },
    enabled: !!orderId && !!user,
  });

  const handlePay = async () => {
    if (!order) return;
    setStatus("preparing");
    setErrorMsg("");

    const finish = () => {
      queryClient.invalidateQueries({ queryKey: ["order", orderId] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["point-balance"] });
      router.push(`/orders/${orderId}`);
    };

    let paid = false;
    try {
      const prepareRes = await api.post<{
        data: { orderStatus: string; paymentAmount: number; portOnePaymentId: string | null };
      }>(`/api/v1/orders/${orderId}/payment`);
      const { paymentAmount, portOnePaymentId } = prepareRes.data.data;

      // 포인트로 전액 결제하면 결제창 없이 바로 완료된다
      if (!portOnePaymentId) {
        toast("결제가 완료되었습니다", "success");
        finish();
        return;
      }

      setStatus("paying");

      const payResult = await PortOne.requestPayment({
        storeId: process.env.NEXT_PUBLIC_PORTONE_STORE_ID!,
        channelKey: process.env.NEXT_PUBLIC_PORTONE_CHANNEL_KEY!,
        paymentId: portOnePaymentId,
        orderName: order.orderItems[0]?.productName ?? "Rush Deal 주문",
        totalAmount: Number(paymentAmount),
        currency: "CURRENCY_KRW",
        payMethod: "CARD",
        customer: {
          fullName: user?.name ?? "",
        },
        // SDK 타입은 쓰지 않는 간편결제 항목까지 모두 요구한다
      } as PaymentRequest);

      if (payResult?.code) {
        setStatus("error");
        setErrorMsg(payResult.message ?? "결제가 취소되었습니다.");
        return;
      }

      paid = true;
      await api.post("/api/v1/payments/complete", { portOnePaymentId });

      toast("결제가 완료되었습니다", "success");
      finish();
    } catch (e) {
      if (paid) {
        // 카드 결제는 끝났고 확인만 실패한 경우. 결제사 알림(웹훅)으로 이어서 처리되므로 다시 결제하게 하지 않는다.
        toast("결제를 확인하고 있습니다. 잠시 후 주문 상태를 확인해주세요", "info");
        finish();
        return;
      }
      setStatus("error");
      setErrorMsg(getErrorMessage(e, "결제 처리 중 오류가 발생했습니다. 다시 시도해주세요."));
    }
  };

  if (!user) return null;

  if (isLoading) return <div className="max-w-md mx-auto h-64 bg-gray-100 animate-pulse" />;

  if (!order) {
    return isNotFound(error) ? (
      <div className="text-center py-20 text-zinc-400 text-sm">주문을 찾을 수 없습니다</div>
    ) : (
      <LoadError what="주문을" onRetry={() => refetch()} />
    );
  }

  if (order.orderStatus !== "PENDING") {
    return (
      <div className="max-w-md mx-auto text-center py-20">
        <p className="text-zinc-400 text-sm mb-4">결제할 수 없는 주문입니다.</p>
        <button onClick={() => router.push(`/orders/${orderId}`)} className="text-sm font-medium hover:text-blue-600 transition-colors">
          주문 상세 보기
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto">
      <button onClick={() => router.back()} className="text-xs text-zinc-400 hover:text-zinc-700 mb-6 tracking-wide transition-colors">
        ← 돌아가기
      </button>

      {/* 단계 표시 */}
      <div className="flex items-center mb-8">
        {STEPS.map((step, i) => (
          <div key={step} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center">
              <div className={`w-6 h-6 flex items-center justify-center text-xs font-bold transition-colors ${
                i <= currentStep ? "bg-gray-900 text-white" : "bg-gray-200 text-zinc-400"
              }`}>
                {i < currentStep ? "✓" : i + 1}
              </div>
              <span className={`text-xs mt-1 whitespace-nowrap ${i <= currentStep ? "text-gray-900 font-medium" : "text-zinc-400"}`}>
                {step}
              </span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`flex-1 h-px mx-2 mb-4 transition-colors ${i < currentStep ? "bg-gray-900" : "bg-gray-200"}`} />
            )}
          </div>
        ))}
      </div>

      <div className="bg-white border border-gray-200 flex flex-col gap-0">
        {/* 주문 상품 */}
        <div className="p-6 border-b border-gray-100">
          <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-3">주문 상품</p>
          <div className="flex flex-col gap-2">
            {order.orderItems?.map((item) => (
              <div key={item.orderItemId} className="flex justify-between text-sm">
                <span className="text-zinc-700">
                  {item.productName}
                  <span className="text-zinc-400 ml-1">× {item.quantity}</span>
                </span>
                <span className="font-medium tabular-nums">{item.subtotal?.toLocaleString()}원</span>
              </div>
            ))}
          </div>
        </div>

        {/* 금액 상세 */}
        <div className="px-6 py-4 bg-gray-50 border-b border-gray-100 flex flex-col gap-1.5">
          <div className="flex justify-between text-xs text-zinc-500">
            <span>상품 금액</span>
            <span className="tabular-nums">{order.totalAmount?.toLocaleString()}원</span>
          </div>
          {order.pointUsed > 0 && (
            <div className="flex justify-between text-xs text-zinc-500">
              <span>포인트 사용</span>
              <span className="tabular-nums">-{order.pointUsed?.toLocaleString()}P</span>
            </div>
          )}
          <div className="flex justify-between text-sm font-bold pt-1 border-t border-gray-200 mt-1">
            <span>최종 결제금액</span>
            <span className="tabular-nums text-blue-600">{order.finalAmount?.toLocaleString()}원</span>
          </div>
        </div>

        {/* 배송지 */}
        {order.shippingInfo && (
          <div className="px-6 py-4 border-b border-gray-100">
            <p className="text-xs font-semibold text-zinc-500 uppercase tracking-wider mb-2">배송지</p>
            <p className="text-sm text-zinc-700">{order.shippingInfo.recipientName} · {order.shippingInfo.recipientPhone}</p>
            <p className="text-sm text-zinc-500">
              {order.shippingInfo.addressBase}
              {order.shippingInfo.addressDetail ? ` ${order.shippingInfo.addressDetail}` : ""}
            </p>
          </div>
        )}

        {errorMsg && (
          <div className="mx-6 my-4 px-4 py-3 border border-red-200 bg-red-50 text-sm text-red-600">
            {errorMsg}
          </div>
        )}

        <div className="p-6">
          <button
            onClick={handlePay}
            disabled={status === "preparing" || status === "paying"}
            className="w-full py-3.5 bg-gray-900 text-white font-semibold hover:bg-gray-700 transition-colors disabled:opacity-40 text-sm"
          >
            {status === "preparing" && "결제 준비 중..."}
            {status === "paying" && "결제창 진행 중..."}
            {(status === "idle" || status === "error") && `${order.finalAmount?.toLocaleString()}원 결제하기`}
          </button>
          <p className="text-xs text-zinc-400 text-center mt-3">PortOne을 통해 안전하게 결제됩니다</p>
        </div>
      </div>
    </div>
  );
}
