import { isAxiosError } from "axios";

/** 서버가 보낸 오류 메시지를 꺼내고, 없으면 fallback 을 쓴다. */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback;
  const body = error.response?.data;
  // 서버 오류(500)의 내부 메시지는 사용자에게 보여 주지 않는다
  if ((error.response?.status ?? 500) === 500) return fallback;
  return body?.data?.errors?.[0]?.message ?? body?.data?.message ?? body?.message ?? fallback;
}

/** 대상이 없거나 볼 권한이 없다는 응답인지. 서버 오류·연결 실패와 구분할 때 쓴다. */
export function isNotFound(error: unknown): boolean {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  return status === 403 || status === 404;
}
