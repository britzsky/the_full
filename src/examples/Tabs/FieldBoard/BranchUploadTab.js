// 지점업로드 탭: 거래처별 주차(월~일)마다 주간 식단표 1장과 요일별 식판 사진을 올리고 내려받는 화면 (목록 보기 / 달력 보기)
// 조회·업로드·저장 API와 주차·자료 판별 헬퍼는 branchUploadData.js에서 처리
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import dayjs from "dayjs";
import JSZip from "jszip";
import {
  Autocomplete,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  IconButton,
  Menu,
  MenuItem,
  TextField,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import DownloadIcon from "@mui/icons-material/Download";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import PictureAsPdfOutlinedIcon from "@mui/icons-material/PictureAsPdfOutlined";
import GridOnOutlinedIcon from "@mui/icons-material/GridOnOutlined";
import AddPhotoAlternateOutlinedIcon from "@mui/icons-material/AddPhotoAlternateOutlined";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import RestaurantOutlinedIcon from "@mui/icons-material/RestaurantOutlined";
import ViewListOutlinedIcon from "@mui/icons-material/ViewListOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import MDBox from "components/MDBox";
import MDButton from "components/MDButton";
import { API_BASE_URL } from "config";
import { PhotoThumb, useFillViewportHeight } from "utils/HygieneCardBoard";
import accountLabelSx from "utils/accountLabelSx";
import PreviewOverlay from "utils/PreviewOverlay";
import { LockedSwal, showSwalLoading as showBaseSwalLoading, updateSwalLoading } from "utils/swalLoading";
import useBranchUploadData, {
  WEEK_DAY_LABELS,
  FILE_KINDS,
  COMMENT_TYPES,
  ALL_ACCOUNTS,
  DOWNLOAD_OPTIONS,
  mondayOf,
  monthWeeks,
  fileOf,
  previewKindOf,
  groupWeekRows,
  weekRowsOf,
  buildFileName,
  fetchBranchDownloadFile,
  matchesAccept,
  safeAccountName,
} from "./branchUploadData";
import { KoreanDateField } from "components/KoreanDateInput";
// 등록 카드 자료 종류별 아이콘
const KIND_ICON = { menu: ArticleOutlinedIcon, plate: RestaurantOutlinedIcon };

// 이 화면 Swal 창: 뜰 때 html·body 높이를 auto로 바꾸지 않음 (heightAuto 기본값이 뒤쪽 화면을 들썩이게 함)
const Swal = LockedSwal.mixin({ heightAuto: false });
const showSwalLoading = (title, text) => showBaseSwalLoading(title, text, { heightAuto: false });

// 위생점검 화면과 같은 색 구성 (강조: ERP info 파랑)
const ACCENT = "#1A73E8";
const TONE = {
  done: { bg: "#eaf7ef", fg: "#2a7a49" },
  missing: { bg: "#fff3e6", fg: "#a55d1d" },
};
const TEXT = "#344767";
// 현장 화면의 식판 사진 구분 선택지 (일반: 평소 식단, 기본 선택이며 코멘트 없이 사진만 저장)
const COMMENT_CHOICES = [{ value: "", label: "일반", color: ACCENT }, ...COMMENT_TYPES.map((t) => ({ ...t, label: t.value }))];
const SUB = "#7b809a";
const BORDER = "#dde5eb";
const cardStyle = { border: `1px solid ${BORDER}`, borderRadius: 8, backgroundColor: "#ffffff" };
// 달력 막대의 자료 종류별 색 (미등록은 회색)
const KIND_COLOR = { menu: ACCENT, plate: "#2a9d6a" };
const EMPTY_BAR = "#e3e8ed";

// 입력칸 공통 스타일 (높이 40px 고정, 글자 크기·세로 가운데는 테마가 맞춤)
const inputBoxSx = {
  "& .MuiInputBase-root": { height: 40 },
};

// 다운로드 기간 날짜 칸 스타일 (숨겨진 브라우저 기본 날짜 글자가 칸 밖으로 나가 가로 스크롤을 만들지 않게 칸 안에 가둠)
const dateFieldSx = { flex: 1, minWidth: 0, ...inputBoxSx, ...accountLabelSx, "& input": { position: "relative" } };

// URL을 지정한 파일명으로 내려받는 함수
const triggerDownload = (url, fileName) => {
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
};


// 둥근 상태 배지
function Badge({ label, bg, fg }) {
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 4,
        height: 22,
        boxSizing: "border-box",
        borderRadius: 999,
        padding: "0 9px",
        fontSize: 12,
        fontWeight: 600,
        lineHeight: 1,
        whiteSpace: "nowrap",
        backgroundColor: bg,
        color: fg,
      }}
    >
      {label}
    </span>
  );
}

// 필터 칩 버튼 스타일 (선택 시 강조 색 채움, color: 선택 색)
const chipStyle = (active, color = ACCENT) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  height: 32,
  boxSizing: "border-box",
  padding: "0 14px",
  borderRadius: 999,
  border: `1px solid ${active ? color : "#dce4ea"}`,
  backgroundColor: active ? color : "#f7f9fa",
  color: active ? "#ffffff" : "#5b6a79",
  fontSize: 13,
  fontWeight: active ? 700 : 500,
  lineHeight: 1,
  cursor: "pointer",
  whiteSpace: "nowrap",
});

// 목록/달력 보기 전환 버튼 스타일 (선택된 쪽은 흰 바탕으로 띄움)
const viewButtonStyle = (active) => ({
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  height: 30,
  padding: "0 12px",
  border: "none",
  borderRadius: 8,
  backgroundColor: active ? "#ffffff" : "transparent",
  boxShadow: active ? "0 1px 3px rgba(0,0,0,0.12)" : "none",
  color: active ? TEXT : SUB,
  fontSize: 13,
  fontWeight: active ? 700 : 500,
  lineHeight: 1,
  cursor: "pointer",
  whiteSpace: "nowrap",
});

// 문서 썸네일 아이콘·색 (PDF: 빨강, 엑셀: 초록)
const DOC_THUMB = {
  pdf: { Icon: PictureAsPdfOutlinedIcon, bg: "#fdecea", fg: "#c62828" },
  excel: { Icon: GridOnOutlinedIcon, bg: "#e8f5e9", fg: "#1e7b45" },
};

// 자료 썸네일 (사진은 축소 미리보기, PDF·엑셀은 문서 아이콘 / value: 서버 경로 또는 새로 고른 File)
function FileThumb({ value, width, height, onView }) {
  const doc = DOC_THUMB[previewKindOf(value)];
  return (
    <div style={{ width, flexShrink: 0 }}>
      {doc ? (
        <div
          onClick={onView}
          style={{
            height,
            borderRadius: 8,
            backgroundColor: doc.bg,
            color: doc.fg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: onView ? "zoom-in" : "default",
          }}
        >
          <doc.Icon sx={{ fontSize: Math.round(height * 0.5) }} />
        </div>
      ) : (
        <PhotoThumb value={value} height={height} loadingText="···" onView={() => onView && onView()} />
      )}
    </div>
  );
}

// 식판 썸네일 오른쪽 위 코멘트 구분 배지 (테마특식·메뉴개발·기타, 시트와 등록·수정 모달 공통)
// info: COMMENT_TYPES 항목 (없으면 표시 안 함), 감싸는 요소는 position: relative
function CommentBadge({ info }) {
  if (!info) return null;
  return (
    <span
      title={`${info.value} 코멘트 있음`}
      style={{
        position: "absolute",
        top: -6,
        right: -8,
        height: 16,
        padding: "0 5px",
        display: "inline-flex",
        alignItems: "center",
        borderRadius: 999,
        backgroundColor: info.color,
        color: "#ffffff",
        fontSize: 10,
        fontWeight: 700,
        lineHeight: 1,
        whiteSpace: "nowrap",
        boxShadow: "0 0 0 2px #ffffff",
        pointerEvents: "none",
      }}
    >
      {info.value}
    </span>
  );
}

// 목록 표의 식단표/식판 사진 칸 (등록됨: 썸네일·등록 시각, 미등록: 점선 추가 버튼)
// compact: 요일별 식판 사진 칸 (썸네일·작은 + 버튼만 표시)
// commentType: 식판 코멘트 구분 값 (있으면 썸네일 오른쪽 위에 구분 배지 표시)
function FileCell({ file, onView, onAdd, compact, commentType }) {
  if (compact) {
    const comment = commentType ? COMMENT_TYPES.find((t) => t.value === commentType) || COMMENT_TYPES[2] : null;
    return file ? (
      <div style={{ position: "relative" }}>
        <FileThumb value={file.path} width={56} height={42} onView={onView} />
        <CommentBadge info={comment} />
      </div>
    ) : (
      <button
        type="button"
        onClick={onAdd}
        title="식판 사진 추가"
        style={{
          width: 56,
          height: 42,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          border: "1px dashed #c9d5df",
          borderRadius: 8,
          backgroundColor: "#f8fafb",
          color: "#9aa6b1",
          cursor: onAdd ? "pointer" : "default",
        }}
      >
        <AddIcon sx={{ fontSize: 18, display: "block" }} />
      </button>
    );
  }
  if (!file) {
    return (
      <button
        type="button"
        onClick={onAdd}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 4,
          height: 52,
          padding: "0 14px",
          border: "1px dashed #c9d5df",
          borderRadius: 8,
          backgroundColor: "#f8fafb",
          color: "#9aa6b1",
          fontSize: 12,
          lineHeight: 1,
          cursor: "pointer",
        }}
      >
        <AddPhotoAlternateOutlinedIcon sx={{ fontSize: 18, display: "block" }} />
        미등록 · 추가
      </button>
    );
  }
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <FileThumb value={file.path} width={72} height={52} onView={onView} />
      <div>
        <Badge label="등록됨" {...TONE.done} />
        <div style={{ fontSize: 11, color: SUB, marginTop: 4 }}>{file.regDt.slice(5)}</div>
      </div>
    </div>
  );
}

