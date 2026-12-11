/* eslint-disable react/function-component-definition */
import { useState, useCallback, useRef, useEffect } from "react";
import api from "api/api";

// 급여 입력값의 쉼표·문자 제거 및 숫자 변환 실패값의 0 처리
const parseNumber = (value) => {
  if (value === null || value === undefined || value === "") return 0;
  return (
    Number(
      String(value)
        .replace(/,/g, "")
        .replace(/[^\d-]/g, "")
    ) || 0
  );
};

// 급여 표시용 한국어 천 단위 구분 및 미입력값의 빈 문자열 반환
const formatNumber = (value) => {
  if (value === null || value === undefined || value === "") return "";
  return Number(value).toLocaleString();
};

// 차량 보유 여부의 대문자 Y·N 통일 및 Y 이외 값의 N 처리
const normalizeYn = (value) => {
  const v = String(value ?? "").toUpperCase();
  return v === "Y" ? "Y" : "N";
};

// 연락처의 숫자 최대 11자리 추출 및 화면 표시용 하이픈 구분
const formatPhone = (value) => {
  if (value === null || value === undefined) return "";
  const digits = String(value).replace(/\D/g, "").slice(0, 11);
  if (!digits) return "";
  if (digits.length > 7) return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
  if (digits.length > 3) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  return digits;
};

// 서버 인력 응답의 편집 행 변환 및 인력번호 우선 행 식별자·입력 기본값 부여
const normalizeRow = (item, index = 0) => ({
  _rid: item?.member_id ? `MEMBER_${item.member_id}` : `ROW_${item?.idx ?? index}`,
  member_id: item?.member_id ?? "",
  dispatch_account: item?.dispatch_account ?? "",
  birth_year: item?.birth_year ?? "",
  source: item?.source ?? "erp",
  // 실제 파출 근무 기록이 있는 업장명·지역 목록 (조회 전용, 저장 대상 아님)
  work_accounts: item?.work_accounts ?? "",
  work_regions: item?.work_regions ?? "",
  // 동일인 최신 실제 근무 기록의 출퇴근 시간 (조회 전용, 인력정보 저장 대상 제외)
  latest_start_time: item?.latest_start_time ?? "",
  latest_end_time: item?.latest_end_time ?? "",
  // 최근 실제 근무 기록의 출근부 급여 (인력관리 급여가 비어 있을 때 회색 안내값, 저장 대상 아님)
  latest_salary: item?.latest_salary ?? null,
  _isNew: false,
  idx: item?.idx ?? null,
  name: item?.name ?? "",
  position_type: String(item?.position_type ?? "4"),
  phone: formatPhone(item?.phone),
  salary: parseNumber(item?.salary),
  car_yn: normalizeYn(item?.car_yn),
  note: item?.note ?? "",
  status: String(item?.status ?? "1"),
  manpower_type: String(item?.manpower_type ?? "1"),
});

