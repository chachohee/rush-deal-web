"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/store/authStore";
import type { UserRole } from "@/types";

const subscribe = () => () => {};

/** 서버 렌더링과 첫 화면 맞추기(hydration)가 끝났는지 */
export function useHydrated() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

/**
 * 로그인(과 역할)이 필요한 페이지에서 사용자를 돌려준다. 조건이 안 맞으면 다른 페이지로 보낸다.
 * 새로고침 직후에는 저장된 로그인 정보를 아직 읽기 전이라, 그동안은 이동시키지 않고 null 을 돌려준다.
 */
export function useRequireAuth(roles?: UserRole[]) {
  const router = useRouter();
  const hydrated = useHydrated();
  const user = useAuthStore((s) => s.user);
  const allowed = !!user && (!roles || (roles as string[]).includes(user.role));

  useEffect(() => {
    if (!hydrated || allowed) return;
    router.replace(user ? "/timedeals" : "/login");
  }, [hydrated, allowed, user, router]);

  return hydrated && allowed ? user : null;
}
