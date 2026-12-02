// 집계표 비교 모달에서 화면 기준 금액과 집계표 금액을 type별·일자별로 맞춰 보는 계산을 확인하는 테스트
import { sumSourceByKey, tallyRowsToMap, getCompareTypes, buildCompareItems } from "./tallyCompare";

test("원본 행을 key별 일자 금액과 합계로 묶습니다", () => {
  const m = sumSourceByKey([
    { key: "1003", day: 1, amount: 100 },
    { key: "1003", day: 1, amount: 50 },
    { key: "1002", day: 2, amount: "30" },
  ]);
  expect(m["1003"]).toEqual({ days: { 1: 150 }, total: 150 });
  expect(m["1002"].total).toBe(30);
});

test("달_일수를_넘는_day는_무시", () => {
  const m = tallyRowsToMap(
    [
      { type: 1000, name: "현장 법인카드", day_1: "1,000", day_31: "500" },
      { name: "총합", day_1: "1,000" },
    ],
    30
  );
  expect(m["1000"].total).toBe(1000);
  expect(m["1000"].days[31]).toBeUndefined();
  expect(m["총합"]).toBeUndefined();
});

test("본사 법인카드는 상품구분 필터에 따라 1003·1002를 고릅니다", () => {
  expect(getCompareTypes({ screen: "headoffice", itemTypeFilter: "0" })).toEqual(["1003", "1002"]);
  expect(getCompareTypes({ screen: "headoffice", itemTypeFilter: "2" })).toEqual(["1002"]);
});

test("예산미발행_필터면_비교대상_없음", () => {
  expect(getCompareTypes({ screen: "headoffice", itemTypeFilter: "3" })).toEqual([]);
});

test("거래처 자료 입력 전체 타입은 원본·집계표 type 합집합에서 법인카드·개인구매를 뺍니다", () => {
  const types = getCompareTypes({
    screen: "purchase",
    purchaseType: "0",
    sourceMap: { 1: {}, 1042: {} },
    tallyMap: { 1: {}, 55: {}, 1000: {}, 1008: {} },
  });
  expect(types.sort()).toEqual(["1", "1042", "55"]);
  expect(getCompareTypes({ screen: "purchase", purchaseType: "55", sourceMap: {}, tallyMap: {} })).toEqual(["55"]);
});

test("월 합계가 같아도 날짜별 금액이 다르면 일치로 보지 않습니다", () => {
  const sourceMap = { 1000: { days: { 3: 100 }, total: 100 } };
  const tallyMap = { 1000: { name: "현장 법인카드", days: { 5: 100 }, total: 100 } };
  const [item] = buildCompareItems({ types: ["1000"], sourceMap, tallyMap, daysInMonth: 30 });
  expect(item.diff).toBe(0);
  expect(item.diffDays).toEqual([3, 5]);
  expect(item.matched).toBe(false);
});

test("화면 기준 일자 금액은 집계표처럼 정수로 반올림합니다", () => {
  const m = sumSourceByKey([{ key: "1003", day: 1, amount: 1234.5 }, { key: "1003", day: 2, amount: "10.4" }]);
  expect(m["1003"].days).toEqual({ 1: 1235, 2: 10 });
  expect(m["1003"].total).toBe(1245);
});

test("화면 기준 응답이 배열이 아니면 빈 묶음으로 처리합니다", () => {
  expect(sumSourceByKey({ code: 500, message: "error" })).toEqual({});
});

test("차이 금액과 다른 날짜를 계산하고, 양쪽_모두_0인_type은_제외", () => {
  const sourceMap = { 1000: { days: { 1: 100, 2: 50 }, total: 150 } };
  const tallyMap = {
    1000: { name: "현장 법인카드", days: { 1: 100, 2: 40 }, total: 140 },
    1008: { name: "개인구매", days: {}, total: 0 },
  };
  const items = buildCompareItems({ types: ["1000", "1008"], sourceMap, tallyMap, daysInMonth: 30 });
  expect(items).toEqual([
    { type: "1000", name: "현장 법인카드", sourceTotal: 150, tallyTotal: 140, diff: -10, diffDays: [2], matched: false },
  ]);
});
