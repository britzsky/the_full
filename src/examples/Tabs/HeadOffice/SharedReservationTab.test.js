import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { ThemeProvider } from "@mui/material/styles";
import { MaterialUIControllerProvider } from "context";
import theme from "assets/theme";
import dayjs from "dayjs";
import api from "api/api";
import { LockedSwal } from "utils/swalLoading";
import SharedReservationTab from "./SharedReservationTab";
import { monthTitle, weekDays } from "./sharedReservationData";

jest.mock("api/api", () => ({ get: jest.fn(), post: jest.fn() }));
// 저장 결과 안내 창은 바로 닫힌 것으로 처리
// 사진 칸·사진 줄이기는 브라우저 그림 기능이 필요하므로 고른 파일을 그대로 쓰는 것으로 대신함
jest.mock("utils/HygieneCardBoard", () => ({
  PhotoThumb: () => null,
  compressImageFile: (file) => Promise.resolve(file),
}));
jest.mock("utils/swalLoading", () => ({
  LockedSwal: { fire: jest.fn(() => Promise.resolve({ isConfirmed: true })) },
}));

// 공유물 예약 주간 표의 공유물 행 순서, 예약 칸 표시, 운행일지 상태 표시를 검증합니다.
let root;
let container;
// 이번 주 월요일 (주간 표 기본 조회 주)
const monday = weekDays(dayjs().format("YYYY-MM-DD"))[1];

// 차량 1대와 주어진 예약 목록으로 화면을 그리는 함수
const renderTab = async (reservations) => {
  api.get.mockImplementation((url) =>
    Promise.resolve({
      data:
        url === "/Business/CarSelectList"
          ? [{ car_number: "A1", full_name: "티볼리 A1" }]
          : url === "/HeadOffice/SharedResourceList"
          ? [
              { resource_id: 1, resource_type: "ROOM", resource_name: "대회의실" },
              { resource_id: 4, resource_type: "REST", resource_name: "휴게실" },
            ]
          : reservations,
    })
  );
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <MaterialUIControllerProvider>
        <ThemeProvider theme={theme}>
          <SharedReservationTab />
        </ThemeProvider>
      </MaterialUIControllerProvider>
    );
  });
};

// 칼빈 지원 차량 예약 (이번 주 월요일 09:30~16:50)
const carReservation = (extra = {}) => ({
  reservation_id: 1,
  resource_type: "CAR",
  resource_key: "A1",
  title: "칼빈 지원",
  user_name: "이지율",
  start_dt: `${monday} 09:30`,
  end_dt: `${monday} 16:50`,
  reg_user_id: "ww1",
  ...extra,
});

afterEach(() => {
  localStorage.clear();
  act(() => root.unmount());
  container.remove();
  jest.clearAllMocks();
});

test("공유물행을분류순서대로보여준다", async () => {
  await renderTab([]);
  const text = container.textContent;
  expect(text.indexOf("대회의실")).toBeGreaterThan(-1);
  expect(text.indexOf("티볼리 A1")).toBeLessThan(text.indexOf("대회의실"));
  expect(text.indexOf("대회의실")).toBeLessThan(text.lastIndexOf("휴게실"));
});

test("공유물관리버튼은개발팀에게만보인다", async () => {
  localStorage.setItem("department", "6");
  await renderTab([]);
  expect(container.textContent).toContain("공유물 관리");
});

// 화면을 열 때 목록 조회가 실패했어도, 관리 모달은 열 때 다시 조회한 저장된 목록을 보여 준다
test("공유물관리모달은열때저장된목록을다시불러온다", async () => {
  localStorage.setItem("department", "6");
  await renderTab([]);
  const button = [...container.querySelectorAll("button")].find(
    (b) => b.textContent === "공유물 관리"
  );
  await act(async () => button.click());
  const values = [...document.querySelectorAll(".MuiDialog-root input")].map((i) => i.value);
  expect(values).toEqual(expect.arrayContaining(["대회의실", "휴게실"]));
  expect(
    api.get.mock.calls.filter(([url]) => url === "/HeadOffice/SharedResourceList")
  ).toHaveLength(2);
});

