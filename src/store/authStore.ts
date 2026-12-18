import { create } from "zustand";
import { persist } from "zustand/middleware";
import { queryClient } from "@/lib/queryClient";

interface User {
  userId: number;
  email: string;
  name: string;
  role: string;
}

interface AuthState {
  accessToken: string | null;
  user: User | null;
  setAuth: (token: string, user: User) => void;
  setAccessToken: (token: string) => void;
  updateName: (name: string) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      accessToken: null,
      user: null,
      setAuth: (accessToken, user) => {
        // 이전 사용자의 주문·포인트 등이 캐시에 남아 보이지 않게 비운다
        queryClient.clear();
        set({ accessToken, user });
      },
      setAccessToken: (accessToken) => set({ accessToken }),
      updateName: (name) =>
        set((state) => ({
          user: state.user ? { ...state.user, name } : null,
        })),
      clearAuth: () => {
        queryClient.clear();
        set({ accessToken: null, user: null });
      },
    }),
    { name: "auth" }
  )
);
