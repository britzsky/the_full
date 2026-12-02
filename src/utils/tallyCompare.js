// 집계표 비교 모달에서 화면 기준 금액(원본)과 집계표 금액을 type별·일자별로 맞춰 보는 계산 함수 모음

// 거래처 자료 입력 비교에서 빼는 type (현장 법인카드, 본사 법인카드 소모품·식재료, 개인구매)
export const TALLY_COMPARE_EXCLUDED_PURCHASE_TYPES = ["1000", "1002", "1003", "1008"];

// 콤마가 들어간 문자열 금액을 숫자로 바꾸는 함수 (집계표 화면의 parseNumber와 같은 규칙)
const toNumber = (value) => {
  if (value === null || value === undefined || value === "") return 0;
  return Number(String(value).replace(/,/g, "")) || 0;
};

// 화면 기준 금액 API 결과([{ key, day, amount }])를 key별 일자 금액과 합계로 묶는 함수
// 집계표가 일자 금액을 정수로 반올림해 보여주므로 일자 합계도 반올림하고, 합계는 반올림한 일자 금액의 합으로 낸다
export const sumSourceByKey = (rows) => {
  const map = {};
  if (!Array.isArray(rows)) return map;

  rows.forEach(({ key, day, amount }) => {
    const k = String(key ?? "");
    if (!k) return;
    if (!map[k]) map[k] = { days: {}, total: 0 };
    const d = Number(day);
    map[k].days[d] = (map[k].days[d] || 0) + toNumber(amount);
  });

  Object.values(map).forEach((item) => {
    Object.keys(item.days).forEach((d) => {
      item.days[d] = Math.round(item.days[d]);
    });
    item.total = Object.values(item.days).reduce((sum, value) => sum + value, 0);
  });
  return map;
};

// 집계표 조회 행(type, name, day_1~day_31)을 type별 일자 금액과 합계로 바꾸는 함수 (그 달 일수까지만 합산, 총합 행 제외)
export const tallyRowsToMap = (tallyRows, daysInMonth) => {
  const map = {};
  (tallyRows || []).forEach((row) => {
    if (row?.name === "총합") return;
    const type = String(row?.type ?? "");
    if (!type) return;
    const days = {};
    let total = 0;
    for (let d = 1; d <= daysInMonth; d += 1) {
      const value = toNumber(row[`day_${d}`]);
      if (value) days[d] = value;
      total += value;
    }
    map[type] = { name: row?.name || type, days, total };
  });
  return map;
};

// 화면과 필터에 따라 비교할 집계표 type 목록을 정하는 함수
export const getCompareTypes = ({ screen, itemTypeFilter = "0", purchaseType = "0", sourceMap = {}, tallyMap = {} }) => {
  if (screen === "accountcard") return ["1000"];
  if (screen === "person") return ["1008"];
  if (screen === "headoffice") {
    // 상품구분: 0 전체, 1 식재료(1003), 2 소모품(1002), 3 예산미발행(집계표 미반영)
    const filter = String(itemTypeFilter);
    if (filter === "0") return ["1003", "1002"];
    if (filter === "1") return ["1003"];
    if (filter === "2") return ["1002"];
    return [];
  }
  if (screen === "purchase") {
    if (String(purchaseType) !== "0") return [String(purchaseType)];
    const keys = new Set([...Object.keys(sourceMap), ...Object.keys(tallyMap)]);
    return [...keys].filter((type) => !TALLY_COMPARE_EXCLUDED_PURCHASE_TYPES.includes(type));
  }
  return [];
};

// 비교 대상 type마다 화면 기준·집계표 합계, 차이(집계표 - 화면 기준), 금액이 다른 날짜, 일치 여부(합계와 모든 날짜가 같음)를 만드는 함수 (양쪽 모두 0인 type 제외)
export const buildCompareItems = ({ types, sourceMap = {}, tallyMap = {}, daysInMonth }) =>
  (types || [])
    .map((type) => {
      const source = sourceMap[type] || { days: {}, total: 0 };
      const tally = tallyMap[type] || { name: type, days: {}, total: 0 };
      const diffDays = [];
      for (let d = 1; d <= daysInMonth; d += 1) {
        if ((source.days[d] || 0) !== (tally.days[d] || 0)) diffDays.push(d);
      }
      return {
        type,
        name: tally.name || type,
        sourceTotal: source.total,
        tallyTotal: tally.total,
        diff: tally.total - source.total,
        diffDays,
        matched: tally.total === source.total && diffDays.length === 0,
      };
    })
    .filter((item) => item.sourceTotal !== 0 || item.tallyTotal !== 0);
