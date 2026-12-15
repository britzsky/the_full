import dayjs from "dayjs";
import api from "api/api";

// 예산 초과 안내 팝업과 2026년 11월 1주차에 공통으로 표시하는 작성 예시
export const WEEK_OVER_REASON_EXAMPLE =
  "1주차 누적 사용액은 662,295원으로, 누적 예산 624,788원 대비 37,507원 초과했습니다(예산 대비 106.00%). 11/5 발주 시 냉동육과 건식 재고를 확인하지 않아, 2주차에 사용할 물량 일부를 1주차에 미리 구매했습니다.";
export const WEEK_OVER_PLAN_EXAMPLE =
  "2주차에는 냉동육과 건식 재고를 우선 사용하고, 해당 품목의 발주를 줄여 1주차 초과분 37,507원을 만회하겠습니다. 이후 발주 전 실제 재고와 예정 식수를 확인해 부족한 수량만 주문하겠습니다. 11/15(2주차 마감)까지 누적 사용액을 적정 예산 이내로 맞추겠습니다.";

// 콤마가 섞인 금액 문자열을 숫자로 바꾸는 함수
const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return 0;
  return Number(String(value).replace(/,/g, "")) || 0;
};

// 집계표 행의 일자 칸(day_1~) 중 금액이 하나라도 있는지 판정하는 함수 (본사 집계표 빈 기타 항목 접기 기준)
// 같은 달 +/- 상쇄로 합계가 0이어도 사용한 행으로 보도록 합계가 아닌 일자 칸으로 판정
export const hasTallyDayAmount = (row) =>
  Object.entries(row || {}).some(([key, value]) => key.startsWith("day_") && toNumber(value) !== 0);

// 집계표 행(type) 노출/숨김 규칙 (집계표 화면과 예산 초과 판정이 같은 규칙을 사용)
// mode: "onlyMonth"       → 지정된 year/month 에만 노출, 그 외 월은 숨김
// mode: "hiddenFromMonth" → 지정된 year/month부터(이후 포함) 숨김, 그 이전은 계속 노출
// accountId를 지정하면 해당 거래처에만 규칙이 적용됨 (미지정 시 전체 거래처 공통 적용)
export const ROW_TYPE_VISIBILITY_RULES = [
  { mode: "onlyMonth", types: ["1030", "1031"], year: 2026, month: 7 },
  { mode: "onlyMonth", types: ["1010"], year: 2026, month: 1 },
  { mode: "hiddenFromMonth", types: ["3", "4"], year: 2026, month: 5, accountId: "20250819193630" }, // 강남(웰스토리)
];

// 노출 규칙에 따라 해당 거래처·연월에 보여야 하는 집계표 행만 남기는 함수
export const filterTallyRowsByVisibility = (rows, targetYear, targetMonth, targetAccountId) => {
  const y = Number(targetYear);
  const m = Number(targetMonth);
  const accountId = String(targetAccountId ?? "").trim();
  return (rows || []).filter((r) => {
    const t = String(r.type);
    return ROW_TYPE_VISIBILITY_RULES.every((rule) => {
      if (!rule.types.includes(t)) return true;
      if (rule.accountId && rule.accountId !== accountId) return true;
      if (rule.mode === "onlyMonth") return y === rule.year && m === rule.month;
      if (rule.mode === "hiddenFromMonth") {
        const isAfterCutoff = y > rule.year || (y === rule.year && m >= rule.month);
        return !isAfterCutoff;
      }
      return true;
    });
  });
};

// 집계표 행이 식자재 예산 사용금액에 들어가는지 판정하는 함수 (BudgetTotalSave 프로시저 5단계와 같은 기준)
// - 2026-11 이전 : 소모품 type 1002(기타경비)만 제외
// - 2026-11      : 위에 더해 한결소래(20250819193510)의 type 1044 제외
// - 2026-12 부터 : 매핑 마스터에서 소모품(account_type=1)인 type 전부 제외
export const isFoodBudgetRow = (row, year, month, accountId) => {
  const t = String(row?.type ?? "");
  if (t === "1002") return false;
  const ym = Number(year) * 100 + Number(month);
  if (ym === 202611 && String(accountId ?? "").trim() === "20250819193510" && t === "1044") return false;
  if (ym >= 202612 && String(row?.account_type ?? "") === "1") return false;
  return true;
};

// 소모품 조회 행 첫 칸에 표시하는 이름 (웰스토리 type 1~4, 아워홈 type 1042)
export const SUPPLY_ROW_LABELS = {
  1: "└ 웰스토리 소모품",
  2: "└ 웰스토리 소모품",
  3: "└ 웰스토리 소모품",
  4: "└ 웰스토리 소모품",
  1042: "└ 아워홈 소모품",
};