test("공유물관리버튼은권한이없으면숨긴다", async () => {
  localStorage.setItem("department", "2");
  localStorage.setItem("position", "3");
  await renderTab([]);
  expect(container.textContent).not.toContain("공유물 관리");
});

test("예약을해당날짜칸에보여준다", async () => {
  await renderTab([carReservation()]);
  expect(container.textContent).toContain("09:30~16:50칼빈 지원이지율");
  expect(api.get).toHaveBeenCalledWith("/HeadOffice/SharedReservationList", {
    params: { from_dt: weekDays(monday)[0], to_dt: weekDays(monday)[6] },
  });
});

test("운행일지없는차량예약은등록버튼을보여준다", async () => {
  await renderTab([carReservation()]);
  expect(container.textContent).toContain("운행일지 등록");
});

test("운행일지있는차량예약은주행거리를보여준다", async () => {
  await renderTab([carReservation({ before_km: 12340, after_km: 12410 })]);
  expect(container.textContent).toContain("운행 70km");
});

// 새 예약은 기본 사용시간(09:00~18:00)과 로그인 사용자 '이름 직책'으로 저장 요청한다
test("새예약은기본시간과신청자이름직책으로저장한다", async () => {
  localStorage.setItem("user_id", "ww1");
  localStorage.setItem("user_name", "이원우");
  localStorage.setItem("position", "1");
  api.post.mockResolvedValue({ data: { code: 200 } });
  await renderTab([]);
  const add = container.querySelector(`button[aria-label="대회의실 ${monday} 예약 추가"]`);
  await act(async () => add.click());
  const dialog = document.querySelector(".MuiDialog-root");
  const title = dialog.querySelector("input:not([readonly])");
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  await act(async () => {
    setValue.call(title, "주간회의");
    title.dispatchEvent(new Event("input", { bubbles: true }));
  });
  const saveButton = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "저장");
  await act(async () => saveButton.click());
  expect(api.post).toHaveBeenCalledWith(
    "/HeadOffice/SharedReservationSave",
    expect.objectContaining({
      title: "주간회의",
      start_dt: `${monday} 09:00`,
      end_dt: `${monday} 18:00`,
      user_name: "이원우 팀장",
      reg_user_name: "이원우 팀장",
    })
  );
});

// 월간도 주간과 같은 가운데 제목·이전/다음 버튼을 쓰고, 다음 달로 넘기면 그 달 제목과 일정을 보여 준다
test("월간은가운데제목과다음달버튼으로달을넘긴다", async () => {
  await renderTab([]);
  const button = (text) =>
    [...container.querySelectorAll("button")].find(
      (b) => b.textContent === text || b.getAttribute("aria-label") === text
    );
  await act(async () => button("월간").click());
  const now = monthTitle(dayjs().format("YYYY-MM-DD"));
  expect(container.textContent).toContain(now.title + now.range);
  await act(async () => button("다음 달").click());
  const next = monthTitle(dayjs().add(1, "month").format("YYYY-MM-DD"));
  expect(container.textContent).toContain(next.title + next.range);
  const lastList = api.get.mock.calls
    .filter(([url]) => url === "/HeadOffice/SharedReservationList")
    .pop()[1].params;
  expect(lastList.from_dt <= dayjs().add(1, "month").startOf("month").format("YYYY-MM-DD")).toBe(
    true
  );
  expect(lastList.to_dt >= dayjs().add(1, "month").endOf("month").format("YYYY-MM-DD")).toBe(true);
});