// 등록·수정 모달의 첨부자료 카드 (클릭 또는 파일 드래그로 선택, 기존 파일이 있으면 미리보기 후 교체)
// compact: 요일별 식판 사진 카드 (작은 크기, 안내 문구 생략)
// deleted: 기존 파일 삭제 예정 여부, onDelete(true|false): 기존 파일 삭제 표시·되돌리기 (수정 모달)
// onClear: 새로 고른 파일 선택 취소
// commentType: 식판 코멘트 구분 값 (있으면 사진 오른쪽 위 배지), children: 카드 아래쪽 코멘트 입력 영역
function FileDropCard({
  index,
  kind,
  file,
  existing,
  onSelect,
  onView,
  onDownload,
  onDelete,
  deleted,
  compact,
  commentType,
  onClear,
  children,
}) {
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);
  const { label, hint, accept } = kind;
  const Icon = KIND_ICON[kind.key];
  // 화면에 보여줄 파일 (새로 고른 파일 → 삭제 예정이 아닌 기존 파일)
  const current = file || (!deleted && existing?.path);
  // 카드 안 작은 버튼 스타일 (다운로드·삭제·되돌리기·선택 취소)
  const miniButton = { ...chipStyle(false), height: 24, padding: "0 8px", fontSize: 11 };
  // 식판 코멘트 구분 정보 (배지 글자·색)
  const commentInfo = commentType ? COMMENT_TYPES.find((t) => t.value === commentType) || COMMENT_TYPES[2] : null;
  // 고르거나 끌어다 놓은 파일이 이 칸의 허용 형식이면 선택, 아니면 안내
  const pick = (picked) => {
    if (matchesAccept(picked, accept)) onSelect(picked);
    else Swal.fire("올릴 수 없는 파일입니다.", `${label}에는 ${hint.replace(/^.*?· /, "")}만 올릴 수 있습니다.`, "warning");
  };

  return (
    <div
      onClick={() => inputRef.current.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const dropped = e.dataTransfer.files?.[0];
        if (dropped) pick(dropped);
      }}
      style={{
        minHeight: compact ? 118 : 168,
        padding: compact ? 10 : 14,
        boxSizing: "border-box",
        border: `1px dashed ${dragOver || file ? ACCENT : "#c9d5df"}`,
        borderRadius: 10,
        backgroundColor: dragOver ? "#eef5ff" : file ? "#f6faff" : "#fbfcfd",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        // 사진이 있는 요일 카드는 위쪽 정렬 (옆 카드에서 코멘트를 펼쳐 줄이 길어져도 사진 위치가 나란히 유지됨)
        justifyContent: compact && current ? "flex-start" : "center",
        gap: 6,
        textAlign: "center",
        cursor: "pointer",
        transition: "background-color 0.15s, border-color 0.15s",
      }}
    >
      {current ? (
        // 선택했거나 기존에 등록된 파일 미리보기
        <>
          {/* 기존 파일 썸네일은 누르면 크게 보기 (카드의 파일 선택 동작은 막음) */}
          <div
            onClick={(e) => {
              if (file || !onView) return;
              e.stopPropagation();
              onView();
            }}
            style={{ position: "relative" }}
          >
            <FileThumb value={current} width={compact ? 96 : 120} height={compact ? 60 : 78} />
            {/* 식판 코멘트 구분 배지 (시트 썸네일과 같은 모양) */}
            <CommentBadge info={commentInfo} />
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: TEXT }}>
            {index} {label}
          </div>
          {/* 파일명 (길면 말줄임, 마우스를 올리면 전체 이름 표시) */}
          <div
            title={file ? file.name : existing.name || existing.path.split("/").pop()}
            style={{ fontSize: 11, color: SUB, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
          >
            {file ? file.name : existing.name || existing.path.split("/").pop()}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Badge label={file ? "새 파일 선택됨" : "등록됨"} {...(file ? { bg: "#eef4fc", fg: ACCENT } : TONE.done)} />
            {!file && onDownload && (
              <button
                type="button"
                title="다운로드"
                onClick={(e) => {
                  e.stopPropagation();
                  onDownload();
                }}
                style={miniButton}
              >
                <DownloadIcon sx={{ fontSize: 14, display: "block" }} />
                {!compact && "다운로드"}
              </button>
            )}
            {/* 새로 고른 파일 선택 취소 */}
            {file && onClear && (
              <button
                type="button"
                title="선택 취소"
                aria-label={`${index || ""} ${label} 선택 취소`.trim()}
                onClick={(e) => {
                  e.stopPropagation();
                  onClear();
                }}
                style={miniButton}
              >
                <CloseIcon sx={{ fontSize: 14, display: "block" }} />
                {!compact && "선택 취소"}
              </button>
            )}
            {/* 기존 파일 삭제 표시 (저장할 때 삭제) */}
            {!file && onDelete && (
              <button
                type="button"
                title="삭제"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(true);
                }}
                style={{ ...miniButton, color: "#c62828", borderColor: "#f3c4c4", backgroundColor: "#fff5f5" }}
              >
                <DeleteOutlineIcon sx={{ fontSize: 14, display: "block" }} />
                {!compact && "삭제"}
              </button>
            )}
          </div>
          {!compact && <div style={{ fontSize: 11, color: "#9aa6b1" }}>클릭 또는 파일 드래그로 교체</div>}
        </>
      ) : (
        // 파일 선택 전 안내 (기존 파일을 삭제 표시했으면 삭제 예정 배지와 되돌리기 버튼)
        <>
          <Icon sx={{ fontSize: compact ? 22 : 30, color: "#8aa0b4" }} />
          <div style={{ fontSize: compact ? 13 : 14, fontWeight: 700, color: TEXT }}>
            {index} {label}
          </div>
          {deleted && (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <Badge label="삭제 예정" bg="#fdecea" fg="#c62828" />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onDelete(false);
                }}
                style={miniButton}
              >
                되돌리기
              </button>
            </div>
          )}
          <div style={{ fontSize: compact ? 11 : 12, color: "#9aa6b1", lineHeight: 1.6 }}>
            {compact ? "클릭 · 드래그" : hint}
            {!compact && (
              <>
                <br />
                클릭 또는 파일 드래그
              </>
            )}
          </div>
        </>
      )}
      <input
        ref={inputRef}
        hidden
        type="file"
        accept={accept}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const picked = e.target.files?.[0];
          e.target.value = "";
          if (picked) pick(picked);
        }}
      />
      {/* 코멘트 입력 영역 (누르거나 입력해도 파일 선택창이 열리지 않게 막음) */}
      {children && (
        <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", cursor: "default" }}>
          {children}
        </div>
      )}
    </div>
  );
}

// 등록·수정 모달의 식판 사진 카드 아래 코멘트 입력칸 (기본은 일반, 다른 구분을 고르면 내용 입력칸이 펼쳐짐)
// value: 입력 중인 코멘트 { type, text }, hasSaved: 서버에 저장된 코멘트가 있는지 여부, label: 날짜 (입력칸 이름)
// onChange가 없으면 본사 화면으로 보고 코멘트 내용만 표시
function PlateCommentFields({ value, hasSaved, label, onChange }) {
  if (!onChange) {
    return value.text ? (
      <div
        style={{
          marginTop: 4,
          padding: "8px 10px",
          maxHeight: 120,
          overflowY: "auto",
          borderRadius: 8,
          border: `1px solid ${BORDER}`,
          backgroundColor: "#ffffff",
          fontSize: 12,
          lineHeight: 1.6,
          color: TEXT,
          textAlign: "left",
          whiteSpace: "pre-wrap",
          wordBreak: "break-all",
        }}
      >
        {value.text}
      </div>
    ) : null;
  }
  return (
    <>
      {/* 구분 선택 버튼 (두 개씩 두 줄, 하나는 항상 선택된 상태) */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 4 }}>
        {COMMENT_CHOICES.map((t) => (
          <button
            key={t.label}
            type="button"
            aria-pressed={value.type === t.value}
            onClick={() => onChange({ ...value, type: t.value })}
            style={{ ...chipStyle(value.type === t.value, t.color), justifyContent: "center", padding: "0 6px" }}
          >
            {t.label}
          </button>
        ))}
      </div>
      {/* 코멘트 내용 입력칸 (최대 1000자) */}
      {value.type && (
        <TextField
          multiline
          fullWidth
          minRows={3}
          maxRows={8}
          value={value.text}
          onChange={(e) => onChange({ ...value, text: e.target.value })}
          placeholder={`${value.type} 내용을 입력해 주세요.`}
          inputProps={{ maxLength: 1000, "aria-label": `${label} 코멘트` }}
          sx={{ mt: 1, "& .MuiInputBase-root": { fontSize: 13, lineHeight: 1.6, alignItems: "flex-start", backgroundColor: "#ffffff" } }}
        />
      )}
      {!value.type && hasSaved && (
        <div style={{ marginTop: 6, fontSize: 11, color: "#c62828" }}>저장하면 기존 코멘트가 삭제됩니다.</div>
      )}
    </>
  );
}

// 달력 보기 (월~일 주차 단위, 월 경계 주의 다른 달 날짜는 흐리게 표시, 날짜 클릭 시 해당 주차 목록으로 이동)
// 각 날짜: 식판 사진 등록 여부, 월요일 칸: 주간 식단표 등록 여부도 함께 표시
// summaryMode: 전체 거래처 조회 여부 (등록 여부 대신 등록한 거래처 수 표시)
// typeFilter: 식판 사진 구분 필터 (있으면 그 구분 사진이 있는 날짜에만 구분 이름 표시)
function UploadCalendar({ year, month, weeks, rows, isMobile, summaryMode, typeFilter, onSelectWeek }) {
  const todayStr = dayjs().format("YYYY-MM-DD");
  const monthKey = `${year}-${String(month).padStart(2, "0")}`;
  // 날짜별 행 묶음
  const rowsByDate = rows.reduce((acc, row) => {
    (acc[row.meal_date] = acc[row.meal_date] || []).push(row);
    return acc;
  }, {});

  // 구분 필터가 있을 때 그 구분 사진이 있는 날짜에 표시하는 한 줄
  const typeInfo = COMMENT_CHOICES.find((t) => t.label === typeFilter);
  const typeLine = (dayRows) => {
    const count = dayRows.filter((row) => plateTypeOf(row) === typeFilter).length;
    if (count === 0) return null;
    return (
      <div style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 5, fontSize: 11, lineHeight: 1, whiteSpace: "nowrap" }}>
        <span style={{ width: 8, height: 8, borderRadius: 2, flexShrink: 0, backgroundColor: typeInfo.color }} />
        <span style={{ color: TEXT, fontWeight: 700 }}>
          {typeFilter}
          {summaryMode && ` ${count}곳`}
        </span>
      </div>
    );
  };

  // 칸 안의 자료 상태 한 줄 (등록: 자료 색, 미등록: 회색 / 전체 거래처: 등록 거래처 수)
  const statusLine = (kindKey, label, dayRows) => {
    const count = dayRows.filter((row) => fileOf(row, kindKey)).length;
    const on = count > 0;
    return (
      <div
        key={kindKey}
        style={{ display: "flex", alignItems: "center", gap: 4, marginTop: 5, fontSize: 11, lineHeight: 1, whiteSpace: "nowrap" }}
      >
        <span style={{ width: 8, height: 8, borderRadius: 2, flexShrink: 0, backgroundColor: on ? KIND_COLOR[kindKey] : EMPTY_BAR }} />
        <span style={{ color: on ? TEXT : "#9aa6b1", fontWeight: on ? 700 : 500 }}>
          {label}
          {summaryMode ? ` ${count}곳` : on ? "" : " 미등록"}
        </span>
      </div>
    );
  };

  return (
    // 달력 카드 (영역 높이를 꽉 채우고, 주차 줄은 주 수에 맞춰 남은 높이를 나눠 가짐)
    <div
      style={{
        ...cardStyle,
        padding: isMobile ? 10 : 16,
        height: "100%",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* 달력 제목과 자료 색 범례 */}
      <div style={{ display: "flex", alignItems: "center", marginBottom: 12 }}>
        <span style={{ fontSize: 17, fontWeight: 800, color: TEXT }}>
          {year}년 {month}월
        </span>
        <span style={{ marginLeft: "auto", display: "flex", gap: 12, fontSize: 12, color: SUB }}>
          {typeInfo ? (
            <span>
              <span style={{ color: typeInfo.color }}>●</span> {typeFilter}
            </span>
          ) : (
            <>
              {FILE_KINDS.map(({ key, label }) => (
                <span key={key}>
                  <span style={{ color: KIND_COLOR[key] }}>●</span> {label}
                </span>
              ))}
              <span>
                <span style={{ color: EMPTY_BAR }}>●</span> 미등록
              </span>
            </>
          )}
        </span>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "grid",
          gridTemplateColumns: `${isMobile ? 36 : 64}px repeat(7, minmax(0, 1fr))`,
          gridTemplateRows: `auto repeat(${weeks.length}, minmax(${isMobile ? 64 : 80}px, 1fr))`,
          border: `1px solid ${BORDER}`,
          borderRadius: 8,
          overflow: "hidden",
        }}
      >
        {/* 요일 머리 줄 (맨 앞은 주차 칸) */}
        {["주차", ...WEEK_DAY_LABELS].map((w, i) => (
          <div
            key={w}
            style={{
              padding: "9px 0",
              textAlign: "center",
              fontSize: 12,
              fontWeight: 700,
              backgroundColor: "#f5f8fa",
              color: i === 7 ? "#d32f2f" : i === 6 ? ACCENT : "#5b6b7c",
              borderBottom: `1px solid ${BORDER}`,
              borderRight: i < 7 ? `1px solid ${BORDER}` : "none",
            }}
          >
            {w}
          </div>
        ))}

        {/* 주차 줄 (주차 칸 + 월~일 날짜 칸, 누르면 그 주차 목록으로 이동) */}
        {weeks.map((week, wi) => {
          const lastRow = wi === weeks.length - 1;
          const cellBorder = (ci) => ({
            borderRight: ci < 7 ? `1px solid ${BORDER}` : "none",
            borderBottom: lastRow ? "none" : `1px solid ${BORDER}`,
          });
          return (
            <React.Fragment key={week.start}>
              <div
                onClick={() => onSelectWeek(week.start)}
                style={{
                  ...cellBorder(0),
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 12,
                  fontWeight: 700,
                  color: SUB,
                  backgroundColor: "#fafbfc",
                  cursor: "pointer",
                }}
              >
                {week.no}주
              </div>
              {week.dates.map((date, di) => {
                const d = dayjs(date);
                const inMonth = date.startsWith(monthKey);
                const dayRows = rowsByDate[date] || [];
                const isToday = date === todayStr;
                return (
                  <div
                    key={date}
                    onClick={() => onSelectWeek(week.start)}
                    style={{
                      ...cellBorder(di + 1),
                      padding: isMobile ? 6 : 10,
                      boxSizing: "border-box",
                      backgroundColor: inMonth ? "#ffffff" : "#fafbfc",
                      opacity: inMonth ? 1 : 0.6,
                      cursor: "pointer",
                      minWidth: 0,
                      overflow: "hidden",
                    }}
                  >
                    <span
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        minWidth: 24,
                        height: 24,
                        padding: "0 4px",
                        boxSizing: "border-box",
                        borderRadius: 12,
                        fontSize: 12,
                        fontWeight: 700,
                        lineHeight: 1,
                        backgroundColor: isToday ? ACCENT : "transparent",
                        color: isToday ? "#ffffff" : di === 6 ? "#d32f2f" : di === 5 ? ACCENT : "#5b6b7c",
                      }}
                    >
                      {inMonth ? d.date() : d.format("M/D")}
                    </span>
                    {/* 월요일 칸: 주간 식단표 상태 */}
                    {!typeFilter && di === 0 && statusLine("menu", isMobile ? "식단" : "식단표", dayRows)}
                    {/* 날짜별 식판 사진 상태 (구분 필터가 있으면 해당 구분만) */}
                    {typeFilter ? typeLine(dayRows) : statusLine("plate", isMobile ? "식판" : "식판 사진", dayRows)}
                  </div>
                );
              })}
            </React.Fragment>
          );
        })}
      </div>
      <div style={{ fontSize: 12, color: SUB, marginTop: 10 }}>
        날짜나 주차를 선택하면 해당 주차의 거래처별 상세 목록을 확인할 수 있습니다.
      </div>
    </div>
  );
}

