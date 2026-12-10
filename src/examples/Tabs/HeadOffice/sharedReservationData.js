import dayjs from "dayjs";

// 공유물 예약 화면에서 쓰는 공유물 목록·날짜·운행일지 계산 함수 모음

// 공유물 분류 코드별 화면 이름
export const SHARED_CATEGORY_LABEL = { CAR: "법인차량", ROOM: "회의실", REST: "휴게실" };

// 회의실·휴게실 목록(SharedResourceList)과 법인차량 목록(CarSelectList)을
// 차량 → 회의실 → 휴게실 순서의 공유물 목록으로 합치는 함수 (회의실·휴게실 key는 resource_id 문자열)
export const buildResources = (cars = [], places = []) => {
  const placeRows = (type) =>
    places
      .filter((p) => p.resource_type === type)
      .map((p) => ({ type, key: String(p.resource_id), name: p.resource_name }));
  return [
    ...cars.map((car) => ({
      type: "CAR",
      key: car.car_number,
      name: car.full_name || car.car_number,
    })),
    ...placeRows("ROOM"),
    ...placeRows("REST"),
  ];
};

// 직책 코드(localStorage position)를 한글 직책명으로 바꾸는 함수 (상단 메뉴 직책 표시와 같은 기준)
export const positionLabel = (code) => {
  if (code === null || code === undefined || String(code).trim() === "") return "";
  const p = Number(code);
  if (p === 0) return "대표";
  if (p === 1) return "팀장";
  if (p === 2) return "파트장";
  if (p === 4) return "실장";
  if (p >= 3 && p <= 7) return "매니저";
  if (p === 8) return "영양사";
  return "";
};

// 공유물 관리(회의실·휴게실 수정) 권한: 개발팀(부서 6) 또는 대표·실장·팀장(직책 0·4·1)
export const canManageShared = ({ department, position }) =>
  String(department) === "6" || ["0", "1", "4"].includes(String(position));

// 기준 날짜가 속한 주(일요일 시작)의 날짜 7개를 'YYYY-MM-DD'로 돌려주는 함수
export const weekDays = (date) => {
  const sunday = dayjs(date).startOf("day").subtract(dayjs(date).day(), "day");
  return Array.from({ length: 7 }, (_, i) => sunday.add(i, "day").format("YYYY-MM-DD"));
};

// 제목 아래 기간 표시용 날짜 문구 (예: 12/6(일))
const dayLabel = (d) => `${dayjs(d).format("M/D")}(${"일월화수목금토"[dayjs(d).day()]})`;

// 월간 달력 상단 제목: 'N월'과 그달 첫날~마지막날 기간
export const monthTitle = (date) => {
  const first = dayjs(date).startOf("month");
  return {
    title: `${first.month() + 1}월`,
    range: `${first.year()}. ${dayLabel(first)}~${dayLabel(first.endOf("month"))}`,
  };
};

// 주간 표 상단 제목: 그 주 수요일이 속한 달의 주차와 일~토 기간
// (날짜가 4일 이상 걸친 달로 세며, 그 달 첫 수요일이 든 주가 1주차)
export const weekTitle = (days) => {
  const wednesday = dayjs(days[3]);
  return {
    title: `${wednesday.month() + 1}월 ${Math.ceil(wednesday.date() / 7)}주차`,
    range: `${dayjs(days[0]).year()}. ${dayLabel(days[0])}~${dayLabel(days[6])}`,
  };
};

// 한 공유물의 예약 중 해당 날짜에 걸쳐 있는 예약을 시작 시각 순으로 고르는 함수
export const reservationsOn = (list, resource, day) =>
  list
    .filter(
      (r) =>
        r.resource_type === resource.type &&
        String(r.resource_key) === String(resource.key) &&
        String(r.start_dt).slice(0, 10) <= day &&
        String(r.end_dt).slice(0, 10) >= day
    )
    .sort((a, b) => String(a.start_dt).localeCompare(String(b.start_dt)));

