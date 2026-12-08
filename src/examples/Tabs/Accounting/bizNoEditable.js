// =====================================================================
// 법인카드·개인구매 관리 4개 탭 공통 사업자번호 입력 처리
// - 숫자만 남기고 000-00-00000 형식으로 맞춤 (한글·영문 입력 차단)
// =====================================================================

// 사업자번호 포맷 변환 (숫자 최대 10자리 → XXX-XX-XXXXX)
export const formatBizNo = (v) => {
  const d = String(v ?? "")
    .replace(/\D/g, "")
    .slice(0, 10);
  if (d.length <= 3) return d;
  if (d.length <= 5) return `${d.slice(0, 3)}-${d.slice(3)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
};

// 직접 입력 칸(contentEditable) 내용을 사업자번호 형식으로 바로 고치고 커서를 끝으로 보내는 함수
export const enforceBizNoEditable = (el) => {
  if (!el) return;
  const raw = String(el.innerText ?? "");
  const formatted = formatBizNo(raw);
  if (raw === formatted) return;
  el.innerText = formatted;
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  if (!sel) return;
  sel.removeAllRanges();
  sel.addRange(range);
};