// 집계표 행에서 해당 칸(day_N 또는 total)의 소모품 금액을 가져오는 함수 (백엔드가 내려주는 supply_day_N 기준)
export const getSupplyAmount = (row, colKey) => {
  if (colKey === "total") {
    let sum = 0;
    for (let i = 1; i <= 31; i++) sum += toNumber(row?.[`supply_day_${i}`]);
    return sum;
  }
  const m = /^day_(\d+)$/.exec(String(colKey));
  return m ? toNumber(row?.[`supply_day_${m[1]}`]) : 0;
};

// 집계표 행에서 해당 칸의 식자재 금액(집계표 값 - 소모품)을 계산하는 함수 (집계표 값이 더 작으면 음수 그대로)
export const getFoodAmount = (row, colKey) => toNumber(row?.[colKey]) - getSupplyAmount(row, colKey);

// 집계표 행에 소모품 금액이 하나라도 있는지 판정하는 함수 (소모품 조회 행 표시 여부 기준)
export const hasSupplyAmount = (row) =>
  Object.entries(row || {}).some(([key, value]) => key.startsWith("supply_day_") && toNumber(value) !== 0);

// 일자별 식자재 사용금액 배열(소모품 제외, isFoodBudgetRow 기준)을 만드는 함수
export const buildDailyFoodUsed = (rows, year, month, accountId) => {
  const days = dayjs(`${year}-${String(month).padStart(2, "0")}-01`).daysInMonth();
  const foodRows = filterTallyRowsByVisibility(rows, year, month, accountId).filter((r) =>
    isFoodBudgetRow(r, year, month, accountId)
  );
  return Array.from({ length: days }, (_, i) =>
    foodRows.reduce((sum, r) => sum + getFoodAmount(r, `day_${i + 1}`), 0)
  );
};

// 해당 월을 월~일 기준 주차로 나누는 함수 (월 경계에서 주차가 잘림)
// 월초 일요일은 이전 달 주차에 속하므로 별도 주차를 만들지 않음
// deadline은 그 주 일요일(월말을 넘어도 실제 일요일)
// 반환: [{ weekNo, startDay, endDay, startDate, endDate, labelEndDate, deadline }]
export const getBudgetWeeks = (year, month) => {
  const first = dayjs(`${year}-${String(month).padStart(2, "0")}-01`);
  const days = first.daysInMonth();
  const weeks = [];
  let current = null;

  for (let d = 1; d <= days; d++) {
    const dow = first.date(d).day(); // 0=일 ~ 6=토
    if (!current && dow !== 0) {
      current = { weekNo: weeks.length + 1, startDay: d, endDay: d };
      weeks.push(current);
    } else if (current) {
      current.endDay = d;
    }
    if (dow === 0) current = null;
  }

  return weeks.map((w) => {
    const start = first.date(w.startDay);
    const end = first.date(w.endDay);
    // 주차가 속한 달력 주의 월요일
    const monday = start.subtract((start.day() + 6) % 7, "day");
    // 팝업 표시용 끝 날짜: 그 주 일요일(월말을 넘으면 월말)
    const sunday = monday.add(6, "day");
    const labelEnd = sunday.isAfter(first.endOf("month"), "day") ? first.endOf("month") : sunday;
    return {
      ...w,
      startDate: start.format("YYYY-MM-DD"),
      endDate: end.format("YYYY-MM-DD"),
      labelEndDate: labelEnd.format("YYYY-MM-DD"),
      // 작성 기한: 해당 주 일요일
      deadline: sunday.format("YYYY-MM-DD"),
    };
  });
};

