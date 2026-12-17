/* eslint-disable react/function-component-definition */
import React, { useMemo, useState, useEffect, useCallback, useRef, useLayoutEffect } from "react";
import PropTypes from "prop-types";
import MDBox from "components/MDBox";
import MDButton from "components/MDButton";
import {
  Box,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  IconButton,
  Menu,
  MenuItem,
  Popover,
  TextField,
  useTheme,
  useMediaQuery,
} from "@mui/material";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import Swal from "sweetalert2";
import useAccountEmergencyMemberSheetData, {
  useDispatchPersonHistory,
  parseNumber,
  formatNumber,
} from "./accountEmergencyMemberSheetData";
import LoadingScreen from "layouts/loading/loadingscreen";
// 입력 요소 공통 높이
import { FORM_CONTROL_HEIGHT } from "utils/formControlSize";
import {
  formatPhone,
  formatYear,
  showTime,
  useRowWindow,
  SpacerRow,
  managementContentSx,
  tableContainerSx,
  ColumnFilterPopover,
  compareSortValue,
  useColumnWidths,
  columnResizerSx,
  useActiveCell,
  SheetCell,
  hintText,
} from "utils/recruitmentScreenShared";

// 인력 목록 열 이름·최소 너비(px)·필터 기준 필드·머리글 설명 (필드가 없는 열은 필터 없음)
const TABLE_COLUMNS = [
  ["순번", 40],
  ["날짜", 66, "work_date", "실제 파출 근무일 (여러 날 근무하면 날짜마다 한 줄)"],
  ["출근 업장", 116, "work_accounts"],
  ["지역", 86, "work_regions"],
  ["이름", 64, "name"],
  ["직책", 64, "position_type"],
  ["연락처", 104, "phone"],
  ["출근시간", 70, "latest_start_time", "가장 최근 실제 근무 기록"],
  ["퇴근시간", 70, "latest_end_time", "가장 최근 실제 근무 기록"],
  ["급여", 68, "salary"],
  ["차량여부", 70, "car_yn"],
  ["상태", 76, "status"],
  ["인력구분", 80, "manpower_type"],
  ["출생연도", 70, "birth_year"],
  ["구인처·파출업체", 116, "dispatch_account"],
  ["비고", 96, "note"],
  ["파출이력", 56],
];
// 열 너비 합계 (이보다 좁은 화면에서 글자를 자르지 않고 가로 스크롤)
const TABLE_MIN_WIDTH = TABLE_COLUMNS.reduce((sum, [, width]) => sum + width, 0);
// 근무일 표시 형식 (26.01.05)
const formatWorkDate = (day) =>
  [String(day.record_year).slice(2), day.record_month, day.record_date]
    .map((value) => String(value ?? "").padStart(2, "0"))
    .join(".");

// 표 한 줄 높이(px) (보이는 행 계산과 병합 상자 높이에 같이 씀)
const ROW_HEIGHT = 24;
// 병합 묶음(같은 인력, 또는 같은 값이 이어지는 줄) 칸의 이름
// 묶음 안쪽 줄은 아래 선을 숨기고, 묶음 첫 줄 칸은 묶음 높이만큼 내려오는 상자를 띄움 (한 줄 묶음은 일반 칸)
const mergeClass = ({ offset, size }) =>
  size > 1
    ? `merged${offset < size - 1 ? " merged-inner" : ""}${offset === 0 ? " merged-host" : ""}`
    : undefined;

// 병합 묶음 첫 줄 칸에 띄워 묶음 줄 수만큼 아래로 덮는 상자
// 칸마다 같은 개수의 td를 두므로 행·열 강조 위치가 어긋나지 않고, 글자는 스크롤 때 머리글 아래로 따라 내려옴
function MergedBlock({ size, children }) {
  return (
    <div className="merged-block" style={{ height: size * ROW_HEIGHT - 1 }}>
      <div className="merged-sticky">{children}</div>
    </div>
  );
}

MergedBlock.propTypes = {
  size: PropTypes.number.isRequired,
  children: PropTypes.node,
};

MergedBlock.defaultProps = { children: null };

// 글자 폭을 재는 캔버스 (오른쪽 붙임 숫자 입력칸에서 사용)
const textMeasureContext =
  typeof document !== "undefined" ? document.createElement("canvas").getContext("2d") : null;

// 숫자를 오른쪽 끝에 붙여 보여주는 입력칸 (급여 칸 편집용)
// 크롬은 오른쪽 정렬 입력칸의 끝 커서를 마지막 글자 위로 1px 당겨 그려 숫자를 뚫고 지나가므로
// 왼쪽 정렬로 두고 글자 폭만큼 들여써서, 마지막 글자가 오른쪽 끝에서 1px 이상 안쪽에 오게 함
// 크롬은 글자는 소수점 위치 그대로, 커서는 화면 픽셀 단위로 맞춰 그리므로
// 글자 끝을 화면 픽셀 안 일정 위치(배율 1.4 미만은 0.5, 이상은 0.05 지점)에 둬 커서가 마지막 획 위에 오지 않게 함
// (배율 1~2, 끝 숫자가 다른 값들로 측정해 정한 위치)
// 값·굵기가 바뀔 때마다(그리기 직전) 들여쓰기를 다시 계산하고, 칸보다 긴 값은 들여쓰기 없이 보통 입력칸처럼 둠
function RightAlignedNumberInput({ inputRef, style, ...inputProps }) {
  const elementRef = useRef(null);
  useLayoutEffect(() => {
    const el = elementRef.current;
    if (!el || !textMeasureContext) return;
    const cs = window.getComputedStyle(el);
    textMeasureContext.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const textWidth = textMeasureContext.measureText(el.value).width;
    const paddingLeft = parseFloat(cs.paddingLeft || 0);
    const contentWidth = el.clientWidth - paddingLeft - parseFloat(cs.paddingRight || 0);
    // 글자 시작 위치(화면 기준)와 화면 배율
    const textStart =
      el.getBoundingClientRect().left + parseFloat(cs.borderLeftWidth || 0) + paddingLeft;
    const ratio = window.devicePixelRatio || 1;
    // 커서 폭(1px)을 남긴 가장 오른쪽 자리에서 한 화면 픽셀 안쪽, 그 픽셀 안 위 위치에 글자 끝을 둠
    const pixelOffset = ratio < 1.4 ? 0.5 : 0.05;
    const textEnd = (Math.floor((textStart + contentWidth - 1) * ratio) - 1 + pixelOffset) / ratio;
    el.style.textIndent = `${Math.max(0, textEnd - textStart - textWidth)}px`;
  });
  return (
    <input
      {...inputProps}
      ref={(node) => {
        elementRef.current = node;
        if (typeof inputRef === "function") inputRef(node);
      }}
      style={{ ...style, textAlign: "left" }}
    />
  );
}

RightAlignedNumberInput.defaultProps = { inputRef: null, style: {} };

RightAlignedNumberInput.propTypes = {
  inputRef: PropTypes.func,
  style: PropTypes.object,
};

// 병합 묶음 안 줄 위치와 묶음 줄 수
const runShape = PropTypes.shape({ offset: PropTypes.number, size: PropTypes.number });
const SINGLE_RUN = { offset: 0, size: 1 };

