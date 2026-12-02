// 파출 계약서 전용 입력값과 양식 편집기에 표시할 값 자리
const weekdays = ["월", "화", "수", "목", "금", "토", "일"];

export const DISPATCH_FIELDS = {
  work_cycle: { label: "근무 주기", options: ["매주", "매일 단위"] },
  weekly_holiday: { label: "주휴일", options: ["", ...weekdays] },
  break_am_minutes: { label: "오전 휴게시간(분)", width: 44, numeric: true },
  break_pm_minutes: { label: "오후 휴게시간(분)", width: 44, numeric: true },
  wage_unit: { label: "임금 단위", options: ["시", "일", "월"] },
  bonus: { label: "상여금 여부", options: ["없음", "있음"] },
  allowance: { label: "기타급여 여부", options: ["없음", "있음"] },
  allowance_name1: { label: "첫 번째 수당명", width: 90 },
  allowance_pay1: { label: "첫 번째 수당 금액", width: 85, money: true },
  allowance_name2: { label: "두 번째 수당명", width: 90 },
  allowance_pay2: { label: "두 번째 수당 금액", width: 85, money: true },
  pay_cycle: { label: "지급 주기", options: ["매월", "매주", "매일"] },
  pay_day: { label: "지급일 (예: 25일 또는 금요일)", width: 90 },
  pay_method: { label: "지급방법", options: ["을의 예금통장에 지급", "을에게 직접 지급"] },
};

export const DEFAULT_DISPATCH_TERMS = {
  work_cycle: "매주",
  wage_unit: "일",
  bonus: "없음",
  allowance: "없음",
  pay_cycle: "매월",
  pay_method: "을의 예금통장에 지급",
};
