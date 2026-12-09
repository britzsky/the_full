import { useEffect, useRef, useState } from "react";
import api from "api/api";

// 파출 인력 이름 검색 상태를 관리하는 훅
// 이름칸이 비어 있으면 보고 있는 연·월 기준 이 업장 최근 출근 인력, 입력하면 이름 검색 결과를 목록으로 제공
export default function useDispatchPersonAutocompleteData(accountId, year, month) {
  // 이름 입력값과 선택한 기존 인력
  const [input, setInput] = useState("");
  const [selected, setSelected] = useState(null);
  // 검색 결과, 실패 문구
  const [options, setOptions] = useState([]);
  const [error, setError] = useState("");
  // 이전 검색 응답이 덮어쓰지 않게 하는 요청 번호
  const requestSequence = useRef(0);

  // 입력 후 300ms 뒤 검색 (이미 선택했으면 생략)
  useEffect(() => {
    const sequence = ++requestSequence.current;
    setOptions([]);
    setError("");
    if (selected) return undefined;
    // 이름칸이 비어 있으면 이 업장 최근 출근 인력 조회 (실패하면 목록 없이 둠)
    if (!input.trim()) {
      if (!accountId || !year || !month) return undefined;
      api
        .get("/Account/DispatchRecentPeople", { params: { account_id: accountId, year, month } })
        .then((response) => {
          if (sequence !== requestSequence.current) return;
          if (Number(response.data?.code) === 200 && Array.isArray(response.data?.list)) {
            setOptions(response.data.list);
          }
        })
        .catch(() => {});
      return () => {
        requestSequence.current += 1;
      };
    }
    // 한글 입력 중 완성되지 않은 자음·모음(예: "ㄹ", "김ㅇ"의 "ㅇ")은 빼고 검색, 남는 글자가 없으면 검색 생략
    const query = input.replace(/[ㄱ-ㅎㅏ-ㅣ]/g, "").trim();
    if (!query) return undefined;
    const timer = setTimeout(async () => {
      try {
        // 거래처와 이름으로 검색
        const response = await api.get("/Account/DispatchPersonSearch", {
          params: { account_id: accountId, name: query },
        });
        // 이전 요청 응답은 무시
        if (sequence !== requestSequence.current) return;
        if (Number(response.data?.code) !== 200 || !Array.isArray(response.data?.list)) {
          throw new Error(response.data.message || "인력 검색에 실패했습니다.");
        }
        setOptions(response.data.list);
      } catch (failure) {
        // 현재 요청이 실패했을 때만 안내
        if (sequence === requestSequence.current)
          setError("인력 검색에 실패했습니다. 다시 입력해 주세요.");
      }
    }, 300);
    // 입력이 바뀌거나 화면을 닫으면 예약한 검색 취소
    return () => {
      clearTimeout(timer);
      requestSequence.current += 1;
    };
  }, [accountId, year, month, input, selected]);

  // 지금 목록이 최근 출근 인력 목록인지 여부 (이름칸이 비어 있을 때)
  const recent = !input.trim();

  return { input, setInput, selected, setSelected, options, error, recent };
}
