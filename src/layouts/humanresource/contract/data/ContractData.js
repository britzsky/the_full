/* eslint-disable react/function-component-definition */
// 인사 > 근로계약서 화면의 API 호출 모음 (거래처·직원·계약서 조회, 계약서 저장·삭제)
import { useCallback, useEffect, useState } from "react";
import api from "api/api";
import { sortAccountRows } from "utils/accountSort";

// 거래처 검색에 추가하는 본사 항목 (공용 거래처 목록 API에는 본사가 빠져 있음)
const HEAD_OFFICE_ACCOUNT = { account_id: "20261208103259", account_name: "본사(더채움)" };

// 로그인한 사용자 ID (본사 계약서 권한을 서버가 확인하는 값)
const loginUserId = () => localStorage.getItem("user_id") || "";

// 본사 계약서를 다룰 수 있는 인사팀(3)·개발팀(6)인지 확인하는 함수
// 직원 테스트 기간용 조건이며, 테스트가 끝나면 서버(ContractHeadOfficeManagerCount)와 함께 인사팀장(부서 3, 직책 1)만 허용
const isHeadOfficeManager = () => ["3", "6"].includes(localStorage.getItem("department"));

export default function useContractData() {
  // 거래처 선택 목록 (인사팀·개발팀은 본사 포함, 가나다순)
  const [accountList, setAccountList] = useState([]);
  // 계약서 현황 목록
  const [contractRows, setContractRows] = useState([]);
  // 작성 탭에서 선택한 거래처의 직원 목록 (재직 직원 + 채용 진행중 인원, 채용 인원은 rec_yn = Y)
  const [memberList, setMemberList] = useState([]);
  // 작성 탭에서 선택한 거래처의 파출 직원 목록 (기준월별)
  const [dispatchList, setDispatchList] = useState([]);

  // 시급제 근무타입 순번 목록 (직원의 idx가 여기 있으면 급여(salary) 값이 월급이 아니라 시급)
  const [hourlyWorkIdxs, setHourlyWorkIdxs] = useState([]);

  // 이름이 "시급"으로 시작하는 근무타입 조회 (인건비 계산과 같은 기준, 화면 진입 시 1회)
  useEffect(() => {
    api
      .get("/Operate/AccountMemberWorkSystemList")
      .then((res) =>
        setHourlyWorkIdxs(
          (res.data || [])
            .filter((row) => String(row.work_system || "").startsWith("시급"))
            .map((row) => String(row.idx))
        )
      )
      .catch((err) => console.error("AccountMemberWorkSystemList 조회 실패:", err));
  }, []);

  // 거래처 목록 조회 (화면 진입 시 1회)
  useEffect(() => {
    api
      .get("/Account/AccountList", { params: { account_type: "0" } })
      .then((res) => {
        const rows = res.data || [];
        setAccountList(isHeadOfficeManager() ? sortAccountRows([HEAD_OFFICE_ACCOUNT, ...rows]) : rows);
      })
      .catch(() => setAccountList([]));
  }, []);

  // 계약서 현황 목록을 검색 조건(거래처·상태·이름)으로 조회하는 함수
  const fetchContractList = useCallback(async (filter) => {
    try {
      const res = await api.get("/Operate/ContractList", {
        params: { ...filter, user_id: loginUserId() },
      });
      setContractRows(res.data || []);
    } catch (err) {
      console.error("ContractList 조회 실패:", err);
      setContractRows([]);
    }
  }, []);

  // 선택한 거래처의 재직 직원과 채용관리의 채용 진행중 인원을 함께 조회하는 함수 (작성 탭 직원 선택용)
  const fetchMemberList = useCallback(async (accountId) => {
    if (!accountId) {
      setMemberList([]);
      return;
    }
    try {
      // 본사는 현장 직원표가 아닌 ERP 계정의 본사 직원(대표 제외)을 조회
      if (String(accountId) === HEAD_OFFICE_ACCOUNT.account_id) {
        const headRes = await api.get("/Operate/ContractHeadOfficeMemberList", {
          params: { user_id: loginUserId() },
        });
        setMemberList(headRes.data || []);
        return;
      }
      const [res, recRows] = await Promise.all([
        api.get("/Operate/AccountMemberAllList", {
          params: { account_id: accountId, del_yn: "N" },
        }),
        // 채용 진행중 인원 조회가 실패해도 재직 직원은 선택할 수 있게 빈 목록으로 처리
        api
          .get("/Operate/ContractRecMemberList", { params: { account_id: accountId } })
          .then((recRes) => recRes.data || [])
          .catch((err) => {
            console.error("ContractRecMemberList 조회 실패:", err);
            return [];
          }),
      ]);
      const members = (res.data || []).filter(
        (row) => String(row.account_id) === String(accountId)
      );
      setMemberList([...members, ...recRows]);
    } catch (err) {
      console.error("직원 목록 조회 실패:", err);
      setMemberList([]);
    }
  }, []);

  // 선택한 거래처의 파출 직원 목록을 조회하는 함수 (기준월별 행, 최신월 먼저)
  const fetchDispatchList = useCallback(async (accountId) => {
    if (!accountId) {
      setDispatchList([]);
      return;
    }
    try {
      const res = await api.get("/Operate/ContractDispatchMemberList", {
        params: { account_id: accountId },
      });
      setDispatchList(res.data || []);
    } catch (err) {
      console.error("ContractDispatchMemberList 조회 실패:", err);
      setDispatchList([]);
    }
  }, []);

  // 선택한 거래처에 이미 작성된 계약서 목록을 조회하는 함수 (일괄 작성 대상의 기존 계약서 표시용)
  const fetchAccountContracts = async (accountId) => {
    const res = await api.get("/Operate/ContractList", {
      params: { account_id: accountId, user_id: loginUserId() },
    });
    return res.data || [];
  };

  // 요양원 일괄 작성: 공통 계약 조건 + 대상자 목록을 한 번에 저장하는 함수
  const saveContractBulk = async (payload) => {
    const res = await api.post("/Operate/ContractBulkSave", payload);
    return res.data;
  };

  // 계약서 1건 상세를 조회하는 함수 (현황 목록에서 계약서 열기)
  const fetchContractDetail = async (contractId) => {
    const res = await api.get("/Operate/ContractDetail", {
      params: { contract_id: contractId, user_id: loginUserId() },
    });
    return res.data;
  };

  // 계약서를 저장하는 함수 (contract_id 없으면 신규, 있으면 수정)
  const saveContract = async (payload) => {
    const res = await api.post("/Operate/ContractSave", payload);
    return res.data;
  };

  // 서명 전 계약서의 근로자에게 앱 알림을 다시 보내는 함수 (응답 push_count: 보낸 기기 수)
  const resendContractPush = async (contractId) => {
    const res = await api.post("/Operate/ContractPushResend", {
      contract_id: contractId,
      user_id: loginUserId(),
    });
    return res.data;
  };

  // 서명 전 계약서의 웹 서명 링크를 발급받는 함수 (응답 token·expire_dt에 링크 주소 url을 붙여 반환)
  // 링크 주소: API 주소(운영 /api) 뒤에 /sign/열쇠
  const issueContractWebLink = async (contractId) => {
    const res = await api.post("/Operate/ContractWebLink", {
      contract_id: contractId,
      user_id: loginUserId(),
    });
    const data = res.data || {};
    if (data.token) {
      const apiBase = String(api.defaults.baseURL || "").replace(/\/$/, "");
      data.url = new URL(`${apiBase}/sign/${data.token}`, window.location.origin).href;
    }
    return data;
  };

  // 계약서를 삭제 처리하는 함수 (서명 전 계약서만)
  const deleteContract = async (payload) => {
    const res = await api.post("/Operate/ContractDelete", payload);
    return res.data;
  };

  // 계약서 보기 PDF를 불러와 화면 표시용 주소(blob URL)로 만드는 함수 (서명본 또는 현재 양식으로 만든 PDF)
  const fetchContractViewPdf = async (contractId) => {
    const res = await api.get("/Operate/ContractViewPdf", {
      params: { contract_id: contractId, user_id: loginUserId() },
      responseType: "blob",
    });
    return URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
  };

  // 구분별 근로계약서 조항 양식을 조회하는 함수 (1 법인, 2 개인, 3 법인 파출)
  const fetchTemplate = useCallback(async (corType) => {
    const res = await api.get("/Operate/ContractTemplate", { params: { cor_type: corType } });
    return res.data || { clauses: [] };
  }, []);

  // 구분별 근로계약서 조항 양식을 저장하는 함수 (cor_type 포함, 그 구분의 서명 전 계약서에 바로 반영)
  const saveTemplate = async (payload) => {
    const res = await api.post("/Operate/ContractTemplateSave", payload);
    return res.data;
  };

  // 계약서 PDF를 요양원_성명_생년월일_계약서종류.pdf 형식으로 내려받는다.
  // 생년월일은 계약서 상세의 주민등록번호 앞 6자리 (조회 실패 시 생년월일 없이 저장)
  const downloadContractPdf = async (row) => {
    const pdfEndpoint = row.status === "서명완료" ? "ContractPdf" : "ContractViewPdf";
    const [res, detail] = await Promise.all([
      api.get(`/Operate/${pdfEndpoint}`, {
        params: { contract_id: row.contract_id, user_id: loginUserId() },
        responseType: "blob",
      }),
      api
        .get("/Operate/ContractDetail", {
          params: { contract_id: row.contract_id, user_id: loginUserId() },
        })
        .then((detailRes) => detailRes.data)
        .catch(() => null),
    ]);
    const birth6 = String(detail?.rrn || "").replace(/\D/g, "").slice(0, 6);
    // 파일명에 쓸 수 없는 문자(\ / : * ? " < > |)는 빼고 밑줄로 연결
    const title = (row.member_type || detail?.member_type) === "파출" ? "파출 근로계약서" : "근로계약서";
    const fileName = [row.account_name, row.name, birth6, title]
      .map((part) => String(part || "").replace(/[\\/:*?"<>|]/g, "").trim())
      .filter(Boolean)
      .join("_");
    const url = URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${fileName}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return {
    accountList,
    hourlyWorkIdxs,
    contractRows,
    memberList,
    setMemberList,
    dispatchList,
    setDispatchList,
    fetchContractList,
    fetchMemberList,
    fetchDispatchList,
    fetchAccountContracts,
    saveContractBulk,
    fetchContractDetail,
    saveContract,
    resendContractPush,
    issueContractWebLink,
    deleteContract,
    downloadContractPdf,
    fetchContractViewPdf,
    fetchTemplate,
    saveTemplate,
  };
}
