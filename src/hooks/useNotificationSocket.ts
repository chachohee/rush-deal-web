"use client";

import { useEffect } from "react";
import { Client } from "@stomp/stompjs";
import { useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/store/authStore";

/** 새 알림이 오면 알림 목록을 다시 불러온다. 화면에 한 번만 연결하도록 Header 에서만 쓴다. */
export function useNotificationSocket() {
  const accessToken = useAuthStore((s) => s.accessToken);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!accessToken) return;
    const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";
    const client = new Client({
      brokerURL: `${apiBase.replace(/^http/, "ws")}/api/v1/notifications/ws`,
      connectHeaders: { Authorization: `Bearer ${accessToken}` },
      reconnectDelay: 5_000,
      onConnect: () => {
        client.subscribe("/user/queue/notifications", () => {
          queryClient.invalidateQueries({ queryKey: ["notifications"] });
          queryClient.invalidateQueries({ queryKey: ["notifications-unread"] });
        });
      },
    });
    client.activate();
    return () => {
      client.deactivate();
    };
  }, [accessToken, queryClient]);
}
