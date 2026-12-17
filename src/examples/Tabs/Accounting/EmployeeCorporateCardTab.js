// =====================================================================
// 회계 > 직원 법인카드 탭
// - 본사 직원에게 지급한 법인카드 사용내역을 거래처·집계표와 별도로 관리
// - 연·월·팀으로 조회하고, 조회한 달의 영수증을 팀별 폴더로 묶어 ZIP 다운로드
// - 팀은 카드 소지 직원의 부서이며, 사용내역 저장 시점의 부서가 함께 저장됨
// =====================================================================
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import PropTypes from "prop-types";
import Swal from "sweetalert2";
import {
  Autocomplete,
  Box,
  Button,
  IconButton,
  MenuItem,
  Modal,
  Select,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
} from "@mui/material";
import DownloadIcon from "@mui/icons-material/Download";
import ImageSearchIcon from "@mui/icons-material/ImageSearch";
import MDBox from "components/MDBox";
import MDButton from "components/MDButton";
import { KoreanDateField } from "components/KoreanDateInput";
import LoadingScreen from "layouts/loading/loadingscreen";
import PreviewOverlay from "utils/PreviewOverlay";
import {
  buildFileDownloadUrl,
  fetchDownloadFile,
  resolveDownloadFileName,
} from "utils/fileDownloadUrl";
import { buildCorpCardFilePreviewUrl, isCorpCardPdfFile } from "./CorpCardReceiptArchiveTabData";
// 입력 요소 공통 높이
import { FORM_CONTROL_HEIGHT } from "utils/formControlSize";
import {
  deleteEmployeeCorporateCardPayment,
  fetchEmployeeCorporateCardHolderList,
  fetchEmployeeCorporateCardList,
  fetchEmployeeCorporateCardPaymentList,
  saveEmployeeCorporateCardPayment,
  saveEmployeeCorporateCards,
} from "./EmployeeCorporateCardTabData";

// ========================= 상수 / 유틸 =========================

// 본사 부서 코드 → 팀 이름 (현장 제외)
const TEAM_LABELS = {
  0: "대표이사실",
  2: "회계팀",
  3: "인사팀",
  4: "영업팀",
  5: "운영팀",
  6: "개발팀",
  8: "급식사업부",
  9: "경영지원부",
  10: "콘텐츠전략팀",
};
// 카드사 목록 (본사 법인카드 탭과 같은 목록·기본값)
const DEFAULT_CARD_BRAND = "IBK기업은행";
const CARD_BRANDS = [
  "IBK기업은행",
  "신한카드",
  "삼성카드",
  "현대카드",
  "KB국민카드",
  "하나카드",
  "우리카드",
  "롯데카드",
  "NH농협카드",
  "BC카드",
  "기타",
];
const TEAM_OPTIONS = Object.entries(TEAM_LABELS).map(([value, label]) => ({ value, label }));
const teamLabel = (dept) =>
  dept === null || dept === undefined || dept === "" ? "" : TEAM_LABELS[dept] || `부서 ${dept}`;

// 사용내역 표 컬럼 정의
const COLUMNS = [
  { key: "card_idx", header: "카드", size: 280 },
  { key: "payment_dt", header: "결제일자", size: 125 },
  { key: "department", header: "팀", size: 100 },
  { key: "holder_name", header: "소지 직원", size: 90 },
  { key: "use_name", header: "사용처", size: 150 },
  { key: "note", header: "비고(사용 목적)", size: 220 },
  { key: "total", header: "금액", size: 110 },
  { key: "receipt_image", header: "영수증사진", size: 180 },
];

// 영수증 업로드/재업로드 버튼 너비 (개인구매 탭과 동일)
const RECEIPT_UPLOAD_BTN_WIDTH = 78;

// 툴바 버튼 최소 높이와 필터 박스 공통 높이
const TOOLBAR_SX = {
  display: "flex",
  alignItems: "stretch",
  gap: 1,
  "& .MuiButton-root": { minHeight: 36, py: 0 },
  "& .MuiOutlinedInput-root": { height: FORM_CONTROL_HEIGHT },
};

// 표 공통 스타일 (개인구매 탭 표와 같은 모양)
const TABLE_WRAP_SX = {
  overflow: "auto",
  border: "1px solid #ddd",
  borderRadius: 1,
  "& table": {
    borderCollapse: "separate",
    width: "max-content",
    minWidth: "100%",
    borderSpacing: 0,
    tableLayout: "fixed",
  },
  "& th, & td": {
    border: "1px solid #686D76",
    textAlign: "center",
    whiteSpace: "nowrap",
    fontSize: "12px",
    padding: "4px",
    boxSizing: "border-box",
  },
  "& th": { backgroundColor: "#f0f0f0", position: "sticky", top: 0, zIndex: 2 },
  "& tfoot td": {
    borderTop: "2px solid #333",
    backgroundColor: "#fafafa",
    position: "sticky",
    bottom: 0,
    zIndex: 2,
    fontWeight: 700,
  },
  "td[contenteditable]": {
    overflowX: "auto",
    overflowY: "hidden",
    msOverflowStyle: "none",
    scrollbarWidth: "none",
  },
  "& td[contenteditable]::-webkit-scrollbar": { display: "none" },
  "& td .MuiInputBase-root": { height: 28, fontSize: 12 },
  "& td .MuiInputBase-input": { padding: "4px 6px" },
};

