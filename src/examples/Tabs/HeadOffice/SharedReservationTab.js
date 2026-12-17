// 본사 관리 > 공유물 예약 화면
// 회의실·법인차량·휴게실 예약을 주간 표(기본)와 월 달력으로 보여 주고, 예약 입력 창과 차량 운행일지 창을 제공합니다.
// 차량 예약에 연결된 운행일지의 주행 후 km는 백엔드에서 법인차량 관리 기록에 반영됩니다.
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import dayjs from "dayjs";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  MenuItem,
  Select,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import {
  Car,
  Camera,
  ChevronLeft,
  ChevronRight,
  Coffee,
  Download,
  Gauge,
  Plus,
  RefreshCw,
  Settings,
  Trash2,
  Users,
  X,
} from "lucide-react";
import api from "api/api";
import SelectArrowIcon from "components/SelectArrowIcon";
import { LocalizationProvider } from "@mui/x-date-pickers/LocalizationProvider";
import { AdapterDayjs } from "@mui/x-date-pickers/AdapterDayjs";
import { DatePicker } from "@mui/x-date-pickers/DatePicker";
import { TimePicker } from "@mui/x-date-pickers/TimePicker";
import { koKR } from "@mui/x-date-pickers/locales";
import "dayjs/locale/ko";
import { LockedSwal as Swal } from "utils/swalLoading";
import { PhotoThumb, compressImageFile } from "utils/HygieneCardBoard";
import PreviewOverlay from "utils/PreviewOverlay";
import { downloadDriveLogExcel } from "utils/sharedDriveLogExcel";
import { API_BASE_URL } from "config";
// 입력 요소 공통 높이
import { FORM_CONTROL_HEIGHT } from "utils/formControlSize";
import {
  SHARED_CATEGORY_LABEL,
  buildDriveLogRows,
  buildResources,
  canManageShared,
  driveKm,
  driveKmOverflow,
  pickPrevKm,
  positionLabel,
  reservationsOn,
  monthTitle,
  stayLabel,
  toDateTime,
  validateDriveLog,
  weekDays,
  weekTitle,
} from "./sharedReservationData";

// 강조색·머리글 배경·글자색·선 색 (위생관리 화면과 같은 ERP info 톤)
const ACCENT = "#1A73E8";
const HEAD_BG = "#f5f7f9";
const TEXT = "#344767";
const SUB_TEXT = "#586675";
const LINE = "#dde5eb";
// 분류별 표시 색(main: 글자·막대, soft: 카드 배경)과 아이콘
const CATEGORY_STYLE = {
  CAR: { main: "#2a7a49", soft: "#eaf7ef", Icon: Car },
  ROOM: { main: "#16749a", soft: "#eaf5fa", Icon: Users },
  REST: { main: "#6a4fa3", soft: "#f1eef8", Icon: Coffee },
};
// 요일 머리글 (일요일 시작)
const WEEK_LABELS = ["일", "월", "화", "수", "목", "금", "토"];
// 한 줄 요소 공통 높이 (버튼 40px, 셀렉트 37px)
const BUTTON_SX = {
  height: 40,
  minWidth: 64,
  fontSize: 13,
  lineHeight: 1,
  borderRadius: "8px",
  borderColor: LINE,
  color: SUB_TEXT,
  "&:hover": { borderColor: ACCENT, color: ACCENT, backgroundColor: "#eef4fd" },
};
const PRIMARY_SX = {
  ...BUTTON_SX,
  color: "#fff !important",
  backgroundColor: ACCENT,
  boxShadow: "none",
  "&:hover": { backgroundColor: "#1765cc", boxShadow: "0 2px 6px rgba(26,115,232,0.3)" },
};
const SELECT_SX = {
  height: FORM_CONTROL_HEIGHT,
  fontSize: 13,
  backgroundColor: "#fff",
  borderRadius: "8px",
};
// 운행일지 km 입력칸 이름
const KM_FIELDS = ["before_km", "after_km", "commute_km", "business_km"];
// 운행일지 비용(원) 입력칸 이름: 유류비·통행료·기타비용
const COST_FIELDS = ["fuel_cost", "toll_cost", "etc_cost"];

// 예약 카드 시간 문구: 날짜는 표 머리 줄이 보여 주므로 여러 날 예약도 시작~종료 시각만 (예: 09:00~18:00)
const timeLabel = (r) => `${r.start_dt.slice(11)}~${r.end_dt.slice(11)}`;

// 작은 입력칸 공통 속성
const inputProps = {
  size: "small",
  fullWidth: true,
  sx: { "& .MuiOutlinedInput-root": { borderRadius: "8px", backgroundColor: "#fff" } },
};

// 분류 표시 배지 (아이콘 + 분류명)
function CategoryBadge({ type }) {
  const style = CATEGORY_STYLE[type];
  if (!style) return null;
  const { Icon } = style;
  return (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.5,
        height: 24,
        px: 1,
        borderRadius: "12px",
        fontSize: 12,
        fontWeight: 700,
        lineHeight: 1,
        color: style.main,
        backgroundColor: style.soft,
      }}
    >
      <Icon size={13} />
      {SHARED_CATEGORY_LABEL[type]}
    </Box>
  );
}

CategoryBadge.propTypes = { type: PropTypes.string };

// 입력 창 한 줄: 왼쪽 라벨 칸 + 오른쪽 입력 영역
function FormRow({ label, children }) {
  return (
    <Box sx={{ display: "flex", alignItems: "stretch", borderBottom: "1px solid #eef2f5" }}>
      <Box
        sx={{
          width: 130,
          flexShrink: 0,
          px: 2,
          display: "flex",
          alignItems: "center",
          fontSize: 13,
          fontWeight: 700,
          color: SUB_TEXT,
          backgroundColor: "#f5f7f9",
          borderRight: "1px solid #eef2f5",
        }}
      >
        {label}
      </Box>
      <Box
        sx={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          gap: 1,
          py: 1,
          px: 1.5,
          minHeight: 52,
          fontSize: 13,
        }}
      >
        {children}
      </Box>
    </Box>
  );
}

FormRow.propTypes = { label: PropTypes.node.isRequired, children: PropTypes.node };

// 입력 줄 두 개를 한 줄에 반씩 나란히 놓는 묶음 (운행일지 창을 스크롤 없이 한 화면에 보이게)
function FormPair({ children }) {
  return (
    <Box
      sx={{
        display: "flex",
        "& > *": { flex: 1, minWidth: 0 },
        "& > * + *": { borderLeft: "1px solid #eef2f5" },
      }}
    >
      {children}
    </Box>
  );
}

FormPair.propTypes = { children: PropTypes.node };

// 입력 창 제목 줄: 분류 배지 + 제목 + 닫기 버튼
function DialogHeader({ type, title, onClose }) {
  return (
    <DialogTitle
      sx={{ display: "flex", alignItems: "center", gap: 1, py: 1.5, fontSize: 16, fontWeight: 700 }}
    >
      {type && <CategoryBadge type={type} />}
      <Box component="span" sx={{ flex: 1 }}>
        {title}
      </Box>
      <IconButton aria-label="닫기" onClick={onClose} sx={{ width: 36, height: 36 }}>
        <X size={18} />
      </IconButton>
    </DialogTitle>
  );
}

DialogHeader.propTypes = {
  type: PropTypes.string,
  title: PropTypes.node.isRequired,
  onClose: PropTypes.func.isRequired,
};

