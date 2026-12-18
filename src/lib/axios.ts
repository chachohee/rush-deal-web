import axios, { type InternalAxiosRequestConfig } from "axios";
import { useAuthStore } from "@/store/authStore";

// 브라우저에서는 Next.js rewrites를 통해 프록시, SSR에서는 직접 호출
const baseURL =
  typeof window === "undefined" ? process.env.NEXT_PUBLIC_API_URL : "";

const api = axios.create({
  baseURL,
  headers: { "Content-Type": "application/json" },
  withCredentials: false,
});

api.interceptors.request.use((config) => {
  if (config.headers.Authorization) return config;
  const token = useAuthStore.getState().accessToken;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// 로그인 실패·재발급 실패의 401 은 토큰 만료가 아니므로 재발급을 시도하지 않는다
const NO_REFRESH = ["/api/v1/auth/login", "/api/v1/auth/signup", "/api/v1/auth/logout"];

// 여러 요청이 동시에 401 을 받아도 재발급은 한 번만 한다
let refreshing: Promise<string> | null = null;

function refreshAccessToken(): Promise<string> {
  refreshing ??= axios
    .post<{ accessToken: string }>("/api/v1/auth/token/refresh")
    .then((res) => {
      useAuthStore.getState().setAccessToken(res.data.accessToken);
      return res.data.accessToken;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const config = error.config as
      | (InternalAxiosRequestConfig & { retried?: boolean })
      | undefined;
    if (
      typeof window === "undefined" ||
      error.response?.status !== 401 ||
      !config ||
      config.retried ||
      NO_REFRESH.some((path) => config.url?.startsWith(path)) ||
      !useAuthStore.getState().accessToken
    ) {
      return Promise.reject(error);
    }

    let token: string;
    try {
      token = await refreshAccessToken();
    } catch (refreshError) {
      // 서버가 재발급을 거절했을 때만 로그아웃한다. 일시적인 연결 오류면 그대로 둔다.
      const status = axios.isAxiosError(refreshError)
        ? refreshError.response?.status
        : undefined;
      if (status && status < 500) {
        useAuthStore.getState().clearAuth();
        window.location.href = "/login";
      }
      return Promise.reject(error);
    }

    config.retried = true;
    config.headers.Authorization = `Bearer ${token}`;
    return api(config);
  }
);

export default api;
