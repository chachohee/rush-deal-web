const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&#x27;": "'",
  "&#x2F;": "/",
};

const decode = (s: string) => s.replace(/&(?:amp|lt|gt|quot|#39|#x27|#x2F);/g, (e) => ENTITIES[e]);

/** 검색 결과의 <mark>…</mark> 만 강조하고 나머지는 글자 그대로 보여 준다. HTML 로 해석하지 않는다. */
export default function Highlight({ html }: { html: string }) {
  return html
    .split(/(<mark>.*?<\/mark>)/g)
    .map((part, i) =>
      part.startsWith("<mark>") ? (
        <mark key={i}>{decode(part.slice(6, -7))}</mark>
      ) : (
        <span key={i}>{decode(part)}</span>
      )
    );
}
