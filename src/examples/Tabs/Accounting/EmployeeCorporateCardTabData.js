// =====================================================================
// 회계 > 직원 법인카드 탭 API 호출 모음
// - 탭 화면(EmployeeCorporateCardTab.js)은 이 파일의 함수만 사용해 서버와 통신
// =====================================================================
import api from "api/api";

// 직원 법인카드 목록을 조회하는 함수
export const fetchEmployeeCorporateCardList = async () => {
  const res = await api.get("/Account/EmployeeCorporateCardList");
  return Array.isArray(res.data) ? res.data : [];
};

// 카드 소지 직원 후보(본사 직원) 목록을 조회하는 함수
export const fetchEmployeeCorporateCardHolderList = async () => {
  const res = await api.get("/Account/EmployeeCorporateCardHolderList");
  return Array.isArray(res.data) ? res.data : [];
};

// 직원 법인카드를 추가·수정하는 함수 (rows: 카드 행 배열)
export const saveEmployeeCorporateCards = (rows) =>
  api.post("/Account/EmployeeCorporateCardSave", rows);

// 선택한 연월·팀의 사용내역을 조회하는 함수
export const fetchEmployeeCorporateCardPaymentList = async ({ year, month, department }) => {
  const res = await api.get("/Account/EmployeeCorporateCardPaymentList", {
    params: { year, month, department },
  });
  return Array.isArray(res.data) ? res.data : [];
};

// 사용내역 한 건을 영수증 파일과 함께 저장하는 함수 (form: FormData)
export const saveEmployeeCorporateCardPayment = (form) =>
  api.post("/Account/EmployeeCorporateCardPaymentSave", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });

// 사용내역 한 건을 삭제 처리하는 함수
export const deleteEmployeeCorporateCardPayment = ({ sale_id, user_id }) =>
  api.post("/Account/EmployeeCorporateCardPaymentDelete", { sale_id, user_id });
