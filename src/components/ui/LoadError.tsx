interface Props {
  /** 불러오지 못한 대상. 조사까지 적는다 (예: "주문 내역을") */
  what: string;
  onRetry: () => void;
  /** 카드·알림창처럼 좁은 자리에 쓴다 */
  compact?: boolean;
}

/** 서버 오류로 불러오지 못했을 때의 안내. 내용이 없는 것과 구분해서 보여 준다. */
export default function LoadError({ what, onRetry, compact = false }: Props) {
  return (
    <div role="alert" className={`text-center text-zinc-500 ${compact ? "p-6 text-xs" : "py-24 text-sm"}`}>
      <p className={compact ? "mb-3" : "mb-4"}>{what} 불러오지 못했습니다. 잠시 후 다시 시도해주세요.</p>
      <button
        type="button"
        onClick={onRetry}
        className={`border border-gray-300 font-medium text-zinc-600 hover:border-gray-900 hover:text-gray-900 transition-colors ${
          compact ? "px-4 py-1.5 text-xs" : "px-8 py-2.5 text-sm"
        }`}
      >
        다시 시도
      </button>
    </div>
  );
}
