import { isAxiosError } from "axios";

// 무엇이 잘못됐는지 알려 주지 못하는 공통 오류 코드. 서버 문구 대신 화면별 문구를 쓴다.
const VAGUE_CODES = ["INVALID_PARAMETER", "STATE_CONFLICT", "RESOURCE_NOT_FOUND"];

/** 서버가 보낸 오류 메시지를 꺼내고, 없으면 fallback 을 쓴다. */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback;
  if (!error.response) return "서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도해주세요.";
  // 서버 오류(500)의 내부 메시지는 사용자에게 보여 주지 않는다
  if (error.response.status === 500) return fallback;
  const body = error.response.data;
  const detail = body?.data ?? body;
  const fieldMessage = detail?.errors?.[0]?.message;
  if (fieldMessage) return fieldMessage;
  if (VAGUE_CODES.includes(detail?.code)) return fallback;
  return detail?.message ?? fallback;
}

/** 대상이 없거나 볼 권한이 없다는 응답인지. 서버 오류·연결 실패와 구분할 때 쓴다. */
export function isNotFound(error: unknown): boolean {
  const status = isAxiosError(error) ? error.response?.status : undefined;
  return status === 403 || status === 404;
}