// 인력관리 목록 조회·편집 원본 보관 및 변경 인력 일괄 저장
export default function useAccountEmergencyMemberSheetData() {
  // 화면 편집 행과 변경 여부 비교용 조회 직후 원본 행의 분리 보관
  const [activeRows, setActiveRows] = useState([]);
  const [originalRows, setOriginalRows] = useState([]);
  // 인력번호별 실제 파출 근무일 목록 (시트에서 인력 한 명 아래 날짜 행으로 펼침, 조회 전용)
  const [workDays, setWorkDays] = useState(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // 연속 이름 검색 시 이전 조회 응답의 목록 덮어쓰기 방지용 요청 순번
  const sequence = useRef(0);

  // 이름 조건에 따른 인력 목록 조회 및 최신 응답의 편집 행·원본 행 동시 갱신
  const fetchAccountMembersAllList = useCallback(async ({ name = "" } = {}) => {
    const request = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const [res, dayRes] = await Promise.all([
        api.get("/Operate/DispatchPeople", {
          params: {
            name: String(name ?? ""),
          },
        }),
        api.get("/Operate/DispatchPeople/WorkDays"),
      ]);

      if (Number(res.data?.code) !== 200)
        throw new Error(res.data?.message || "인력 조회에 실패했습니다.");
      if (Number(dayRes.data?.code) !== 200)
        throw new Error(dayRes.data?.message || "근무일 조회에 실패했습니다.");
      const raw = res?.data?.list ?? res?.data?.data ?? res?.data ?? [];
      const rows = Array.isArray(raw) ? raw.map((item, index) => normalizeRow(item, index)) : [];
      // 근무일을 인력번호별로 묶음 (서버에서 인력번호·날짜 오름차순으로 옴)
      const dayMap = new Map();
      (Array.isArray(dayRes.data?.list) ? dayRes.data.list : []).forEach((day) => {
        const key = String(day.member_id);
        if (!dayMap.has(key)) dayMap.set(key, []);
        dayMap.get(key).push(day);
      });

      if (request !== sequence.current) return rows;
      setWorkDays(dayMap);
      setActiveRows(rows);
      setOriginalRows(rows.map((row) => ({ ...row })));
      return rows;
    } catch (err) {
      if (request === sequence.current)
        setError(err.response?.data?.message || err.message || "인력을 불러오지 못했습니다.");
      return [];
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, []);

  // 화면에서 선별한 저장 대상 인력의 입력값 정리 및 사용자 식별자를 포함한 일괄 저장 요청
  const saveData = useCallback(async (rows) => {
    const SAVE_ENDPOINT = "/Operate/DispatchPeople";

    // 신규·기존 인력 식별값과 편집 가능 항목만 전송하고 조회 전용 근무 업장·지역 제외
    const payload = (rows || []).map((row) => ({
      idx: row?.idx ?? null,
      member_id: row?.member_id || "",
      dispatch_account: row?.dispatch_account || "",
      birth_year: row?.birth_year || "",
      name: String(row?.name ?? "").trim(),
      position_type: String(row?.position_type ?? "4"),
      phone: String(row?.phone ?? "").trim() || null,
      salary: parseNumber(row?.salary),
      car_yn: normalizeYn(row?.car_yn),
      note: String(row?.note ?? ""),
      status: String(row?.status ?? "1"),
      manpower_type: String(row?.manpower_type ?? "1"),
      user_id: localStorage.getItem("user_id") || "",
    }));

    const res = await api.post(SAVE_ENDPOINT, { data: payload });
    return res;
  }, []);

  // 우클릭 행삭제 요청 (서버는 인력 마스터에 삭제 표시만 남기고 출근부 파출명부는 유지)
  const deletePerson = useCallback(async (memberId) => {
    const res = await api.put(`/Operate/DispatchPeople/${encodeURIComponent(memberId)}/Delete`, {
      user_id: localStorage.getItem("user_id") || "",
    });
    if (Number(res.data?.code) !== 200)
      throw new Error(res.data?.message || "삭제하지 못했습니다.");
  }, []);

  return {
    activeRows,
    setActiveRows,
    originalRows,
    setOriginalRows,
    workDays,
    loading,
    error,
    fetchAccountMembersAllList,
    saveData,
    deletePerson,
  };
}

export { parseNumber, formatNumber };

// 인력관리에서 선택한 인력의 파출 등록·근무 이력 및 조회 상태 관리
export function useDispatchPersonHistory(historyPerson) {
  // 파출이력 팝업의 조회 결과·실패 문구·진행 표시 상태
  const [historyRows, setHistoryRows] = useState([]);
  const [historyError, setHistoryError] = useState("");
  const [historyLoading, setHistoryLoading] = useState(false);

  // 선택 인력 변경 시 명부 등록·일별 근무 이력 조회 및 이전 응답 반영 차단
  useEffect(() => {
    if (!historyPerson) return undefined;
    let active = true;
    // 다른 인력 선택 시 이전 인력의 이력·오류 초기화 및 신규 조회 시작
    setHistoryRows([]);
    setHistoryError("");
    setHistoryLoading(true);
    api
      .get(`/Operate/DispatchPeople/${encodeURIComponent(historyPerson.member_id)}/History`)
      .then(({ data }) => {
        if (Number(data?.code) !== 200 || !Array.isArray(data.list))
          throw new Error(data?.message || "이력을 조회하지 못했습니다.");
        if (active) setHistoryRows(data.list);
      })
      .catch((failure) => {
        if (active) setHistoryError(failure.response?.data?.message || failure.message);
      })
      .finally(() => {
        if (active) setHistoryLoading(false);
      });
    return () => {
      active = false;
    };
  }, [historyPerson]);
  return { historyRows, historyError, historyLoading };
}