const fileShape = PropTypes.shape({ path: PropTypes.string, name: PropTypes.string, regDt: PropTypes.string });
Badge.propTypes = { label: PropTypes.node, bg: PropTypes.string, fg: PropTypes.string };
FileThumb.propTypes = {
  value: PropTypes.oneOfType([PropTypes.string, PropTypes.object]).isRequired,
  width: PropTypes.number,
  height: PropTypes.number,
  onView: PropTypes.func,
};
FileCell.propTypes = {
  file: fileShape,
  onView: PropTypes.func,
  onAdd: PropTypes.func,
  compact: PropTypes.bool,
  commentType: PropTypes.string,
};
FileDropCard.propTypes = {
  index: PropTypes.string,
  kind: PropTypes.object.isRequired,
  file: PropTypes.object,
  existing: fileShape,
  onSelect: PropTypes.func.isRequired,
  onView: PropTypes.func,
  onDownload: PropTypes.func,
  onDelete: PropTypes.func,
  deleted: PropTypes.bool,
  compact: PropTypes.bool,
  commentType: PropTypes.string,
  onClear: PropTypes.func,
  children: PropTypes.node,
};
PlateCommentFields.propTypes = {
  value: PropTypes.shape({ type: PropTypes.string, text: PropTypes.string }).isRequired,
  hasSaved: PropTypes.bool,
  label: PropTypes.string,
  onChange: PropTypes.func,
};
CommentBadge.propTypes = { info: PropTypes.shape({ value: PropTypes.string, color: PropTypes.string }) };
UploadCalendar.propTypes = {
  typeFilter: PropTypes.string,
  summaryMode: PropTypes.bool,
  year: PropTypes.number.isRequired,
  month: PropTypes.number.isRequired,
  weeks: PropTypes.arrayOf(PropTypes.object).isRequired,
  rows: PropTypes.arrayOf(PropTypes.object).isRequired,
  isMobile: PropTypes.bool,
  onSelectWeek: PropTypes.func.isRequired,
};