const colStyle = (size) => ({ width: size, minWidth: size, maxWidth: size });
const formatNumber = (v) =>
  v === "" || v === null || v === undefined ? "" : Number(v).toLocaleString("ko-KR");
const onlyDigits = (v) => String(v ?? "").replace(/[^\d]/g, "");
// 카드번호 전체 표시 (0000-0000-0000-0000, 본사 법인카드 탭과 동일)
const formatCardNoFull = (digits) => {
  const d = onlyDigits(digits).slice(0, 16);
  return [d.slice(0, 4), d.slice(4, 8), d.slice(8, 12), d.slice(12, 16)].filter(Boolean).join("-");
};
// 카드번호 가림 표시 (앞4-****-****-뒤4, 본사 법인카드 탭과 동일)
const maskCardNo = (digits) => {
  const d = onlyDigits(digits).slice(0, 16);
  if (!d) return "";
  return `${d.slice(0, 4)}-****-****-${d.slice(Math.max(d.length - 4, 0))}`;
};
// 카드 선택 목록에 보일 이름 (예: 신한카드 / 1234-****-****-5678 · 홍길동 팀장)
const cardLabel = (card) =>
  card
    ? `${card.card_brand || ""} / ${maskCardNo(card.card_no)} · ${
        card.holder_name
          ? `${card.holder_name}${card.holder_position_name ? ` ${card.holder_position_name}` : ""}`
          : "소지자 없음"
      }`.trim()
    : "";
