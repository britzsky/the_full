import {
  buildResources,
  canManageShared,
  driveKm,
  latestMileage,
  monthTitle,
  positionLabel,
  reservationsOn,
  stayLabel,
  toDateTime,
  validateDriveLog,
  driveKmOverflow,
  weekDays,
  weekTitle,
} from "./sharedReservationData";

// 공유물 예약 화면의 날짜·공유물·운행일지 계산 함수를 검증합니다.
describe("sharedReservationData", () => {
  test("일요일 시작 주의 날짜 7개를 만든다", () => {
    expect(weekDays("2026-12-08")).toEqual([
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-11",
      "2026-12-12",
    ]);
    expect(weekDays("2026-12-06")[0]).toBe("2026-12-06");
  });

  test("주 제목은 수요일이 속한 달의 주차와 기간으로 보여 준다", () => {
    expect(weekTitle(weekDays("2026-12-08"))).toEqual({
      title: "12월 2주차",
      range: "2026. 12/6(일)~12/12(토)",
    });
    expect(weekTitle(weekDays("2026-12-01")).title).toBe("12월 1주차");
    expect(weekTitle(weekDays("2026-12-31")).title).toBe("12월 5주차");
    expect(weekTitle(weekDays("2027-05-01")).title).toBe("4월 4주차");
    expect(weekTitle(weekDays("2027-03-03")).title).toBe("3월 1주차");
    expect(weekTitle(weekDays("2026-12-31")).range).toBe("2026. 12/27(일)~1/2(토)");
  });

  test("월 제목은 N월과 그달 첫날~마지막날 기간으로 보여 준다", () => {
    expect(monthTitle("2026-12-08")).toEqual({
      title: "12월",
      range: "2026. 12/1(화)~12/31(목)",
    });
    expect(monthTitle("2027-02-15").range).toBe("2027. 2/1(월)~2/28(일)");
  });

  test("공유물은 차량, 회의실, 휴게실 순서로 합친다", () => {
    const places = [
      { resource_id: 4, resource_type: "REST", resource_name: "휴게실" },
      { resource_id: 1, resource_type: "ROOM", resource_name: "대회의실" },
      { resource_id: 2, resource_type: "ROOM", resource_name: "소회의실A" },
    ];
    const rows = buildResources([{ car_number: "A1", full_name: "티볼리 A1" }], places);
    expect(rows.map((r) => r.key)).toEqual(["A1", "1", "2", "4"]);
    expect(rows.map((r) => r.name)).toEqual(["티볼리 A1", "대회의실", "소회의실A", "휴게실"]);
  });

  test("직책 코드를 한글 직책명으로 바꾼다", () => {
    expect(["0", "1", "2", "3", "7", "8"].map(positionLabel)).toEqual([
      "대표",
      "팀장",
      "파트장",
      "매니저",
      "매니저",
      "영양사",
    ]);
    expect(positionLabel(null)).toBe("");
  });

  test("공유물 관리는 개발팀이나 팀장급 이상만 할 수 있다", () => {
    expect(canManageShared({ department: "6", position: "3" })).toBe(true);
    expect(canManageShared({ department: "2", position: "1" })).toBe(true);
    expect(canManageShared({ department: "2", position: "0" })).toBe(true);
    expect(canManageShared({ department: "2", position: "2" })).toBe(false);
    expect(canManageShared({ department: null, position: null })).toBe(false);
  });

  test("주 경계를 걸친 예약은 걸친 날짜마다 나온다", () => {
    const r = {
      resource_type: "CAR",
      resource_key: "A1",
      start_dt: "2026-12-12 18:00",
      end_dt: "2026-12-14 09:00",
    };
    const car = { type: "CAR", key: "A1" };
    expect(reservationsOn([r], car, "2026-12-12")).toHaveLength(1);
    expect(reservationsOn([r], car, "2026-12-13")).toHaveLength(1);
    expect(reservationsOn([r], car, "2026-12-15")).toHaveLength(0);
    expect(reservationsOn([r], { type: "CAR", key: "B2" }, "2026-12-13")).toHaveLength(0);
  });

  test("입력한 날짜와 시간을 저장 형식 일시로 바꾸고 잘못된 값은 빈 문자열로 돌려준다", () => {
    expect(toDateTime("2026-12-08", "9:30")).toBe("2026-12-08 09:30");
    expect(toDateTime("2026-12-08", "18:00")).toBe("2026-12-08 18:00");
    expect(toDateTime("2026-12-08", "24:00")).toBe("");
    expect(toDateTime("2026-12-08", "9:75")).toBe("");
    expect(toDateTime("2026-02-30", "09:00")).toBe("");
    expect(toDateTime("2026-12", "09:00")).toBe("");
  });

  test("사용기간을 N박 M일로 표시한다", () => {
    expect(stayLabel("2026-12-07", "2026-12-07")).toBe("0박 1일");
    expect(stayLabel("2026-12-07", "2026-12-09")).toBe("2박 3일");
  });

  test("주행거리는 주행 후에서 주행 전을 뺀다", () => {
    expect(driveKm({ before_km: 12340, after_km: 12410 })).toBe(70);
    expect(driveKm({ before_km: 12340 })).toBeNull();
  });

  test("직전 km는 km가 있는 가장 늦은 기록에서 가져온다", () => {
    expect(latestMileage([])).toBeNull();
    expect(
      latestMileage([
        { service_dt: "2026-12-01", mileage: 100 },
        { service_dt: "2026-12-05", mileage: null },
        { service_dt: "2026-12-03", mileage: 150 },
      ])
    ).toBe(150);
  });

  test("운행일지 입력을 검사한다", () => {
    expect(validateDriveLog({ before_km: "100", after_km: "100", business_km: "0" })).toBe("");
    expect(validateDriveLog({ before_km: "100", after_km: "90", business_km: "5" })).toBe(
      "주행 후 계기판 거리는 주행 전보다 작을 수 없습니다."
    );
    expect(validateDriveLog({ before_km: "100", after_km: "120" })).toBe(
      "출퇴근용 또는 일반 업무용 중 하나는 입력해 주세요."
    );
    expect(validateDriveLog({ after_km: "120", commute_km: "20" })).toBe(
      "주행 전 계기판 거리를 입력해 주세요."
    );
  });

  // 출퇴근용 + 일반 업무용 합계는 주행거리(주행 후 − 주행 전)와 같아야 한다 (빈 칸은 0)
  test("출퇴근용과일반업무용합계가주행거리와다르면막는다", () => {
    expect(
      validateDriveLog({ before_km: "100", after_km: "110", commute_km: "3", business_km: "5" })
    ).toBe("출퇴근용과 일반 업무용을 더한 거리(8km)가 주행거리(10km)와 같아야 합니다.");
    expect(
      validateDriveLog({ before_km: "100", after_km: "110", commute_km: "3", business_km: "7" })
    ).toBe("");
    expect(validateDriveLog({ before_km: "100", after_km: "110", commute_km: "10" })).toBe("");
  });

  // 출퇴근용·일반 업무용 입력 중 합계가 주행거리를 넘으면 안내 문구 (주행거리를 모르면 검사 안 함)
  test("출퇴근용과일반업무용합계가주행거리를넘으면알려준다", () => {
    expect(
      driveKmOverflow({ before_km: "100", after_km: "110", business_km: "5", commute_km: "6" })
    ).toBe("출퇴근용과 일반 업무용을 더하면<br>주행거리(10km)를 넘습니다.");
    expect(
      driveKmOverflow({ before_km: "100", after_km: "110", business_km: "5", commute_km: "5" })
    ).toBe("");
    expect(driveKmOverflow({ before_km: "100", commute_km: "500" })).toBe("");
  });
});