// 인력 표 한 행 (행 값이 바뀐 행만 다시 그려 셀 입력·검색 때 나머지 행은 그대로 둠)
// 근무일이 여러 날이면 인력 한 명이 날짜 수만큼 줄을 차지
// 순번·이름·직책·연락처·급여·차량여부·출생연도는 인력 묶음(person)으로, 출근 업장·지역은 같은 값이 이어지는 묶음으로 병합
const MemberSheetRow = React.memo(function MemberSheetRow({
  row,
  rowNumber,
  day,
  person,
  account,
  region,
  dispatch,
  dayNote,
  rowContext,
}) {
  const {
    updateRow,
    getTextColor,
    isCellChanged,
    getStatusBackgroundColor,
    positionOptions,
    carYnOptions,
    statusOptions,
    manpowerTypeOptions,
    // 비고 여러 줄 편집창 열기 함수 (지금은 비고를 칸에서 바로 입력, 다시 쓸 때 비고 칸 onClick에 연결)
    // eslint-disable-next-line no-unused-vars
    openNoteEditor,
    openHistory,
    openRowMenu,
  } = rowContext;
  // 글자로 보이는 칸의 색·굵기 (고친 칸은 입력칸과 같게 빨간 굵은 글자)
  const textStyle = (key, extra = {}) => ({
    color: getTextColor(row, key),
    fontWeight: isCellChanged(row, key) ? 600 : 400,
    ...extra,
  });
  // 선택 목록 값의 표시 이름
  const optionLabel = (options, value) =>
    options.find((opt) => String(opt.value) === String(value))?.label ?? "";
  // 상태 칸 모양 (상태별 배경색, 흰 글자, 고친 칸은 빨간 글자)
  const statusStyle = {
    color: isCellChanged(row, "status") ? "#d32f2f" : "#ffffff",
    fontWeight: 600,
    backgroundColor: getStatusBackgroundColor(row.status),
    borderRadius: 4,
  };
  // 비고 한 줄 표시 (줄바꿈은 한 칸 띄움)
  const noteLine = String(row.note ?? "").replace(/\s*\n\s*/g, " ");
  // 묶음 첫 줄이면 내용(병합 묶음이면 상자에 담아), 묶음 안쪽 줄이면 빈 칸
  const mergedContent = (run, content) => {
    if (run.offset > 0) return null;
    return run.size > 1 ? <MergedBlock size={run.size}>{content}</MergedBlock> : content;
  };
  // 인력 묶음 안쪽 줄의 병합 칸 자리 (위 줄 상자가 덮는 빈 칸)
  const coveredCell = <td className={mergeClass(person)} />;
  return (
    // 행 우클릭 시 행삭제 메뉴 열기, 행 강조는 날짜 줄 단위(같은 인력이라도 누른 줄만)
    <tr data-row={`${row._rid}-${person.offset}`} onContextMenu={(event) => openRowMenu(event, row)}>
      <td
        className={mergeClass(person)}
        style={{
          color: row._isNew ? "#d32f2f" : "#344767",
          fontWeight: row._isNew ? 600 : 400,
        }}
      >
        {mergedContent(person, rowNumber)}
      </td>

      {/* 근무일 (근무일 없는 인력은 빈값 안내) */}
      <td>{day ? formatWorkDate(day) : "—"}</td>
      {/* 그 날의 업장·지역 (근무일 없으면 등록 업장 목록), 같은 값이 이어지는 날짜는 병합 */}
      {/* 긴 목록은 마우스 오버로 전체 표시 */}
      <td
        className={mergeClass(account)}
        title={day ? day.account_name : row.work_accounts}
        style={{ textAlign: "left" }}
      >
        {mergedContent(account, (day ? day.account_name : row.work_accounts) || "—")}
      </td>
      <td
        className={mergeClass(region)}
        title={day ? day.region : row.work_regions}
        style={{ textAlign: "left" }}
      >
        {mergedContent(region, (day ? day.region : row.work_regions) || "—")}
      </td>
      {/* 이름 (평소엔 글자, 누르면 입력칸) */}
      {person.offset > 0 ? (
        coveredCell
      ) : (
      <SheetCell
        className={mergeClass(person)}
        title={row.name || ""}
        style={textStyle("name", { textAlign: "left" })}
        editor={(editorProps) => (
          <input
            {...editorProps}
            title={row.name || ""}
            value={row.name ?? ""}
            onChange={(e) => updateRow(row._rid, "name", e.target.value)}
            style={{
              color: getTextColor(row, "name"),
              fontWeight: isCellChanged(row, "name") ? 600 : 400,
              textAlign: "left",
              backgroundColor: "transparent",
            }}
          />
        )}
      >
        {mergedContent(person, row.name ?? "")}
      </SheetCell>
      )}

      {/* 직책 (평소엔 글자, 누르면 드롭다운 목록) */}
      {person.offset > 0 ? (
        coveredCell
      ) : (
      <SheetCell
        className={mergeClass(person)}
        style={textStyle("position_type")}
        editor={(editorProps) => (
          <select
            {...editorProps}
            value={row.position_type ?? "4"}
            onChange={(e) => updateRow(row._rid, "position_type", e.target.value)}
            style={{
              color: getTextColor(row, "position_type"),
              fontWeight: isCellChanged(row, "position_type") ? 600 : 400,
              backgroundColor: "transparent",
            }}
          >
            {positionOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
      >
        {mergedContent(person, optionLabel(positionOptions, row.position_type ?? "4"))}
      </SheetCell>
      )}

      {/* 응급 인력 연락처 입력 칸 */}
      {person.offset > 0 ? (
        coveredCell
      ) : (
      <SheetCell
        className={mergeClass(person)}
        style={textStyle("phone")}
        editor={(editorProps) => (
          <input
            {...editorProps}
            value={formatPhone(row.phone)}
            onChange={(e) => updateRow(row._rid, "phone", e.target.value)}
            style={{
              color: getTextColor(row, "phone"),
              fontWeight: isCellChanged(row, "phone") ? 600 : 400,
              textAlign: "center",
              backgroundColor: "transparent",
            }}
            placeholder="000-0000-0000"
          />
        )}
      >
        {mergedContent(person, formatPhone(row.phone) || hintText("000-0000-0000"))}
      </SheetCell>
      )}

      {/* 그 날의 출퇴근 시간 (근무일 없는 인력은 최근 실제 근무 기록, 그것도 없으면 빈값 안내) */}
      <td>{showTime(day ? day.start_time : row.latest_start_time) || "—"}</td>
      <td>{showTime(day ? day.end_time : row.latest_end_time) || "—"}</td>
      {/* 급여 (평소엔 천 단위 쉼표 글자, 누르면 입력칸) */}
      {person.offset > 0 ? (
        coveredCell
      ) : (
      <SheetCell
        className={mergeClass(person)}
        style={textStyle("salary", { textAlign: "right" })}
        editor={(editorProps) => (
          <RightAlignedNumberInput
            autoFocus={editorProps.autoFocus}
            inputRef={editorProps.ref}
            value={formatNumber(row.salary)}
            onChange={(e) => updateRow(row._rid, "salary", e.target.value)}
            style={{
              color: getTextColor(row, "salary"),
              fontWeight: isCellChanged(row, "salary") ? 600 : 400,
              backgroundColor: "transparent",
            }}
            inputMode="numeric"
          />
        )}
      >
        {/* 인력관리 급여가 0·빈값이고 출근부 급여가 있으면 최근 출근부 급여를 회색으로 표시 */}
        {mergedContent(
          person,
          !Number(row.salary) && row.latest_salary ? (
            <span style={{ color: "#9aa3af" }} title="인력관리 급여 미입력 · 최근 출근부 급여">
              {formatNumber(row.latest_salary)}
            </span>
          ) : (
            formatNumber(row.salary)
          )
        )}
      </SheetCell>
      )}

      {/* 차량여부 (평소엔 글자, 누르면 드롭다운 목록) */}
      {person.offset > 0 ? (
        coveredCell
      ) : (
      <SheetCell
        className={mergeClass(person)}
        style={textStyle("car_yn")}
        editor={(editorProps) => (
          <select
            {...editorProps}
            value={row.car_yn ?? "N"}
            onChange={(e) => updateRow(row._rid, "car_yn", e.target.value)}
            style={{
              color: getTextColor(row, "car_yn"),
              fontWeight: isCellChanged(row, "car_yn") ? 600 : 400,
              backgroundColor: "transparent",
            }}
          >
            {carYnOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
      >
        {mergedContent(person, optionLabel(carYnOptions, row.car_yn ?? "N"))}
      </SheetCell>
      )}

      {/* 상태 (상태별 배경색 글자, 누르면 드롭다운 목록) */}
      <SheetCell
        editor={(editorProps) => (
          <select
            {...editorProps}
            value={row.status ?? "1"}
            onChange={(e) => updateRow(row._rid, "status", e.target.value)}
            style={statusStyle}
          >
            {statusOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
      >
        <div style={statusStyle}>{optionLabel(statusOptions, row.status ?? "1")}</div>
      </SheetCell>

      {/* 인력구분 (인력 단위 병합, 평소엔 글자, 누르면 드롭다운 목록) */}
      {person.offset > 0 ? (
        coveredCell
      ) : (
      <SheetCell
        className={mergeClass(person)}
        style={textStyle("manpower_type")}
        editor={(editorProps) => (
          <select
            {...editorProps}
            value={row.manpower_type ?? "1"}
            onChange={(e) => updateRow(row._rid, "manpower_type", e.target.value)}
            style={{
              color: getTextColor(row, "manpower_type"),
              fontWeight: isCellChanged(row, "manpower_type") ? 600 : 400,
              backgroundColor: "transparent",
            }}
          >
            {manpowerTypeOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        )}
      >
        {mergedContent(person, optionLabel(manpowerTypeOptions, row.manpower_type ?? "1"))}
      </SheetCell>
      )}

      {/* 출생연도 (평소엔 글자, 누르면 입력칸) */}
      {person.offset > 0 ? (
        coveredCell
      ) : (
      <SheetCell
        className={mergeClass(person)}
        style={{ color: getTextColor(row, "birth_year") }}
        editor={(editorProps) => (
          <input
            {...editorProps}
            aria-label={`${row.name || "신규 인력"} 출생연도`}
            value={row.birth_year || ""}
            onChange={(event) => updateRow(row._rid, "birth_year", event.target.value)}
            style={{ color: getTextColor(row, "birth_year") }}
          />
        )}
      >
        {mergedContent(person, row.birth_year || "")}
      </SheetCell>
      )}
      {/* 구인처·파출업체와 비고: 근무일 줄은 그달 파출등록의 파출업체·그날 출근부 비고 (조회 전용, 같은 값이 이어지면 병합) */}
      {/* 근무일 없는 인력은 인력관리 저장값을 칸에서 바로 수정 */}
      {day ? (
        <td className={mergeClass(dispatch)} title={day.dispatch_account || ""}>
          {mergedContent(dispatch, day.dispatch_account || "")}
        </td>
      ) : (
      <SheetCell
        style={{ color: getTextColor(row, "dispatch_account") }}
        editor={(editorProps) => (
          <input
            {...editorProps}
            aria-label={`${row.name || "신규 인력"} 구인처`}
            value={row.dispatch_account || ""}
            onChange={(event) => updateRow(row._rid, "dispatch_account", event.target.value)}
            style={{ color: getTextColor(row, "dispatch_account") }}
          />
        )}
      >
        {row.dispatch_account || ""}
      </SheetCell>
      )}

      {/* 비고 (줄바꿈은 한 칸 띄어 한 줄로 표시, 인력관리 비고는 평소엔 글자, 누르면 입력칸) */}
      {day ? (
        <td className={mergeClass(dayNote)} title={day.note || ""} style={{ textAlign: "left" }}>
          {mergedContent(dayNote, String(day.note ?? "").replace(/\s*\n\s*/g, " "))}
        </td>
      ) : (
      <SheetCell
        title={row.note || ""}
        style={textStyle("note", { textAlign: "left" })}
        editor={(editorProps) => (
          <input
            {...editorProps}
            aria-label={`${row.name || "신규 인력"} 비고`}
            value={noteLine}
            onChange={(event) => updateRow(row._rid, "note", event.target.value)}
            style={{
              color: getTextColor(row, "note"),
              fontWeight: isCellChanged(row, "note") ? 600 : 400,
              textAlign: "left",
            }}
          />
        )}
      >
        {noteLine}
      </SheetCell>
      )}
      {/* 파출이력 보기 (행마다 그리므로 MUI 버튼 대신 가벼운 기본 버튼, 모양은 history-button 스타일) */}
      <td>
        <button
          type="button"
          className="history-button"
          disabled={!row.member_id}
          onClick={() => openHistory(row)}
        >
          보기
        </button>
      </td>
    </tr>
  );
});

MemberSheetRow.propTypes = {
  row: PropTypes.shape({
    _rid: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    _isNew: PropTypes.bool,
    member_id: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    work_accounts: PropTypes.string,
    work_regions: PropTypes.string,
    name: PropTypes.string,
    position_type: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    phone: PropTypes.string,
    latest_start_time: PropTypes.string,
    latest_salary: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    latest_end_time: PropTypes.string,
    salary: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    car_yn: PropTypes.string,
    status: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    manpower_type: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    birth_year: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    dispatch_account: PropTypes.string,
    note: PropTypes.string,
  }).isRequired,
  rowNumber: PropTypes.number.isRequired,
  // 이 줄의 근무일 (근무일 없는 인력은 null)
  day: PropTypes.shape({
    record_year: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    record_month: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    record_date: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
    account_name: PropTypes.string,
    region: PropTypes.string,
    start_time: PropTypes.string,
    end_time: PropTypes.string,
    dispatch_account: PropTypes.string,
    note: PropTypes.string,
  }),
  // 인력·출근 업장·지역·구인처·그날 비고 묶음 안에서 이 줄의 위치와 묶음 줄 수
  person: runShape,
  account: runShape,
  region: runShape,
  dispatch: runShape,
  dayNote: runShape,
  rowContext: PropTypes.shape({
    updateRow: PropTypes.func,
    getTextColor: PropTypes.func,
    isCellChanged: PropTypes.func,
    getStatusBackgroundColor: PropTypes.func,
    positionOptions: PropTypes.arrayOf(
      PropTypes.shape({ value: PropTypes.string, label: PropTypes.string })
    ),
    carYnOptions: PropTypes.arrayOf(
      PropTypes.shape({ value: PropTypes.string, label: PropTypes.string })
    ),
    statusOptions: PropTypes.arrayOf(
      PropTypes.shape({ value: PropTypes.string, label: PropTypes.string })
    ),
    manpowerTypeOptions: PropTypes.arrayOf(
      PropTypes.shape({ value: PropTypes.string, label: PropTypes.string })
    ),
    openNoteEditor: PropTypes.func,
    openHistory: PropTypes.func,
    openRowMenu: PropTypes.func,
  }).isRequired,
};

MemberSheetRow.defaultProps = {
  day: null,
  person: SINGLE_RUN,
  account: SINGLE_RUN,
  region: SINGLE_RUN,
  dispatch: SINGLE_RUN,
  dayNote: SINGLE_RUN,
};

function AccountEmergencyMemberSheet() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  const {
    activeRows,
    setActiveRows,
    originalRows,
    setOriginalRows,
    workDays,
    loading,
    error,
    fetchAccountMembersAllList,
    saveData,
    deletePerson,
  } = useAccountEmergencyMemberSheetData();

  // 검색창에 입력 중인 글자와 검색 버튼·Enter로 목록에 적용한 검색어
  const [searchInput, setSearchInput] = useState("");
  const [searchName, setSearchName] = useState("");
  // 근무일 연도 필터 (기본 올해, 빈값이면 전체)
  const [workYear, setWorkYear] = useState(String(new Date().getFullYear()));
  const [saving, setSaving] = useState(false);
  const saveLock = useRef(false);
  // 파출이력 팝업 대상 인력 및 null 상태의 팝업 닫힘 구분
  const [historyPerson, setHistoryPerson] = useState(null);
  // 행 우클릭 메뉴 (마우스 위치·대상 행, null이면 닫힘)
  const [rowMenu, setRowMenu] = useState(null);
  const { historyRows, historyError, historyLoading } = useDispatchPersonHistory(historyPerson);
  // 열 머리글 필터 (필드별 표시할 값 Set, 필터 없는 열은 키 없음)
  const [columnFilters, setColumnFilters] = useState({});
  // 열 머리글 정렬 기준 (한 열만, null이면 조회 순서)
  const [columnSort, setColumnSort] = useState(null);
  // 열 필터 팝업 (열린 열·기준 위치·후보 값, null이면 닫힘)
  const [columnMenu, setColumnMenu] = useState(null);
  // 사용자가 지정한 열 너비(px, null이면 화면 너비에 맞춘 기본 배분)와 머리글 경계 끌기·더블클릭 처리
  const { columnWidths, startColumnResize, resetColumnWidths, customTableWidth } = useColumnWidths(
    "accountEmergencyMemberSheet.columnWidths",
    TABLE_COLUMNS.length
  );
  // 누른 칸의 행·열 강조
  const { activeCellHandlers, activeCellSx } = useActiveCell();
  // 펼쳐서 편집 중인 비고 칸 (행 고유값·기준 칸, null이면 닫힘)
  const [noteEditor, setNoteEditor] = useState(null);
  const noteEditorRow = noteEditor
    ? (activeRows || []).find((row) => row._rid === noteEditor.rid)
    : null;

  useEffect(() => {
    fetchAccountMembersAllList({ name: "" });
  }, [fetchAccountMembersAllList]);
  // 인력 목록·파출이력 조회 실패 안내창
  useEffect(() => {
    if (error) Swal.fire("실패", error, "error");
  }, [error]);
  useEffect(() => {
    if (historyError) Swal.fire("실패", historyError, "error");
  }, [historyError]);

  const positionOptions = useMemo(
    () => [
      { value: "4", label: "조리사" },
      { value: "5", label: "조리원" },
    ],
    []
  );

  const carYnOptions = useMemo(
    () => [
      { value: "N", label: "N" },
      { value: "Y", label: "Y" },
    ],
    []
  );

  const statusOptions = useMemo(
    () => [
      { value: "1", label: "가능" },
      { value: "2", label: "블랙리스트" },
    ],
    []
  );

  const manpowerTypeOptions = useMemo(
    () => [
      { value: "1", label: "내부대체" },
      { value: "2", label: "외부대체" },
      { value: "3", label: "퇴사자" },
      { value: "4", label: "파출" },
    ],
    []
  );

  // 연도 선택 목록 (근무일이 있는 연도 최신순, 올해는 항상 포함)
  const yearOptions = useMemo(() => {
    const years = new Set([String(new Date().getFullYear())]);
    workDays.forEach((days) => days.forEach((day) => years.add(String(day.record_year))));
    return [...years].sort((a, b) => Number(b) - Number(a));
  }, [workDays]);

  // 선택 연도의 인력번호별 근무일 (전체면 모든 근무일, 날짜 오름차순)
  const yearDays = useMemo(() => {
    if (!workYear) return workDays;
    const map = new Map();
    workDays.forEach((days, memberId) => {
      const inYear = days.filter((day) => String(day.record_year) === workYear);
      if (inYear.length) map.set(memberId, inYear);
    });
    return map;
  }, [workDays, workYear]);

  // 인력의 선택 연도 근무일 표시값 목록 (날짜 열 필터 후보·판정 기준, 근무일 없으면 빈 값 하나)
  const workDateLabels = useCallback(
    (row) => {
      const days = yearDays.get(String(row.member_id)) || [];
      return days.length ? days.map(formatWorkDate) : [""];
    },
    [yearDays]
  );

  // 필터·정렬에 쓰는 열 값 (선택 칸은 화면에 보이는 이름, 급여는 천 단위 표시값, 날짜는 첫 근무일)
  const getColumnValue = useCallback(
    (row, key) => {
      if (key === "work_date") return workDateLabels(row)[0];
      const optionsByKey = {
        position_type: positionOptions,
        status: statusOptions,
        manpower_type: manpowerTypeOptions,
      };
      const value = row?.[key];
      if (optionsByKey[key])
        return (
          optionsByKey[key].find((opt) => opt.value === String(value ?? ""))?.label ??
          String(value ?? "")
        );
      if (key === "salary") return formatNumber(value);
      return String(value ?? "").trim();
    },
    [positionOptions, statusOptions, manpowerTypeOptions, workDateLabels]
  );

  // 지정한 열을 뺀 나머지 열 필터를 모두 통과하는지 확인 (날짜는 고른 날짜에 근무한 날이 하나라도 있으면 통과)
  const matchesColumnFilters = useCallback(
    (row, filters) =>
      Object.entries(filters).every(([key, values]) =>
        key === "work_date"
          ? workDateLabels(row).some((label) => values.has(label))
          : values.has(getColumnValue(row, key))
      ),
    [getColumnValue, workDateLabels]
  );

  // 검색어·연도·열 필터·정렬을 적용한 화면 표시 인력 목록 (작성 중인 신규 행은 항상 맨 위에 표시)
  // 연도를 고르면 그해 근무한 인력만, 열 정렬이 없으면 첫 근무일이 빠른 인력부터 (근무일 없는 인력은 뒤)
  const visibleRows = useMemo(() => {
    const keyword = searchName.trim().toLowerCase();
    const matched = (activeRows || []).filter(
      (row) =>
        row._isNew ||
        ((!workYear || yearDays.has(String(row.member_id))) &&
          (!keyword ||
            `${row.name ?? ""} ${row.work_accounts ?? ""}`.toLowerCase().includes(keyword)) &&
          matchesColumnFilters(row, columnFilters))
    );
    if (!columnSort) {
      // 인력의 첫 근무일 (연월일 숫자, 근무일 없으면 맨 뒤)
      const firstDay = (row) => {
        const day = !row._isNew && yearDays.get(String(row.member_id))?.[0];
        if (!day) return Infinity;
        return (
          Number(day.record_year) * 10000 + Number(day.record_month) * 100 + Number(day.record_date)
        );
      };
      return matched
        .map((row, index) => ({ row, index, first: firstDay(row) }))
        .sort(
          (a, b) =>
            Number(b.row._isNew) - Number(a.row._isNew) ||
            (a.first === b.first ? 0 : a.first < b.first ? -1 : 1) ||
            a.index - b.index
        )
        .map(({ row }) => row);
    }
    const sign = columnSort.direction === "asc" ? 1 : -1;
    // 급여는 쉼표 표시값 대신 숫자 크기로 비교
    const compareRows =
      columnSort.key === "salary"
        ? (a, b) => Number(a.salary ?? 0) - Number(b.salary ?? 0)
        : (a, b) =>
            compareSortValue(getColumnValue(a, columnSort.key), getColumnValue(b, columnSort.key));
    return matched
      .map((row, index) => ({ row, index }))
      .sort(
        (a, b) =>
          Number(b.row._isNew) - Number(a.row._isNew) ||
          sign * compareRows(a.row, b.row) ||
          a.index - b.index
      )
      .map(({ row }) => row);
  }, [
    activeRows,
    searchName,
    workYear,
    yearDays,
    columnFilters,
    columnSort,
    matchesColumnFilters,
    getColumnValue,
  ]);

  // 화면에 그리는 줄 목록: 인력마다 근무일 수만큼 줄을 펼침 (근무일 없는 인력·신규 행은 한 줄)
  // 날짜 필터가 있으면 고른 날짜의 근무일 줄만 펼침
  // 순번은 인력 단위, person·account·region은 병합 묶음 안 줄 위치(offset)와 묶음 줄 수(size)
  // blockStart·blockEnd는 같은 인력 줄 범위
  const sheetRows = useMemo(() => {
    const list = [];
    const dateFilter = columnFilters.work_date;
    visibleRows.forEach((row, personIndex) => {
      const allDays = (!row._isNew && yearDays.get(String(row.member_id))) || [];
      const pickedDays = dateFilter
        ? allDays.filter((day) => dateFilter.has(formatWorkDate(day)))
        : allDays;
      const days = pickedDays.length ? pickedDays : [null];
      const blockStart = list.length;
      // 같은 인력 안에서 위아래로 같은 값이 이어지는 줄 묶음 (줄마다 묶음 안 위치와 묶음 줄 수)
      const runsOf = (field) => {
        const runs = [];
        days.forEach((day, index) => {
          const value = day?.[field] ?? "";
          const prev = runs[index - 1];
          if (prev && (days[index - 1]?.[field] ?? "") === value) {
            const run = { offset: prev.offset + 1, size: 0, head: prev.head };
            runs.push(run);
          } else {
            runs.push({ offset: 0, size: 0, head: index });
          }
          runs[runs[index].head].size += 1;
        });
        // 묶음 줄 수를 같은 묶음 모든 줄에 채움
        return runs.map((run) => ({ offset: run.offset, size: runs[run.head].size }));
      };
      const accountRuns = runsOf("account_name");
      const regionRuns = runsOf("region");
      const dispatchRuns = runsOf("dispatch_account");
      const noteRuns = runsOf("note");
      days.forEach((day, index) => {
        list.push({
          key: `${row._rid}-${index}`,
          row,
          number: personIndex + 1,
          day,
          person: { offset: index, size: days.length },
          account: accountRuns[index],
          region: regionRuns[index],
          dispatch: dispatchRuns[index],
          dayNote: noteRuns[index],
          blockStart,
          blockEnd: blockStart + days.length,
        });
      });
    });
    return list;
  }, [visibleRows, yearDays, columnFilters]);

  // 스크롤 위치에서 실제로 그릴 행 범위 (행 높이 24px 기준)
  const {
    ref: scrollRef,
    element: scrollElement,
    onScroll,
    start: windowStart,
    end: windowEnd,
  } = useRowWindow(sheetRows.length, ROW_HEIGHT);
  // 병합 상자를 띄우는 묶음 첫 줄이 빠지지 않도록 그릴 범위를 걸친 인력의 첫 줄~마지막 줄까지 넓힘
  const start = windowStart < sheetRows.length ? sheetRows[windowStart].blockStart : windowStart;
  const end = windowEnd > 0 ? sheetRows[windowEnd - 1].blockEnd : 0;
  const padTop = start * ROW_HEIGHT;
  const padBottom = (sheetRows.length - end) * ROW_HEIGHT;

  // 검색어·연도·필터·정렬이 바뀌면 목록 맨 위로 이동
  useEffect(() => {
    if (scrollElement) scrollElement.scrollTop = 0;
  }, [searchName, workYear, columnFilters, columnSort, scrollElement]);

  // 열 필터 후보 계산용 최신 인력 목록 (머리글을 셀 입력마다 다시 그리지 않도록 참조로 읽음)
  const activeRowsRef = useRef(activeRows);
  activeRowsRef.current = activeRows;
  // 열 머리글 버튼 클릭 시 다른 열 필터를 통과한 값만 후보로 모아 팝업 열기
  const openColumnMenu = useCallback(
    (anchor, key) => {
      const otherFilters = { ...columnFilters };
      delete otherFilters[key];
      const options = new Set();
      const allOptions = new Set();
      (activeRowsRef.current || []).forEach((row) => {
        if (row._isNew) return;
        // 날짜 열은 인력의 근무일마다 후보 값 하나씩
        const values = key === "work_date" ? workDateLabels(row) : [getColumnValue(row, key)];
        const passes = matchesColumnFilters(row, otherFilters);
        values.forEach((value) => {
          allOptions.add(value);
          if (passes) options.add(value);
        });
      });
      setColumnMenu({
        anchor,
        key,
        options: [...options].sort(compareSortValue),
        allOptions: [...allOptions],
      });
    },
    [columnFilters, getColumnValue, matchesColumnFilters, workDateLabels]
  );

  // 열린 열의 필터 지정(null이면 해제) 후 팝업 닫기
  const updateColumnFilter = (values) => {
    const { key } = columnMenu;
    setColumnFilters((prev) => {
      const next = { ...prev };
      if (values === null) delete next[key];
      else next[key] = values;
      return next;
    });
    setColumnMenu(null);
  };

  // 열린 열 기준 오름·내림차순 정렬 지정 또는 해제
  const changeColumnSort = (direction) => {
    setColumnSort(direction ? { key: columnMenu.key, direction } : null);
    setColumnMenu(null);
  };

  // 원본 행 비교를 위한 행 고유값 기준 맵
  const originalMap = useMemo(() => {
    const map = new Map();
    (originalRows || []).forEach((row) => {
      map.set(String(row._rid), row);
    });
    return map;
  }, [originalRows]);

  // 저장 대상 선별을 위한 행 단위 변경 여부
  const isRowChanged = useCallback(
    (row) => {
      if (!row) return false;
      if (row._isNew) return true;

      const original = originalMap.get(String(row._rid));
      if (!original) return true;

      return (
        String(row.name ?? "") !== String(original.name ?? "") ||
        String(row.position_type ?? "") !== String(original.position_type ?? "") ||
        String(row.phone ?? "") !== String(original.phone ?? "") ||
        Number(row.salary ?? 0) !== Number(original.salary ?? 0) ||
        String(row.car_yn ?? "") !== String(original.car_yn ?? "") ||
        String(row.note ?? "") !== String(original.note ?? "") ||
        String(row.status ?? "") !== String(original.status ?? "") ||
        String(row.manpower_type ?? "") !== String(original.manpower_type ?? "") ||
        String(row.birth_year ?? "") !== String(original.birth_year ?? "") ||
        String(row.dispatch_account ?? "") !== String(original.dispatch_account ?? "")
      );
    },
    [originalMap]
  );

  // 변경된 입력값 강조 표시를 위한 셀 단위 변경 여부
  const isCellChanged = useCallback(
    (row, key) => {
      if (!row) return false;
      if (row._isNew) return true;

      const original = originalMap.get(String(row._rid));
      if (!original) return true;

      if (key === "salary") {
        return Number(row[key] ?? 0) !== Number(original[key] ?? 0);
      }
      return String(row[key] ?? "") !== String(original[key] ?? "");
    },
    [originalMap]
  );

  // 테이블 입력값 변경 및 필드별 값 정규화 처리
  const updateRow = useCallback(
    (rid, key, value) => {
      setActiveRows((prev) =>
        (prev || []).map((row) => {
          if (String(row._rid) !== String(rid)) return row;

          if (key === "salary") {
            return { ...row, salary: parseNumber(value) };
          }

          if (key === "car_yn") {
            return { ...row, car_yn: String(value ?? "").toUpperCase() === "Y" ? "Y" : "N" };
          }

          // 연락처 형식 (최대 0000-0000-0000), 출생연도는 숫자 4자리
          if (key === "phone") return { ...row, phone: formatPhone(value) };
          if (key === "birth_year") return { ...row, birth_year: formatYear(value) };

          return { ...row, [key]: value };
        })
      );
    },
    [setActiveRows]
  );

  // 입력한 검색어를 인력 목록에 적용하는 함수 (검색 버튼·Enter)
  const handleSearch = useCallback(() => {
    setSearchName(searchInput);
  }, [searchInput]);

  // 신규 응급 인력 입력 행을 목록 상단에 추가하는 함수
  const handleAddRow = useCallback(() => {
    const newRow = {
      _rid: `NEW_${Date.now()}_${Math.random().toString(16).slice(2)}`,
      _isNew: true,
      idx: null,
      member_id: "",
      birth_year: "",
      dispatch_account: "",
      name: "",
      position_type: "4",
      phone: "",
      salary: 0,
      car_yn: "N",
      note: "",
      status: "1",
      manpower_type: "1",
    };

    setActiveRows((prev) => [newRow, ...(prev || [])]);
    // 맨 위에 추가한 신규 행이 보이도록 목록 맨 위로 이동
    if (scrollElement) scrollElement.scrollTop = 0;
  }, [setActiveRows, scrollElement]);

  // 변경된 응급 인력 행만 검증 후 저장하는 함수
  const handleSave = useCallback(async () => {
    if (saveLock.current) return;
    const changedRows = (activeRows || []).filter((row) => isRowChanged(row));

    if (changedRows.length === 0) {
      Swal.fire("안내", "저장할 변경사항이 없습니다.", "info");
      return;
    }

    const hasInvalidName = changedRows.some((row) => !String(row.name ?? "").trim());
    if (hasInvalidName) {
      Swal.fire("안내", "이름은 비워둘 수 없습니다.", "warning");
      return;
    }

    saveLock.current = true;
    setSaving(true);
    // 저장이 끝날 때까지 저장 중 안내창 표시 (결과 안내창이 뜨면 바뀜, 바깥 클릭·ESC로 닫히지 않음)
    Swal.fire({
      title: "저장 중...",
      text: "잠시만 기다려 주세요.",
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => Swal.showLoading(),
    });
    try {
      const res = await saveData(changedRows);
      const ok = Number(res?.data?.code) === 200;

      if (!ok) {
        Swal.fire("실패", res?.data?.message || "저장 실패", "error");
        return;
      }

      await Swal.fire("저장 완료", "변경된 행만 저장되었습니다.", "success");

      await fetchAccountMembersAllList({ name: "" });
    } catch (err) {
      Swal.fire("실패", err?.message || "저장 중 오류", "error");
    } finally {
      saveLock.current = false;
      setSaving(false);
    }
  }, [activeRows, fetchAccountMembersAllList, isRowChanged, saveData]);

  // 우클릭 메뉴의 행삭제 (저장 전 신규 행은 화면에서만 빼고, 저장된 인력은 확인 후 서버에 삭제 표시)
  // 다른 행에서 고치고 아직 저장하지 않은 값이 남도록 목록을 다시 조회하지 않고 해당 행만 제외
  const handleDeleteRow = useCallback(async () => {
    const target = rowMenu?.row;
    setRowMenu(null);
    if (!target) return;
    const removeRow = (rows) => (rows || []).filter((row) => row._rid !== target._rid);
    if (target._isNew) {
      setActiveRows(removeRow);
      return;
    }
    const { isConfirmed } = await Swal.fire({
      title: "행삭제",
      text: `${
        target.name || "이 인력"
      }을(를) 인력관리 목록에서 삭제할까요? 출근부 파출명부와 출근기록은 그대로 남습니다.`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "삭제",
      cancelButtonText: "취소",
    });
    if (!isConfirmed) return;
    try {
      await deletePerson(target.member_id);
      setActiveRows(removeRow);
      setOriginalRows(removeRow);
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: "삭제 완료",
        showConfirmButton: false,
        timer: 900,
      });
    } catch (err) {
      Swal.fire(
        "실패",
        err.response?.data?.message || err.message || "삭제하지 못했습니다.",
        "error"
      );
    }
  }, [rowMenu, setActiveRows, setOriginalRows, deletePerson]);

  // 변경된 셀을 빨간색으로 표시하기 위한 글자색 계산 함수
  const getTextColor = useCallback(
    (row, key) => {
      if (isCellChanged(row, key)) return "#d32f2f";
      return "#344767";
    },
    [isCellChanged]
  );

  // 응급 인력 상태값에 따른 배경색 계산 함수
  const getStatusBackgroundColor = useCallback((status) => {
    if (String(status ?? "") === "1") return "#AACDDC";
    if (String(status ?? "") === "2") return "#FFB2B2";
    return "transparent";
  }, []);

  // 검색 조건을 제외한 잔여 높이의 인력 입력 표 및 내부 스크롤
  // 시트처럼 1px 연한 격자선과 낮은 행 높이, 열 너비 합보다 좁은 화면의 가로 스크롤
  const tableSx = useMemo(
    () => ({
      ...tableContainerSx,

      "& table": {
        borderCollapse: "separate",
        width: customTableWidth ?? "100%",
        minWidth: customTableWidth ?? TABLE_MIN_WIDTH,
        borderSpacing: 0,
        tableLayout: "fixed",
      },

      // 머리글 오른쪽 경계의 열 너비 조절 손잡이
      "& th .column-resizer": columnResizerSx,

      // 행마다 있는 파출이력 '보기' 버튼 (글자만 있는 하늘색 굵은 버튼, 이력 없는 인력은 회색)
      "& .history-button": {
        border: "none",
        background: "none",
        padding: 0,
        fontSize: "inherit",
        fontWeight: 700,
        lineHeight: 1.4,
        color: "#77bef0", 
        cursor: "pointer",
        whiteSpace: "nowrap",
        "&:disabled": { color: "rgba(0, 0, 0, 0.26)", cursor: "default" },
      },

      // 클릭하면 펼쳐 편집하는 비고 칸의 한 줄 미리보기
      "& .note-cell": {
        overflow: "hidden",
        textOverflow: "ellipsis",
        whiteSpace: "nowrap", 
        textAlign: "left",
        cursor: "text",
        minHeight: 18,
        outline: "none",
        "&:focus-visible": { boxShadow: "inset 0 0 0 1px #1A73E8" },
      },

      // 셀마다 오른쪽·아래 선만 그려 이웃 셀과 선이 겹치지 않게 하는 격자
      "& th, & td": {
        borderRight: "1px solid #d0d5dd",
        borderBottom: "1px solid #d0d5dd",
        padding: "2px 4px",
        height: 24,
        fontSize: isMobile ? "11px" : "12px",
        verticalAlign: "middle",
        textAlign: "center",
        whiteSpace: "nowrap",
        overflow: "hidden",
        textOverflow: "ellipsis",
        backgroundColor: "#fff",
      },
      "& tr > :first-of-type": { borderLeft: "1px solid #d0d5dd" },
      "& tbody tr:hover td": { backgroundColor: "#f5f8ff" },

      // 병합 칸 모양 (파출업체 지역 병합과 같은 방식)
      // 묶음 안쪽 줄은 아래 선을 숨기고, 묶음 첫 줄 칸에 묶음 높이만큼 내려오는 상자를 띄움
      // 상자 배경은 투명해 아래 줄마다의 칸 색(마우스 오버·행열 강조)이 비치고, 글자는 위쪽에 붙어 스크롤 때 머리글 아래로 따라 내려옴
      // 테마의 transparent 색 이름과 겹치지 않게 투명색을 값으로 지정
      "& tbody td.merged-inner": { borderBottomColor: "rgba(0, 0, 0, 0)" },
      "& tbody td.merged-host": { position: "relative", overflow: "visible", padding: 0 },
      // 병합 칸을 눌러 나오는 입력칸: 칸 여백이 0이라 평소 글자와 같은 좌우 4px을 입력칸에 줌
      // (없으면 오른쪽 정렬 급여 숫자와 커서가 칸 경계에 붙어 넘어감)
      "& tbody td.merged-host > input, & tbody td.merged-host > select": {
        paddingInline: "4px",
      },
      "& .merged-block": {
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 1,
        padding: "2px 4px 0",
        boxSizing: "border-box",
        overflow: "clip",
        lineHeight: `${ROW_HEIGHT - 4}px`,
        // 테마의 transparent 색 이름과 겹치지 않게 투명색을 값으로 지정
        backgroundColor: "rgba(0, 0, 0, 0)",
      },
      "& .merged-sticky": {
        position: "sticky",
        top: ROW_HEIGHT + 4,
        overflow: "hidden",
        textOverflow: "ellipsis",
      },

      "& th": {
        position: "sticky",
        top: 0,
        zIndex: 2,
        backgroundColor: "#f0f2f5",
        fontWeight: 700,
        borderTop: "1px solid #b8bec8",
        borderBottom: "1px solid #b8bec8",
      },

      "& input, & select": {
        width: "100%",
        minWidth: 0,
        maxWidth: "100%",
        border: "none",
        outline: "none",
        boxSizing: "border-box",
        paddingInline: 0,
        fontSize: isMobile ? "11px" : "12px",
        textAlign: "center",
        // 테마의 transparent 색 이름과 겹치지 않게 투명색을 값으로 지정
        backgroundColor: "rgba(0, 0, 0, 0)",
      },
    }),
    [isMobile, customTableWidth]
  );

  // 파출이력 팝업 표 스타일 (팝업 너비에 맞춰 칸 너비를 내용 기준으로 자동 배분)
  const historyTableSx = {
    ...tableSx,
    maxHeight: "60vh",
    "& table": { ...tableSx["& table"], width: "100%", minWidth: 0, tableLayout: "auto" },
  };

  // 행 컴포넌트에 넘기는 값 변경·표시 함수와 선택 목록 (같은 객체를 유지해 바뀐 행만 다시 그림)
  const rowContext = useMemo(
    () => ({
      updateRow,
      getTextColor,
      isCellChanged,
      getStatusBackgroundColor,
      positionOptions,
      carYnOptions,
      statusOptions,
      manpowerTypeOptions,
      openNoteEditor: setNoteEditor,
      openHistory: setHistoryPerson,
      // 행 우클릭 시 브라우저 메뉴 대신 마우스 위치에 행삭제 메뉴 열기
      openRowMenu: (event, row) => {
        event.preventDefault();
        setRowMenu({ mouseX: event.clientX - 2, mouseY: event.clientY - 4, row });
      },
    }),
    [
      updateRow,
      getTextColor,
      isCellChanged,
      getStatusBackgroundColor,
      positionOptions,
      carYnOptions,
      statusOptions,
      manpowerTypeOptions,
    ]
  );

  // 열 머리글 (필터·정렬·열 너비가 바뀔 때만 다시 그림)
  // 열별 최소 너비(px) 기준 배분, 넓은 화면은 같은 비율로 늘어나고 좁은 화면은 가로 스크롤
  // 필터 기준 필드가 있는 열 머리글의 정렬·필터 팝업 버튼 (필터 적용 시 깔때기 아이콘)
  const headerView = useMemo(
    () => (
      <thead>
        <tr>
          {TABLE_COLUMNS.map(([label, width, key, title], columnIndex) => {
            const hasFilter = Boolean(key && columnFilters[key]);
            const sortDirection = key && columnSort?.key === key ? columnSort.direction : null;
            return (
              <th
                key={label}
                title={title || label}
                style={{ width: columnWidths?.[columnIndex] ?? width }}
                aria-sort={
                  sortDirection ? (sortDirection === "asc" ? "ascending" : "descending") : undefined
                }
              >
                {key ? (
                  <Box sx={{ display: "inline-flex", alignItems: "center", maxWidth: "100%" }}>
                    <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                      {label}
                    </Box>
                    <IconButton
                      size="small"
                      color={hasFilter || sortDirection ? "info" : "inherit"}
                      sx={{ p: 0, width: 14, height: 20, flexShrink: 0 }}
                      aria-label={`${label} 필터${hasFilter ? " 적용됨" : ""}`}
                      aria-haspopup="dialog"
                      onClick={(event) => openColumnMenu(event.currentTarget, key)}
                    >
                      {hasFilter ? (
                        <FilterAltIcon sx={{ fontSize: 13 }} />
                      ) : (
                        <ArrowDropDownIcon sx={{ fontSize: 17 }} />
                      )}
                    </IconButton>
                  </Box>
                ) : (
                  label
                )}
                <span
                  className="column-resizer"
                  title="끌어서 열 너비 조절 · 더블클릭하면 기본 너비"
                  onMouseDown={(event) => startColumnResize(event, columnIndex)}
                  onDoubleClick={resetColumnWidths}
                />
              </th>
            );
          })}
        </tr>
      </thead>
    ),
    [columnWidths, columnFilters, columnSort, openColumnMenu, startColumnResize, resetColumnWidths]
  );

  // 인력 표 (검색 글자 입력처럼 표와 무관한 상태 변경 때는 다시 그리지 않음)
  const tableView = useMemo(
    () => (
      // 응급 인력 기본 정보 입력 테이블 영역 (전체 목록을 스크롤로 보고 보이는 행만 그림)
      <MDBox
        ref={scrollRef}
        onScroll={onScroll}
        {...activeCellHandlers}
        data-management-table
        sx={{ ...tableSx, ...activeCellSx }}
      >
        <table>
          {headerView}

          {/* 응급 인력별 상세 입력 행 목록 (스크롤 위치 주변 행) */}
          <tbody>
            <SpacerRow height={padTop} colSpan={TABLE_COLUMNS.length} />
            {sheetRows.slice(start, end).map((line) => (
              <MemberSheetRow
                key={line.key}
                row={line.row}
                rowNumber={line.number}
                day={line.day}
                person={line.person}
                account={line.account}
                region={line.region}
                dispatch={line.dispatch}
                dayNote={line.dayNote}
                rowContext={rowContext}
              />
            ))}
            <SpacerRow height={padBottom} colSpan={TABLE_COLUMNS.length} />
            {!visibleRows.length && (
              <tr>
                <td colSpan={TABLE_COLUMNS.length}>조회된 인력이 없습니다.</td>
              </tr>
            )}
          </tbody>
        </table>
      </MDBox>
    ),
    [
      scrollRef,
      onScroll,
      tableSx,
      headerView,
      activeCellHandlers,
      activeCellSx,
      visibleRows,
      sheetRows,
      start,
      end,
      padTop,
      padBottom,
      rowContext,
    ]
  );

  if (loading) return <LoadingScreen />;

  return (
    // 검색·페이지 이동 영역의 높이 확보 및 인력 표 영역에 카드 잔여 높이 배분
    <MDBox sx={managementContentSx}>
      {/* 이름 검색 및 응급 인력 행 관리 버튼 영역 */}
      <MDBox
        pt={1}
        pb={1}
        sx={{
          display: "flex",
          justifyContent: isMobile ? "space-between" : "flex-end",
          alignItems: "center",
          gap: 1,
          flexWrap: isMobile ? "wrap" : "nowrap",
        }}
      >
        {/* 검색 결과 인원 수 */}
        <MDBox sx={{ fontSize: 12, color: "#6b7280", whiteSpace: "nowrap" }}>
          {visibleRows.length}명
        </MDBox>
        {/* 근무일 연도 필터 (그해 근무한 인력과 그해 날짜만 표시, 빈 값이면 전체) */}
        <TextField
          select
          size="small"
          label="근무 연도"
          value={workYear}
          onChange={(event) => {
            setWorkYear(event.target.value);
            // 연도를 바꾸면 다른 연도 날짜로 고른 날짜 필터 해제
            setColumnFilters((prev) => {
              const next = { ...prev };
              delete next.work_date;
              return next;
            });
          }}
          // 빈 값일 때도 "전체" 표시
          SelectProps={{ displayEmpty: true }}
          InputLabelProps={{ shrink: true }}
          sx={{
            minWidth: 110,
            "& .MuiInputBase-root": { height: FORM_CONTROL_HEIGHT },
          }}
        >
          <MenuItem value="">전체</MenuItem>
          {yearOptions.map((item) => (
            <MenuItem key={item} value={item}>
              {item}년
            </MenuItem>
          ))}
        </TextField>
        <TextField
          size="small"
          label="이름/출근 업장 검색"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleSearch();
          }}
          sx={{
            minWidth: isMobile ? 160 : 220,
          }}
        />

        <MDButton variant="gradient" color="info" onClick={handleSearch} disabled={saving}>
          검색
        </MDButton>

        <MDButton variant="gradient" color="success" onClick={handleAddRow} disabled={saving}>
          행추가
        </MDButton>

        <MDButton variant="gradient" color="info" onClick={handleSave} disabled={saving}>
          {saving ? "저장 중…" : "저장"}
        </MDButton>
      </MDBox>

      {tableView}
      {/* 열 머리글 정렬·값 필터 팝업 (값 검색, 전체 선택, 적용 시 반영) */}
      {columnMenu && (
        <ColumnFilterPopover
          menu={columnMenu}
          previous={columnFilters[columnMenu.key]}
          sortDirection={columnSort?.key === columnMenu.key ? columnSort.direction : null}
          onSort={changeColumnSort}
          onApply={updateColumnFilter}
          onClose={() => setColumnMenu(null)}
        />
      )}
      {/* 비고 칸 위에 겹쳐 여는 여러 줄 편집창 (바깥 클릭·Esc로 닫기, 저장은 저장 버튼) */}
      {noteEditor && noteEditorRow && (
        <Popover
          open
          anchorEl={noteEditor.anchor}
          onClose={() => setNoteEditor(null)}
          anchorOrigin={{ vertical: "top", horizontal: "left" }}
          transformOrigin={{ vertical: "top", horizontal: "left" }}
          PaperProps={{
            sx: { width: Math.max(noteEditor.anchor.offsetWidth, 320), maxWidth: "90vw", p: 1 },
          }}
        >
          <TextField
            multiline
            minRows={4}
            maxRows={12}
            fullWidth
            autoFocus
            size="small"
            label={`${noteEditorRow.name || "신규 인력"} 비고`}
            value={noteEditorRow.note ?? ""}
            onChange={(event) => updateRow(noteEditorRow._rid, "note", event.target.value)}
            onFocus={(event) =>
              event.target.setSelectionRange(event.target.value.length, event.target.value.length)
            }
            InputProps={{ sx: { fontSize: 13, color: getTextColor(noteEditorRow, "note") } }}
          />
        </Popover>
      )}
      {/* 인력 행 우클릭 메뉴 (행삭제) */}
      <Menu
        open={Boolean(rowMenu)}
        onClose={() => setRowMenu(null)}
        anchorReference="anchorPosition"
        anchorPosition={rowMenu ? { top: rowMenu.mouseY, left: rowMenu.mouseX } : undefined}
      >
        <MenuItem onClick={handleDeleteRow} sx={{ fontSize: 13 }}>
          🗑️ 행 삭제
        </MenuItem>
      </Menu>
      <Dialog
        open={Boolean(historyPerson)}
        // 어두운 바깥을 눌러도 닫히지 않음 (닫기 버튼·ESC로 닫음)
        onClose={(event, reason) => reason !== "backdropClick" && setHistoryPerson(null)}
        fullWidth
        maxWidth="lg"
      >
        <DialogTitle>{historyPerson?.name} 파출이력</DialogTitle>
        <DialogContent dividers>
          <MDBox mt={2} sx={historyTableSx}>
            <table>
              <thead>
                <tr>
                  {[
                    "업장",
                    "등록 연월",
                    "근무일",
                    "출근",
                    "퇴근",
                    "금액",
                    "지급",
                    "파출업체",
                    "비고",
                    "명부 상태",
                  ].map((label) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {historyRows.map((row, index) => (
                  <tr
                    key={`${row.account_id}-${row.member_id}-${row.record_year}-${row.record_month}-${row.record_date}-${index}`}
                  >
                    <td>{row.account_name || row.account_id}</td>
                    <td>
                      {row.record_year}-{String(row.record_month).padStart(2, "0")}
                    </td>
                    <td>{row.record_date ? `${row.record_date}일` : "명부 등록"}</td>
                    <td>{row.start_time || "—"}</td>
                    <td>{row.end_time || "—"}</td>
                    <td>{row.salary == null ? "—" : formatNumber(row.salary)}</td>
                    <td>{row.pay_yn === "Y" ? "지급" : row.record_date ? "미지급" : "—"}</td>
                    <td>{row.dispatch_account || "—"}</td>
                    <td style={{ whiteSpace: "pre-wrap" }}>{row.note || "—"}</td>
                    <td>{row.del_yn === "Y" ? "삭제" : "유지"}</td>
                  </tr>
                ))}
                {/* 불러오는 중·이력 없음 안내 줄 */}
                {!historyError && !historyRows.length && (
                  <tr>
                    <td colSpan={10}>
                      {historyLoading
                        ? "파출이력을 불러오는 중입니다."
                        : "등록된 파출이력이 없습니다."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </MDBox>
        </DialogContent>
        <DialogActions>
          <MDButton variant="gradient" color="secondary" onClick={() => setHistoryPerson(null)}>
            닫기
          </MDButton>
        </DialogActions>
      </Dialog>
    </MDBox>
  );
}

export default AccountEmergencyMemberSheet;
