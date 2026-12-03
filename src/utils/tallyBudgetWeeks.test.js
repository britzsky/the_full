// 본사 집계표에서 기타 항목 행을 금액 있는 행과 빈 행으로 나누는 판정을 확인하는 테스트
import { hasTallyDayAmount } from "./tallyBudgetWeeks";

jest.mock("api/api", () => ({}), { virtual: true });

test("일자 칸에 0이 아닌 값이 하나라도 있으면 금액 있음", () => {
  expect(hasTallyDayAmount({ name: "A", day_1: 0, day_2: "1,200" })).toBe(true);
  expect(hasTallyDayAmount({ day_1: 1000, day_2: -1000, total: 0 })).toBe(true);
});

test("일자 칸이 모두 비었거나 0이면 빈 행", () => {
  expect(hasTallyDayAmount({ name: "A", type: "1044", day_1: "", day_2: null, day_3: "0" })).toBe(false);
  expect(hasTallyDayAmount({ name: "A", total: 5000 })).toBe(false);
});