// ZIP 안 파일명에 쓸 수 없는 문자와 점(확장자 오인 방지)을 정리
const safeName = (v) =>
  String(v || "")
    .replace(/[\\/:*?"<>|.]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
// 직접 입력 칸에서 입력 중인 글자 끝이 보이도록 스크롤하는 함수 (개인구매 탭과 동일)
const keepEditableTailVisible = (el) => {
  if (!el) return;
  requestAnimationFrame(() => {
    if (!el || !el.isConnected) return;
    el.scrollLeft = el.scrollWidth;
  });
};
// 빈 입력칸을 클릭하면 크롬이 커서를 칸 맨 위에 그리므로,
// 포커스 동안 줄 높이를 칸 안쪽 높이로 맞춰 커서가 글자 위치(세로 가운데)에 오게 함
const centerEditableCaret = (el) => {
  if (!el) return;
  const cs = window.getComputedStyle(el);
  const inner = el.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  if (inner > 0) el.style.lineHeight = `${inner}px`;
};
const getUserId = () => String(localStorage.getItem("user_id") || "").trim();

// ========================= 메인 컴포넌트 =========================
function EmployeeCorporateCardTab({ active, sharedFilter, onFilterChange }) {
  const now = new Date();
  const isMobileTablet = useMediaQuery("(max-width:1279.95px)");

  // 조회 조건: 연·월(다른 탭과 공유), 팀(""은 전체)
  const [year, setYear] = useState(sharedFilter?.year || now.getFullYear());
  const [month, setMonth] = useState(sharedFilter?.month || now.getMonth() + 1);
  const [team, setTeam] = useState("");

  // 사용내역 행 목록 (isNew: 새 행, __dirty: 수정됨, __file: 새로 고른 영수증 파일)
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  // 직원 법인카드 목록과 카드 소지 직원 후보 목록
  const [cards, setCards] = useState([]);
  const [holders, setHolders] = useState([]);
  // 법인카드관리 모달 열림 여부와 모달 안 편집 중인 카드 행
  const [cardModalOpen, setCardModalOpen] = useState(false);
  const [cardRows, setCardRows] = useState([]);
  // 모달을 열 때의 카드 목록 (바뀐 칸 빨간 글씨 비교용)
  const [origCardRows, setOrigCardRows] = useState([]);
  // 전체 카드번호를 보여 주는 편집 중인 행 번호
  const [cardNoEditingIndex, setCardNoEditingIndex] = useState(null);
  // 영수증 미리보기 상태
  const [viewer, setViewer] = useState({ open: false, index: 0, files: [] });
  // 조회·삭제 후 표를 다시 그리기 위한 키 (직접 입력 칸 내용 초기화용)
  const [renderKey, setRenderKey] = useState(0); // 행 우클릭 삭제 메뉴 상태
  const [ctxMenu, setCtxMenu] = useState({ open: false, mouseX: 0, mouseY: 0, rowIndex: null });

  const cardById = useMemo(() => new Map(cards.map((c) => [String(c.idx), c])), [cards]);
  const holderById = useMemo(() => new Map(holders.map((h) => [String(h.user_id), h])), [holders]);
  const hasDirtyRows = rows.some((r) => r.isNew || r.__dirty);

  // 직원 법인카드 목록과 소지 직원 후보를 불러오는 함수
  const fetchCards = useCallback(async () => {
    const [cardList, holderList] = await Promise.all([
      fetchEmployeeCorporateCardList(),
      fetchEmployeeCorporateCardHolderList(),
    ]);
    setCards(cardList);
    setHolders(holderList);
  }, []);

  // 선택한 연월·팀의 사용내역을 조회하는 함수
  const fetchRows = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await fetchEmployeeCorporateCardPaymentList({ year, month, department: team }));
      setRenderKey((k) => k + 1);
    } catch (e) {
      console.error("직원 법인카드 사용내역 조회 실패:", e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [year, month, team]);

  useEffect(() => {
    fetchCards().catch((e) => console.error("직원 법인카드 목록 조회 실패:", e));
  }, [fetchCards]);

  useEffect(() => {
    fetchRows();
  }, [fetchRows]);

  // 다른 탭과 연·월을 맞추는 처리 (탭이 보일 때 공통 연월을 받고, 이 탭에서 바꾸면 공통값으로 올림)
  const syncedRef = useRef(false);
  useEffect(() => {
    if (!active || !onFilterChange) {
      syncedRef.current = false;
      return;
    }
    if (!syncedRef.current) {
      syncedRef.current = true;
      const s = sharedFilter || {};
      // 저장 안 한 수정이 있으면 이 탭 연월을 유지
      if (s.year && (s.year !== year || s.month !== month) && !hasDirtyRows) {
        setYear(s.year);
        setMonth(s.month);
        return;
      }
    }
    onFilterChange({
      accountId: sharedFilter?.accountId || "",
      year: Number(year),
      month: Number(month),
    });
  }, [active, year, month]); // 공통값은 탭이 보일 때와 이 탭 연월이 바뀔 때만 확인

  // 조회 조건을 바꾸기 전에 저장 안 한 수정이 있으면 확인하는 함수
  const confirmDiscard = async () => {
    if (!hasDirtyRows) return true;
    const result = await Swal.fire({
      title: "저장하지 않은 변경사항이 있습니다.",
      text: "조회 조건을 바꾸면 수정한 내용이 사라집니다. 계속할까요?",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "계속",
      cancelButtonText: "취소",
    });
    return result.isConfirmed;
  };

  // 연·월·팀 선택값을 바꾸는 함수
  const changeFilter = (setter) => async (e) => {
    const value = e.target.value;
    if (await confirmDiscard()) setter(value);
  };

  // 사용내역 셀 값을 바꾸는 함수
  const updateRow = (index, patch) =>
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, ...patch, __dirty: true } : r)));

  // 맨 위에 새 사용내역 행을 추가하는 함수 (결제일자 기본값: 조회 중인 달의 오늘 날짜)
  const addRow = () => {
    const day = Math.min(now.getDate(), new Date(year, month, 0).getDate());
    const paymentDt = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    setRows((prev) => [
      {
        isNew: true,
        client_id: `new-${Date.now()}`,
        payment_dt: paymentDt,
        card_idx: "",
        use_name: "",
        total: "",
        note: "",
      },
      ...prev,
    ]);
  };

  // 직접 입력 칸에서 포커스가 빠질 때 값이 바뀌었으면 행에 반영하는 함수
  const handleCellBlur = (index, key, text) => {
    const next = key === "total" ? onlyDigits(text) : text;
    if (String(rows[index]?.[key] ?? "") !== next) updateRow(index, { [key]: next });
  };

  // 영수증 업로드 전에 결제일자·카드가 입력됐는지 확인하는 함수 (개인구매 탭과 같은 순서)
  const canOpenReceiptFilePicker = (row) => {
    if (!row?.payment_dt) {
      Swal.fire("안내", "업로드 전에 결제일자부터 입력해주세요.", "info");
      return false;
    }
    if (!row?.card_idx) {
      Swal.fire("안내", "카드를 먼저 선택해주세요.", "info");
      return false;
    }
    return true;
  };

  // 고른 영수증 파일을 해당 행에 붙이는 함수 (저장 시 업로드)
  const handleFilePicked = (index, file) => {
    if (file) updateRow(index, { __file: file });
  };

  // 저장된 영수증 한 장을 내려받는 함수
  const downloadReceipt = (path) => {
    const a = document.createElement("a");
    a.href = buildFileDownloadUrl(path);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.download = path.split("/").pop() || "download";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // 행 우클릭 시 삭제 메뉴를 여는 함수
  const openCtxMenu = (e, rowIndex) => {
    e.preventDefault();
    setCtxMenu({ open: true, mouseX: e.clientX, mouseY: e.clientY, rowIndex });
  };
  const closeCtxMenu = () => setCtxMenu((prev) => ({ ...prev, open: false, rowIndex: null }));

  // 수정·추가한 사용내역을 한 건씩 저장하는 함수 (영수증 파일 포함)
  const saveAll = async () => {
    const targets = rows.filter((r) => r.isNew || r.__dirty);
    if (!targets.length) {
      Swal.fire("안내", "저장할 변경사항이 없습니다.", "info");
      return;
    }
    // 모든 항목 필수: 카드·결제일자·사용처·비고·금액·영수증(저장된 파일 또는 저장 전 고른 파일)
    const missingOf = (r) =>
      [
        !r.card_idx && "카드",
        !r.payment_dt && "결제일자",
        !String(r.use_name || "").trim() && "사용처",
        !String(r.note || "").trim() && "비고(사용 목적)",
        !Number(onlyDigits(r.total)) && "금액",
        !r.receipt_image && !r.__file && "영수증",
      ].filter(Boolean);
    const invalid = targets
      .map((r) => ({ r, missing: missingOf(r) }))
      .filter((x) => x.missing.length);
    if (invalid.length) {
      Swal.fire({
        title: "확인",
        icon: "warning",
        html: `모든 항목을 입력해야 저장할 수 있습니다.<br/><br/>${invalid
          .slice(0, 5)
          .map(
            ({ r, missing }) =>
              `${r.payment_dt || "결제일자 없음"} ${String(r.use_name || "").replace(
                /[&<>"']/g,
                (ch) => `&#${ch.charCodeAt(0)};`
              )} : ${missing.join(", ")} 누락`
          )
          .join("<br/>")}${invalid.length > 5 ? `<br/>외 ${invalid.length - 5}건` : ""}`,
      });
      return;
    }

    Swal.fire({ title: "저장 중...", allowOutsideClick: false, didOpen: () => Swal.showLoading() });
    let failCount = 0;
    for (const r of targets) {
      const form = new FormData();
      form.append("sale_id", r.sale_id || "");
      form.append("card_idx", r.card_idx);
      form.append("payment_dt", r.payment_dt);
      form.append("use_name", r.use_name || "");
      form.append("total", onlyDigits(r.total) || "0");
      form.append("note", r.note || "");
      form.append("user_id", getUserId());
      if (r.__file) form.append("file", r.__file);
      try {
        const res = await saveEmployeeCorporateCardPayment(form);
        if (Number(res.data?.code) !== 200) failCount += 1;
      } catch (e) {
        console.error("직원 법인카드 사용내역 저장 실패:", e);
        failCount += 1;
      }
    }
    await fetchRows();
    if (failCount)
      Swal.fire(
        "일부 실패",
        `${targets.length}건 중 ${failCount}건을 저장하지 못했습니다.`,
        "error"
      );
    else Swal.fire("완료", "저장했습니다.", "success");
  };

  // 우클릭한 사용내역 한 건을 삭제하는 함수 (새 행은 화면에서만 제거)
  const deleteRow = async () => {
    const index = ctxMenu.rowIndex;
    closeCtxMenu();
    const row = rows[index];
    if (!row) return;
    if (row.isNew) {
      setRows((prev) => prev.filter((_, i) => i !== index));
      setRenderKey((k) => k + 1);
      return;
    }
    const result = await Swal.fire({
      title: "삭제할까요?",
      text: `${row.payment_dt} ${row.use_name || ""} ${formatNumber(row.total)}원`,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "삭제",
      cancelButtonText: "취소",
      confirmButtonColor: "#e53935",
    });
    if (!result.isConfirmed) return;
    try {
      const res = await deleteEmployeeCorporateCardPayment({
        sale_id: row.sale_id,
        user_id: getUserId(),
      });
      if (Number(res.data?.code) !== 200) throw new Error(res.data?.message);
      setRows((prev) => prev.filter((_, i) => i !== index));
      setRenderKey((k) => k + 1);
    } catch (e) {
      console.error("직원 법인카드 사용내역 삭제 실패:", e);
      Swal.fire("오류", "삭제하지 못했습니다.", "error");
    }
  };

  // 저장된 영수증이 있는 행 목록 (미리보기·ZIP 다운로드 대상)
  const receiptRows = useMemo(() => rows.filter((r) => !r.isNew && r.receipt_image), [rows]);

  // 영수증 미리보기를 여는 함수
  const openViewer = (row) => {
    const files = receiptRows.map((r) => ({
      path: r.receipt_image,
      url: buildCorpCardFilePreviewUrl(r.receipt_image),
      name: `${teamLabel(r.department)} ${r.holder_name || ""} ${r.payment_dt} ${
        r.use_name || ""
      }`.trim(),
      kind: isCorpCardPdfFile(r.receipt_image) ? "pdf" : "image",
    }));
    const index = receiptRows.findIndex((r) => r.sale_id === row.sale_id);
    setViewer({ open: true, index: Math.max(index, 0), files });
  };

  // 저장 전 고른 영수증 파일을 미리보기로 여는 함수
  // ponytail: 미리보기용 blob URL은 해제하지 않음, 파일이 많아지면 닫을 때 revoke
  const openPickedFileViewer = (file) => {
    setViewer({
      open: true,
      index: 0,
      files: [
        {
          path: file.name,
          url: URL.createObjectURL(file),
          name: file.name,
          kind: file.type === "application/pdf" ? "pdf" : "image",
        },
      ],
    });
  };

  // 저장 전 고른 영수증 파일을 그대로 내려받는 함수
  const downloadPickedFile = (file) => {
    const url = URL.createObjectURL(file);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // 조회한 달의 영수증을 팀별 폴더로 묶어 ZIP으로 내려받는 함수
  // 파일명: 결제일_소지직원_사용처_금액원 (확장자는 다운로드 응답 기준)
  const downloadAllReceipts = async () => {
    if (!receiptRows.length) {
      Swal.fire("안내", "내려받을 영수증이 없습니다.", "info");
      return;
    }
    const ym = `${year}${String(month).padStart(2, "0")}`;
    const zipName = `직원법인카드_영수증_${ym}_${team ? teamLabel(team) : "전체"}.zip`;

    // 사용자 클릭 직후에 저장 위치를 먼저 고름 (지원 브라우저만)
    let fileHandle = null;
    if (window.isSecureContext && window.showSaveFilePicker) {
      try {
        fileHandle = await window.showSaveFilePicker({
          suggestedName: zipName,
          types: [{ description: "ZIP 파일", accept: { "application/zip": [".zip"] } }],
        });
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }

    const total = receiptRows.length;
    let done = 0;
    Swal.fire({
      title: "다운로드 중...",
      text: `0 / ${total} 처리 중...`,
      allowOutsideClick: false,
      showConfirmButton: false,
      didOpen: () => Swal.showLoading(),
    });

    const zip = new JSZip();
    const usedNames = new Set();
    let added = 0;
    const CONCURRENCY = 8;
    for (let i = 0; i < receiptRows.length; i += CONCURRENCY) {
      const chunk = receiptRows.slice(i, i + CONCURRENCY);
      const results = await Promise.allSettled(
        chunk.map(async (r) => ({
          r,
          file: await fetchDownloadFile(buildFileDownloadUrl(r.receipt_image)),
        }))
      );
      results.forEach((result) => {
        done += 1;
        if (result.status !== "fulfilled") {
          console.warn("영수증 추가 실패 (건너뜀):", result.reason);
          return;
        }
        const { r, file } = result.value;
        const folder = safeName(teamLabel(r.department)) || "팀 미지정";
        const base = [
          r.payment_dt,
          safeName(r.holder_name),
          safeName(r.use_name),
          `${formatNumber(r.total)}원`,
        ]
          .filter(Boolean)
          .join("_");
        const resolved = resolveDownloadFileName(base, { path: r.receipt_image, ...file });
        // 같은 폴더에 같은 이름이 있으면 (2), (3)을 붙임
        let name = resolved;
        for (let n = 2; usedNames.has(`${folder}/${name}`); n += 1) {
          const dot = resolved.lastIndexOf(".");
          name =
            dot > 0
              ? `${resolved.slice(0, dot)} (${n})${resolved.slice(dot)}`
              : `${resolved} (${n})`;
        }
        usedNames.add(`${folder}/${name}`);
        zip.folder(folder).file(name, file.blob);
        added += 1;
      });
      Swal.update({ text: `${done} / ${total} 처리 중...`, showConfirmButton: false });
      Swal.showLoading();
    }

    if (!added) {
      Swal.fire("안내", "내려받을 수 있는 영수증이 없습니다.", "info");
      return;
    }
    const blob = await zip.generateAsync({ type: "blob" });
    Swal.close();

    if (fileHandle) {
      try {
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
        Swal.fire("완료", `영수증 ${added}건을 저장했습니다.`, "success");
        return;
      } catch (error) {
        console.error("zip 파일 저장 실패:", error);
      }
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = zipName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 3000);
    Swal.fire("완료", `영수증 ${added}건 다운로드를 시작했습니다.`, "success");
  };

  // ========================= 법인카드관리 모달 =========================

  // 모달을 열면서 현재 카드 목록을 편집용으로 복사하는 함수
  const openCardModal = () => {
    setCardRows(cards.map((c) => ({ ...c })));
    setOrigCardRows(cards.map((c) => ({ ...c })));
    setCardModalOpen(true);
  };

  // 모달 안 카드 행 값을 바꾸는 함수
  const updateCardRow = (index, patch) =>
    setCardRows((prev) =>
      prev.map((c, i) => (i === index ? { ...c, ...patch, __dirty: true } : c))
    );

  // 수정·추가한 카드를 저장하는 함수
  const saveCards = async () => {
    const targets = cardRows.filter((c) => c.__dirty);
    if (!targets.length) {
      setCardModalOpen(false);
      return;
    }
    if (targets.some((c) => !c.card_brand || !onlyDigits(c.card_no) || !c.holder_user_id)) {
      Swal.fire("경고", "카드사, 카드번호, 소지 직원은 필수입니다.", "warning");
      return;
    }
    try {
      const userId = getUserId();
      await saveEmployeeCorporateCards(
        targets.map((c) => ({
          idx: c.idx || "",
          card_brand: c.card_brand || "",
          card_no: onlyDigits(c.card_no),
          holder_user_id: c.holder_user_id,
          del_yn: c.del_yn || "N",
          user_id: userId,
        }))
      );
      await fetchCards();
      setCardModalOpen(false);
      Swal.fire("완료", "법인카드를 저장했습니다.", "success");
    } catch (e) {
      console.error("직원 법인카드 저장 실패:", e);
      Swal.fire("오류", "법인카드를 저장하지 못했습니다.", "error");
    }
  };

  // ========================= 화면 =========================
  const totalSum = rows.reduce((sum, r) => sum + Number(onlyDigits(r.total) || 0), 0);

  return (
    <MDBox
      sx={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        height: isMobileTablet ? "auto" : "100%",
      }}
    >
      {/* 조회 조건 및 버튼 툴바 영역 */}
      <MDBox pb={1} sx={{ backgroundColor: "#ffffff", borderBottom: "1px solid #eee" }}>
        <Box
          sx={{
            ...TOOLBAR_SX,
            flexWrap: isMobileTablet ? "wrap" : "nowrap",
            justifyContent: "flex-end",
          }}
        >
          {/* 조회 중인 연월·팀의 영수증을 ZIP으로 내려받는 버튼 (툴바 줄 왼쪽 끝) */}
          <MDButton
            variant="gradient"
            color="info"
            onClick={downloadAllReceipts}
            sx={{ minWidth: 150, mr: isMobileTablet ? 0 : "auto" }}
          >
            영수증 전체 다운로드
          </MDButton>

          <Select
            size="small"
            value={team}
            onChange={changeFilter(setTeam)}
            displayEmpty
            sx={{ minWidth: 130 }}
          >
            <MenuItem value="">전체 팀</MenuItem>
            {TEAM_OPTIONS.map((t) => (
              <MenuItem key={t.value} value={t.value}>
                {t.label}
              </MenuItem>
            ))}
          </Select>

          <Select
            size="small"
            value={year}
            onChange={changeFilter((v) => setYear(Number(v)))}
            sx={{ minWidth: 110 }}
          >
            {Array.from({ length: 10 }, (_, i) => now.getFullYear() - 5 + i).map((y) => (
              <MenuItem key={y} value={y}>
                {y}년
              </MenuItem>
            ))}
          </Select>

          <Select
            size="small"
            value={month}
            onChange={changeFilter((v) => setMonth(Number(v)))}
            sx={{ minWidth: 90 }}
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <MenuItem key={m} value={m}>
                {m}월
              </MenuItem>
            ))}
          </Select>

          <MDButton
            color="info"
            onClick={async () => (await confirmDiscard()) && fetchRows()}
            sx={{ minWidth: 80 }}
          >
            조회
          </MDButton>
          <MDButton color="info" onClick={addRow} sx={{ minWidth: 90 }}>
            행추가
          </MDButton>
          <MDButton color="info" onClick={saveAll} sx={{ minWidth: 80 }}>
            저장
          </MDButton>
          <MDButton variant="gradient" color="info" onClick={openCardModal} sx={{ minWidth: 120 }}>
            법인카드관리
          </MDButton>
        </Box>
      </MDBox>

      {/* 직원 법인카드 사용내역 표 영역 */}
      <MDBox sx={{ ...TABLE_WRAP_SX, flex: 1, minHeight: 300, mt: 1.5, position: "relative" }}>
        {loading && (
          <MDBox sx={{ position: "absolute", inset: 0, zIndex: 5, backgroundColor: "white" }}>
            <LoadingScreen />
          </MDBox>
        )}
        <table key={`employee-card-${renderKey}`}>
          <thead>
            <tr>
              {COLUMNS.map((c) => (
                <th key={c.key} style={colStyle(c.size)}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={COLUMNS.length} style={{ textAlign: "center", padding: "12px" }}>
                  데이터가 없습니다. 조회 조건을 선택한 후 [조회] 버튼을 눌러주세요.
                </td>
              </tr>
            ) : (
              rows.map((row, index) => {
                // 새로 고른 카드 기준으로 팀·소지 직원 표시, 저장된 행은 저장 당시 값 표시
                const card = cardById.get(String(row.card_idx));
                const changed = row.isNew || row.__dirty;
                const dept = changed ? card?.department : row.department;
                const holderName = changed ? card?.holder_name : row.holder_name;
                // 사용 중인 카드 + 이 행에 이미 지정된 카드(중지됐어도 표시)
                const cardOptions = cards.filter(
                  (c) => c.del_yn !== "Y" || String(c.idx) === String(row.card_idx)
                );
                return (
                  <tr
                    key={row.sale_id || row.client_id}
                    style={{ background: "white" }}
                    onContextMenu={(e) => openCtxMenu(e, index)}
                  >
                    <td style={colStyle(280)}>
                      <Select
                        size="small"
                        fullWidth
                        displayEmpty
                        value={
                          row.card_idx === undefined || row.card_idx === null
                            ? ""
                            : String(row.card_idx)
                        }
                        onChange={(e) => updateRow(index, { card_idx: e.target.value })}
                        onClick={(ev) => ev.stopPropagation()}
                        sx={{
                          fontSize: 12,
                          height: 25,
                          "& .MuiSelect-select": { color: changed ? "red" : "black" },
                          "& .MuiSvgIcon-root": { color: changed ? "red" : "black" },
                        }}
                      >
                        <MenuItem value="">
                          <em>카드 선택</em>
                        </MenuItem>
                        {cardOptions.map((c) => (
                          <MenuItem key={c.idx} value={String(c.idx)} sx={{ fontSize: 12 }}>
                            {cardLabel(c)}
                          </MenuItem>
                        ))}
                      </Select>
                    </td>
                    <td style={colStyle(125)}>
                      <KoreanDateField
                        size="small"
                        fullWidth
                        value={row.payment_dt || ""}
                        onClick={(ev) => ev.stopPropagation()}
                        onChange={(e) => updateRow(index, { payment_dt: e.target.value })}
                        sx={{
                          "& input": {
                            fontSize: 12,
                            height: 14,
                            padding: "6px 8px",
                            color: changed ? "red" : "black",
                            // 공통 날짜칸 CSS(space-between)를 덮어 날짜 글자를 가운데로
                            justifyContent: "center !important",
                          },
                          // 달력 아이콘을 (요일) 글자에서 조금 오른쪽으로 띄움
                          "& input::-webkit-calendar-picker-indicator": { marginLeft: "6px" },
                        }}
                        inputProps={{ style: { textAlign: "center" } }}
                      />
                    </td>
                    {/* 팀·소지 직원: 고른 카드의 소지 직원 기준 (직접 수정 불가) */}
                    <td style={colStyle(100)}>{teamLabel(dept)}</td>
                    <td style={colStyle(90)}>{holderName || ""}</td>
                    {/* 사용처·비고·금액: 셀을 눌러 바로 입력 */}
                    {[
                      ["use_name", 150, row.use_name],
                      ["note", 220, row.note],
                      ["total", 110, formatNumber(onlyDigits(row.total))],
                    ].map(([key, size, val]) => (
                      <td
                        key={key}
                        contentEditable
                        suppressContentEditableWarning
                        style={{
                          ...colStyle(size),
                          color: changed ? "red" : "black",
                          imeMode: key === "use_name" ? "active" : undefined,
                        }}
                        lang={key === "use_name" ? "ko" : undefined}
                        spellCheck={key === "use_name" ? false : undefined}
                        data-korean-input={key === "use_name" ? "true" : undefined}
                        onFocus={(e) => {
                          centerEditableCaret(e.currentTarget);
                          keepEditableTailVisible(e.currentTarget);
                        }}
                        onInput={(e) => keepEditableTailVisible(e.currentTarget)}
                        onClick={(e) => e.stopPropagation()}
                        onBlur={(e) => {
                          e.currentTarget.style.lineHeight = "";
                          const text = e.currentTarget.innerText.trim();
                          if (key === "total")
                            e.currentTarget.innerText = formatNumber(onlyDigits(text));
                          handleCellBlur(index, key, text);
                        }}
                      >
                        {val || ""}
                      </td>
                    ))}
                    {/* 영수증 다운로드·미리보기·업로드 칸 (새 파일은 저장 시 업로드) */}
                    <td style={colStyle(180)}>
                      <Box
                        sx={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          gap: 0.5,
                          width: "100%",
                          flexWrap: "wrap",
                        }}
                      >
                        <input
                          type="file"
                          accept="image/*,application/pdf"
                          id={`employee-receipt-${row.sale_id || row.client_id}`}
                          style={{ display: "none" }}
                          onClick={(e) => {
                            e.currentTarget.value = "";
                          }}
                          onChange={(e) => {
                            handleFilePicked(index, e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                        {/* 저장된 영수증 또는 저장 전 고른 파일이 있으면 다운로드·미리보기 아이콘 표시 */}
                        {(row.__file || (!row.isNew && row.receipt_image)) && (
                          <>
                            <Tooltip title="다운로드">
                              <IconButton
                                size="small"
                                sx={{ color: changed ? "red" : "#1e88e5" }}
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  if (row.__file) downloadPickedFile(row.__file);
                                  else downloadReceipt(row.receipt_image);
                                }}
                              >
                                <DownloadIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title="미리보기(창)">
                              <IconButton
                                size="small"
                                sx={{ color: changed ? "red" : "#1e88e5" }}
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  if (row.__file) openPickedFileViewer(row.__file);
                                  else openViewer(row);
                                }}
                              >
                                <ImageSearchIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </>
                        )}
                        <Tooltip title={row.__file ? row.__file.name : ""}>
                          <label
                            htmlFor={`employee-receipt-${row.sale_id || row.client_id}`}
                            onClick={(ev) => {
                              ev.stopPropagation();
                              if (!canOpenReceiptFilePicker(row)) ev.preventDefault();
                            }}
                          >
                            <MDButton
                              component="span"
                              size="small"
                              color="info"
                              sx={{
                                minWidth: RECEIPT_UPLOAD_BTN_WIDTH,
                                width: RECEIPT_UPLOAD_BTN_WIDTH,
                                px: 0.5,
                                whiteSpace: "nowrap",
                              }}
                            >
                              {row.receipt_image || row.__file ? "재업로드" : "업로드"}
                            </MDButton>
                          </label>
                        </Tooltip>
                      </Box>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          {/* 합계 — 데이터 있을 때만 표시 */}
          {rows.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={6}>합계</td>
                <td>{formatNumber(totalSum)}</td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
      </MDBox>

      {/* 행 우클릭 삭제 메뉴 (다른 탭과 같은 모양) */}
      {ctxMenu.open && (
        <div
          onClick={closeCtxMenu}
          onContextMenu={(e) => {
            e.preventDefault();
            closeCtxMenu();
          }}
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            width: "100vw",
            height: "100vh",
            zIndex: 10000,
          }}
        >
          <div
            style={{
              position: "absolute",
              top: ctxMenu.mouseY,
              left: ctxMenu.mouseX,
              background: "#fff",
              border: "1px solid #ddd",
              borderRadius: 8,
              boxShadow: "0 6px 20px rgba(0,0,0,0.15)",
              minWidth: 140,
              overflow: "hidden",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              style={{
                width: "100%",
                padding: "10px 12px",
                border: "none",
                background: "transparent",
                textAlign: "left",
                cursor: "pointer",
                fontSize: 13,
              }}
              onClick={deleteRow}
            >
              {rows[ctxMenu.rowIndex]?.isNew ? "🗑️ 행 삭제" : "🗑️ 데이터 삭제"}
            </button>
          </div>
        </div>
      )}

      {/* 법인카드관리 모달 (카드사·카드번호·소지 직원·사용 여부) */}
      <Modal open={cardModalOpen} onClose={() => setCardModalOpen(false)}>
        <Box
          sx={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            width: 900,
            bgcolor: "background.paper",
            borderRadius: 2,
            boxShadow: 24,
            p: 3,
            maxHeight: "80vh",
            // 제목·하단 버튼은 고정, 가운데 표만 스크롤
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
        >
          {/* 모달 제목 및 행추가 버튼 영역 */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              mb: 2,
              gap: 1,
            }}
          >
            <Typography variant="h6">법인카드관리</Typography>
            <MDButton
              color="info"
              size="small"
              onClick={() =>
                setCardRows((prev) => [
                  ...prev,
                  {
                    card_brand: DEFAULT_CARD_BRAND,
                    card_no: "",
                    holder_user_id: "",
                    del_yn: "N",
                    __dirty: true,
                  },
                ])
              }
            >
              행추가
            </MDButton>
          </Box>

          {/* 카드 목록 편집 표 (바뀐 칸은 빨간 글씨, 이 영역만 스크롤되고 머리글은 위에 고정) */}
          <Box
            sx={{
              flex: 1,
              minHeight: 0,
              overflowY: "auto",
              overflowX: "hidden",
              // 고정 머리글에도 테두리가 남도록 separate + 오른쪽·아래 테두리 방식
              "& table": {
                width: "100%",
                borderCollapse: "separate",
                borderSpacing: 0,
                borderTop: "1px solid #686D76",
                borderLeft: "1px solid #686D76",
              },
              "& th, & td": {
                borderRight: "1px solid #686D76",
                borderBottom: "1px solid #686D76",
                padding: "6px",
                fontSize: "12px",
                textAlign: "center",
              },
              "& th": {
                background: "#f0f0f0",
                position: "sticky",
                top: 0,
                zIndex: 1,
              },
              // 카드사·카드번호·소지 직원·삭제여부 입력 칸 높이를 36px로 통일
              "& .MuiOutlinedInput-root": { height: 36, fontSize: 12 },
              "& .MuiSelect-select": { display: "flex", alignItems: "center", py: 0 },
              "& .MuiAutocomplete-inputRoot": { py: "0 !important" },
            }}
          >
            <table>
              <thead>
                <tr>
                  <th style={{ width: 180 }}>카드사</th>
                  <th style={{ width: 240 }}>카드번호</th>
                  {/* 소지 직원: 이름 (팀) 으로 함께 표시 */}
                  <th>소지 직원</th>
                  <th style={{ width: 120 }}>삭제여부</th>
                </tr>
              </thead>
              <tbody>
                {cardRows.map((c, i) => {
                  const holder = holderById.get(String(c.holder_user_id)) || null;
                  const orig = origCardRows[i] || {};
                  const isChanged = (key) => String(orig[key] ?? "") !== String(c[key] ?? "");
                  return (
                    <tr key={c.idx || `new-${i}`}>
                      <td style={{ color: isChanged("card_brand") ? "red" : "black" }}>
                        <Select
                          size="small"
                          fullWidth
                          value={c.card_brand || DEFAULT_CARD_BRAND}
                          onChange={(e) => updateCardRow(i, { card_brand: e.target.value })}
                        >
                          {CARD_BRANDS.map((b) => (
                            <MenuItem key={b} value={b}>
                              {b}
                            </MenuItem>
                          ))}
                        </Select>
                      </td>
                      <td style={{ color: isChanged("card_no") ? "red" : "black" }}>
                        <Tooltip title={formatCardNoFull(c.card_no)} arrow>
                          <TextField
                            size="small"
                            fullWidth
                            value={
                              cardNoEditingIndex === i
                                ? formatCardNoFull(c.card_no)
                                : maskCardNo(c.card_no)
                            }
                            onFocus={() => setCardNoEditingIndex(i)}
                            onBlur={() => setCardNoEditingIndex(null)}
                            onChange={(e) =>
                              updateCardRow(i, { card_no: onlyDigits(e.target.value).slice(0, 16) })
                            }
                            placeholder="카드번호 입력"
                            inputProps={{ inputMode: "numeric", maxLength: 19 }}
                          />
                        </Tooltip>
                      </td>
                      <td style={{ color: isChanged("holder_user_id") ? "red" : "black" }}>
                        <Autocomplete
                          size="small"
                          options={holders}
                          value={holder}
                          onChange={(_, h) =>
                            updateCardRow(i, { holder_user_id: h?.user_id || "" })
                          }
                          getOptionLabel={(h) =>
                            `${h.user_name}${
                              h.position_name ? ` ${h.position_name}` : ""
                            } (${teamLabel(h.department)})`
                          }
                          isOptionEqualToValue={(a, b) => a.user_id === b.user_id}
                          renderInput={(params) => (
                            <TextField {...params} placeholder="직원 검색" />
                          )}
                        />
                      </td>
                      <td style={{ color: isChanged("del_yn") ? "red" : "black" }}>
                        <Select
                          size="small"
                          fullWidth
                          value={c.del_yn || "N"}
                          onChange={(e) => updateCardRow(i, { del_yn: e.target.value })}
                        >
                          <MenuItem value="N">N</MenuItem>
                          <MenuItem value="Y">Y</MenuItem>
                        </Select>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Box>

          {/* 하단 취소·저장 버튼 영역 */}
          <Box mt={3} display="flex" justifyContent="flex-end" gap={1}>
            <Button
              variant="contained"
              onClick={() => setCardModalOpen(false)}
              sx={{
                bgcolor: "#e8a500",
                color: "#ffffff",
                "&:hover": { bgcolor: "#e8a500", color: "#ffffff" },
              }}
            >
              취소
            </Button>
            <Button variant="contained" onClick={saveCards} sx={{ color: "#ffffff" }}>
              저장
            </Button>
          </Box>
        </Box>
      </Modal>

      {/* 영수증 미리보기 */}
      <PreviewOverlay
        open={viewer.open}
        files={viewer.files}
        currentIndex={viewer.index}
        onChangeIndex={(index) => setViewer((prev) => ({ ...prev, index }))}
        onClose={() => setViewer((prev) => ({ ...prev, open: false }))}
        anchorX={1 / 2}
      />
    </MDBox>
  );
}

EmployeeCorporateCardTab.propTypes = {
  active: PropTypes.bool,
  sharedFilter: PropTypes.shape({
    accountId: PropTypes.string,
    year: PropTypes.number,
    month: PropTypes.number,
  }),
  onFilterChange: PropTypes.func,
};

export default EmployeeCorporateCardTab;