// 입력한 날짜(YYYY-MM-DD)와 시간(H:mm 또는 HH:mm)을 저장 형식 'YYYY-MM-DD HH:mm'으로 바꾸는 함수
// 없는 날짜(2/30 등)나 범위를 벗어난 시간이면 빈 문자열
export const toDateTime = (date, time) => {
  const t = /^(\d{1,2}):(\d{2})$/.exec(String(time ?? "").trim());
  if (!t || Number(t[1]) > 23 || Number(t[2]) > 59) return "";
  const d = String(date ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || dayjs(d).format("YYYY-MM-DD") !== d) return "";
  return `${d} ${t[1].padStart(2, "0")}:${t[2]}`;
};

// 사용기간을 'N박 M일'로 표시하는 함수
export const stayLabel = (startDate, endDate) => {
  const nights = Math.max(dayjs(endDate).diff(dayjs(startDate), "day"), 0);
  return `${nights}박 ${nights + 1}일`;
};

// 빈 값이면 null, 아니면 숫자로 바꾸는 함수 (km 입력칸용)
const toNum = (value) =>
  value === null || value === undefined || String(value).trim() === ""
    ? null
    : Number(String(value).replace(/,/g, ""));

// 운행일지의 주행거리(주행 후 − 주행 전), 둘 중 하나라도 없으면 null
export const driveKm = (row) => {
  const before = toNum(row?.before_km);
  const after = toNum(row?.after_km);
  return before === null || after === null ? null : after - before;
};

// 출퇴근용 + 일반 업무용(빈 칸은 0) 합계가 주행거리를 넘으면 안내 문구(안내 창 HTML용 줄바꿈 포함), 아니면 빈 문자열
// (운행일지 창에서 넘치는 입력을 막을 때 사용, 주행거리를 아직 모르면 검사하지 않음)
export const driveKmOverflow = (form) => {
  const drive = driveKm(form);
  if (drive === null) return "";
  const sum = (toNum(form.commute_km) ?? 0) + (toNum(form.business_km) ?? 0);
  return sum > drive ? `출퇴근용과 일반 업무용을 더하면<br>주행거리(${drive}km)를 넘습니다.` : "";
};

// 법인차량 관리 기록(CarList) 중 km가 있고 beforeDate(YYYY-MM-DD)보다 이전인 가장 늦은 기록 행, 없으면 null
// beforeDate를 주면 그 날짜 당일·이후 기록(이미 저장한 운행 후 km 포함)은 제외한다
export const latestCarRecord = (carRows = [], beforeDate = null) =>
  carRows
    .filter((r) => toNum(r.mileage) !== null)
    .filter((r) => !beforeDate || String(r.service_dt) < beforeDate)
    .sort((a, b) => String(b.service_dt).localeCompare(String(a.service_dt)))[0] ?? null;

// 법인차량 관리 기록의 km (latestCarRecord 기준), 없으면 null
export const latestMileage = (carRows = [], beforeDate = null) => {
  const latest = latestCarRecord(carRows, beforeDate);
  return latest ? toNum(latest.mileage) : null;
};

// 직전 km 결정: 운행일지의 직전 운행(trip = {after_km, trip_dt})과 법인차량 관리 기록 중 날짜가 더 늦은 쪽을 쓴다
// 운행 날짜가 같으면 운행일지 값을 쓴다 (같은 날 여러 번 운행의 순서는 운행일지가 정확함)
export const pickPrevKm = (trip, carRows = [], beforeDate = null) => {
  const carLatest = latestCarRecord(carRows, beforeDate);
  const tripKm = trip ? toNum(trip.after_km) : null;
  if (tripKm === null) return carLatest ? toNum(carLatest.mileage) : null;
  if (carLatest && String(carLatest.service_dt) > String(trip.trip_dt))
    return toNum(carLatest.mileage);
  return tripKm;
};