// 주차별 식자재 누적 사용금액과 누적 예산을 일자마다 비교해 초과 여부·작성 가능 여부를 판정하는 함수
// dayStatus: 토·일을 한 칸으로 묶은 일자별 판정 (토요일부터 일요일 예산까지 적용)
// status: "over"(마지막 판정일 누적 103% 이상) | "ok"(주차 종료 후 예산 이내) | "pending"(진행 중·예산 이내)
export const evaluateBudgetWeeks = ({ year, month, budget, dailyUsed, today = dayjs().format("YYYY-MM-DD") }) => {
  const first = dayjs(`${year}-${String(month).padStart(2, "0")}-01`);
  const days = dailyUsed?.length || first.daysInMonth();
  const monthBudget = toNumber(budget);
  // d일까지 누적 사용금액과 누적 예산
  const cumUsedAt = (d) => (dailyUsed || []).slice(0, d).reduce((a, b) => a + toNumber(b), 0);
  const baseBudgetAt = (d) => (monthBudget * d) / days;

  return getBudgetWeeks(year, month).map((w) => {
    const dayStatus = [];
    for (let d = w.startDay; d <= w.endDay; d++) {
      const date = first.date(d).format("YYYY-MM-DD");
      // 토요일 발주에 일요일 몫을 포함하며 월말에는 해당 월의 예산까지만 적용
      const endDay = first.date(d).day() === 6 ? Math.min(d + 1, w.endDay) : d;
      const endDate = first.date(endDay).format("YYYY-MM-DD");
      const usedDay = endDate <= today ? endDay : d;
      let st = "pending";
      if (date <= today) {
        st = monthBudget > 0 && cumUsedAt(usedDay) * 100 >= baseBudgetAt(endDay) * 103 ? "over" : "ok";
      }
      dayStatus.push({ day: d, date, endDay, endDate, usedDay, status: st });
      d = endDay;
    }
    // 진행 주차는 마지막 판정일까지 집계하고 토요일에는 일요일 예산도 포함
    const judgedDays = dayStatus.filter((x) => x.status !== "pending");
    const lastJudged = judgedDays[judgedDays.length - 1];
    const refDay = lastJudged ? lastJudged.endDay : w.endDay;
    const cumUsed = cumUsedAt(lastJudged ? lastJudged.usedDay : w.endDay);
    const baseBudget = baseBudgetAt(refDay);
    const ratio = baseBudget > 0 ? (cumUsed / baseBudget) * 100 : 0;
    // 매일 마지막 판정일의 누적 비율로 판단 (중간에 넘었어도 지금 예산 안이면 초과 아님)
    let status = "pending";
    if (lastJudged?.status === "over") status = "over";
    else if (today > w.endDate) status = "ok";
    return {
      ...w,
      dayStatus,
      cumUsed,
      baseBudget,
      budgetEndDate: first.date(refDay).format("YYYY-MM-DD"),
      ratio,
      status,
      writable: status === "over" && today <= w.deadline,
    };
  });
};

// 주차별 예산 초과 사유·개선 계획 목록을 조회하는 함수
export const fetchWeekOverList = async (accountId, year, month) => {
  const res = await api.get("/Operate/TallySheetWeekOverList", {
    params: { account_id: accountId, year, month },
  });
  const raw = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
  return Array.isArray(raw) ? raw : [];
};

// 초과사유·개선계획 저장 성공 시 발생시키는 브라우저 이벤트 이름 (알림 종 목록 재조회용)
export const WEEK_OVER_SAVED_EVENT = "tallyWeekOverSaved";

// 주차별 예산 초과 사유·개선 계획을 저장하는 함수
export const saveWeekOver = async (payload) => {
  const res = await api.post("/Operate/TallySheetWeekOverSave", payload);
  const raw = typeof res.data === "string" ? JSON.parse(res.data) : res.data;
  return raw || {};
};

// 현장 로그인 시 팝업으로 알릴 주차(초과·작성 기한 내·사유 또는 계획 미작성)를 당월·전월에서 찾는 함수
export const fetchPendingWeekOverAlerts = async (accountId) => {
  if (!accountId) return [];
  const now = dayjs();
  const targets = [now, now.subtract(1, "month")].map((d) => ({ year: d.year(), month: d.month() + 1 }));

  const results = await Promise.all(
    targets.map(async ({ year, month }) => {
      const [tallyRes, budgetRes, saved] = await Promise.all([
        api.get("/Operate/TallySheetList", { params: { account_id: accountId, year, month } }),
        api.get("/Operate/BudgetManageMentList", { params: { account_id: accountId, year, month } }),
        fetchWeekOverList(accountId, year, month),
      ]);
      const budgetList = Array.isArray(budgetRes.data) ? budgetRes.data : budgetRes.data?.data || [];
      const budgetRow = budgetList.find((x) => x && x.budget_grant != null) || budgetList[0];
      const dailyUsed = buildDailyFoodUsed(tallyRes.data || [], year, month, accountId);
      const weeks = evaluateBudgetWeeks({ year, month, budget: budgetRow?.budget_grant, dailyUsed });

      return weeks
        .filter((w) => w.writable)
        .filter((w) => {
          const row = saved.find((s) => Number(s.week_no) === w.weekNo);
          return !String(row?.over_reason || "").trim() || !String(row?.fix_plan || "").trim();
        })
        .map((w) => ({ ...w, year, month }));
    })
  );

  return results.flat();
};