// 식판 사진 + 코멘트 창 (왼쪽: 사진 크게, 오른쪽: 영양사가 남긴 테마 특식·메뉴 개발 코멘트)
// 목록 표에서 등록된 사진을 누르거나, 빈 칸 +로 새 사진을 골랐을 때 사용 (새 사진은 [저장]으로 사진과 코멘트를 함께 저장)
// date: 보고 있는 날짜(YYYY-MM-DD, 비어 있으면 닫힘), photo: { value: 서버 경로 또는 새로 고른 File, name, regDt }
// comment: 저장된 코멘트 { type, text, author, dt }, readOnly: 본사 화면(코멘트 읽기만)
// onMove(-1|1): 같은 거래처의 이전·다음 식판 사진 날짜로 이동 (없으면 이동 버튼 숨김)
// onSave({ type, text }): 코멘트 저장·적용, onZoom(url, name): 사진 확대 보기
function PlateCommentDialog({
  date,
  accountName,
  photo,
  comment,
  readOnly,
  isMobile,
  canPrev,
  canNext,
  onMove,
  onClose,
  onSave,
  onZoom,
}) {
  // 입력 중인 구분·코멘트 (날짜를 옮기거나 저장 후 다시 조회되면 그 날짜의 저장값으로 다시 채움)
  const [draft, setDraft] = useState({ type: "", text: "" });
  const [saving, setSaving] = useState(false);
  const savedType = comment?.type || "";
  const savedText = comment?.text || "";
  useEffect(() => {
    setDraft({ type: savedType, text: savedText });
  }, [date, savedType, savedText]);

  // 크게 보여줄 사진 주소 (새로 고른 File은 임시 주소를 만들고, 사진이 바뀌거나 창이 닫히면 해제)
  const photoValue = photo?.value;
  const [photoSrc, setPhotoSrc] = useState("");
  useEffect(() => {
    if (!photoValue) {
      setPhotoSrc("");
      return undefined;
    }
    if (typeof photoValue === "object") {
      const url = URL.createObjectURL(photoValue);
      setPhotoSrc(url);
      return () => URL.revokeObjectURL(url);
    }
    setPhotoSrc(encodeURI(`${API_BASE_URL}${photoValue}`));
    return undefined;
  }, [photoValue]);

  // 아직 서버에 올리지 않은 새 사진인지 여부
  const isNewPhoto = !!photoValue && typeof photoValue === "object";
  // 저장하지 않은 사진·입력이 있는지 여부
  const dirty = !readOnly && (isNewPhoto || draft.type !== savedType || (!!draft.type && draft.text !== savedText));

  // 저장하지 않은 입력이 있으면 확인을 받은 뒤 이동·닫기를 실행하는 함수
  const confirmLeave = async (action) => {
    if (dirty) {
      const res = await Swal.fire({
        title: isNewPhoto ? "사진이 아직 저장되지 않았습니다." : "저장하지 않은 코멘트가 있습니다.",
        text: isNewPhoto ? "저장하지 않고 닫으면 고른 사진과 입력한 내용이 사라집니다." : "저장하지 않고 넘어가면 입력한 내용이 사라집니다.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "저장 안 함",
        cancelButtonText: "계속 작성",
      });
      if (!res.isConfirmed) return;
    }
    action();
  };

  // 구분·코멘트를 확인한 뒤 저장하는 함수 (일반이면 코멘트 없이 저장, 기존 코멘트는 삭제)
  const handleSave = async () => {
    const text = draft.type ? draft.text.trim() : "";
    if (!text && draft.type) {
      Swal.fire("코멘트를 입력해 주세요.", "", "warning");
      return;
    }
    setSaving(true);
    try {
      await onSave({ type: draft.type, text });
    } finally {
      setSaving(false);
    }
  };

  if (!date) return null;
  const day = dayjs(date);
  const dayLabel = WEEK_DAY_LABELS[(day.day() + 6) % 7];
  const typeInfo = COMMENT_TYPES.find((t) => t.value === savedType);
  const photoName = photo?.name || (typeof photoValue === "string" ? photoValue.split("/").pop() : "");

  return (
    <Dialog
      open
      onClose={() => confirmLeave(onClose)}
      disableEnforceFocus
      disableRestoreFocus
      PaperProps={{ sx: { width: "100%", maxWidth: 1000, m: 2, borderRadius: "16px" } }}
    >
      {/* 창 상단: 날짜·거래처 제목, 이전·다음 날짜 이동, 닫기 */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "18px 20px 14px", borderBottom: "1px solid #eef2f5" }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 19, fontWeight: 800, color: TEXT }}>
            {day.format("YYYY.MM.DD")} ({dayLabel}) 식판 사진
          </div>
          <div style={{ fontSize: 13, color: SUB, marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {accountName}
          </div>
        </div>
        {/* 이전·다음 식판 사진 날짜 이동 (목록에서 연 경우만) */}
        {onMove && (
          <>
            <IconButton disabled={!canPrev} onClick={() => confirmLeave(() => onMove(-1))} sx={{ backgroundColor: "#f3f5f8" }} aria-label="이전 날짜" title="이전 날짜">
              <ChevronLeftIcon fontSize="small" />
            </IconButton>
            <IconButton disabled={!canNext} onClick={() => confirmLeave(() => onMove(1))} sx={{ backgroundColor: "#f3f5f8" }} aria-label="다음 날짜" title="다음 날짜">
              <ChevronRightIcon fontSize="small" />
            </IconButton>
          </>
        )}
        <IconButton onClick={() => confirmLeave(onClose)} sx={{ backgroundColor: "#f3f5f8", ml: 1 }} aria-label="닫기">
          <CloseIcon fontSize="small" />
        </IconButton>
      </div>

      <DialogContent sx={{ p: 2.5 }}>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "minmax(0, 1fr) 320px", gap: 20 }}>
          {/* 왼쪽: 식판 사진 (누르면 확대 보기) */}
          <div style={{ minWidth: 0 }}>
            <div
              onClick={() => photoSrc && onZoom(photoSrc, photoName)}
              title="크게 보기"
              style={{
                height: isMobile ? 280 : 480,
                borderRadius: 12,
                backgroundColor: "#f3f5f8",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                overflow: "hidden",
                cursor: "zoom-in",
              }}
            >
              {photoSrc && (
                <img
                  src={photoSrc}
                  alt={`${date} 식판 사진`}
                  style={{ maxWidth: "100%", maxHeight: "100%", objectFit: "contain", display: "block" }}
                />
              )}
            </div>
            {/* 사진 파일명·등록 시각 (파일명이 길면 말줄임, 마우스를 올리면 전체 이름 표시, 새로 고른 사진은 저장 전 표시) */}
            <div style={{ display: "flex", gap: 8, marginTop: 8, fontSize: 12, color: SUB }}>
              <span title={photoName} style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {photoName}
              </span>
              <span style={{ flexShrink: 0 }}>{photo?.regDt ? `등록 ${photo.regDt}` : "저장 전"}</span>
            </div>
          </div>

          {/* 오른쪽: 코멘트 영역 (현장: 구분 선택·입력·저장, 본사: 읽기 전용) */}
          <div style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: TEXT, marginBottom: 8 }}>구분</div>
            {readOnly ? (
              <div>{typeInfo ? <Badge label={typeInfo.value} bg={typeInfo.color} fg="#ffffff" /> : <span style={{ fontSize: 13, color: "#9aa6b1" }}>-</span>}</div>
            ) : (
              // 구분 선택 칩 (일반·테마특식·메뉴개발·기타, 하나는 항상 선택된 상태)
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {COMMENT_CHOICES.map((t) => (
                  <button
                    key={t.label}
                    type="button"
                    aria-pressed={draft.type === t.value}
                    onClick={() => setDraft((d) => ({ ...d, type: t.value }))}
                    style={chipStyle(draft.type === t.value, t.color)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            {/* 일반을 고른 현장 화면은 코멘트 제목·입력칸을 숨기고 안내만 표시 */}
            {(readOnly || draft.type) && (
              <div style={{ fontSize: 13, fontWeight: 700, color: TEXT, margin: "18px 0 8px" }}>코멘트</div>
            )}
            {readOnly ? (
              // 본사 화면: 영양사가 남긴 코멘트 본문
              <div
                style={{
                  flex: 1,
                  minHeight: 160,
                  padding: "12px 14px",
                  borderRadius: 8,
                  backgroundColor: "#f8fafb",
                  border: `1px solid ${BORDER}`,
                  fontSize: 13,
                  lineHeight: 1.7,
                  color: savedText ? TEXT : "#9aa6b1",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-all",
                  overflowY: "auto",
                }}
              >
                {savedText || "작성된 코멘트가 없습니다."}
              </div>
            ) : !draft.type ? (
              <div style={{ marginTop: 14, fontSize: 13, lineHeight: 1.6, color: savedText ? "#c62828" : SUB }}>
                {savedText ? "저장하면 기존 코멘트가 삭제됩니다." : "평소 식단은 사진만 저장하면 됩니다."}
              </div>
            ) : (
              // 현장 화면: 코멘트 입력칸 (최대 1000자)
              <>
                <TextField
                  multiline
                  minRows={isMobile ? 5 : 11}
                  maxRows={16}
                  value={draft.text}
                  onChange={(e) => setDraft((d) => ({ ...d, text: e.target.value }))}
                  placeholder={"테마 특식이나 메뉴 개발 내용을 남겨 주세요.\n예) 메뉴 구성, 기획 의도, 어르신 반응, 잔반량 등"}
                  inputProps={{ maxLength: 1000 }}
                  sx={{ "& .MuiInputBase-root": { fontSize: 13, lineHeight: 1.7, alignItems: "flex-start" } }}
                />
                <div style={{ fontSize: 11, color: "#9aa6b1", textAlign: "right", marginTop: 4 }}>{draft.text.length} / 1000</div>
              </>
            )}

            {/* 작성자·작성 시각 */}
            {/* 작성자·등록일시 (고친 적이 있으면 수정일시도 표시) */}
            {comment?.dt && (
              <div style={{ fontSize: 12, color: SUB, marginTop: 10 }}>
                작성 {comment.author} · 등록 {comment.dt}
                {comment.updateDt && comment.updateDt !== comment.dt && ` (수정 ${comment.updateDt})`}
              </div>
            )}

            {/* 코멘트 저장 버튼 (현장 화면만) */}
            {!readOnly && (
              <MDButton
                variant="gradient"
                color="info"
                disabled={saving || !dirty}
                onClick={handleSave}
                sx={{ mt: 2, height: 40 }}
              >
                {saving ? "저장 중..." : isNewPhoto ? "저장" : "코멘트 저장"}
              </MDButton>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

PlateCommentDialog.propTypes = {
  date: PropTypes.string,
  accountName: PropTypes.string,
  photo: PropTypes.shape({
    value: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
    name: PropTypes.string,
    regDt: PropTypes.string,
  }),
  comment: PropTypes.shape({
    type: PropTypes.string,
    text: PropTypes.string,
    author: PropTypes.string,
    dt: PropTypes.string,
    updateDt: PropTypes.string,
  }),
  readOnly: PropTypes.bool,
  isMobile: PropTypes.bool,
  canPrev: PropTypes.bool,
  canNext: PropTypes.bool,
  onMove: PropTypes.func,
  onClose: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onZoom: PropTypes.func.isRequired,
};

// 서버 행에 저장된 식판 코멘트 (없으면 null)
const savedCommentOf = (row) =>
  row?.plate_comment
    ? {
        type: row.plate_comment_type || "기타",
        text: row.plate_comment,
        author: row.comment_user_name || row.comment_user_id || "",
        dt: row.comment_reg_dt || "",
        updateDt: row.comment_update_dt || "",
      }
    : null;

// 식판 사진이 있는 행의 구분 이름 (코멘트가 없으면 일반, 사진이 없으면 빈 값)
const plateTypeOf = (row) => (fileOf(row, "plate") ? savedCommentOf(row)?.type || "일반" : "");

// isHeadOffice: 본사 메뉴 화면 여부 (전체 거래처 조회, 거래처 고정 없음, 다운로드 시 거래처 범위 선택)
function BranchUploadTab({ isHeadOffice }) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const today = dayjs();

  // 현장 화면에서 localStorage account_id가 있으면 해당 거래처로 고정
  const localAccountId = useMemo(
    () => (isHeadOffice ? "" : localStorage.getItem("account_id") || ""),
    [isHeadOffice]
  );
  const isAccountLocked = !!localAccountId;

  // 거래처 목록·조회 자료·조회 중 여부와 조회/저장 API (branchUploadData.js)
  const {
    accountList,
    rows,
    loading: listLoading,
    fetchBranchUploadList,
    fetchBranchUploadRows,
    findWeekRows,
    saveBranchUpload,
    saveWeekUpload,
    saveBranchComment,
  } = useBranchUploadData(isHeadOffice);

  // 조회 조건: 거래처(전체/단일), 연도, 월
  const [selectedAccountId, setSelectedAccountId] = useState(() => localAccountId || ALL_ACCOUNTS);
  const [accountInput, setAccountInput] = useState("");
  const [year, setYear] = useState(today.year());
  const [month, setMonth] = useState(today.month() + 1);
  // 목록 필터: 고른 주차의 월요일 날짜 ("": 전체 주차)
  const [selectedWeek, setSelectedWeek] = useState("");
  // 목록·달력 필터: 식판 사진 구분 이름 ("": 전체 구분)
  const [typeFilter, setTypeFilter] = useState("");
  // 화면 보기 방식 (list: 목록, calendar: 달력)
  const [viewMode, setViewMode] = useState("list");

  // 다운로드용으로 체크한 거래처·주차 줄 key 목록
  const [checkedKeys, setCheckedKeys] = useState([]);
  // 다운로드 메뉴 기준 버튼
  const [downloadAnchor, setDownloadAnchor] = useState(null);
  // 다운로드 범위 선택 팝업 (label: 다운로드 종류, accountId: 고른 거래처)과 선택 결과 전달 함수
  // startDate·endDate: 다운로드 기간 (YYYY-MM-DD, 달과 상관없이 자유롭게 선택)
  const [scopeDialog, setScopeDialog] = useState({
    open: false,
    label: "",
    accountId: ALL_ACCOUNTS,
    startDate: "",
    endDate: "",
  });
  const scopeResolveRef = useRef(null);
  // 사진 확대 미리보기 대상
  const [previewFiles, setPreviewFiles] = useState(null);
  // 식판 사진 + 코멘트 창에서 보고 있는 거래처·날짜 (null: 닫힘)
  const [commentKey, setCommentKey] = useState(null);
  // 목록의 빈 칸 +로 고른 새 식판 사진과 대상 { account_id, account_name, meal_date, file } (null: 닫힘)
  const [newPlate, setNewPlate] = useState(null);

  // 등록·수정 모달 (mode: register | edit, item: 기존 자료가 있는 거래처·주차 묶음, 등록 모드에서 처음 올리는 주차면 null)
  // form: 거래처, 주 시작 월요일, 새로 고른 식단표 파일, 날짜별 새로 고른 식판 사진 { 날짜: File }
  const [modal, setModal] = useState({ open: false, mode: "register", item: null, form: { plates: {} } });
  // 등록 모달에서 고른 거래처·주차의 기존 자료를 확인하는 중인지 여부
  const [weekChecking, setWeekChecking] = useState(false);

  // 목록·달력 영역 ref와 화면 맨 아래까지 채우는 높이
  // (아래 여백: 현장 탭 안쪽 패딩 기준 32px, 본사 화면은 카드·페이지 패딩까지 56px)
  const [contentAreaRef, contentAreaHeight] = useFillViewportHeight(isHeadOffice ? 56 : 32);

  // 표의 미등록 칸 추가 버튼이 쓰는 숨김 파일 입력과 대상 (행, 자료 종류)
  const fileInputRef = useRef(null);
  const pickTargetRef = useRef(null);

  // 선택 연월의 주차 목록과 조회 기간 (그 달 첫 월요일 ~ 마지막 주 일요일, 다음 달 날짜 포함 가능)
  const weeks = useMemo(() => monthWeeks(year, month), [year, month]);
  const rangeStart = weeks[0].start;
  const rangeEnd = weeks[weeks.length - 1].end;

  // 선택 연월(주차 포함 기간)·거래처의 자료 목록 조회 (options.silent: 저장 후 표를 유지한 채 다시 조회)
  const fetchList = useCallback(
    (options) =>
      fetchBranchUploadList(
        {
          start_date: rangeStart,
          end_date: rangeEnd,
          account_id: selectedAccountId === ALL_ACCOUNTS ? "" : selectedAccountId,
        },
        options
      ),
    [rangeStart, rangeEnd, selectedAccountId, fetchBranchUploadList]
  );

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  // 조회 조건이 바뀌면 체크·선택 주차 해제
  useEffect(() => {
    setCheckedKeys([]);
    setSelectedWeek("");
  }, [year, month, selectedAccountId]);

  // 거래처 검색 선택 옵션 (고정 사용자가 아니면 맨 앞에 전체 거래처)
  const accountOptions = useMemo(() => {
    const list = accountList.map((acc) => ({ value: String(acc.account_id), label: acc.account_name }));
    return isAccountLocked ? list : [{ value: ALL_ACCOUNTS, label: "전체 거래처" }, ...list];
  }, [accountList, isAccountLocked]);

  // 거래처·주차 단위 목록 (단일 거래처는 자료가 없는 주차도 줄을 만들어 바로 올릴 수 있게 표시)
  const weekItems = useMemo(() => {
    const names = Object.fromEntries(accountList.map((acc) => [String(acc.account_id), acc.account_name]));
    const ids = selectedAccountId === ALL_ACCOUNTS ? [] : [String(selectedAccountId)];
    return groupWeekRows(rows, weeks, ids, names);
  }, [rows, weeks, accountList, selectedAccountId]);
  // 목록 표시 줄 (주차 필터가 있으면 그 주차만, 구분 필터가 있으면 그 구분 사진이 하루라도 있는 주차만)
  const visibleItems = useMemo(
    () =>
      weekItems.filter(
        (item) =>
          (!selectedWeek || item.week.start === selectedWeek) &&
          (!typeFilter || Object.values(item.dayRows).some((row) => plateTypeOf(row) === typeFilter))
      ),
    [weekItems, selectedWeek, typeFilter]
  );

  const allChecked = visibleItems.length > 0 && visibleItems.every((item) => checkedKeys.includes(item.key));

  // 거래처·일자 1건의 자료를 올리고 저장한 뒤 목록 다시 조회
  // files: { menu?: File, plate?: File }, comment: 식판 사진과 함께 저장할 코멘트 { type, text }
  const saveUpload = async (target, files, comment) => {
    showSwalLoading("업로드 중...");
    try {
      await saveBranchUpload(target, files);
      if (comment?.text) {
        await saveBranchComment({
          account_id: target.account_id,
          meal_date: target.meal_date,
          plate_comment_type: comment.type,
          plate_comment: comment.text,
        });
      }
      await fetchList({ silent: true });
      Swal.fire({ title: "저장 완료", icon: "success", timer: 900, showConfirmButton: false });
      return true;
    } catch (err) {
      console.error("지점업로드 저장 실패:", err);
      Swal.fire("업로드 실패", err?.message || "잠시 후 다시 시도해 주세요.", "error");
      return false;
    }
  };

  // 표의 미등록 칸 추가 버튼: 파일 선택창 열기 (target: { account_id, meal_date }, kind: menu | plate)
  const pickFile = (target, kind) => {
    pickTargetRef.current = { target, kind };
    fileInputRef.current.value = "";
    fileInputRef.current.accept = FILE_KINDS.find((k) => k.key === kind).accept;
    fileInputRef.current.click();
  };

  // 숨김 파일 입력에서 파일을 고른 뒤 대상 일자의 해당 자료만 저장
  const handlePickedFile = (e) => {
    const file = e.target.files?.[0];
    const picked = pickTargetRef.current;
    if (!file || !picked) return;
    const kind = FILE_KINDS.find((k) => k.key === picked.kind);
    if (!matchesAccept(file, kind.accept)) {
      Swal.fire("올릴 수 없는 파일입니다.", `${kind.label}에는 ${kind.hint.replace(/^.*?· /, "")}만 올릴 수 있습니다.`, "warning");
      return;
    }
    // 현장 식판 사진은 사진 확인과 코멘트 입력을 한 창에서 마친 뒤 저장 (본사는 코멘트를 쓰지 않으므로 바로 저장)
    if (picked.kind === "plate" && !isHeadOffice) setNewPlate({ ...picked.target, file });
    else saveUpload(picked.target, { [picked.kind]: file });
  };

  // 등록된 파일 1개를 화면 규칙 파일명(거래처_일자_자료명)으로 내려받는 함수
  // 서버 주소로 바로 받으면 서버가 정한 저장 파일명(UUID_원본명)이 우선 적용되므로 Blob으로 받아 이름을 붙임
  const downloadOne = async (row, kind) => {
    try {
      const file = await fetchBranchDownloadFile(fileOf(row, kind).path);
      const url = URL.createObjectURL(file.blob);
      triggerDownload(url, buildFileName(row, kind, file));
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      Swal.fire("다운로드 실패", "파일을 받지 못했습니다. 잠시 후 다시 시도해 주세요.", "error");
    }
  };

  // 등록 모달 열기 (연월은 화면 조회 연월, 주차는 선택 주차 → 오늘이 속한 주차 → 첫 주차 순, 거래처는 현재 선택 거래처)
  const openRegister = () => {
    const todayWeek = weeks.find((w) => w.start === mondayOf(today));
    setModal({
      open: true,
      mode: "register",
      item: null,
      form: {
        account_id: selectedAccountId === ALL_ACCOUNTS ? "" : selectedAccountId,
        year,
        month,
        week_start: selectedWeek || todayWeek?.start || weeks[0].start,
        menu: null,
        plates: {},
        comments: {},
      },
    });
  };

  // 수정 모달 열기 (거래처·주차는 고정, 파일만 교체·추가)
  const openEdit = (item) =>
    setModal({
      open: true,
      mode: "edit",
      item,
      form: { account_id: String(item.account_id), year, month, week_start: item.week.start, menu: null, plates: {}, comments: {} },
    });

  // 등록 모달 연·월 변경 (주차는 바뀐 달의 첫 주차로, 고른 식판 사진은 날짜가 달라지므로 비움)
  const setFormYearMonth = (key, value) =>
    setModal((m) => {
      const next = { ...m.form, [key]: value };
      return {
        ...m,
        item: null,
        form: { ...next, week_start: monthWeeks(next.year, next.month)[0].start, plates: {}, comments: {}, deletePlates: {}, deleteMenu: false },
      };
    });

  // 등록 모달 주차 변경 (고른 식판 사진·코멘트·삭제 표시는 날짜가 달라지므로 비움)
  const setFormWeek = (weekStart) =>
    setModal((m) => ({
      ...m,
      item: null,
      form: { ...m.form, week_start: weekStart, plates: {}, comments: {}, deletePlates: {}, deleteMenu: false },
    }));

  // 등록 모달 거래처 변경 (고른 파일은 유지, 이전 거래처의 기존 자료에 한 삭제 표시와 코멘트는 비움)
  const setFormAccount = (accountId) =>
    setModal((m) => ({
      ...m,
      item: null,
      form: { ...m.form, account_id: accountId, comments: m.item ? {} : m.form.comments, deletePlates: {}, deleteMenu: false },
    }));

  // 등록 모달에서 거래처·주차를 고르면 그 주차의 기존 자료를 불러와 수정 화면처럼 표시
  // (확인하는 사이 거래처·주차를 바꾸거나 모달을 닫으면 늦게 온 응답은 버림, 확인에 실패하면 저장할 때 다시 확인)
  const { open: modalOpen, mode: modalMode } = modal;
  const { account_id: formAccountId, week_start: formWeekStart, year: formYear, month: formMonth } = modal.form;
  useEffect(() => {
    if (!modalOpen || modalMode !== "register" || !formAccountId || !formWeekStart) {
      setWeekChecking(false);
      return undefined;
    }
    let cancelled = false;
    setWeekChecking(true);
    findWeekRows({ account_id: formAccountId, week_start: formWeekStart })
      .then((existingRows) => {
        if (cancelled || !existingRows.some((row) => fileOf(row, "menu") || fileOf(row, "plate"))) return;
        const week = monthWeeks(formYear, formMonth).find((w) => w.start === formWeekStart);
        setModal((m) => ({ ...m, item: groupWeekRows(existingRows, [week])[0] }));
      })
      .catch((err) => console.error("기존 등록 자료 확인 실패:", err))
      .finally(() => {
        if (!cancelled) setWeekChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [modalOpen, modalMode, formAccountId, formWeekStart, formYear, formMonth]);

  const closeModal = () => setModal((m) => ({ ...m, open: false }));
  const setFormValue = (key, value) => setModal((m) => ({ ...m, form: { ...m.form, [key]: value } }));
  // 요일 식판 사진 선택 (새 파일을 고르면 그 날짜 삭제 표시는 해제)
  const setPlateFile = (date, file) =>
    setModal((m) => ({
      ...m,
      form: {
        ...m.form,
        plates: { ...m.form.plates, [date]: file },
        deletePlates: { ...m.form.deletePlates, [date]: false },
      },
    }));
  // 요일 식판 사진 기존 파일 삭제 표시·되돌리기
  const setPlateDelete = (date, on) =>
    setModal((m) => ({ ...m, form: { ...m.form, deletePlates: { ...m.form.deletePlates, [date]: on } } }));

  // 등록·수정 모달에서 그 날짜에 보여줄 식판 사진이 있는지 여부 (새로 고른 사진 또는 삭제 예정이 아닌 기존 사진)
  const hasPlateOn = (form, item, date) =>
    !!form.plates?.[date] || (!!fileOf(item?.dayRows?.[date], "plate") && !form.deletePlates?.[date]);

  // 모달에서 입력한 코멘트 중 서버 저장값과 달라진 날짜 목록 (구분을 해제하면 코멘트 삭제, 사진이 없는 날은 제외)
  const commentChangesOf = (form, item) =>
    Object.entries(form.comments || {})
      .filter(([date]) => hasPlateOn(form, item, date))
      .map(([meal_date, c]) => ({ meal_date, plate_comment_type: c.type, plate_comment: c.type ? c.text.trim() : "" }))
      .filter((c) => {
        const saved = savedCommentOf(item?.dayRows?.[c.meal_date]);
        return c.plate_comment_type !== (saved?.type || "") || c.plate_comment !== (saved?.text || "");
      });

  // 모달 닫기 요청 (저장하지 않은 파일·삭제 표시·코멘트가 있으면 확인을 받은 뒤 닫음)
  const requestCloseModal = async () => {
    const { form, item } = modal;
    const dirty =
      !!form.menu ||
      !!form.deleteMenu ||
      Object.values(form.plates).some(Boolean) ||
      Object.values(form.deletePlates || {}).some(Boolean) ||
      commentChangesOf(form, item).length > 0;
    if (dirty) {
      const res = await Swal.fire({
        title: "저장하지 않은 내용이 있습니다.",
        text: "저장하지 않고 닫으면 고른 파일과 입력한 코멘트가 사라집니다.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "저장 안 함",
        cancelButtonText: "계속 작성",
      });
      if (!res.isConfirmed) return;
    }
    closeModal();
  };

  // 거래처·주차 1개의 자료를 일자별로 저장하고, 모달에서 입력한 코멘트를 이어서 저장한 뒤 목록 다시 조회
  const saveWeek = async (form, commentChanges = []) => {
    showSwalLoading("업로드 중...");
    try {
      await saveWeekUpload(form);
      // eslint-disable-next-line no-restricted-syntax
      for (const change of commentChanges) {
        // eslint-disable-next-line no-await-in-loop
        await saveBranchComment({ account_id: form.account_id, ...change });
      }
      await fetchList({ silent: true });
      // 저장 완료 확인창 ([확인]을 누른 뒤 모달을 닫고 시트로 돌아감)
      await Swal.fire("완료", "저장되었습니다.", "success");
      return true;
    } catch (err) {
      console.error("지점업로드 저장 실패:", err);
      Swal.fire("업로드 실패", err?.message || "잠시 후 다시 시도해 주세요.", "error");
      return false;
    }
  };

  // 등록·수정 모달 저장 (기존 자료를 불러온 주차는 선택한 파일만 교체·추가)
  // 불러온 자료가 없는 등록은 저장 직전에 한 번 더 확인해, 그 사이 등록된 자료가 있으면 수정으로 안내
  const handleModalSave = async () => {
    const { form, mode } = modal;
    if (!form.account_id) return Swal.fire("거래처를 선택해 주세요.", "", "warning");
    if (!form.week_start) return Swal.fire("주차를 선택해 주세요.", "", "warning");
    const hasDelete = !!form.deleteMenu || Object.values(form.deletePlates || {}).some(Boolean);
    const commentChanges = commentChangesOf(form, modal.item);
    if (!form.menu && !Object.values(form.plates).some(Boolean) && !hasDelete && commentChanges.length === 0) {
      return Swal.fire(modal.item ? "교체하거나 삭제할 파일을 선택해 주세요." : "식단표나 식판 사진 중 하나 이상 올려 주세요.", "", "warning");
    }
    // 구분만 고르고 내용을 비운 날짜 안내
    const emptyComment = commentChanges.find((c) => c.plate_comment_type && !c.plate_comment);
    if (emptyComment) {
      return Swal.fire(
        "코멘트를 입력해 주세요.",
        `${dayjs(emptyComment.meal_date).format("MM.DD")} ${emptyComment.plate_comment_type} 내용이 비어 있습니다.`,
        "warning"
      );
    }
    // 삭제 표시가 있으면 한 번 더 확인
    if (hasDelete) {
      const confirm = await Swal.fire({
        title: "파일을 삭제할까요?",
        text: "삭제 표시한 파일은 저장하면 목록에서 사라집니다.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "저장",
        cancelButtonText: "취소",
      });
      if (!confirm.isConfirmed) return null;
    }

    if (mode === "register" && !modal.item) {
      let existingRows;
      try {
        existingRows = await findWeekRows(form);
      } catch (err) {
        return Swal.fire("확인 실패", "기존 등록 여부를 확인하지 못했습니다. 잠시 후 다시 시도해 주세요.", "error");
      }
      if (existingRows.some((row) => fileOf(row, "menu") || fileOf(row, "plate"))) {
        const week = monthWeeks(form.year, form.month).find((w) => w.start === form.week_start);
        const result = await Swal.fire({
          title: "이미 등록된 주차입니다",
          html: `${dayjs(week.start).format("MM.DD")} ~ ${dayjs(week.end).format("MM.DD")} 주차 자료가 이미 등록되어 있습니다.<br/>새로 등록하지 말고 <b>수정</b>으로 변경해 주세요.`,
          icon: "warning",
          showCancelButton: true,
          confirmButtonText: "수정하기",
          cancelButtonText: "닫기",
        });
        // 수정하기: 기존 주차 수정 모달로 전환 (방금 고른 파일은 그대로 유지)
        if (result.isConfirmed) {
          setModal({
            open: true,
            mode: "edit",
            item: groupWeekRows(existingRows, [week])[0],
            form,
          });
        }
        return null;
      }
    }

    // 업로드 중에는 모달을 열어 둔 채 진행 창을 위에 띄우고, 저장이 끝나면 모달 닫기
    // (모달 닫힘과 진행 창이 동시에 화면 스크롤 잠금을 바꾸면 뒤쪽 화면이 들썩임)
    const ok = await saveWeek(form, commentChanges);
    if (!ok) return null;
    closeModal();
    // 등록한 연월로 화면 조회 조건 이동
    setYear(form.year);
    setMonth(form.month);
    return null;
  };

  // 다운로드 범위 선택 팝업 닫기 (value: { accountId, startDate, endDate }, 취소면 null)
  const closeScopeDialog = (value) => {
    setScopeDialog((d) => ({ ...d, open: false }));
    if (scopeResolveRef.current) scopeResolveRef.current(value);
    scopeResolveRef.current = null;
  };

  // 다운로드 범위 선택 (거래처: 전체 또는 1곳, 기간: 시작일 ~ 종료일) 후 해당 자료 조회, 취소하면 null
  // 기본 기간은 선택 주차가 있으면 그 주차, 없으면 화면 조회 월의 주차 전체
  // 식단표는 그 주 월요일 행에 있으므로 시작일이 속한 주 월요일부터 조회 (기간에 걸친 주의 식단표 포함)
  const askDownloadScope = async (optionLabel) => {
    const week = weeks.find((w) => w.start === selectedWeek);
    const value = await new Promise((resolve) => {
      scopeResolveRef.current = resolve;
      setScopeDialog({
        open: true,
        label: optionLabel,
        accountId: String(selectedAccountId),
        startDate: week?.start || rangeStart,
        endDate: week?.end || rangeEnd,
      });
    });
    if (!value) return null;

    showSwalLoading("자료 조회 중...", `${value.startDate} ~ ${value.endDate}`);
    const list = await fetchBranchUploadRows({
      start_date: mondayOf(value.startDate),
      end_date: value.endDate,
      account_id: value.accountId === ALL_ACCOUNTS ? "" : value.accountId,
    });
    return { rows: list, allAccounts: value.accountId === ALL_ACCOUNTS, startDate: value.startDate, endDate: value.endDate };
  };

  // 지정 자료를 ZIP으로 내려받는 함수
  // 체크한 줄이 있으면 그 줄만, 없으면 거래처·기간(시작일 ~ 종료일) 선택 후 해당 자료
  // 구분 필터가 있으면 그 구분의 식판 사진만, 식단표는 그 구분 사진이 있는 거래처·주차 것만 담음
  // 진행 상황: 조회 중 → 파일 받는 중 (n / 전체) → 압축 중 (%) → 완료 알림
  const handleZipDownload = async ({ label, kinds }) => {
    setDownloadAnchor(null);
    const ym = `${year}-${String(month).padStart(2, "0")}`;
    let targets = visibleItems.filter((item) => checkedKeys.includes(item.key)).flatMap(weekRowsOf);
    // 전체 거래처 묶음이면 거래처별 폴더로 나눠 담음
    let byAccountFolder = false;
    // ZIP 파일명 기간 표시
    let periodLabel = ym;
    // 식판 사진 시작일 (기간 선택 시, 시작일 이전 같은 주 식판 사진은 제외)
    let plateFrom = "";
    if (checkedKeys.length === 0) {
      try {
        const scope = await askDownloadScope(typeFilter ? `${typeFilter} · ${label}` : label);
        if (!scope) return;
        targets = scope.rows;
        byAccountFolder = scope.allAccounts;
        periodLabel = scope.startDate === scope.endDate ? scope.startDate : `${scope.startDate}~${scope.endDate}`;
        plateFrom = scope.startDate;
      } catch (err) {
        Swal.fire("조회 실패", "다운로드할 자료를 불러오지 못했습니다.", "error");
        return;
      }
    }
    // 식판 사진이 기간과 구분 필터에 맞는지 여부
    const plateMatches = (row) => row.meal_date >= plateFrom && (!typeFilter || plateTypeOf(row) === typeFilter);
    // 구분 필터에 맞는 사진이 있는 거래처·주차 (식단표를 담을 대상)
    const weekKeyOf = (row) => `${row.account_id}|${mondayOf(row.meal_date)}`;
    const matchedWeeks = new Set(targets.filter(plateMatches).map(weekKeyOf));
    const jobs = targets.flatMap((row) =>
      kinds
        .filter((kind) => fileOf(row, kind) && (kind === "plate" ? plateMatches(row) : !typeFilter || matchedWeeks.has(weekKeyOf(row))))
        .map((kind) => ({ row, kind }))
    );
    if (jobs.length === 0) {
      Swal.fire("내려받을 자료가 없습니다.", `선택한 기간에 등록된 ${typeFilter ? `${typeFilter} ` : ""}자료가 없습니다.`, "info");
      return;
    }

    showSwalLoading("파일 받는 중...", `0 / ${jobs.length}개 파일`);
    const zip = new JSZip();
    let failed = 0;
    let done = 0;
    // eslint-disable-next-line no-restricted-syntax
    for (const { row, kind } of jobs) {
      try {
        // 자료 종류별 폴더 (전체 거래처 묶음이면 거래처 폴더 아래에 나눔)
        const kindFolder = `${FILE_KINDS.find((k) => k.key === kind).label.replace(" ", "")}/`;
        const folder = byAccountFolder ? `${safeAccountName(row)}/${kindFolder}` : kindFolder;
        // eslint-disable-next-line no-await-in-loop
        const file = await fetchBranchDownloadFile(fileOf(row, kind).path);
        zip.file(`${folder}${buildFileName(row, kind, file)}`, file.blob);
      } catch (err) {
        failed += 1;
      }
      done += 1;
      updateSwalLoading(`${done} / ${jobs.length}개 파일`);
    }

    try {
      Swal.update({ title: "압축 파일 만드는 중..." });
      updateSwalLoading("0%");
      const blob = await zip.generateAsync({ type: "blob" }, (meta) => updateSwalLoading(`${Math.floor(meta.percent)}%`));
      const url = URL.createObjectURL(blob);
      triggerDownload(url, `지점업로드_${typeFilter ? `${typeFilter}_` : ""}${periodLabel}.zip`);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      Swal.fire("다운로드 실패", "압축 파일을 만들지 못했습니다.", "error");
      return;
    }
    if (failed) {
      Swal.fire("일부 파일 누락", `${jobs.length - failed}개 파일을 받았고, ${failed}개 파일은 받지 못했습니다.`, "warning");
    } else {
      Swal.fire({ title: "다운로드 완료", text: `${jobs.length}개 파일`, icon: "success", timer: 1200, showConfirmButton: false });
    }
  };

  // 자료 하나를 확대 미리보기로 여는 함수
  const openPreview = (row, kind) => {
    const { path, name } = fileOf(row, kind);
    setPreviewFiles([{ url: `${API_BASE_URL}${path}`, name: name || path.split("/").pop(), kind: previewKindOf(path) }]);
  };

  // 코멘트 창의 이전·다음 이동 대상: 같은 거래처에서 식판 사진이 있는 날짜 행 (날짜순, 조회 기간 안)
  const commentRows = useMemo(
    () =>
      commentKey
        ? rows
            .filter((row) => String(row.account_id) === commentKey.account_id && fileOf(row, "plate"))
            // 구분 필터가 있으면 그 구분 사진끼리만 이동 (보고 있는 사진은 구분을 바꿔 저장해도 유지)
            .filter((row) => !typeFilter || plateTypeOf(row) === typeFilter || row.meal_date === commentKey.meal_date)
            .sort((a, b) => a.meal_date.localeCompare(b.meal_date))
        : [],
    [rows, commentKey, typeFilter]
  );
  const commentIndex = commentKey ? commentRows.findIndex((row) => row.meal_date === commentKey.meal_date) : -1;
  const commentRow = commentIndex >= 0 ? commentRows[commentIndex] : null;
  const commentPlate = fileOf(commentRow, "plate");

  // 식판 사진 썸네일을 눌러 사진 + 코멘트 창을 여는 함수
  const openPlateComment = (row) => setCommentKey({ account_id: String(row.account_id), meal_date: row.meal_date });

  // 코멘트 창에서 같은 거래처의 이전(-1)·다음(1) 식판 사진 날짜로 이동하는 함수
  const moveComment = (step) => {
    const next = commentRows[commentIndex + step];
    if (next) setCommentKey((k) => ({ ...k, meal_date: next.meal_date }));
  };

  // 영양사 코멘트를 저장하고 표를 그대로 둔 채 다시 조회하는 함수
  const handleSaveComment = async ({ type, text }) => {
    try {
      await saveBranchComment({
        account_id: commentRow.account_id,
        meal_date: commentRow.meal_date,
        plate_comment_type: type,
        plate_comment: text,
      });
      await fetchList({ silent: true });
      // 저장 완료 확인창 ([확인]을 누르면 코멘트 창을 닫고 시트로 돌아감)
      await Swal.fire("완료", "저장되었습니다.", "success");
      setCommentKey(null);
    } catch (err) {
      console.error("식판 코멘트 저장 실패:", err);
      Swal.fire("저장 실패", err?.message || "코멘트를 저장하지 못했습니다.", "error");
    }
  };

  // 달력에서 날짜·주차를 고르면 그 주차 목록으로 이동
  const handleSelectWeek = (weekStart) => {
    setSelectedWeek(weekStart);
    setCheckedKeys([]);
    setViewMode("list");
  };

  // 구분 필터를 고르는 함수 (보이는 줄이 바뀌므로 다운로드 체크는 해제)
  const handleTypeFilter = (type) => {
    setTypeFilter(type);
    setCheckedKeys([]);
  };

  const toggleChecked = (key) =>
    setCheckedKeys((prev) => (prev.includes(key) ? prev.filter((v) => v !== key) : [...prev, key]));

  // 표 머리·칸 공통 스타일
  const th = {
    padding: "11px 12px",
    fontSize: 12,
    fontWeight: 700,
    color: "#5b6b7c",
    backgroundColor: "#f5f8fa",
    borderBottom: `1px solid ${BORDER}`,
    textAlign: "left",
    whiteSpace: "nowrap",
    // 카드 안에서 스크롤해도 머리 줄 고정
    position: "sticky",
    top: 0,
    zIndex: 1,
  };
  // 표 머리 2줄 높이 고정 (아랫줄 요일 머리가 윗줄 바로 아래에 붙어 고정되도록)
  const TH_ROW_HEIGHT = 38;
  const thRow = { height: TH_ROW_HEIGHT, boxSizing: "border-box", paddingTop: 0, paddingBottom: 0 };
  const thTall = { height: TH_ROW_HEIGHT * 2, boxSizing: "border-box", paddingTop: 0, paddingBottom: 0 };
  const td = { padding: "12px", borderBottom: "1px solid #eef2f5", verticalAlign: "middle" };

  const { form } = modal;
  const isEdit = modal.mode === "edit";
  // 기존 자료가 있는 주차인지 여부 (수정 모드, 또는 등록 모드에서 이미 등록된 주차를 고른 경우)
  const hasExisting = !!modal.item;
  // 모달 연월의 주차 목록과 모달에서 다루는 주차 (수정: 대상 묶음의 주차, 등록: 고른 주차)
  const modalWeeks = form.year ? monthWeeks(form.year, form.month) : weeks;
  const modalWeek = isEdit ? modal.item?.week : modalWeeks.find((w) => w.start === form.week_start);

  // 새로 고른 파일이 기존 파일을 바꾸게 되는 항목 이름 (식단표, 날짜)
  const replacedLabels = hasExisting
    ? [
        ...(form.menu && fileOf(modal.item.menuRow, "menu") ? ["식단표"] : []),
        ...(modalWeek?.dates || [])
          .filter((date) => form.plates[date] && fileOf(modal.item.dayRows[date], "plate"))
          .map((date) => dayjs(date).format("MM.DD")),
      ]
    : [];

  return (
    <MDBox>
      {/* 상단 주차 필터·조회 조건·보기 전환·다운로드/등록 버튼 영역 */}
      {/* 넓은 화면은 한 줄, 좁아지면 [주차 칩] / [조회 조건·버튼] 두 묶음으로 줄바꿈, 모바일은 칸이 폭을 나눠 사용 */}
      <MDBox
        sx={{
          display: "flex",
          alignItems: "center",
          columnGap: 2,
          rowGap: 1.25,
          flexWrap: "wrap",
          pb: 1.5,
          mb: 1.5,
          borderBottom: "1px solid #eef2f5",
        }}
      >
        {/* 목록 필터 칩 (전체, 식판 사진 구분, 달력에서 주차를 고르면 해당 주차 칩 표시) */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            flexWrap: "wrap",
            flex: isMobile ? "1 1 100%" : "1 1 auto",
          }}
        >
          <button
            type="button"
            onClick={() => {
              setSelectedWeek("");
              handleTypeFilter("");
            }}
            style={chipStyle(!selectedWeek && !typeFilter)}
          >
            전체
          </button>
          {/* 식판 사진 구분 필터 */}
          {COMMENT_CHOICES.map((t) => (
            <button
              key={t.label}
              type="button"
              aria-pressed={typeFilter === t.label}
              onClick={() => handleTypeFilter(t.label)}
              style={chipStyle(typeFilter === t.label, t.color)}
            >
              {t.label}
            </button>
          ))}
          {/* 달력에서 고른 주차 (누르면 해제) */}
          {selectedWeek && (
            <button
              type="button"
              onClick={() => setSelectedWeek("")}
              style={{ ...chipStyle(false), borderColor: ACCENT, color: ACCENT, fontWeight: 700 }}
            >
              {weeks.find((w) => w.start === selectedWeek)?.no}주차만 보기
              <CloseIcon sx={{ fontSize: 15, display: "block" }} />
            </button>
          )}
        </div>

        {/* 조회 조건·보기 전환·다운로드/등록 버튼 묶음 (좁아지면 칩 아래 줄로 내려가 오른쪽 정렬) */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            flexWrap: "wrap",
            justifyContent: isMobile ? "flex-start" : "flex-end",
            flex: isMobile ? "1 1 100%" : "0 1 auto",
            marginLeft: isMobile ? 0 : "auto",
          }}
        >
          <Autocomplete
            size="small"
            autoHighlight
            options={accountOptions}
            value={accountOptions.find((o) => o.value === String(selectedAccountId)) || null}
            onChange={(_, opt) => opt && setSelectedAccountId(opt.value)}
            inputValue={accountInput}
            onInputChange={(_, v) => setAccountInput(v)}
            getOptionLabel={(opt) => opt?.label ?? ""}
            isOptionEqualToValue={(opt, val) => opt.value === val.value}
            disabled={isAccountLocked}
            disableClearable
            renderInput={(params) => (
              <TextField
                {...params}
                label={isAccountLocked ? "거래처(고정)" : "거래처 검색"}
                placeholder="거래처명을 입력"
                sx={{ ...inputBoxSx, ...accountLabelSx }}
              />
            )}
            sx={{ width: isMobile ? "100%" : 220 }}
            ListboxProps={{ style: { fontSize: "12px" } }}
          />
          <TextField
            select
            size="small"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            SelectProps={{ native: true }}
            sx={{ width: isMobile ? "calc(50% - 4px)" : 100, ...inputBoxSx }}
          >
            {Array.from({ length: 10 }, (_, i) => today.year() - 5 + i).map((y) => (
              <option key={y} value={y}>
                {y}년
              </option>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            SelectProps={{ native: true }}
            sx={{ width: isMobile ? "calc(50% - 4px)" : 80, ...inputBoxSx }}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {m}월
              </option>
            ))}
          </TextField>

          {/* 목록/달력 보기 전환 */}
          <div
            style={{
              display: "flex",
              gap: 2,
              padding: 3,
              borderRadius: 10,
              backgroundColor: "#eef2f5",
              width: isMobile ? "100%" : "auto",
              boxSizing: "border-box",
            }}
          >
            {[
              { mode: "list", label: "목록 보기", Icon: ViewListOutlinedIcon },
              { mode: "calendar", label: "달력 보기", Icon: CalendarMonthOutlinedIcon },
            ].map(({ mode, label, Icon }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                style={{ ...viewButtonStyle(viewMode === mode), flex: isMobile ? 1 : "0 0 auto", justifyContent: "center" }}
              >
                <Icon sx={{ fontSize: 17, display: "block" }} />
                {label}
              </button>
            ))}
          </div>

          <MDButton
            variant="outlined"
            color="info"
            startIcon={<DownloadIcon />}
            endIcon={<KeyboardArrowDownIcon />}
            onClick={(e) => setDownloadAnchor(e.currentTarget)}
            sx={{ flex: isMobile ? 1 : "0 0 auto", whiteSpace: "nowrap" }}
          >
            {checkedKeys.length ? `선택 ${checkedKeys.length}주` : "사진 다운로드"}
          </MDButton>
          <MDButton
            variant="gradient"
            color="info"
            startIcon={<AddIcon />}
            onClick={openRegister}
            sx={{ flex: isMobile ? 1 : "0 0 auto", whiteSpace: "nowrap" }}
          >
            자료 등록
          </MDButton>
        </div>
      </MDBox>

      {/* 다운로드 자료 종류 선택 메뉴 (체크한 행이 없으면 표시 목록 전체) */}
      <Menu anchorEl={downloadAnchor} open={Boolean(downloadAnchor)} onClose={() => setDownloadAnchor(null)}>
        {DOWNLOAD_OPTIONS.map((opt) => (
          <MenuItem
            key={opt.label}
            onClick={() => handleZipDownload(opt)}
            sx={{ fontSize: "0.85rem", minHeight: "40px !important" }}
          >
            {opt.label} (ZIP)
          </MenuItem>
        ))}
      </Menu>

      {/* 목록·달력 영역 (화면 맨 아래까지 높이 제한, 넘치면 영역 안에서만 스크롤) */}
      <div
        ref={contentAreaRef}
        style={{
          height: contentAreaHeight ?? (isMobile ? "60vh" : "70vh"),
          overflowY: viewMode === "calendar" ? "auto" : "hidden",
        }}
      >
      {viewMode === "calendar" ? (
        <UploadCalendar
          year={year}
          month={month}
          weeks={weeks}
          rows={rows}
          isMobile={isMobile}
          summaryMode={selectedAccountId === ALL_ACCOUNTS}
          typeFilter={typeFilter}
          onSelectWeek={handleSelectWeek}
        />
      ) : (
        // 거래처·주차별 자료 목록 카드 (식단표 1칸 + 월~일 식판 사진 7칸)
        <div style={{ ...cardStyle, overflow: "hidden", height: "100%", boxSizing: "border-box" }}>
          <div style={{ overflow: "auto", height: "100%" }}>
            <table style={{ width: "100%", minWidth: 1100, borderCollapse: "collapse" }}>
              {/* 표 머리 2줄 (윗줄: 항목명과 "식판 사진" 묶음 제목, 아랫줄: 식판 사진 요일) */}
              <thead>
                <tr>
                  <th rowSpan={2} style={{ ...th, ...thTall, width: 44 }}>
                    <Checkbox
                      size="small"
                      checked={allChecked}
                      indeterminate={checkedKeys.length > 0 && !allChecked}
                      onChange={(e) => setCheckedKeys(e.target.checked ? visibleItems.map((item) => item.key) : [])}
                      sx={{ p: 0 }}
                    />
                  </th>
                  <th rowSpan={2} style={{ ...th, ...thTall }}>주차</th>
                  <th rowSpan={2} style={{ ...th, ...thTall }}>거래처</th>
                  <th rowSpan={2} style={{ ...th, ...thTall }}>주간 식단표</th>
                  <th
                    colSpan={WEEK_DAY_LABELS.length}
                    style={{ ...th, ...thRow, textAlign: "center", borderLeft: `1px solid ${BORDER}`, borderRight: `1px solid ${BORDER}` }}
                  >
                    식판 사진
                  </th>
                  <th rowSpan={2} style={{ ...th, ...thTall, textAlign: "center" }}>관리</th>
                </tr>
                <tr>
                  {WEEK_DAY_LABELS.map((w, i) => (
                    <th
                      key={w}
                      style={{
                        ...th,
                        ...thRow,
                        top: TH_ROW_HEIGHT,
                        textAlign: "center",
                        color: i === 6 ? "#d32f2f" : i === 5 ? ACCENT : th.color,
                        borderLeft: `1px solid ${BORDER}`,
                        borderRight: i === 6 ? `1px solid ${BORDER}` : "none",
                      }}
                    >
                      {w}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {/* 조회 중·자료 없음 안내 행 */}
                {(listLoading || visibleItems.length === 0) && (
                  <tr>
                    <td colSpan={12} style={{ ...td, padding: "48px 12px", textAlign: "center", color: "#9aa6b1", fontSize: 13 }}>
                      {listLoading ? (
                        "불러오는 중..."
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                          <CloudUploadOutlinedIcon sx={{ fontSize: 32, color: "#b8c3cc" }} />
                          <span>{typeFilter ? `${typeFilter} 사진이 없습니다.` : "등록된 자료가 없습니다."}</span>
                          {!typeFilter && (
                            <span style={{ color: ACCENT, cursor: "pointer" }} onClick={openRegister}>
                              눌러서 자료 등록
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                )}

                {/* 거래처·주차별 자료 줄 */}
                {!listLoading &&
                  visibleItems.map((item) => {
                    const { week } = item;
                    const checked = checkedKeys.includes(item.key);
                    return (
                      <tr key={item.key} style={{ backgroundColor: checked ? "#f3f8ff" : "#ffffff" }}>
                        <td style={td}>
                          <Checkbox size="small" checked={checked} onChange={() => toggleChecked(item.key)} sx={{ p: 0 }} />
                        </td>
                        <td style={{ ...td, whiteSpace: "nowrap" }}>
                          {/* 주차 표시 (월요일이 속한 달 기준 "N월 N주차") */}
                          <div style={{ fontSize: 15, fontWeight: 700, color: TEXT }}>
                            {dayjs(week.start).month() + 1}월 {week.no}주차
                          </div>
                          <div style={{ fontSize: 11, color: SUB, marginTop: 2 }}>
                            {dayjs(week.start).format("MM.DD")} ~ {dayjs(week.end).format("MM.DD")}
                          </div>
                        </td>
                        <td style={{ ...td, fontSize: 13, fontWeight: 700, color: TEXT }}>{item.account_name}</td>
                        {/* 주간 식단표 (그 주 월요일 행에 저장) */}
                        <td style={td}>
                          <FileCell
                            file={fileOf(item.menuRow, "menu")}
                            onView={() => openPreview(item.menuRow, "menu")}
                            onAdd={() => pickFile({ account_id: item.account_id, meal_date: week.start }, "menu")}
                          />
                        </td>
                        {/* 월~일 식판 사진 (칸 아래 날짜) */}
                        {week.dates.map((date, di) => {
                          const row = item.dayRows[date];
                          return (
                            <td
                              key={date}
                              style={{
                                ...td,
                                padding: "10px 6px",
                                textAlign: "center",
                                // 요일 칸 사이 세로 구분선
                                borderLeft: `1px solid ${BORDER}`,
                                borderRight: di === 6 ? `1px solid ${BORDER}` : "none",
                              }}
                            >
                              {/* 구분 필터가 있으면 해당하지 않는 날짜는 흐리게 표시 */}
                              <div
                                style={{
                                  display: "inline-flex",
                                  flexDirection: "column",
                                  alignItems: "center",
                                  gap: 4,
                                  opacity: typeFilter && plateTypeOf(row) !== typeFilter ? 0.25 : 1,
                                }}
                              >
                                <FileCell
                                  compact
                                  file={fileOf(row, "plate")}
                                  commentType={savedCommentOf(row)?.type || ""}
                                  onView={() => openPlateComment(row)}
                                  onAdd={() => pickFile({ account_id: item.account_id, account_name: item.account_name, meal_date: date }, "plate")}
                                />
                                <span style={{ fontSize: 11, lineHeight: 1, color: SUB }}>{dayjs(date).format("MM.DD")}</span>
                              </div>
                            </td>
                          );
                        })}
                        <td style={{ ...td, textAlign: "center" }}>
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              height: 30,
                              padding: "0 6px 0 12px",
                              borderRadius: 999,
                              border: `1px solid ${BORDER}`,
                              backgroundColor: "#ffffff",
                              color: ACCENT,
                              fontSize: 12,
                              lineHeight: 1,
                              cursor: "pointer",
                              whiteSpace: "nowrap",
                            }}
                          >
                            수정
                            <ChevronRightIcon sx={{ fontSize: 16, display: "block" }} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>

      {/* 급식자료 등록·수정 모달 */}
      {/* disableEnforceFocus: 업로드 진행·결과 창(Swal)이 모달 위에서 포커스를 받도록 허용 */}
      {/* disableRestoreFocus: 닫을 때 처음 누른 버튼으로 포커스·스크롤이 튀지 않게 함 */}
      <Dialog
        open={modal.open}
        onClose={requestCloseModal}
        disableEnforceFocus
        disableRestoreFocus
        PaperProps={{ sx: { width: "100%", maxWidth: 1000, m: 2, borderRadius: "16px" } }}
      >
        {/* 모달 상단 제목·설명·닫기 영역 */}
        <div style={{ display: "flex", alignItems: "flex-start", padding: "22px 24px 16px", borderBottom: "1px solid #eef2f5" }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 20, fontWeight: 800, color: TEXT }}>{isEdit ? "급식자료 수정" : "급식자료 등록"}</div>
            <div style={{ fontSize: 13, color: SUB, marginTop: 4 }}>
              {isEdit
                ? "교체할 자료만 다시 선택하면 됩니다. 선택하지 않은 자료는 그대로 유지됩니다."
                : "거래처와 주차를 기준으로 주간 식단표와 요일별 식판 사진을 한 번에 등록합니다."}
            </div>
          </div>
          <IconButton onClick={requestCloseModal} sx={{ backgroundColor: "#f3f5f8" }} aria-label="닫기">
            <CloseIcon fontSize="small" />
          </IconButton>
        </div>

        <DialogContent sx={{ px: 3, py: 2.5 }}>
          {/* 거래처·연·월·주차 입력 줄 (수정 모달은 고정, 모바일은 거래처·주차 한 줄씩 + 연·월 반반) */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "1fr 1fr" : "1.3fr 0.8fr 0.7fr 1.6fr",
              gap: 12,
            }}
          >
            <div style={{ gridColumn: isMobile ? "1 / -1" : "auto", minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: TEXT, marginBottom: 6 }}>거래처</div>
              <Autocomplete
                size="small"
                autoHighlight
                options={accountOptions.filter((o) => o.value !== ALL_ACCOUNTS)}
                value={accountOptions.find((o) => o.value === String(form.account_id)) || null}
                onChange={(_, opt) => setFormAccount(opt?.value || "")}
                getOptionLabel={(opt) => opt?.label ?? ""}
                isOptionEqualToValue={(opt, val) => opt.value === val.value}
                disabled={isAccountLocked || isEdit}
                renderInput={(params) => <TextField {...params} placeholder="거래처 선택" sx={inputBoxSx} />}
                ListboxProps={{ style: { fontSize: "12px" } }}
              />
            </div>
            {/* 주차를 고를 연·월 */}
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: TEXT, marginBottom: 6 }}>연도</div>
              <TextField
                select
                size="small"
                fullWidth
                value={form.year || year}
                onChange={(e) => setFormYearMonth("year", Number(e.target.value))}
                SelectProps={{ native: true }}
                disabled={isEdit}
                sx={inputBoxSx}
              >
                {Array.from({ length: 10 }, (_, i) => today.year() - 5 + i).map((y) => (
                  <option key={y} value={y}>
                    {y}년
                  </option>
                ))}
              </TextField>
            </div>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: TEXT, marginBottom: 6 }}>월</div>
              <TextField
                select
                size="small"
                fullWidth
                value={form.month || month}
                onChange={(e) => setFormYearMonth("month", Number(e.target.value))}
                SelectProps={{ native: true }}
                disabled={isEdit}
                sx={inputBoxSx}
              >
                {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    {m}월
                  </option>
                ))}
              </TextField>
            </div>
            <div style={{ gridColumn: isMobile ? "1 / -1" : "auto", minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: TEXT, marginBottom: 6 }}>주차 (월~일)</div>
              {isEdit ? (
                <TextField
                  size="small"
                  fullWidth
                  disabled
                  value={`${modalWeek.no}주차 · ${dayjs(modalWeek.start).format("MM.DD")} ~ ${dayjs(modalWeek.end).format("MM.DD")}`}
                  sx={inputBoxSx}
                />
              ) : (
                <TextField
                  select
                  size="small"
                  fullWidth
                  value={form.week_start || ""}
                  onChange={(e) => setFormWeek(e.target.value)}
                  SelectProps={{ native: true }}
                  sx={inputBoxSx}
                >
                  {modalWeeks.map((w) => (
                    <option key={w.start} value={w.start}>
                      {w.no}주차 · {dayjs(w.start).format("MM.DD")} ~ {dayjs(w.end).format("MM.DD")}
                    </option>
                  ))}
                </TextField>
              )}
            </div>
          </div>

          {/* 등록 모달에서 이미 등록된 주차를 골랐을 때 안내 (새 파일이 기존 파일을 바꾸는 항목도 표시) */}
          {!isEdit && hasExisting && (
            <div style={{ marginTop: 14, padding: "10px 14px", borderRadius: 8, backgroundColor: "#eaf5fa", fontSize: 13, lineHeight: 1.6, color: "#3b5568" }}>
              이미 등록된 자료를 불러왔습니다. 빈 요일에 이어서 올리거나, 바꿀 자료만 다시 선택해 주세요.
              {replacedLabels.length > 0 && (
                <div style={{ color: "#c62828", fontWeight: 700 }}>저장하면 기존 파일이 새 파일로 바뀝니다: {replacedLabels.join(", ")}</div>
              )}
            </div>
          )}

          {/* 식단표·식판 사진 영역 (기존 자료를 확인하는 동안은 흐리게 잠금) */}
          <div style={weekChecking ? { opacity: 0.5, pointerEvents: "none" } : undefined}>
          {/* 주간 식단표 카드 (주 1장, 그 주 월요일 행에 저장) */}
          <div style={{ marginTop: 22, marginBottom: 10, display: "flex", alignItems: "baseline", gap: 6 }}>
            <span style={{ fontSize: 15, fontWeight: 800, color: TEXT }}>주간 식단표</span>
            <span style={{ fontSize: 12, color: "#9aa6b1" }}>· 주차별 1장</span>
          </div>
          <FileDropCard
            kind={FILE_KINDS[0]}
            file={form.menu}
            existing={hasExisting ? fileOf(modal.item.menuRow, "menu") : null}
            onSelect={(file) => setModal((m) => ({ ...m, form: { ...m.form, menu: file, deleteMenu: false } }))}
            onClear={() => setFormValue("menu", null)}
            deleted={!!form.deleteMenu}
            onDelete={hasExisting && fileOf(modal.item.menuRow, "menu") ? (on) => setFormValue("deleteMenu", on) : undefined}
            onView={hasExisting ? () => openPreview(modal.item.menuRow, "menu") : undefined}
            onDownload={hasExisting ? () => downloadOne(modal.item.menuRow, "menu") : undefined}
          />

          {/* 요일별 식판 사진 카드 (월~일 하루 1장) */}
          <div style={{ marginTop: 22, marginBottom: 10, display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: 6 }}>
            <span style={{ fontSize: 15, fontWeight: 800, color: TEXT }}>식판 사진</span>
            <span style={{ fontSize: 12, color: "#9aa6b1" }}>
              · 하루 1장{!isHeadOffice && ", 사진을 올리면 바로 아래에서 코멘트를 남길 수 있습니다."}
            </span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(4, minmax(0, 1fr))", gap: 10 }}>
            {(modalWeek?.dates || []).map((date, i) => {
              const row = hasExisting ? modal.item.dayRows[date] : null;
              // 사진이 있는 날짜의 코멘트 (모달에서 입력한 값 → 서버에 저장된 값 순)
              const hasPhoto = hasPlateOn(form, modal.item, date);
              const savedComment = savedCommentOf(row);
              const dayComment = form.comments?.[date] || { type: savedComment?.type || "", text: savedComment?.text || "" };
              return (
                <FileDropCard
                  commentType={hasPhoto ? dayComment.type : ""}
                  onClear={() => setPlateFile(date, null)}
                  key={date}
                  compact
                  index={WEEK_DAY_LABELS[i]}
                  kind={{ ...FILE_KINDS[1], label: dayjs(date).format("MM.DD") }}
                  file={form.plates[date]}
                  existing={fileOf(row, "plate")}
                  onSelect={(file) => setPlateFile(date, file)}
                  deleted={!!form.deletePlates?.[date]}
                  onDelete={fileOf(row, "plate") ? (on) => setPlateDelete(date, on) : undefined}
                  onView={row ? () => openPreview(row, "plate") : undefined}
                  onDownload={row && fileOf(row, "plate") ? () => downloadOne(row, "plate") : undefined}
                >
                  {hasPhoto && (
                    <PlateCommentFields
                      value={dayComment}
                      hasSaved={!!savedComment}
                      label={dayjs(date).format("MM.DD")}
                      onChange={
                        isHeadOffice
                          ? undefined
                          : (next) => setModal((m) => ({ ...m, form: { ...m.form, comments: { ...m.form.comments, [date]: next } } }))
                      }
                    />
                  )}
                </FileDropCard>
              );
            })}
          </div>

          </div>

          {/* 저장 방식 안내 박스 */}
          <div
            style={{
              marginTop: 16,
              padding: "12px 14px",
              borderRadius: 8,
              backgroundColor: "#eaf5fa",
              display: "flex",
              gap: 8,
              fontSize: 12,
              lineHeight: 1.6,
              color: "#3b5568",
            }}
          >
            <InfoOutlinedIcon sx={{ fontSize: 16, color: "#1687b2", mt: "2px" }} />
            <span>
              {hasExisting
                ? "선택한 파일만 교체·추가되고, [삭제]를 누른 파일은 저장할 때 지워집니다. 나머지 기존 파일은 그대로 유지됩니다."
                : "이미 등록된 자료가 있는 주차를 고르면 기존 자료를 불러와 이어서 올릴 수 있습니다."}
            </span>
          </div>
        </DialogContent>

        <DialogActions sx={{ px: 3, py: 2, borderTop: "1px solid #eef2f5" }}>
          <MDButton variant="outlined" color="secondary" onClick={requestCloseModal}>
            취소
          </MDButton>
          <MDButton variant="gradient" color="info" startIcon={<CloudUploadOutlinedIcon />} disabled={weekChecking} onClick={handleModalSave}>
            {weekChecking ? "기존 자료 확인 중..." : "자료 저장"}
          </MDButton>
        </DialogActions>
      </Dialog>

      {/* 다운로드 범위 선택 팝업 (거래처: 전체 또는 1곳, 기간: 시작일 ~ 종료일) */}
      <Dialog
        open={scopeDialog.open}
        onClose={() => closeScopeDialog(null)}
        PaperProps={{ sx: { width: "100%", maxWidth: 420, m: 2, borderRadius: "16px" } }}
      >
        <div style={{ display: "flex", alignItems: "flex-start", padding: "20px 22px 12px" }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: TEXT }}>{scopeDialog.label} 다운로드</div>
            <div style={{ fontSize: 13, color: SUB, marginTop: 4 }}>
              자료를 받을 거래처와 기간을 선택해 주세요.
            </div>
          </div>
          <IconButton onClick={() => closeScopeDialog(null)} sx={{ backgroundColor: "#f3f5f8" }} aria-label="닫기">
            <CloseIcon fontSize="small" />
          </IconButton>
        </div>
        <DialogContent sx={{ px: "22px", pt: 1, pb: 1 }}>
          <Autocomplete
            size="small"
            autoHighlight
            options={accountOptions}
            value={accountOptions.find((o) => o.value === scopeDialog.accountId) || null}
            onChange={(_, opt) => opt && setScopeDialog((d) => ({ ...d, accountId: opt.value }))}
            getOptionLabel={(opt) => opt?.label ?? ""}
            isOptionEqualToValue={(opt, val) => opt.value === val.value}
            disableClearable
            disabled={isAccountLocked}
            renderInput={(params) => (
              <TextField {...params} label="거래처" placeholder="거래처명을 입력" sx={{ ...inputBoxSx, ...accountLabelSx }} />
            )}
            ListboxProps={{ style: { fontSize: "12px" } }}
            sx={{ mt: 1 }}
          />
          {/* 다운로드 기간 (시작일 ~ 종료일, 달을 넘겨도 선택 가능, 식단표는 기간에 걸친 주의 것 포함 / 모바일은 위아래로 배치) */}
          <div
            style={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              alignItems: isMobile ? "stretch" : "center",
              gap: isMobile ? 14 : 8,
              marginTop: 14,
            }}
          >
            <KoreanDateField
              size="small"
              label="시작일"
              value={scopeDialog.startDate}
              onChange={(e) => setScopeDialog((d) => ({ ...d, startDate: e.target.value }))}
              inputProps={{ max: scopeDialog.endDate || undefined }}
              InputLabelProps={{ shrink: true }}
              sx={dateFieldSx}
            />
            {!isMobile && <span style={{ color: SUB }}>~</span>}
            <KoreanDateField
              size="small"
              label="종료일"
              value={scopeDialog.endDate}
              onChange={(e) => setScopeDialog((d) => ({ ...d, endDate: e.target.value }))}
              inputProps={{ min: scopeDialog.startDate || undefined }}
              InputLabelProps={{ shrink: true }}
              sx={dateFieldSx}
            />
          </div>
          <div style={{ fontSize: 12, color: "#9aa6b1", marginTop: 8, lineHeight: 1.6 }}>
            압축 파일 안에 식단표·식판사진 폴더로 나뉘어 담기며, 전체 거래처는 거래처별 폴더 아래에 나뉩니다.
          </div>
        </DialogContent>
        <DialogActions sx={{ px: "22px", pb: 2.5 }}>
          <MDButton variant="outlined" color="secondary" onClick={() => closeScopeDialog(null)}>
            취소
          </MDButton>
          <MDButton
            variant="gradient"
            color="info"
            startIcon={<DownloadIcon />}
            onClick={() => {
              const { accountId, startDate, endDate } = scopeDialog;
              if (!startDate || !endDate || startDate > endDate) {
                Swal.fire("기간을 확인해 주세요.", "시작일이 종료일보다 늦을 수 없습니다.", "warning");
                return;
              }
              closeScopeDialog({ accountId, startDate, endDate });
            }}
          >
            다운로드
          </MDButton>
        </DialogActions>
      </Dialog>

      {/* 표 미등록 칸 추가 버튼용 숨김 파일 입력 */}
      <input ref={fileInputRef} hidden type="file" onChange={handlePickedFile} />

      {/* 식판 사진 + 영양사 코멘트 창 (현장: 입력·저장, 본사: 읽기 전용) */}
      <PlateCommentDialog
        date={commentRow?.meal_date || ""}
        accountName={commentRow?.account_name || ""}
        photo={commentPlate ? { value: commentPlate.path, name: commentPlate.name, regDt: commentPlate.regDt } : null}
        comment={savedCommentOf(commentRow)}
        readOnly={isHeadOffice}
        isMobile={isMobile}
        canPrev={commentIndex > 0}
        canNext={commentIndex >= 0 && commentIndex < commentRows.length - 1}
        onMove={moveComment}
        onClose={() => setCommentKey(null)}
        onSave={handleSaveComment}
        onZoom={(url, name) => setPreviewFiles([{ url, name, kind: "image" }])}
      />

      {/* 목록의 빈 칸 +로 고른 새 식판 사진 창 (사진을 확인하고 필요하면 코멘트까지 써서 한 번에 저장) */}
      <PlateCommentDialog
        date={newPlate?.meal_date || ""}
        accountName={newPlate?.account_name || ""}
        photo={newPlate ? { value: newPlate.file, name: newPlate.file.name, regDt: "" } : null}
        isMobile={isMobile}
        onClose={() => setNewPlate(null)}
        onSave={async (comment) => {
          if (await saveUpload(newPlate, { plate: newPlate.file }, comment)) setNewPlate(null);
        }}
        onZoom={(url, name) => setPreviewFiles([{ url, name, kind: "image" }])}
      />

      {/* 자료 확대 미리보기 */}
      <PreviewOverlay
        excelStyled
        open={Boolean(previewFiles)}
        files={previewFiles || []}
        currentIndex={0}
        onClose={() => setPreviewFiles(null)}
        anchorX={1 / 2}
      />
    </MDBox>
  );
}

BranchUploadTab.propTypes = { isHeadOffice: PropTypes.bool };
BranchUploadTab.defaultProps = { isHeadOffice: false };

export default BranchUploadTab;
