import { useEffect, useRef } from "react";
import Swal from "sweetalert2";

// -------------------------------------------------------------
// 법인카드·개인구매 탭(AccountingTab_3) 세 탭의 거래처·연·월을 하나로 맞추는 훅
// - 보고 있는 탭에서 거래처·연·월이 바뀌면 공통값(sharedFilter)에 올림
// - 다른 탭으로 넘어가면 그 탭이 공통값을 받아 같은 거래처·연월로 조회
// - 넘어간 탭에 저장하지 않은 수정이 있으면 저장/취소 후 이동/중단을 한 번만 물어봄
// -------------------------------------------------------------
export default function useSharedAccountFilter({
  active,
  sharedFilter,
  onFilterChange,
  accountId,
  year,
  month,
  applyFilter,
  hasDirtyRows,
  saveAllRef,
}) {
  // 이 탭이 보이게 된 뒤 공통값 반영을 마쳤는지 여부
  const syncedRef = useRef(false);

  useEffect(() => {
    if (!active || !sharedFilter || !onFilterChange) {
      syncedRef.current = false;
      return;
    }

    const local = { accountId: String(accountId ?? ""), year: Number(year), month: Number(month) };

    // 탭이 막 보이게 됐을 때: 공통값이 내 값과 다르면 공통값으로 맞춤
    if (!syncedRef.current) {
      syncedRef.current = true;
      const shared = sharedFilter;
      const differs =
        shared.accountId &&
        (shared.accountId !== local.accountId || shared.year !== local.year || shared.month !== local.month);
      if (differs) {
        (async () => {
          if (hasDirtyRows()) {
            const result = await Swal.fire({
              title: "미저장 변경사항이 있습니다.",
              text: "저장 후 이동하시겠습니까?",
              icon: "warning",
              showCancelButton: true,
              showDenyButton: true,
              confirmButtonText: "저장 후 이동",
              denyButtonText: "취소 후 이동",
              cancelButtonText: "취소",
              confirmButtonColor: "#1976d2",
              denyButtonColor: "#e53935",
              cancelButtonColor: "#9e9e9e",
            });
            // 취소: 이 탭 값을 그대로 두고, 이 탭 값을 공통값으로 올림
            if (result.isDismissed) {
              if (local.accountId) onFilterChange(local);
              return;
            }
            if (result.isConfirmed) await saveAllRef.current?.();
          }
          applyFilter(shared);
        })();
        return;
      }
    }

    // 보고 있는 탭의 거래처·연·월을 공통값으로 올림
    if (local.accountId) onFilterChange(local);
  }, [active, accountId, year, month]); // 공통값·함수는 탭이 보일 때와 이 탭 값이 바뀔 때만 확인
}