// 운행일지 입력 검사: 문제가 있으면 안내 문구, 없으면 빈 문자열 (백엔드 검사와 같은 문구)
export const validateDriveLog = (form) => {
  const before = toNum(form.before_km);
  const after = toNum(form.after_km);
  if (before === null) return "주행 전 계기판 거리를 입력해 주세요.";
  if (after === null) return "주행 후 계기판 거리를 입력해 주세요.";
  if (after < before) return "주행 후 계기판 거리는 주행 전보다 작을 수 없습니다.";
  const commute = toNum(form.commute_km);
  const business = toNum(form.business_km);
  if (commute === null && business === null) {
    return "출퇴근용 또는 일반 업무용 중 하나는 입력해 주세요.";
  }
  // 출퇴근용 + 일반 업무용(빈 칸은 0) 합계가 주행거리와 같아야 함
  const sum = (commute ?? 0) + (business ?? 0);
  if (sum !== after - before) {
    return `출퇴근용과 일반 업무용을 더한 거리(${sum}km)가 주행거리(${
      after - before
    }km)와 같아야 합니다.`;
  }
  return "";
};

// 운행기록부 요일 표기 (한글)
const WEEK_KO = ["일", "월", "화", "수", "목", "금", "토"];

// 부서 코드(tb_user.department)를 부서 이름으로 바꾸는 표 (대시보드 DEPT_MAP과 같은 기준)
export const DEPARTMENT_NAME_BY_CODE = {
  0: "대표",
  1: "신사업팀",
  2: "회계팀",
  3: "인사팀",
  4: "영업팀",
  5: "운영팀",
  6: "개발팀",
  7: "현장",
  8: "급식사업부",
  9: "경영지원부",
  10: "콘텐츠전략팀",
};

// 차량 예약 중 운행일지(주행 후 km)가 있는 운행을 기간 안에서 골라 운행기록부 행으로 바꾸는 함수
// 시작 날짜·시각 순으로 일련번호를 매기고, 합계(총 주행거리·업무용 km·업무사용비율)를 함께 돌려준다
// order: "desc"(기본, 최근 운행이 위) 또는 "asc"(오래된 운행이 위), 일련번호는 항상 날짜순
export const buildDriveLogRows = (
  list = [],
  carNumber = "",
  from = "",
  to = "",
  order = "desc"
) => {
  const trips = list
    .filter(
      (r) =>
        r.resource_type === "CAR" &&
        String(r.resource_key) === String(carNumber) &&
        toNum(r.after_km) !== null &&
        String(r.start_dt).slice(0, 10) >= from &&
        String(r.start_dt).slice(0, 10) <= to
    )
    .sort(
      (a, b) =>
        String(a.start_dt).localeCompare(String(b.start_dt)) ||
        Number(a.reservation_id) - Number(b.reservation_id)
    );
  const rows = trips.map((r, i) => {
    const date = String(r.start_dt).slice(0, 10);
    const [y, m, d] = date.split("-").map(Number);
    return {
      no: i + 1,
      // 신청자(reg_user_id)의 부서 이름, 코드가 없으면 빈 칸
      dept: DEPARTMENT_NAME_BY_CODE[String(r.reg_department ?? "")] || "",
      // 신청자 표시 이름 '이름 직책'에서 이름만 사용
      name:
        String(r.user_name || "")
          .trim()
          .split(/\s+/)[0] || "",
      purpose: r.purpose || "",
      date: `${date} (${WEEK_KO[new Date(y, m - 1, d).getDay()]})`,
      origin: r.origin_place || "",
      before_km: toNum(r.before_km),
      dest: r.dest_place || "",
      after_km: toNum(r.after_km),
      drive_km: driveKm(r),
      commute_km: toNum(r.commute_km) ?? 0,
      business_km: toNum(r.business_km) ?? 0,
      note: r.note || "",
    };
  });
  const total = rows.reduce((sum, row) => sum + (row.drive_km ?? 0), 0);
  const business = rows.reduce((sum, row) => sum + row.commute_km + row.business_km, 0);
  const ratio = total === 0 ? 0 : Math.round((business / total) * 1000) / 10;
  // 기본은 최근 운행이 위(내림차순), order가 "asc"면 날짜순 그대로 (일련번호는 그대로)
  const sorted = order === "asc" ? rows : rows.slice().reverse();
  return { rows: sorted, totals: { total, business, ratio } };
};