// 운행일지 창에서 출퇴근용 + 일반 업무용이 주행거리를 넘는 입력은 받지 않고 안내를 띄운다
test("운행일지출퇴근용입력이주행거리를넘으면막는다", async () => {
  localStorage.setItem("user_id", "ww1");
  await renderTab([carReservation({ before_km: 100, after_km: 110, business_km: 5 })]);
  const badge = [...container.querySelectorAll("[role=button]")].find((b) =>
    b.textContent.startsWith("운행 10km")
  );
  await act(async () => badge.click());
  const dialog = document.querySelector(".MuiDialog-root");
  const label = [...dialog.querySelectorAll("div")].find((d) => d.textContent === "출퇴근용");
  const commute = label.parentElement.querySelector("input");
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  await act(async () => {
    setValue.call(commute, "6");
    commute.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(commute.value).toBe("");
  expect(LockedSwal.fire).toHaveBeenCalledWith(
    "주행거리를 확인해주세요.",
    "출퇴근용과 일반 업무용을 더하면<br>주행거리(10km)를 넘습니다.",
    "warning"
  );
  await act(async () => {
    setValue.call(commute, "5");
    commute.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(commute.value).toBe("5");
});

// 계기판 사진은 고를 때 올리지 않고, 운행일지 [저장] 때 한 번만 올려 그 경로로 저장한다 (다시 첨부해도 사진이 쌓이지 않게)
test("계기판사진은저장할때한번만올린다", async () => {
  localStorage.setItem("user_id", "ww1");
  api.post.mockImplementation((url) =>
    Promise.resolve({
      data:
        url === "/Business/CarFilesUpload"
          ? { code: 200, images: [{ exterior_image: "/image/car/new.jpg" }] }
          : { code: 200 },
    })
  );
  await renderTab([carReservation({ before_km: 100, after_km: 110, business_km: 10 })]);
  const badge = [...container.querySelectorAll("[role=button]")].find((b) =>
    b.textContent.startsWith("운행 10km")
  );
  await act(async () => badge.click());
  const dialog = document.querySelector(".MuiDialog-root");
  const fileInput = dialog.querySelector('input[type="file"]');
  for (const name of ["first.jpg", "second.jpg"]) {
    Object.defineProperty(fileInput, "files", {
      configurable: true,
      value: [new File(["x"], name, { type: "image/jpeg" })],
    });
    await act(async () => fileInput.dispatchEvent(new Event("change", { bubbles: true })));
  }
  expect(api.post).not.toHaveBeenCalled();
  const saveButton = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "저장");
  await act(async () => saveButton.click());
  expect(api.post.mock.calls.filter(([url]) => url === "/Business/CarFilesUpload")).toHaveLength(1);
  expect(api.post).toHaveBeenCalledWith(
    "/HeadOffice/SharedReservationSave",
    expect.objectContaining({ before_image: "/image/car/new.jpg", user_id: "ww1" })
  );
});

// 운행일지에서 방문지와 쉼표로 표시한 비용을 저장한다.
test("방문지와운행비용을저장한다", async () => {
  localStorage.setItem("user_id", "ww1");
  api.post.mockImplementation(() => Promise.resolve({ data: { code: 200 } }));
  await renderTab([
    carReservation({ before_km: 100, after_km: 110, business_km: 10, visit_place: "기존 방문지" }),
  ]);
  const badge = [...container.querySelectorAll("[role=button]")].find((b) =>
    b.textContent.startsWith("운행 10km")
  );
  await act(async () => badge.click());
  const dialog = document.querySelector(".MuiDialog-root");
  const input = (text) =>
    [...dialog.querySelectorAll("div")]
      .find((d) => d.textContent === text)
      .parentElement.querySelector("input");
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  expect(input("방문지").value).toBe("기존 방문지");
  expect(dialog.textContent).not.toContain("출발지");
  expect(dialog.textContent).not.toContain("도착지");
  await act(async () => {
    setValue.call(input("방문지"), "새 방문지");
    input("방문지").dispatchEvent(new Event("input", { bubbles: true }));
    setValue.call(input("유류비"), "52a000");
    input("유류비").dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(input("유류비").value).toBe("52,000");
  const saveButton = [...dialog.querySelectorAll("button")].find((b) => b.textContent === "저장");
  await act(async () => saveButton.click());
  expect(api.post).toHaveBeenCalledWith(
    "/HeadOffice/SharedReservationSave",
    expect.objectContaining({
      visit_place: "새 방문지",
      fuel_cost: "52000",
      toll_cost: null,
      etc_cost: null,
    })
  );
});