function SharedReservationTab() {
  const loginUserId = localStorage.getItem("user_id") || "";
  const loginUserName = localStorage.getItem("user_name") || "";
  // 신청자 표시 이름: 로그인 사용자 '이름 직책' (예: 이원우 팀장), 새 예약의 신청자·사용자 칸에 저장
  const applicantName = [loginUserName, positionLabel(localStorage.getItem("position"))]
    .map((v) => v.trim())
    .filter(Boolean)
    .join(" ");

  // 화면 보기 방식(week: 주간 표, month: 월 달력)과 주간 표 기준 날짜
  const [view, setView] = useState("week");
  const [baseDate, setBaseDate] = useState(dayjs().format("YYYY-MM-DD"));
  // 분류 필터(ALL·ROOM·CAR·REST)
  const [category, setCategory] = useState("ALL");
  // 법인차량 목록(CarSelectList)과 조회 기간의 예약 목록
  const [cars, setCars] = useState([]);
  const [list, setList] = useState([]);
  // 회의실·휴게실 목록(SharedResourceList)과 공유물 관리 모달의 편집 중 목록 (null이면 닫힘)
  const [places, setPlaces] = useState([]);
  const [placeRows, setPlaceRows] = useState(null);
  // 공유물 관리 버튼 노출 여부 (개발팀 또는 대표·팀장)
  const canManage = canManageShared({
    department: localStorage.getItem("department"),
    position: localStorage.getItem("position"),
  });
  // 월 달력이 보여 주는 기간 (datesSet으로 갱신)
  const [monthRange, setMonthRange] = useState(null);
  // 예약 입력 창 폼 (null이면 닫힘)
  const [form, setForm] = useState(null);
  // 운행일지 창 폼과 그 차량의 직전 기록 km
  const [logForm, setLogForm] = useState(null);
  const [lastKm, setLastKm] = useState(null);
  // 계기판 사진 크게 보기 창에 띄울 사진 (null이면 닫힘)
  const [previewPhoto, setPreviewPhoto] = useState(null);
  // 차량운행일지 다운로드 창의 차량·기간 입력 (null이면 닫힘, loading은 엑셀 만드는 동안)
  const [driveLog, setDriveLog] = useState(null);

  const days = useMemo(() => weekDays(baseDate), [baseDate]);
  const today = dayjs().format("YYYY-MM-DD");
  const resources = useMemo(
    () => buildResources(cars, places).filter((r) => category === "ALL" || r.type === category),
    [cars, places, category]
  );
  const resourceName = (type, key) =>
    buildResources(cars, places).find((r) => r.type === type && String(r.key) === String(key))
      ?.name || key;

  // 지금 보기 방식의 조회 기간(주간: 일~토, 월간: 달력에 보이는 기간)
  const range = view === "week" ? { from: days[0], to: days[6] } : monthRange;

  // 조회 기간의 예약 목록을 다시 불러오는 함수
  const fetchList = useCallback(async () => {
    if (!range) return;
    const res = await api.get("/HeadOffice/SharedReservationList", {
      params: { from_dt: range.from, to_dt: range.to },
    });
    setList(Array.isArray(res.data) ? res.data : []);
  }, [range?.from, range?.to]);

  // 회의실·휴게실 목록을 불러오는 함수 (화면을 열 때와 공유물 관리 저장 후)
  const fetchPlaces = useCallback(
    () =>
      api
        .get("/HeadOffice/SharedResourceList")
        .then((res) => setPlaces(Array.isArray(res.data) ? res.data : []))
        .catch(() => setPlaces([])),
    []
  );

  useEffect(() => {
    fetchPlaces();
  }, [fetchPlaces]);

  // 법인차량 목록은 화면을 열 때 한 번 불러온다
  useEffect(() => {
    api
      .get("/Business/CarSelectList")
      .then((res) => setCars(Array.isArray(res.data) ? res.data : []))
      .catch(() => setCars([]));
  }, []);

  useEffect(() => {
    fetchList().catch(() => setList([]));
  }, [fetchList]);

  // 새 예약 입력 창을 여는 함수 (주간 표 + 칸 또는 월 달력 날짜 클릭)
  const openNew = (resource, day) =>
    setForm({
      resource_type: resource?.type || "",
      resource_key: resource?.key || "",
      lockResource: Boolean(resource),
      title: "",
      start_date: day,
      start_time: "09:00",
      end_date: day,
      end_time: "18:00",
      user_name: applicantName,
      people_cnt: 1,
      content: "",
      reg_user_id: loginUserId,
      reg_user_name: applicantName,
    });

  // 저장된 예약을 입력 창으로 여는 함수
  const openSaved = (row) =>
    setForm({
      ...row,
      lockResource: true,
      start_date: row.start_dt.slice(0, 10),
      start_time: row.start_dt.slice(11, 16),
      end_date: row.end_dt.slice(0, 10),
      end_time: row.end_dt.slice(11, 16),
    });

  // 예약 입력 창의 예약 정보와 로그인 정보로 저장 요청을 만든다.
  const toRequest = (f) => ({
    reservation_id: f.reservation_id,
    resource_type: f.resource_type,
    resource_key: f.resource_key,
    title: f.title,
    start_dt: toDateTime(f.start_date, f.start_time),
    end_dt: toDateTime(f.end_date, f.end_time),
    user_name: f.user_name,
    people_cnt: f.people_cnt,
    content: f.content,
    reg_user_id: f.reg_user_id,
    reg_user_name: f.reg_user_name,
    user_id: loginUserId,
    user_name_login: applicantName,
  });

  // 저장 API를 부르고 결과를 알리는 함수 (성공하면 목록 다시 조회)
  const save = async (request, doneText) => {
    try {
      const res = await api.post("/HeadOffice/SharedReservationSave", request);
      if (res.data?.code !== 200) {
        await Swal.fire("확인", res.data?.message || "저장하지 못했습니다.", "warning");
        return false;
      }
      await Swal.fire("완료", doneText, "success");
      await fetchList();
      return true;
    } catch (e) {
      await Swal.fire("오류", e?.message || String(e), "error");
      return false;
    }
  };

  // 예약 입력 창 [저장]: 필수값 확인 후 저장
  const handleSave = async () => {
    if (!form.resource_key || !form.title.trim()) {
      await Swal.fire("확인", "공유물과 제목을 입력해 주세요.", "warning");
      return;
    }
    if (
      !toDateTime(form.start_date, form.start_time) ||
      !toDateTime(form.end_date, form.end_time)
    ) {
      await Swal.fire(
        "확인",
        "사용기간은 YYYY-MM-DD, 사용시간은 HH:mm 형식으로 입력해 주세요.",
        "warning"
      );
      return;
    }
    if (await save(toRequest(form), "예약이 저장되었습니다.")) setForm(null);
  };

  // 예약 입력 창 [삭제]: 확인 후 삭제 표시로 저장
  const handleDelete = async () => {
    const ok = await Swal.fire({
      title: "예약 삭제",
      text: "이 예약을 삭제할까요?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "삭제",
      cancelButtonText: "취소",
    });
    if (!ok.isConfirmed) return;
    if (await save({ ...toRequest(form), del_yn: "Y" }, "예약이 삭제되었습니다.")) setForm(null);
  };

  // 운행일지 창을 여는 함수: 직전 기록 km를 불러와 주행 전 km 기본값으로 쓴다
  const openLog = async (row) => {
    setForm(null);
    const startDate = String(row.start_dt).slice(0, 10);
    // 직전 운행: 같은 차량에서 이 예약 시작 전에 끝난 가장 최근 운행의 주행 후 km (운행일지 기준, 같은 날 여러 번도 구분)
    let trip = null;
    try {
      const res = await api.get("/HeadOffice/SharedLastDriveKm", {
        params: {
          car_number: row.resource_key,
          start_dt: row.start_dt,
          reservation_id: row.reservation_id ?? "",
        },
      });
      trip = res.data && res.data.after_km != null ? res.data : null;
    } catch (e) {
      trip = null;
    }
    // 법인차량 관리 기록 (운행일지 없이 직접 입력된 km도 반영)
    let carRows = [];
    try {
      const res = await api.get("/Business/CarList", { params: { car_number: row.resource_key } });
      carRows = Array.isArray(res.data) ? res.data : [];
    } catch (e) {
      carRows = [];
    }
    // 두 값 중 더 늦은 날짜의 km를 직전 km로 쓴다 (이 예약 날짜 이전 기록만)
    const prev = pickPrevKm(trip, carRows, startDate);
    setLastKm(prev);
    setLogForm({ ...row, before_km: row.before_km ?? prev ?? "" });
  };

  // 운행일지 계기판 사진 첨부: 저장 전까지는 고른 파일(줄인 사진)만 폼에 들고 있는다
  // (첨부할 때마다 올리면 다시 첨부한 만큼 법인차량 관리에 같은 사진이 쌓이므로 [저장] 때 한 번만 올림)
  const pickMeter = async (field, file) => {
    if (!file) return;
    const compressed = await compressImageFile(file);
    setLogForm((prev) => ({ ...prev, [field]: compressed }));
  };

  // 저장 전 고른 계기판 사진을 법인차량 관리 사진으로 올리고 저장 경로를 돌려주는 함수
  const uploadMeter = async (label, file) => {
    const fd = new FormData();
    fd.append("car_number", logForm.resource_key);
    fd.append("service_dt", logForm.end_dt.slice(0, 10));
    fd.append("files", file);
    fd.append("labels", JSON.stringify([label]));
    const res = await api.post("/Business/CarFilesUpload", fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    const path = res.data?.images?.[0]?.exterior_image;
    if (!path) throw new Error(res.data?.message || "사진 업로드에 실패했습니다.");
    return path;
  };

  // 운행일지 창 [저장]: 입력 검사 후 해당 차량 예약에 운행일지를 저장
  const handleLogSave = async () => {
    const message = validateDriveLog(logForm);
    if (message) {
      await Swal.fire("확인", message, "warning");
      return;
    }
    const request = { ...logForm, user_id: loginUserId, user_name_login: loginUserName };
    // 새로 고른 계기판 사진만 올리고, 올린 경로는 폼에도 넣어 저장이 실패해 다시 눌러도 또 올리지 않게 한다
    try {
      for (const [field, label] of [
        ["before_image", "주행 전 계기판"],
        ["after_image", "주행 후 계기판"],
      ]) {
        if (typeof request[field] === "object" && request[field]) {
          const path = await uploadMeter(label, request[field]);
          request[field] = path;
          setLogForm((prev) => ({ ...prev, [field]: path }));
        }
      }
    } catch (e) {
      await Swal.fire("오류", e?.message || String(e), "error");
      return;
    }
    [...KM_FIELDS, ...COST_FIELDS].forEach((key) => {
      request[key] = String(request[key] ?? "").trim() === "" ? null : request[key];
    });
    if (await save(request, "운행일지가 저장되었습니다.")) setLogForm(null);
  };

  // 이전·다음 이동 (주간은 1주, 월간은 1달 단위)
  const movePeriod = (diff) =>
    setBaseDate(
      dayjs(baseDate)
        .add(diff, view === "week" ? "week" : "month")
        .format("YYYY-MM-DD")
    );
  // 가운데 제목: 주간 'N월 N주차', 월간 'N월' + 아래 작은 기간
  const periodTitle = view === "week" ? weekTitle(days) : monthTitle(baseDate);

  // 월 달력을 기준 날짜의 달로 맞춘다 (상단 이동 버튼·오늘 버튼으로 바뀐 날짜 반영)
  const calendarRef = useRef(null);
  useEffect(() => {
    if (view === "month") calendarRef.current?.getApi().gotoDate(baseDate);
  }, [view, baseDate]);

  // 월 달력 일정 목록 (분류 필터 적용, 종료일 다음 날까지 칠함)
  const events = list
    .filter((r) => category === "ALL" || r.resource_type === category)
    .map((r) => ({
      id: String(r.reservation_id),
      title: `${resourceName(r.resource_type, r.resource_key)} · ${r.title}`,
      start: r.start_dt.slice(0, 10),
      end: dayjs(r.end_dt.slice(0, 10)).add(1, "day").format("YYYY-MM-DD"),
      allDay: true,
      backgroundColor: CATEGORY_STYLE[r.resource_type]?.soft,
      borderColor: `${CATEGORY_STYLE[r.resource_type]?.main}26`,
      textColor: CATEGORY_STYLE[r.resource_type]?.main,
      extendedProps: { row: r },
    }));

  // 차량운행일지 창을 여는 함수: 차량은 비워 두고 기간은 지금 보고 있는 기간으로 채운다
  const openDriveLog = () =>
    setDriveLog({
      car: "",
      from: range?.from || today,
      to: range?.to || today,
      order: "desc",
      loading: false,
    });

  // 선택한 차량·기간의 운행일지를 조회해 운행기록부 엑셀(.xlsx)로 내려받는 함수
  const downloadDriveLog = async () => {
    if (!driveLog.car) return Swal.fire("차량운행일지", "차량을 선택해 주세요.", "info");
    if (!driveLog.from || !driveLog.to || driveLog.from > driveLog.to)
      return Swal.fire("차량운행일지", "기간을 확인해 주세요.", "info");
    setDriveLog((d) => ({ ...d, loading: true }));
    try {
      const res = await api.get("/HeadOffice/SharedReservationList", {
        params: { from_dt: driveLog.from, to_dt: driveLog.to },
      });
      const list = Array.isArray(res.data) ? res.data : [];
      const { rows, totals } = buildDriveLogRows(
        list,
        driveLog.car,
        driveLog.from,
        driveLog.to,
        driveLog.order
      );
      if (rows.length === 0)
        return Swal.fire(
          "차량운행일지",
          "해당 기간에 주행 후 km가 입력된 운행일지가 없습니다.",
          "info"
        );
      // 차종은 법인차량 목록 이름에서 차량번호를 뺀 나머지 문구
      const car = cars.find((c) => c.car_number === driveLog.car);
      const carType = car
        ? String(car.full_name || "")
            .replace(driveLog.car, "")
            .trim()
        : "";
      await downloadDriveLogExcel({
        rows,
        totals,
        carNumber: driveLog.car,
        carType,
        from: driveLog.from,
        to: driveLog.to,
      });
      setDriveLog(null);
    } catch (e) {
      Swal.fire("차량운행일지", "엑셀 생성 중 오류가 발생했습니다.", "error");
      setDriveLog((d) => (d ? { ...d, loading: false } : d));
    }
  };

  // 공유물 관리 모달을 여는 함수: 저장된 회의실·휴게실 목록을 다시 조회해 복사본으로 편집
  // (조회에 실패하면 빈 목록으로 열리지 않게 막는다. 빈 목록에서 다시 입력하면 같은 공유물이 새로 등록됨)
  const openManage = async () => {
    try {
      const res = await api.get("/HeadOffice/SharedResourceList");
      const rows = Array.isArray(res.data) ? res.data : [];
      setPlaces(rows);
      setPlaceRows(rows.map((p) => ({ ...p, del_yn: "N" })));
    } catch (e) {
      Swal.fire("오류", "공유물 목록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.", "error");
    }
  };

  // 공유물 관리 모달의 한 행 값을 바꾸는 함수
  const setPlaceField = (idx, key) => (e) =>
    setPlaceRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [key]: e.target.value } : row))
    );

  // 공유물 관리 모달 행 삭제: 저장된 공유물은 삭제 표시, 새로 추가한 행은 바로 뺀다
  const removePlace = (idx) =>
    setPlaceRows((prev) =>
      prev[idx].resource_id
        ? prev.map((row, i) => (i === idx ? { ...row, del_yn: "Y" } : row))
        : prev.filter((_, i) => i !== idx)
    );

  // 공유물 관리 모달 [저장]: 삭제 표시 행은 원래 이름·분류로 보내고, 성공하면 목록을 다시 불러온다
  const handleManageSave = async () => {
    const rows = placeRows.map((row) =>
      row.del_yn === "Y"
        ? { ...places.find((p) => p.resource_id === row.resource_id), del_yn: "Y" }
        : row
    );
    try {
      const res = await api.post("/HeadOffice/SharedResourceSave", { user_id: loginUserId, rows });
      if (res.data?.code !== 200) {
        await Swal.fire("확인", res.data?.message || "저장하지 못했습니다.", "warning");
        return;
      }
      await Swal.fire("완료", "공유물 목록이 저장되었습니다.", "success");
      setPlaceRows(null);
      fetchPlaces();
    } catch (e) {
      await Swal.fire("오류", e?.message || String(e), "error");
    }
  };

  const canEdit = form && (!form.reservation_id || form.reg_user_id === loginUserId);
  const logCanEdit = logForm && logForm.reg_user_id === loginUserId;
  const setField = (key) => (e) => setForm((prev) => ({ ...prev, [key]: e.target.value }));
  const setLogField = (key) => (e) => setLogForm((prev) => ({ ...prev, [key]: e.target.value }));

  // 같은 분류가 이어지는 행 수 (주간 표 분류 칸을 세로로 합칠 때 사용)
  const groupSize = (idx) => {
    let count = 0;
    while (resources[idx + count]?.type === resources[idx].type) count += 1;
    return count;
  };

  // 사용기간 달력·사용시간 시계 입력칸 값: 폼에는 'YYYY-MM-DD'·'HH:mm' 문자열로 두고,
  // 입력 중인 미완성 값은 피커가 준 값을 그대로 둔다 (저장할 때 toDateTime 검사에서 걸러짐)
  const pickerValue = (v, datePart) => {
    if (typeof v !== "string") return v ?? null;
    if (!v) return null;
    return dayjs(datePart ? `${datePart} ${v}` : v);
  };
  const setPicked = (key, fmt) => (v) =>
    setForm((prev) => ({ ...prev, [key]: v && v.isValid() ? v.format(fmt) : v }));
  const pickerSlot = (width) => ({
    textField: { size: "small", sx: { ...inputProps.sx, width } },
  });

  // 사용기간 날짜 입력칸 (직접 입력 + 달력 선택)
  const dateInput = (key) => (
    <DatePicker
      value={pickerValue(form[key])}
      onChange={setPicked(key, "YYYY-MM-DD")}
      format="YYYY-MM-DD"
      disabled={!canEdit}
      slotProps={pickerSlot(160)}
    />
  );

  // 사용시간 입력칸 (직접 입력 + 10분 단위 시간 선택)
  const timeInput = (key) => (
    <TimePicker
      value={pickerValue(form[key], "2000-01-01")}
      onChange={setPicked(key, "HH:mm")}
      format="HH:mm"
      ampm={false}
      timeSteps={{ minutes: 10 }}
      disabled={!canEdit}
      slotProps={{
        ...pickerSlot(130),
        // 시·분 목록 칸: 테마 MenuItem 최소 너비(160px) 때문에 숫자가 칸 밖으로 밀려 안 보이므로 풀고, 선택 색은 파란 톤
        digitalClockSectionItem: {
          sx: {
            minWidth: "unset",
            justifyContent: "center",
            px: 0,
            "&.Mui-selected, &.Mui-selected:hover, &.Mui-selected:focus": {
              backgroundColor: ACCENT,
              color: "#fff",
            },
          },
        },
      }}
    />
  );

  // km 숫자 입력칸 (운행일지 창)
  const kmInput = (key) => (
    <TextField
      {...inputProps}
      type="number"
      inputProps={{ min: 0, step: 1 }}
      InputProps={{
        endAdornment: (
          <InputAdornment
            position="end"
            sx={{ "& .MuiTypography-root": { fontSize: 14, color: SUB_TEXT, mt: "2px" } }}
          >
            km
          </InputAdornment>
        ),
      }}
      value={logForm[key] ?? ""}
      onChange={(e) => {
        // 출퇴근용·일반 업무용 합계가 주행거리를 넘는 입력은 받지 않고 안내만 띄운다
        const overflow = driveKmOverflow({ ...logForm, [key]: e.target.value });
        if (overflow && ["commute_km", "business_km"].includes(key)) {
          Swal.fire("주행거리를 확인해주세요.", overflow, "warning");
          return;
        }
        setLogField(key)(e);
      }}
      disabled={!logCanEdit}
      sx={{ ...inputProps.sx, maxWidth: 360 }}
    />
  );

  // 비용(원) 입력칸 (운행일지 창): 숫자만 받아 천 단위 쉼표로 보여 주고, 값은 쉼표 없는 숫자 문자열로 보관
  const costInput = (key) => (
    <TextField
      {...inputProps}
      inputProps={{ inputMode: "numeric" }}
      InputProps={{
        endAdornment: (
          <InputAdornment
            position="end"
            sx={{ "& .MuiTypography-root": { fontSize: 14, color: SUB_TEXT, mt: "2px" } }}
          >
            원
          </InputAdornment>
        ),
      }}
      value={String(logForm[key] ?? "") === "" ? "" : Number(logForm[key]).toLocaleString("ko-KR")}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, "");
        setLogForm((prev) => ({ ...prev, [key]: digits }));
      }}
      disabled={!logCanEdit}
    />
  );

  // 계기판 사진 칸 높이: 운행일지 창의 사진 외 영역(약 650px)을 뺀 남는 화면 높이만큼 키우되 110~240px 안에서
  // (남는 높이에 맞춰 줄어들어 창이 세로 스크롤 없이 한 화면에 들어오게)
  const METER_PHOTO_HEIGHT = "clamp(110px, calc(100vh - 650px), 240px)";

  // 계기판 사진 첨부 칸 (운행일지 창)
  const meterPhoto = (field, label) => (
    <Box
      sx={{
        flex: 1,
        p: 1.5,
        // 제목 줄 위 여백을 제목 줄과 사진 사이 여백(8px)과 같게
        pt: 1,
        border: "1px solid #eef2f5",
        borderRadius: "10px",
        textAlign: "center",
        backgroundColor: "#f8fafb",
      }}
    >
      {/* 사진 제목 줄: 제목은 가운데, 첨부 버튼은 같은 줄 오른쪽 */}
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "1fr auto 1fr",
          alignItems: "center",
          minHeight: 32,
          mb: 1,
        }}
      >
        <Box sx={{ gridColumn: 2, fontSize: 13, fontWeight: 700, lineHeight: 1, color: SUB_TEXT }}>
          {label} 사진
        </Box>
        {/* 첨부 전에는 파란 채움 [사진 첨부], 첨부 후에는 연한 파랑 바탕 [다시 첨부]로 구분 */}
        {logCanEdit && (
          <Button
            component="label"
            variant={logForm[field] ? "text" : "contained"}
            startIcon={logForm[field] ? <RefreshCw size={14} /> : <Camera size={14} />}
            sx={{
              ...(logForm[field]
                ? {
                    ...BUTTON_SX,
                    color: ACCENT,
                    backgroundColor: "#eef4fd",
                    "&:hover": { backgroundColor: "#dce9fb" },
                  }
                : PRIMARY_SX),
              gridColumn: 3,
              justifySelf: "end",
              // 제목 줄 안에 들어가는 작은 버튼 (테마 기본 최소 높이 40px·아이콘 16px 고정을 덮어씀)
              height: 32,
              minHeight: 32,
              py: 0,
              px: 1.25,
              fontSize: "13px !important",
              "& .MuiButton-startIcon": { mr: 0.5 },
              "& svg": { fontSize: "13px !important", width: 13, height: 13 },
            }}
          >
            {logForm[field] ? "다시 첨부" : "사진 첨부"}
            <input
              hidden
              type="file"
              accept="image/*"
              onChange={(e) => pickMeter(field, e.target.files?.[0])}
            />
          </Button>
        )}
      </Box>
      {logForm[field] ? (
        <PhotoThumb
          value={logForm[field]}
          height={METER_PHOTO_HEIGHT}
          onView={() =>
            setPreviewPhoto({
              // 아직 올리지 않은 사진은 고른 파일을 바로 보여 준다
              url:
                typeof logForm[field] === "object"
                  ? URL.createObjectURL(logForm[field])
                  : `${API_BASE_URL}${logForm[field]}`,
              name: `${label} 사진`,
              kind: "image",
            })
          }
        />
      ) : (
        <Box
          sx={{
            height: METER_PHOTO_HEIGHT,
            border: "1px dashed #d3dce3",
            borderRadius: "8px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 0.5,
            color: "#9aa6b1",
            fontSize: 12,
          }}
        >
          <Gauge size={24} />
          사진 없음
        </Box>
      )}
    </Box>
  );

  // 주간 표 칸 안의 예약 카드 (분류 연한 바탕·옅은 테두리 + 시간·제목·사용자 + 차량 운행일지 배지)
  const reservationCard = (r) => {
    const style = CATEGORY_STYLE[r.resource_type];
    const km = driveKm(r);
    return (
      <Box
        key={r.reservation_id}
        role="button"
        tabIndex={0}
        onClick={() => openSaved(r)}
        onKeyDown={(e) => e.key === "Enter" && openSaved(r)}
        sx={{
          mb: 0.75,
          p: "8px 10px",
          borderRadius: "8px",
          // 테두리·마우스 올림 색은 분류 색에 투명도를 붙여 연하게 (예: #16749a26)
          border: `1px solid ${style.main}26`,
          backgroundColor: style.soft,
          cursor: "pointer",
          transition: "border-color 0.15s",
          "&:hover": { borderColor: `${style.main}80` },
          "&:focus-visible": { outline: `2px solid ${ACCENT}` },
        }}
      >
        <Box
          sx={{
            fontSize: 12,
            fontWeight: 600,
            color: style.main,
            lineHeight: 1.4,
            fontVariantNumeric: "tabular-nums",
          }}
        >
          {timeLabel(r)}
        </Box>
        <Box
          sx={{
            mt: 0.25,
            fontSize: 13,
            fontWeight: 700,
            color: TEXT,
            lineHeight: 1.4,
            wordBreak: "break-all",
          }}
        >
          {r.title}
        </Box>
        <Box sx={{ fontSize: 12, color: SUB_TEXT, lineHeight: 1.4 }}>{r.user_name}</Box>
        {/* 차량 예약의 운행일지 상태 배지 */}
        {r.resource_type === "CAR" && (
          <Box
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              openLog(r);
            }}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.stopPropagation();
              openLog(r);
            }}
            // 카드 안 흰 버튼(카드 폭 가득): 계기판 아이콘 + 문구 + 오른쪽 화살표
            // (기본 <button> 회색 바탕이 끼지 않도록 div로 만든 버튼)
            sx={{
              mt: 0.5,
              height: 28,
              px: 1,
              pt: "1px",
              display: "flex",
              alignItems: "center",
              gap: 0.5,
              borderRadius: "6px",
              border: `1px solid ${km === null ? ACCENT : style.main}33`,
              backgroundColor: "rgba(255,255,255,0.75)",
              fontSize: 12,
              fontWeight: 700,
              lineHeight: 1,
              cursor: "pointer",
              // 미등록: 파란 글자(눌러서 등록), 등록됨: 분류 색 글자로 주행거리 표시
              color: km === null ? ACCENT : style.main,
              transition: "background-color 0.15s, border-color 0.15s",
              "& svg": { flexShrink: 0, mt: "-1px" },
              "& .log-arrow": { ml: "auto", opacity: 0.6 },
              "&:hover": {
                backgroundColor: "#fff",
                borderColor: `${km === null ? ACCENT : style.main}80`,
              },
              "&:hover .log-arrow": { opacity: 1 },
              "&:focus-visible": { outline: `2px solid ${ACCENT}` },
            }}
          >
            <Gauge size={13} />
            {km === null ? "운행일지 등록" : `운행 ${km.toLocaleString()}km`}
            <ChevronRight size={14} className="log-arrow" />
          </Box>
        )}
      </Box>
    );
  };

  return (
    <LocalizationProvider
      dateAdapter={AdapterDayjs}
      adapterLocale="ko"
      localeText={koKR.components.MuiLocalizationProvider.defaultProps.localeText}
    >
      {/* 탭 전체 높이를 화면 높이에 맞춰 고정: 페이지 전체가 아니라 아래 주간 표·월 달력 카드 안에서만 스크롤 */}
      <Box
        sx={{
          p: 1.5,
          display: "flex",
          flexDirection: "column",
          height: "calc(100vh - 130px)",
          minWidth: 0,
          overflow: "hidden",
        }}
      >
        {/* 상단 조회 영역: 왼쪽 보기 전환, 가운데 기간 이동, 오른쪽 분류 필터·공유물 관리 */}
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "1fr auto 1fr",
            alignItems: "center",
            gap: 1,
            flexShrink: 0,
            mb: 1.5,
            p: 1.25,
            borderRadius: "12px",
            border: `1px solid ${LINE}`,
            backgroundColor: "#fff",
            boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
          }}
        >
          <ToggleButtonGroup
            exclusive
            size="small"
            value={view}
            onChange={(_, v) => v && setView(v)}
            sx={{
              justifySelf: "start",
              "& .MuiToggleButton-root": {
                height: 40,
                px: 2.25,
                fontSize: 13,
                fontWeight: 700,
                color: SUB_TEXT,
                borderColor: LINE,
              },
              "& .MuiToggleButton-root.Mui-selected": {
                color: "#fff",
                backgroundColor: ACCENT,
                "&:hover": { backgroundColor: "#1765cc" },
              },
            }}
          >
            <ToggleButton value="week">주간</ToggleButton>
            <ToggleButton value="month">월간</ToggleButton>
          </ToggleButtonGroup>

          {/* 기간 이동 (주간·월간 공통): 이전 · 제목 · 다음 · 오늘 */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <Button
              variant="outlined"
              aria-label={view === "week" ? "이전 주" : "이전 달"}
              sx={{ ...BUTTON_SX, minWidth: 40, px: 0 }}
              onClick={() => movePeriod(-1)}
            >
              <ChevronLeft size={18} />
            </Button>
            {/* 제목: 큰 글씨 'N월 N주차'·'N월' + 아래 작은 기간 표시 */}
            <Box sx={{ minWidth: 170, px: 1.5, textAlign: "center" }}>
              <Box sx={{ fontSize: 22, fontWeight: 800, lineHeight: 1.2, color: ACCENT }}>
                {periodTitle.title}
              </Box>
              <Box sx={{ mt: 0.25, fontSize: 12, lineHeight: 1.3, color: SUB_TEXT }}>
                {periodTitle.range}
              </Box>
            </Box>
            <Button
              variant="outlined"
              aria-label={view === "week" ? "다음 주" : "다음 달"}
              sx={{ ...BUTTON_SX, minWidth: 40, px: 0 }}
              onClick={() => movePeriod(1)}
            >
              <ChevronRight size={18} />
            </Button>
            <Button variant="outlined" sx={BUTTON_SX} onClick={() => setBaseDate(today)}>
              오늘
            </Button>
          </Box>

          <Box sx={{ justifySelf: "end", display: "flex", alignItems: "center", gap: 1 }}>
            {/* 분류 필터 셀렉트 박스: 전체 / 법인차량 / 회의실 / 휴게실 */}
            <Select
              size="small"
              IconComponent={SelectArrowIcon}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              sx={{
                minWidth: 120,
                height: 40,
                fontSize: 13,
                fontWeight: 700,
                color: TEXT,
                backgroundColor: "#fff",
              }}
            >
              <MenuItem value="ALL">전체</MenuItem>
              {Object.keys(CATEGORY_STYLE).map((code) => (
                <MenuItem key={code} value={code}>
                  {SHARED_CATEGORY_LABEL[code]}
                </MenuItem>
              ))}
            </Select>

            {/* 차량운행일지 엑셀 다운로드 버튼 (공유물 관리 왼쪽) */}
            <Button
              variant="contained"
              sx={{
                ...BUTTON_SX,
                gap: 0.75,
                color: "#fff",
                backgroundColor: ACCENT,
                "&:hover": { backgroundColor: "#1765cc" },
              }}
              onClick={openDriveLog}
            >
              <Download size={16} />
              차량운행일지
            </Button>

            {/* 공유물 관리 버튼 (개발팀·팀장급 이상) */}
            {canManage && (
              <Button variant="outlined" sx={{ ...BUTTON_SX, gap: 0.75 }} onClick={openManage}>
                <Settings size={16} />
                공유물 관리
              </Button>
            )}
          </Box>
        </Box>

        {/* 주간 표: 행은 공유물(법인차량 → 회의실 → 휴게실), 열은 일~토 */}
        {view === "week" && (
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              overflow: "auto",
              borderRadius: "12px",
              border: `1px solid ${LINE}`,
              backgroundColor: "#fff",
              boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
            }}
          >
            <Box
              component="table"
              sx={{
                width: "100%",
                minWidth: 1100,
                borderCollapse: "collapse",
                tableLayout: "fixed",
                fontSize: 12,
                "& th, & td": { borderBottom: `1px solid ${LINE}`, padding: "8px" },
                "& td + td, & th + th, & td.name-cell": { borderLeft: `1px solid ${LINE}` },
                "& th": { backgroundColor: HEAD_BG, verticalAlign: "middle", textAlign: "center" },
                // 세로 스크롤 때 요일 머리 줄 고정 (고정된 칸은 표 선이 안 따라오므로 아래 선을 그림자로)
                "& thead th": {
                  position: "sticky",
                  top: 0,
                  zIndex: 2,
                  boxShadow: `inset 0 -1px 0 ${LINE}`,
                },
                "& td": { verticalAlign: "top" },
                "& tbody tr:hover td.day-cell": { backgroundColor: "#f8fafb" },
                "& tbody tr:hover td.day-cell.today": { backgroundColor: "#e8f0fe" },
              }}
            >
              <colgroup>
                <col style={{ width: 112 }} />
                <col style={{ width: 170 }} />
                {days.map((d) => (
                  <col key={d} />
                ))}
              </colgroup>
              <thead>
                <tr>
                  <th style={{ color: SUB_TEXT, fontWeight: 700 }}>분류</th>
                  <th style={{ color: SUB_TEXT, fontWeight: 700 }}>공유물</th>
                  {days.map((d, i) => {
                    const isToday = d === today;
                    const color = i === 0 ? "#d32f2f" : i === 6 ? "#1565c0" : TEXT;
                    return (
                      <th key={d} style={{ backgroundColor: isToday ? "#e8f0fe" : undefined }}>
                        <Box
                          sx={{ fontSize: 14, fontWeight: 700, color: isToday ? ACCENT : color }}
                        >
                          {WEEK_LABELS[i]}
                        </Box>
                        <Box
                          sx={{
                            fontSize: 12,
                            color: isToday ? ACCENT : i === 0 || i === 6 ? color : SUB_TEXT,
                            mt: 0.25,
                          }}
                        >
                          {d.slice(5).replace("-", ".")}
                        </Box>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {resources.map((resource, idx) => {
                  const firstOfGroup = idx === 0 || resources[idx - 1].type !== resource.type;
                  const { Icon, main, soft } = CATEGORY_STYLE[resource.type];
                  return (
                    <tr key={`${resource.type}-${resource.key}`}>
                      {/* 분류 칸: 같은 분류 행을 세로로 합쳐 아이콘과 함께 한 번만 표시 */}
                      {firstOfGroup && (
                        <td
                          rowSpan={groupSize(idx)}
                          style={{
                            verticalAlign: "middle",
                            textAlign: "center",
                            background: "#fff",
                          }}
                        >
                          <Box
                            sx={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: 0.75,
                            }}
                          >
                            <Box
                              sx={{
                                width: 26,
                                height: 26,
                                flexShrink: 0,
                                borderRadius: "50%",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                color: main,
                                backgroundColor: soft,
                              }}
                            >
                              <Icon size={14} />
                            </Box>
                            <Box
                              sx={{
                                fontSize: 12,
                                fontWeight: 700,
                                color: main,
                                whiteSpace: "nowrap",
                              }}
                            >
                              {SHARED_CATEGORY_LABEL[resource.type]}
                            </Box>
                          </Box>
                        </td>
                      )}
                      <td className="name-cell" style={{ verticalAlign: "middle" }}>
                        <Box sx={{ fontSize: 14, fontWeight: 700, color: TEXT }}>
                          {resource.name}
                        </Box>
                      </td>
                      {days.map((d) => (
                        <td
                          key={d}
                          className={`day-cell${d === today ? " today" : ""}`}
                          style={{ backgroundColor: d === today ? "#f5f9ff" : undefined }}
                        >
                          {/* 그날 이 공유물의 예약 카드 목록 */}
                          {reservationsOn(list, resource, d).map(reservationCard)}
                          {/* 새 예약 추가 버튼 */}
                          <Box
                            component="button"
                            type="button"
                            className="shared-add"
                            aria-label={`${resource.name} ${d} 예약 추가`}
                            onClick={() => openNew(resource, d)}
                            sx={{
                              width: "100%",
                              height: 28,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: 0.25,
                              border: "1px dashed #c5d0d9",
                              borderRadius: "6px",
                              backgroundColor: "transparent",
                              color: "#7b809a",
                              fontSize: 12,
                              lineHeight: 1,
                              cursor: "pointer",
                              transition: "color 0.15s, border-color 0.15s, background-color 0.15s",
                              "&:hover, &:focus-visible": {
                                color: ACCENT,
                                borderColor: ACCENT,
                                backgroundColor: "#eef4fd",
                              },
                            }}
                          >
                            <Plus size={13} />
                            예약
                          </Box>
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </Box>
          </Box>
        )}

        {/* 월 달력: 일정 클릭은 예약 창, 빈 날짜 클릭은 공유물을 고르는 새 예약 창 */}
        {view === "month" && (
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              overflow: "auto",
              p: 1.5,
              borderRadius: "12px",
              border: `1px solid ${LINE}`,
              backgroundColor: "#fff",
              boxShadow: "0 1px 3px rgba(0,0,0,0.04)",
              "& .fc": { height: "auto", fontSize: 12 },
              "& .fc-col-header-cell": { backgroundColor: HEAD_BG, py: 0.75 },
              "& .fc-col-header-cell-cushion": { fontSize: 14, fontWeight: 700, color: TEXT },
              "& .fc-day-sun .fc-col-header-cell-cushion, & .fc-day-sun .fc-daygrid-day-number": {
                color: "#d32f2f",
              },
              "& .fc-day-sat .fc-col-header-cell-cushion, & .fc-day-sat .fc-daygrid-day-number": {
                color: "#1565c0",
              },
              "& .fc-day-today": { backgroundColor: "#eef4fd !important" },
              "& .fc-daygrid-day-top": { justifyContent: "center" },
              "& .fc-daygrid-day-number": { fontSize: 12, color: SUB_TEXT },
              "& .fc-daygrid-event": {
                borderRadius: "6px",
                borderWidth: "1px",
                px: 0.5,
                cursor: "pointer",
                fontWeight: 700,
              },
              "& .fc-daygrid-day:hover": { backgroundColor: "#f8fafb", cursor: "pointer" },
            }}
          >
            <FullCalendar
              plugins={[dayGridPlugin, interactionPlugin]}
              ref={calendarRef}
              initialView="dayGridMonth"
              initialDate={baseDate}
              locale="ko"
              height="auto"
              fixedWeekCount={false}
              dayMaxEventRows={5}
              events={events}
              headerToolbar={false}
              dayHeaderContent={(arg) => WEEK_LABELS[arg.dow]}
              dayCellContent={(arg) => arg.date.getDate()}
              datesSet={(arg) =>
                setMonthRange({
                  from: dayjs(arg.start).format("YYYY-MM-DD"),
                  to: dayjs(arg.end).subtract(1, "day").format("YYYY-MM-DD"),
                })
              }
              eventClick={(arg) => openSaved(arg.event.extendedProps.row)}
              dateClick={(arg) => openNew(null, arg.dateStr)}
            />
          </Box>
        )}

        {/* 차량운행일지 창: 차량과 기간을 골라 운행기록부 엑셀 파일을 내려받는다 */}
        <Dialog
          open={Boolean(driveLog)}
          onClose={() => setDriveLog(null)}
          maxWidth="sm"
          fullWidth
          PaperProps={{ sx: { borderRadius: "14px" } }}
        >
          {driveLog && (
            <>
              <DialogHeader title="차량운행일지" onClose={() => setDriveLog(null)} />
              <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                {/* 차량 선택 칸: 날짜 칸과 같은 높이(40px) */}
                <FormRow label="차량">
                  <Select
                    size="small"
                    fullWidth
                    IconComponent={SelectArrowIcon}
                    value={driveLog.car}
                    onChange={(e) => setDriveLog((d) => ({ ...d, car: e.target.value }))}
                    displayEmpty
                    sx={{ height: 40 }}
                  >
                    <MenuItem value="">차량 선택</MenuItem>
                    {cars.map((c) => (
                      <MenuItem key={c.car_number} value={c.car_number}>
                        {c.full_name || c.car_number}
                      </MenuItem>
                    ))}
                  </Select>
                </FormRow>
                {/* 기간 칸: 시작일 ~ 종료일을 같은 너비·높이로 나란히 배치 */}
                {/* 정렬 칸: 기본 내림차순(최근 운행이 위), 오름차순으로 바꿀 수 있음 */}
                <FormRow label="정렬">
                  <Select
                    size="small"
                    fullWidth
                    IconComponent={SelectArrowIcon}
                    value={driveLog.order}
                    onChange={(e) => setDriveLog((d) => ({ ...d, order: e.target.value }))}
                    sx={{ height: 40 }}
                  >
                    <MenuItem value="desc">내림차순 (최근 날짜 위)</MenuItem>
                    <MenuItem value="asc">오름차순 (오래된 날짜 위)</MenuItem>
                  </Select>
                </FormRow>
                <FormRow label="기간">
                  <Box sx={{ flex: 1, display: "flex", alignItems: "center", gap: 1 }}>
                    <TextField
                      type="date"
                      size="small"
                      fullWidth
                      value={driveLog.from}
                      onChange={(e) => setDriveLog((d) => ({ ...d, from: e.target.value }))}
                      sx={{ "& .MuiInputBase-root": { height: 40 } }}
                    />
                    <Typography sx={{ fontSize: 13, color: SUB_TEXT, flexShrink: 0 }}>~</Typography>
                    <TextField
                      type="date"
                      size="small"
                      fullWidth
                      value={driveLog.to}
                      onChange={(e) => setDriveLog((d) => ({ ...d, to: e.target.value }))}
                      sx={{ "& .MuiInputBase-root": { height: 40 } }}
                    />
                  </Box>
                </FormRow>
              </DialogContent>
              <DialogActions sx={{ px: 2, py: 1.5, gap: 1 }}>
                <Button variant="outlined" sx={BUTTON_SX} onClick={() => setDriveLog(null)}>
                  취소
                </Button>
                <Button
                  variant="contained"
                  sx={PRIMARY_SX}
                  disabled={driveLog.loading}
                  onClick={downloadDriveLog}
                >
                  {driveLog.loading ? "만드는 중..." : "엑셀 다운로드"}
                </Button>
              </DialogActions>
            </>
          )}
        </Dialog>

        {/* 공유물 관리 모달: 회의실·휴게실 이름·분류 수정, 추가, 삭제 (위에서부터 표시 순서) */}
        <Dialog
          open={Boolean(placeRows)}
          onClose={() => setPlaceRows(null)}
          maxWidth="sm"
          fullWidth
          PaperProps={{ sx: { borderRadius: "14px" } }}
        >
          {placeRows && (
            <>
              <DialogHeader title="공유물 관리" onClose={() => setPlaceRows(null)} />
              <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
                <Typography sx={{ fontSize: 13, color: SUB_TEXT, mb: 0.5 }}>
                  법인차량은 법인차량 관리 화면의 차량 목록을 그대로 씁니다.
                </Typography>
                {/* 회의실·휴게실 행 목록 (삭제 표시한 행은 숨김) */}
                {placeRows.map(
                  (row, idx) =>
                    row.del_yn !== "Y" && (
                      <Box
                        key={row.resource_id || `new-${idx}`}
                        sx={{ display: "flex", alignItems: "center", gap: 1 }}
                      >
                        <Select
                          IconComponent={SelectArrowIcon}
                          value={row.resource_type}
                          onChange={setPlaceField(idx, "resource_type")}
                          sx={{ ...SELECT_SX, width: 110 }}
                        >
                          <MenuItem value="ROOM">회의실</MenuItem>
                          <MenuItem value="REST">휴게실</MenuItem>
                        </Select>
                        <TextField
                          {...inputProps}
                          value={row.resource_name}
                          onChange={setPlaceField(idx, "resource_name")}
                          placeholder="예: 소회의실A"
                        />
                        <IconButton
                          aria-label={`${row.resource_name || "새 공유물"} 삭제`}
                          onClick={() => removePlace(idx)}
                          sx={{ width: 40, height: 40, color: "#d32f2f" }}
                        >
                          <Trash2 size={18} />
                        </IconButton>
                      </Box>
                    )
                )}
                <Button
                  variant="outlined"
                  sx={{ ...BUTTON_SX, gap: 0.5, borderStyle: "dashed" }}
                  onClick={() =>
                    setPlaceRows((prev) => [
                      ...prev,
                      { resource_id: null, resource_type: "ROOM", resource_name: "", del_yn: "N" },
                    ])
                  }
                >
                  <Plus size={16} />
                  공유물 추가
                </Button>
              </DialogContent>
              <DialogActions sx={{ px: 2, py: 1.5, gap: 1 }}>
                <Box sx={{ flex: 1 }} />
                <Button variant="outlined" sx={BUTTON_SX} onClick={() => setPlaceRows(null)}>
                  닫기
                </Button>
                <Button variant="contained" sx={PRIMARY_SX} onClick={handleManageSave}>
                  저장
                </Button>
              </DialogActions>
            </>
          )}
        </Dialog>

        {/* 예약 입력·수정 창 */}
        <Dialog
          open={Boolean(form)}
          onClose={() => setForm(null)}
          maxWidth="md"
          fullWidth
          PaperProps={{ sx: { borderRadius: "14px" } }}
        >
          {form && (
            <>
              <DialogHeader
                type={form.resource_type}
                title={form.reservation_id ? "공유물 예약" : "공유물 예약 신청"}
                onClose={() => setForm(null)}
              />
              <DialogContent dividers sx={{ p: 0 }}>
                <FormRow label="공유물명">
                  {form.lockResource ? (
                    <Typography sx={{ fontSize: 14, fontWeight: 700, color: TEXT }}>
                      {resourceName(form.resource_type, form.resource_key)}
                    </Typography>
                  ) : (
                    <Select
                      IconComponent={SelectArrowIcon}
                      value={form.resource_key ? `${form.resource_type}|${form.resource_key}` : ""}
                      displayEmpty
                      onChange={(e) => {
                        const [type, ...key] = e.target.value.split("|");
                        setForm((prev) => ({
                          ...prev,
                          resource_type: type,
                          resource_key: key.join("|"),
                        }));
                      }}
                      sx={{ ...SELECT_SX, minWidth: 260 }}
                    >
                      <MenuItem value="">공유물을 선택하세요</MenuItem>
                      {buildResources(cars, places).map((r) => (
                        <MenuItem key={`${r.type}|${r.key}`} value={`${r.type}|${r.key}`}>
                          {SHARED_CATEGORY_LABEL[r.type]} · {r.name}
                        </MenuItem>
                      ))}
                    </Select>
                  )}
                </FormRow>
                <FormRow label="제목">
                  <TextField
                    {...inputProps}
                    value={form.title}
                    onChange={setField("title")}
                    disabled={!canEdit}
                  />
                </FormRow>
                <FormRow label="사용기간">
                  {dateInput("start_date")}
                  <span>~</span>
                  {dateInput("end_date")}
                  {/* 두 날짜가 모두 올바를 때만 N박 M일 표시 */}
                  {toDateTime(form.start_date, "00:00") && toDateTime(form.end_date, "00:00") && (
                    <Box
                      component="span"
                      sx={{
                        px: 1,
                        height: 24,
                        display: "inline-flex",
                        alignItems: "center",
                        borderRadius: "12px",
                        fontSize: 12,
                        fontWeight: 700,
                        lineHeight: 1,
                        color: ACCENT,
                        backgroundColor: "#e8f0fe",
                      }}
                    >
                      {stayLabel(form.start_date, form.end_date)}
                    </Box>
                  )}
                </FormRow>
                <FormRow label="사용시간">
                  {timeInput("start_time")}
                  <span>~</span>
                  {timeInput("end_time")}
                </FormRow>
                <FormRow label="신청자">
                  <Typography sx={{ fontSize: 14, fontWeight: 700, color: TEXT }}>
                    {form.reg_user_name}
                  </Typography>
                </FormRow>
                <FormRow label="사용예상인원">
                  <TextField
                    {...inputProps}
                    fullWidth={false}
                    type="number"
                    inputProps={{ min: 1 }}
                    value={form.people_cnt ?? ""}
                    onChange={setField("people_cnt")}
                    disabled={!canEdit}
                    sx={{ ...inputProps.sx, width: 120 }}
                  />
                  <span>명</span>
                </FormRow>
                {form.resource_type === "CAR" && (
                  <FormRow label="운행내역">
                    {form.reservation_id ? (
                      <Button
                        variant="outlined"
                        sx={{ ...BUTTON_SX, gap: 0.75 }}
                        onClick={() =>
                          openLog(
                            list.find((r) => r.reservation_id === form.reservation_id) || form
                          )
                        }
                      >
                        <Gauge size={16} />
                        {driveKm(form) === null
                          ? "운행일지 등록"
                          : `운행일지 보기 · ${driveKm(form).toLocaleString()}km`}
                      </Button>
                    ) : (
                      <Typography sx={{ fontSize: 13, color: "#9aa6b1" }}>
                        예약을 저장한 뒤 운행일지를 등록할 수 있습니다.
                      </Typography>
                    )}
                  </FormRow>
                )}
                <FormRow label="예약내용">
                  <TextField
                    {...inputProps}
                    multiline
                    minRows={4}
                    value={form.content || ""}
                    onChange={setField("content")}
                    disabled={!canEdit}
                  />
                </FormRow>
              </DialogContent>
              <DialogActions sx={{ px: 2, py: 1.5, gap: 1 }}>
                {canEdit && form.reservation_id && (
                  <Button
                    variant="outlined"
                    sx={{
                      ...BUTTON_SX,
                      color: "#d32f2f",
                      borderColor: "#f3c4c4",
                      "&:hover": { borderColor: "#d32f2f", backgroundColor: "#fdecea" },
                    }}
                    onClick={handleDelete}
                  >
                    삭제
                  </Button>
                )}
                <Box sx={{ flex: 1 }} />
                <Button variant="outlined" sx={BUTTON_SX} onClick={() => setForm(null)}>
                  닫기
                </Button>
                {canEdit && (
                  <Button variant="contained" sx={PRIMARY_SX} onClick={handleSave}>
                    저장
                  </Button>
                )}
              </DialogActions>
            </>
          )}
        </Dialog>

        {/* 차량 운행일지 창 */}
        <Dialog
          open={Boolean(logForm)}
          onClose={() => setLogForm(null)}
          maxWidth="md"
          fullWidth
          PaperProps={{ sx: { borderRadius: "14px" } }}
        >
          {logForm && (
            <>
              <DialogHeader
                type="CAR"
                title={`차량 운행일지 · ${resourceName(
                  "CAR",
                  logForm.resource_key
                )} · ${logForm.end_dt.slice(0, 10)}`}
                onClose={() => setLogForm(null)}
              />
              <DialogContent dividers sx={{ p: 0 }}>
                <FormPair>
                  <FormRow label="주행 전 계기판">
                    {kmInput("before_km")}
                    {lastKm !== null && (
                      <Typography sx={{ fontSize: 12, color: "#d32f2f", whiteSpace: "nowrap" }}>
                        직전 {lastKm.toLocaleString()}km
                      </Typography>
                    )}
                  </FormRow>
                  <FormRow label="주행 후 계기판">{kmInput("after_km")}</FormRow>
                </FormPair>
                <FormPair>
                  <FormRow label="주행거리">
                    <Box
                      component="span"
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.5,
                        height: 28,
                        px: 1.25,
                        borderRadius: "14px",
                        fontSize: 14,
                        fontWeight: 700,
                        lineHeight: 1,
                        color: "#2a7a49",
                        backgroundColor: "#eaf7ef",
                      }}
                    >
                      <Gauge size={15} />
                      {driveKm(logForm) === null ? "-" : `${driveKm(logForm).toLocaleString()} km`}
                    </Box>
                  </FormRow>
                  <FormRow label="동승자">
                    <TextField
                      {...inputProps}
                      value={logForm.passenger || ""}
                      onChange={setLogField("passenger")}
                      disabled={!logCanEdit}
                    />
                  </FormRow>
                </FormPair>
                {/* 출발지·도착지: 운행일지 양식의 출발·도착 칸과 같은 순서 */}
                <FormPair>
                  <FormRow label="출발지">
                    <TextField
                      {...inputProps}
                      value={logForm.origin_place || ""}
                      onChange={setLogField("origin_place")}
                      disabled={!logCanEdit}
                    />
                  </FormRow>
                  <FormRow label="도착지">
                    <TextField
                      {...inputProps}
                      value={logForm.dest_place || ""}
                      onChange={setLogField("dest_place")}
                      disabled={!logCanEdit}
                    />
                  </FormRow>
                </FormPair>
                <FormPair>
                  <FormRow label="출퇴근용">{kmInput("commute_km")}</FormRow>
                  <FormRow label="일반 업무용">{kmInput("business_km")}</FormRow>
                </FormPair>
                {/* 운행 비용 줄: 유류비 · 통행료 · 기타비용 (기타비용 내용은 비고에 기록) */}
                <FormPair>
                  <FormRow label="유류비">{costInput("fuel_cost")}</FormRow>
                  <FormRow label="통행료">{costInput("toll_cost")}</FormRow>
                  <FormRow label="기타비용">{costInput("etc_cost")}</FormRow>
                </FormPair>
                <FormRow label="용무">
                  <TextField
                    {...inputProps}
                    value={logForm.purpose || ""}
                    onChange={setLogField("purpose")}
                    disabled={!logCanEdit}
                  />
                </FormRow>
                <FormRow label="비고">
                  <TextField
                    {...inputProps}
                    value={logForm.note || ""}
                    onChange={setLogField("note")}
                    disabled={!logCanEdit}
                  />
                </FormRow>
                {/* 계기판 사진: 올리면 법인차량 관리 그날 기록에 라벨과 함께 저장 */}
                <Box sx={{ display: "flex", gap: 1.5, px: 2, py: 1.5 }}>
                  {meterPhoto("before_image", "주행 전 계기판")}
                  {meterPhoto("after_image", "주행 후 계기판")}
                </Box>
              </DialogContent>
              <DialogActions sx={{ px: 2, py: 1.5, gap: 1 }}>
                <Box sx={{ flex: 1 }} />
                <Button variant="outlined" sx={BUTTON_SX} onClick={() => setLogForm(null)}>
                  닫기
                </Button>
                {logCanEdit && (
                  <Button variant="contained" sx={PRIMARY_SX} onClick={handleLogSave}>
                    저장
                  </Button>
                )}
              </DialogActions>
            </>
          )}
        </Dialog>

        {/* 계기판 사진 크게 보기 창 (확대·회전·다운로드) */}
        <PreviewOverlay
          open={Boolean(previewPhoto)}
          files={previewPhoto ? [previewPhoto] : []}
          currentIndex={0}
          onChangeIndex={() => {}}
          onClose={() => {
            if (previewPhoto?.url.startsWith("blob:")) URL.revokeObjectURL(previewPhoto.url);
            setPreviewPhoto(null);
          }}
          anchorX={1 / 2}
        />
      </Box>
    </LocalizationProvider>
  );
}

export default SharedReservationTab;
