import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import api from "api/api";
import Swal from "sweetalert2";
import { extractRows, isCellChanged } from "utils/recruitmentScreenShared";

// 공고·파출업체 목록 조회와 표에서 바로 고친 행 저장을 처리하는 공통 훅
// 고친 값은 서버 목록과 따로 보관해 다시 조회해도 저장 전 입력이 사라지지 않음
export function useManagementRows(endpoint) {
  // 서버 목록과 조회·저장 진행 상태
  const [serverRows, setServerRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  // 실패·성공 안내 문구 (값이 생기면 안내창으로 띄우고 비움)
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (!error) return;
    Swal.fire("실패", error, "error");
    setError("");
  }, [error]);
  useEffect(() => {
    if (!notice) return;
    Swal.fire("저장 완료", notice, "success");
    setNotice("");
  }, [notice]);
  // 기존 행별 고친 값 (식별자 → 바뀐 항목)과 아직 저장하지 않은 신규 행 목록
  const [edits, setEdits] = useState({});
  const [newRows, setNewRows] = useState([]);
  // 이전 조회 응답이 덮어쓰지 않게 하는 요청 번호
  const sequence = useRef(0);
  // 저장 버튼 연속 클릭 방지용 진행 여부
  const savingRef = useRef(false);

  // 목록을 다시 조회하는 함수
  const reload = useCallback(async () => {
    const request = ++sequence.current;
    setLoading(true);
    try {
      const response = await api.get(endpoint);
      const result = extractRows(response.data);
      // 마지막 요청의 응답만 반영
      if (request === sequence.current) setServerRows(result);
      return true;
    } catch (failure) {
      if (request === sequence.current)
        setError(
          failure.response?.data?.message || failure.message || "목록을 불러오지 못했습니다."
        );
      return false;
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [endpoint]);
  // 처음 들어올 때 목록 조회, 화면을 닫으면 대기 중인 응답 무시
  useEffect(() => {
    reload();
    return () => {
      sequence.current += 1;
    };
  }, [reload]);

  // 화면 표시 목록 (신규 행이 맨 위, 고친 행은 원래 값을 _original로 함께 보관)
  // 고치지 않은 행은 서버 행 그대로 두어 행 단위로 다시 그리기를 줄임
  const rows = useMemo(
    () => [
      ...newRows,
      ...serverRows.map((row) =>
        edits[row.id] ? { ...row, ...edits[row.id], _original: row } : row
      ),
    ],
    [newRows, serverRows, edits]
  );

  // 표 칸에서 바꾼 값을 반영하는 함수
  const updateRow = useCallback((row, patch) => {
    if (row._isNew) {
      setNewRows((list) =>
        list.map((item) => (item._rid === row._rid ? { ...item, ...patch } : item))
      );
      return;
    }
    setEdits((current) => ({ ...current, [row.id]: { ...current[row.id], ...patch } }));
  }, []);

  // 맨 위에 신규 입력 행을 추가하는 함수
  const addRow = useCallback((initial) => {
    setNewRows((list) => [
      { ...initial, _isNew: true, _rid: `NEW_${Date.now()}_${list.length}` },
      ...list,
    ]);
  }, []);

  // 저장하지 않은 입력을 모두 버리는 함수
  const discardChanges = useCallback(() => {
    setEdits({});
    setNewRows([]);
    setError("");
  }, []);

  // 저장할 행 (신규 행과 한 칸이라도 원래 값과 다른 기존 행)
  const changedRows = useMemo(
    () =>
      rows.filter(
        (row) =>
          row._isNew ||
          (row._original && Object.keys(edits[row.id] || {}).some((key) => isCellChanged(row, key)))
      ),
    [rows, edits]
  );

  // 바뀐 행을 차례로 등록·수정한 뒤 목록을 한 번 다시 조회하는 함수
  // toPayload로 화면 전용 값을 서버 요청값으로 바꾸고, 실패하면 그 행부터 입력을 남겨 다시 저장할 수 있게 함
  const saveChanged = async (toPayload = (row) => row) => {
    if (savingRef.current || !changedRows.length) return false;
    savingRef.current = true;
    setSaving(true);
    setError("");
    setNotice("");
    // 저장이 끝날 때까지 다른 화면과 같은 저장 중 안내창 표시 (바깥 클릭·ESC로 닫히지 않음)
    Swal.fire({
      title: "저장 중...",
      text: "잠시만 기다려 주세요.",
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => Swal.showLoading(),
    });
    let savedCount = 0;
    // 저장 결과 안내 (저장 중 안내창을 닫은 뒤 띄움)
    let result = null;
    try {
      // eslint-disable-next-line no-restricted-syntax
      for (const row of changedRows) {
        const { _isNew, _rid, _original, ...values } = row;
        const payload = { ...toPayload(values), user_id: localStorage.getItem("user_id") || "" };
        // eslint-disable-next-line no-await-in-loop
        const response = _isNew
          ? await api.post(endpoint, payload)
          : await api.put(`${endpoint}/${encodeURIComponent(row.id)}`, payload);
        if (Number(response.data?.code) !== 200)
          throw new Error(response.data?.message || "저장하지 못했습니다.");
        // 저장한 행은 보관 중인 입력에서 제거
        if (_isNew) setNewRows((list) => list.filter((item) => item._rid !== _rid));
        else
          setEdits((current) => {
            const next = { ...current };
            delete next[row.id];
            return next;
          });
        savedCount += 1;
      }
      result = { notice: `${savedCount}건 저장되었습니다.` };
      return true;
    } catch (failure) {
      const message = failure.response?.data?.message || failure.message || "저장하지 못했습니다.";
      result = { error: savedCount ? `${savedCount}건 저장 후 실패했습니다. ${message}` : message };
      return false;
    } finally {
      // 저장한 행을 목록에 반영 (실패 시에도 앞서 저장된 행 반영)
      if (savedCount && !(await reload()))
        result = { error: "저장은 완료됐지만 목록을 다시 불러오지 못했습니다. 새로고침해 주세요." };
      savingRef.current = false;
      setSaving(false);
      Swal.close();
      if (result?.notice) setNotice(result.notice);
      if (result?.error) setError(result.error);
    }
  };

  return {
    rows,
    changedRows,
    loading,
    saving,
    error,
    notice,
    reload,
    updateRow,
    addRow,
    discardChanges,
    saveChanged,
    setError,
    setNotice,
  };
}
