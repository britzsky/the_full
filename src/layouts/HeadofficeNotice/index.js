/* eslint-disable react/function-component-definition */
// ── 외부 라이브러리 임포트 ────────────────────────────────────
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { IconButton, Pagination, TextField, useTheme, useMediaQuery } from "@mui/material";
import { Download, Paperclip, RotateCcw, Trash2 } from "lucide-react";
import Swal from "sweetalert2";

// ── 레이아웃 및 공통 컴포넌트 임포트 ─────────────────────────
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import MDBox from "components/MDBox";
import MDButton from "components/MDButton";
import LoadingScreen from "layouts/loading/loadingscreen";

// ── 내부 훅 및 유틸리티 임포트 ───────────────────────────────
import useHeadofficeNoticeData, { FIELD_LARGE_TYPE_OPTIONS, FIELD_MIDDLE_TYPE_MAP, MAX_NOTICE_FILES } from "./data/HeadofficeNoticeData";
import { BoardTabs, BoardGallery, BoardFeed, CommentSection, PostArticle, PostBody, REACTIONS, IMAGE_MARKER_RE, stripImageMarkers } from "./BoardViews";
import PreviewOverlay from "utils/PreviewOverlay";
import { buildFileDownloadUrl } from "utils/fileDownloadUrl";
import { toHeadOfficeDocumentViewUrl } from "utils/headOfficeDocumentImageUtils";
import logo from "assets/images/the-full-logo4.png";
import { KoreanDateField } from "components/KoreanDateInput";
// 입력 요소 공통 높이
import { FORM_CONTROL_HEIGHT } from "utils/formControlSize";

// ── 환경 변수 및 파일 제한 상수 ──────────────────────────────
const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || "http://localhost:8080";
const MAX_CAPTION_LENGTH = 200; // 첨부 이미지 설명 최대 글자 수 (DB VARCHAR(200))
const BOARD_PAGE_SIZE = { NOTICE: 20, SHARE: 20, CREATIVE: 12, FIELD: 20 }; // 공지 표와 창작 갤러리의 한 페이지 글 수

// ── 대분류 옵션 상수 ──────────────────────────────────────────
// DB에는 숫자로 저장, 백엔드 CASE WHEN으로 한글명도 함께 반환됨
// 커뮤니티(3)는 공유게시판으로 옮겨 공지사항 대분류에서는 고를 수 없음
const LARGE_TYPE_OPTIONS = [
  { value: 1, label: "회사소식" },
  { value: 2, label: "업무표준화" },
  { value: 4, label: "업무협조" },
  { value: 5, label: "영업&마케팅" },
];

// ── 대분류별 중분류 매핑 테이블 ───────────────────────────────
const MIDDLE_TYPE_MAP = {
  1: [{ value: 11, label: "전사공지" }, { value: 12, label: "회사규정" }, { value: 13, label: "계정관리" }],
  2: [{ value: 21, label: "본사회의록" }, { value: 22, label: "내부사용양식" }, { value: 23, label: "오리엔테이션" }],
  3: [{ value: 31, label: "아이디어 공유" }, { value: 32, label: "업무노하우" }, { value: 33, label: "지식정보공유" }],
  4: [{ value: 41, label: "기획" }, { value: 42, label: "관리" }, { value: 43, label: "영업" }],
  5: [{ value: 51, label: "신규영업정보" }, { value: 52, label: "마케팅활동" }],
};

// ── 게시판 설정 ───────────────────────────────────────────────
// key: DB board_type 값
// layout: 목록 화면 형태 (table: 표, gallery: 카드 갤러리, feed: 피드)
// canWrite: 글작성 권한 (position 기준), useCategory: 대분류 사용 여부
// largeOptions: 대분류 목록, middleMap: 대분류별 중분류 목록(없으면 중분류 미사용), middleOptional: 중분류를 고르지 않아도 저장 가능, useExpire: 게시 유효일 사용 여부
// showViews: 목록·상세 조회수 표시 여부 (유머게시판은 상세 대신 피드 카드에 화면 노출 기준 조회수 표시)
const BOARDS = {
  NOTICE: {
    label: "공지사항",
    layout: "table",
    useCategory: true,
    largeOptions: LARGE_TYPE_OPTIONS,
    middleMap: MIDDLE_TYPE_MAP,
    useExpire: true,
    showViews: true,
    canWrite: (position) => position <= 4,
    reactions: [],
    emptyText: "공지사항이 없습니다.",
  },
  // 공유게시판: 커뮤니티 중분류(아이디어 공유·업무노하우·지식정보공유)만 고르는 표 형태 게시판
  // 대분류 없이 쓰므로 중분류 목록은 대분류 코드 0 자리에 둠
  SHARE: {
    label: "공유게시판",
    layout: "table",
    useCategory: false,
    middleMap: { 0: MIDDLE_TYPE_MAP[3] },
    useExpire: false,
    showViews: true,
    canWrite: () => true,
    reactions: [],
    emptyText: "공유된 글이 없습니다.",
  },
  CREATIVE: {
    label: "창작게시판",
    layout: "gallery",
    useCategory: false,
    showViews: true,
    canWrite: () => true,
    // 반응 선택창 순서 (작품 감상 위주)
    reactions: [REACTIONS.LOVE, REACTIONS.LIKE, REACTIONS.WOW, REACTIONS.TOUCHED, REACTIONS.EMPATHY, REACTIONS.CHEER, REACTIONS.LAUGH, REACTIONS.SAD],
    emptyText: "아직 올라온 작품이 없습니다. 첫 글을 올려보세요.",
  },
  HUMOR: {
    label: "유머게시판",
    layout: "feed",
    useCategory: false,
    canWrite: () => true,
    // 반응 선택창 순서 (웃겨요가 맨 앞)
    reactions: [REACTIONS.LAUGH, REACTIONS.LIKE, REACTIONS.LOVE, REACTIONS.WOW, REACTIONS.EMPATHY, REACTIONS.CHEER, REACTIONS.TOUCHED, REACTIONS.SAD],
    emptyText: "아직 올라온 글이 없습니다. 첫 글을 올려보세요.",
  },
  // 현장 공지: 본사가 작성하고 현장관리 화면(FieldNoticeTab)에서 현장이 조회만 하는 게시판
  FIELD: {
    label: "현장 공지사항",
    layout: "table",
    useCategory: true,
    largeOptions: FIELD_LARGE_TYPE_OPTIONS,
    middleMap: FIELD_MIDDLE_TYPE_MAP,
    middleOptional: true,
    useExpire: false,
    showViews: true,
    canWrite: (position) => position <= 4,
    reactions: [],
    emptyText: "현장 공지사항이 없습니다.",
  },
};

// ── 본사 공지사항 메인 컴포넌트 ──────────────────────────────
function HeadofficeNotice() {
  // 테마 및 반응형 분기
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md")); // 모바일 여부 (md 미만)
  const location = useLocation(); // 대시보드에서 전달된 state 수신용

  // ── 로그인 사용자 정보 (localStorage 읽기) ───────────────────
  const loginUserId = String(localStorage.getItem("user_id") || "").trim();
  const loginPosition = Number(localStorage.getItem("position") ?? 99);

  // ── 현재 선택한 게시판 (NOTICE | CREATIVE | HUMOR) ───────────
  const [board, setBoard] = useState("NOTICE");
  const boardConf = BOARDS[board];
  const isHumor = board === "HUMOR"; // 제목 없이 본문이나 사진으로 작성할 수 있는 피드형 게시판
  const canPlaceImages = board === "CREATIVE"; // 새 사진 위치 표시를 삽입할 수 있는 게시판
  // 작성·수정·삭제 권한 여부 (공지사항은 position 3 이하, 나머지는 전원)
  const canWrite = boardConf.canWrite(loginPosition);

  // ── 데이터 훅 (상태·API 함수 일괄 구조분해) ─────────────────
  const {
    rows,
    loading,
    detail,
    detailLoading,
    saving,
    noticeFiles,
    loadList,
    loadDetail,
    saveNotice,
    deleteNotice,
    syncNoticeFiles,
    clearNoticeFiles,
    fetchNoticeFiles,
    reorderNoticeFiles,
    saveNoticeFileCaptions,
    toggleReaction,
    logView,
    loadComments,
    saveComment,
    updateComment,
    deleteComment,
    toggleCommentLike,
  } = useHeadofficeNoticeData();

  // 현재 게시판 목록을 다시 조회하는 함수
  const reloadList = useCallback(() => loadList(board), [loadList, board]);

  // 댓글 영역에 넘기는 조회·등록·삭제·좋아요 함수 묶음
  const commentProps = useMemo(
    () => ({ loadComments, saveComment, updateComment, deleteComment, toggleCommentLike }),
    [loadComments, saveComment, updateComment, deleteComment, toggleCommentLike]
  );

  // ── 현재 화면 모드: "list"(목록) | "detail"(상세) | "write"(작성·수정) ──
  const [view, setView] = useState("list");

  // ── 목록 필터 상태 (0 = 전체) ────────────────────────────────
  const [filterLarge, setFilterLarge] = useState(0);   // 대분류 필터 코드
  const [filterMiddle, setFilterMiddle] = useState(0); // 중분류 필터 코드
  const [filterText, setFilterText] = useState("");     // 키워드 검색어
  const [listPage, setListPage] = useState(1);         // 공지사항·창작게시판의 현재 페이지 (1부터)
  const listScrollRef = useRef(null);                  // 페이지 이동 시 맨 위로 올릴 목록 영역

  // ── 작성·수정 폼 입력 상태 ───────────────────────────────────
  const [editIdx, setEditIdx] = useState(null);        // null: 신규 작성, 숫자: 수정 대상 idx
  const [formTitle, setFormTitle] = useState("");       // 공지 제목
  const [formContent, setFormContent] = useState("");   // 공지 본문
  const [formLargeType, setFormLargeType] = useState(0);  // 대분류 코드
  const [formMiddleType, setFormMiddleType] = useState(0); // 중분류 코드
  const [formExpireDt, setFormExpireDt] = useState("");    // 게시 유효일 (YYYY-MM-DD)

  // ── 첨부파일 상태 ─────────────────────────────────────────────
  // pendingFiles: 선택했지만 아직 서버에 미저장된 파일 객체 배열 { file, name, previewUrl }
  // deletedFileOrders: 삭제 예정 기존 파일의 image_order 집합
  const [pendingFiles, setPendingFiles] = useState([]);
  const [deletedFileOrders, setDeletedFileOrders] = useState(new Set());
  const pendingFilesRef = useRef([]);   // 언마운트 시 blob URL 해제용 ref
  const pendingSeqRef = useRef(0);      // 새로 선택한 파일에 붙이는 고유 번호 (순서 변경 key용)
  // attachOrder: 사용자가 끌어서 바꾼 첨부파일 순서 (key 배열, 비어 있으면 기본 순서)
  // dragAttachKey: 지금 끌고 있는 첨부파일 key
  const [attachOrder, setAttachOrder] = useState([]);
  const [dragAttachKey, setDragAttachKey] = useState(null);
  // captionMap: 첨부 이미지 설명 입력값 (key: 첨부 key, 입력하지 않은 파일은 저장된 값 사용)
  const [captionMap, setCaptionMap] = useState({});
  const orderKeysRef = useRef([]);       // 화면에 보이는 첨부 순서 (끌기 이벤트가 연달아 와도 최신 순서 기준으로 계산)
  const contentInputRef = useRef(null);  // 본문 입력창 (사진 위치 표시를 커서 자리에 넣을 때 사용)
  const fileInputRef = useRef(null);    // 파일 선택 input ref
  // ── 미리보기 오버레이 상태 ────────────────────────────────────
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewList, setPreviewList] = useState([]);
  const [previewIndex, setPreviewIndex] = useState(0);

  // pendingFiles 변경 시 ref 동기화 (언마운트 핸들러에서 최신 값 참조)
  useEffect(() => {
    pendingFilesRef.current = pendingFiles;
  }, [pendingFiles]);

  // 컴포넌트 언마운트 시 생성된 blob URL 일괄 해제
  useEffect(() => () => {
    pendingFilesRef.current.forEach((pf) => {
      if (pf.previewUrl) URL.revokeObjectURL(pf.previewUrl);
    });
  }, []);

  // 최초 마운트·게시판 변경 시 해당 게시판 목록 조회
  useEffect(() => {
    reloadList();
  }, [reloadList]);

  // 게시판 탭 변경 처리 (필터 초기화 후 목록 화면으로)
  const handleChangeBoard = useCallback((nextBoard) => {
    setFilterLarge(0);
    setFilterMiddle(0);
    setFilterText("");
    setListPage(1);
    setView("list");
    setBoard(nextBoard);
  }, []);

  // ── 클라이언트 사이드 필터링 ──────────────────────────────────
  // 대분류·중분류·키워드 필터 (API 재호출 없이 로컬 처리)
  const filteredRows = rows.filter((row) => {
    if (filterLarge && Number(row.large_type) !== filterLarge) return false;
    if (filterMiddle && Number(row.middle_type) !== filterMiddle) return false;
    if (filterText.trim()) {
      const keyword = filterText.trim().toLowerCase();
      const title = String(row.title || "").toLowerCase();
      const writer = `${row.user_name || ""}${row.position_name ? ` ${row.position_name}` : ""}`.toLowerCase();
      // 제목 없는 유머 글도 본문 키워드로 찾을 수 있습니다.
      const matchesHumorContent = isHumor && stripImageMarkers(row.content).toLowerCase().includes(keyword);
      if (!title.includes(keyword) && !writer.includes(keyword) && !matchesHumorContent) return false;
    }
    return true;
  });

  // 검색 결과 전체를 기준으로 페이지 수를 계산하고, 표와 갤러리에는 현재 페이지의 글만 전달합니다.
  const pageSize = BOARD_PAGE_SIZE[board];
  const pageCount = pageSize ? Math.max(1, Math.ceil(filteredRows.length / pageSize)) : 1;
  const currentPage = Math.min(listPage, pageCount);
  const pageOffset = pageSize ? (currentPage - 1) * pageSize : 0;
  const pageRows = pageSize ? filteredRows.slice(pageOffset, pageOffset + pageSize) : filteredRows;

  // 새로고침하거나 글을 삭제해 마지막 페이지가 사라지면 현재 페이지를 남은 범위로 맞춥니다.
  useEffect(() => {
    if (!loading && listPage > pageCount) setListPage(pageCount);
  }, [loading, listPage, pageCount]);

  // 검색 조건이나 페이지를 바꾸면 이동한 목록의 첫 글이 바로 보이도록 합니다.
  const changeListPage = (nextPage) => {
    setListPage(nextPage);
    if (listScrollRef.current) listScrollRef.current.scrollTop = 0;
  };

  // ── 상세 화면 열기 (idx로 상세 조회 후 뷰 전환) ────────────
  const openDetail = useCallback(async (idx) => {
    const data = await loadDetail(idx);
    if (!data) {
      Swal.fire({ title: "오류", text: "상세 정보를 불러오지 못했습니다.", icon: "error" });
      return;
    }
    window.history.pushState({ notice: "detail" }, "");
    setView("detail");
  }, [loadDetail]);

  // 대시보드에서 게시판 종류(board)와 글 idx를 state로 전달받은 경우 해당 게시판 탭·상세로 자동 진입
  useEffect(() => {
    const targetBoard = location.state?.board;
    const noticeIdx = location.state?.noticeIdx;
    if (targetBoard && BOARDS[targetBoard]) setBoard(targetBoard);
    if (!targetBoard && !noticeIdx) return;
    if (noticeIdx) openDetail(noticeIdx);
    window.history.replaceState({}, "");
  }, [location.state, openDetail]);

  // ── 작성·수정 폼 열기 (existing: 수정 대상 데이터, null: 신규) ──
  const openWrite = useCallback((existing = null) => {
    pendingFilesRef.current.forEach((pf) => {
      if (pf.previewUrl) URL.revokeObjectURL(pf.previewUrl);
    });
    setPendingFiles([]);
    setDeletedFileOrders(new Set());
    setAttachOrder([]);
    setDragAttachKey(null);
    setCaptionMap({});

    // 신규 작성 시 이전 상세의 첨부파일이 남아있지 않도록 초기화
    if (!existing) clearNoticeFiles();

    if (existing) {
      setEditIdx(existing.idx ?? null);
      setFormTitle(existing.title || "");
      // 예전 유머 글의 사진 위치 표시는 빼고, 입력한 줄바꿈과 중간 빈 줄은 수정 폼에 유지합니다.
      const content = String(existing.content || "");
      setFormContent(isHumor ? content.replace(IMAGE_MARKER_RE, "").trim() : content);
      setFormLargeType(Number(existing.large_type) || 0);
      setFormMiddleType(Number(existing.middle_type) || 0);
      setFormExpireDt(existing.expire_dt || "");
    } else {
      setEditIdx(null);
      setFormTitle("");
      setFormContent("");
      setFormLargeType(0);
      setFormMiddleType(0);
      setFormExpireDt("");
    }
    window.history.pushState({ notice: "write" }, "");
    setView("write");
  }, [clearNoticeFiles, isHumor]);

  // ── 목록 화면 복귀 및 데이터 재조회 ─────────────────────────
  const goList = useCallback(() => {
    setView("list");
    reloadList();
  }, [reloadList]);

  // ── 브라우저 뒤로가기(popstate) 처리 ───────────────────────
  useEffect(() => {
    const handlePopState = () => {
      if (view === "write") {
        // 상세에서 수정에 들어온 경우에는 상세, 유머 피드에서 수정에 들어온 경우에는 목록으로 복귀합니다.
        if (editIdx && !isHumor) {
          setView("detail");
        } else {
          setView("list");
          reloadList();
        }
      } else if (view === "detail") {
        setView("list");
        reloadList();
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [view, editIdx, isHumor, reloadList]);

  // 첨부 이미지 설명 입력값 (입력한 적 없으면 저장된 설명)
  const captionOf = (key, savedCaption) => String(captionMap[key] ?? savedCaption ?? "").trim();

  // ── 저장 처리 (유효성 검사 → API 호출 → 첨부파일 동기화) ───
  const handleSave = async () => {
    if (boardConf.useCategory && !formLargeType) {
      Swal.fire({ title: "확인", text: "대분류를 선택해주세요.", icon: "warning" });
      return;
    }
    if (boardConf.middleMap && !boardConf.middleOptional && !formMiddleType) {
      Swal.fire({ title: "확인", text: "중분류를 선택해주세요.", icon: "warning" });
      return;
    }
    if (!isHumor && !formTitle.trim()) {
      Swal.fire({ title: "확인", text: "제목을 입력해주세요.", icon: "warning" });
      return;
    }
    // 유머는 본문이나 사진 중 하나가 필요합니다. 삭제 예약한 사진은 첨부 개수에서 제외됩니다.
    const content = isHumor ? formContent.replace(IMAGE_MARKER_RE, "").trim() : formContent.trim();
    if (!content && !(isHumor && representativeKey)) {
      Swal.fire({ title: "확인", text: isHumor ? "내용을 입력하거나 사진을 첨부해주세요." : "내용을 입력해주세요.", icon: "warning" });
      return;
    }

    const confirm = await Swal.fire({
      title: editIdx ? "수정하시겠습니까?" : "등록하시겠습니까?",
      icon: "question",
      showCancelButton: true,
      confirmButtonText: editIdx ? "수정" : "등록",
      cancelButtonText: "취소",
    });
    if (!confirm.isConfirmed) return;

    // 저장·첨부파일 업로드 진행 중 로딩 팝업 (완료/실패 팝업이 뜨면 자동으로 교체됨)
    Swal.fire({
      title: editIdx ? "수정 중 입니다." : "등록 중 입니다.",
      text: "잠시만 기다려 주세요...",
      allowOutsideClick: false,
      allowEscapeKey: false,
      didOpen: () => Swal.showLoading(),
    });

    // 본문에 배치한 사진은 삭제 예약 파일을 제외한 최종 첨부 순번과 맞춰 저장합니다.
    let finalContent = content;
    if (!isHumor) {
      const finalPosMap = {};
      let nextPos = 0;
      orderedAttachments.forEach((a, i) => {
        const removed = a.saved && deletedFileOrders.has(Number(a.saved.image_order));
        finalPosMap[i + 1] = removed ? null : (nextPos += 1);
      });
      finalContent = renumberImageMarkers(content, finalPosMap).trim();
    }

    const result = await saveNotice({
      editIdx,
      boardType: board,
      title: formTitle.trim(),
      content: finalContent,
      largeType: boardConf.useCategory ? formLargeType : null,
      middleType: (boardConf.middleMap && formMiddleType) || null,
      expireDt: (boardConf.useExpire && formExpireDt) || "2099-12-31",
      userId: loginUserId,
    });

    if (!result?.ok) {
      Swal.fire({ title: "실패", text: "저장 중 오류가 발생했습니다.", icon: "error" });
      return;
    }

    // 첨부파일 동기화: 삭제 대상 제거 + 신규 파일 업로드
    let uploadedOrders = [];
    if ((pendingFiles.length > 0 || deletedFileOrders.size > 0) && result.idx) {
      const synced = await syncNoticeFiles({
        noticeIdx: result.idx,
        pendingFiles,
        pendingCaptions: pendingFiles.map((pf) => captionOf(`pending-${pf.id}`, "")),
        deletedFileOrders,
        existingFiles: noticeFiles,
      });
      uploadedOrders = synced?.uploadedOrders || [];
    }

    // 저장된 이미지 중 설명을 바꾼 파일만 저장 (순서 변경 전 image_order 기준)
    const changedCaptions = noticeFiles
      .filter((f) => !deletedFileOrders.has(Number(f.image_order)))
      .filter((f) => captionOf(`saved-${f.image_order}`, f.image_caption) !== String(f.image_caption || "").trim())
      .map((f) => ({ image_order: Number(f.image_order), caption: captionOf(`saved-${f.image_order}`, f.image_caption) }));
    if (changedCaptions.length > 0 && result.idx) {
      await saveNoticeFileCaptions({ noticeIdx: result.idx, captions: changedCaptions });
    }

    // 끌어서 바꾼 첨부파일 순서 반영 (화면 순서대로 서버 image_order를 1부터 다시 매김)
    if (attachOrder.length > 0 && result.idx) {
      const finalOrders = orderedAttachments
        .filter((a) => !(a.saved && deletedFileOrders.has(Number(a.saved.image_order))))
        .map((a) => (a.saved ? Number(a.saved.image_order) : uploadedOrders[pendingFiles.indexOf(a.pending)]))
        .filter((order) => Number.isFinite(order));
      if (finalOrders.length > 1) {
        await reorderNoticeFiles({ noticeIdx: result.idx, orders: finalOrders });
      }
    }

    await Swal.fire({
      title: "저장",
      text: editIdx ? "수정되었습니다." : "등록되었습니다.",
      icon: "success",
      confirmButtonText: "확인",
    });
    goList();
  };

  // ── 삭제 처리 (확인 팝업 → API 호출 → 목록 복귀) ───────────
  const handleDelete = async (idx) => {
    const result = await Swal.fire({
      title: "삭제하시겠습니까?",
      text: "삭제 후 복구할 수 없습니다.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "삭제",
      cancelButtonText: "취소",
      confirmButtonColor: "#d32f2f",
    });
    if (!result.isConfirmed) return;

    const ok = await deleteNotice({ idx, userId: loginUserId });
    if (!ok) {
      Swal.fire({ title: "실패", text: "삭제 중 오류가 발생했습니다.", icon: "error" });
      return;
    }

    await Swal.fire({ title: "삭제", text: "삭제되었습니다.", icon: "success", confirmButtonText: "확인" });
    goList();
  };

  // ── 첨부파일 선택 핸들러 (최대 개수 초과 방지) ──────────────
  const handleSelectFiles = useCallback((fileList) => {
    const existingCount = (noticeFiles.length - deletedFileOrders.size) + pendingFiles.length;
    const available = MAX_NOTICE_FILES - existingCount;
    if (available <= 0) {
      Swal.fire(`첨부 파일은 최대 ${MAX_NOTICE_FILES}개까지 등록 가능합니다.`, "", "warning");
      return;
    }
    const files = Array.from(fileList || []).slice(0, available);
    const newPending = files.map((f) => ({
      id: (pendingSeqRef.current += 1),
      file: f,
      name: f.name,
      previewUrl: URL.createObjectURL(f),
    }));
    setPendingFiles((prev) => [...prev, ...newPending]);
  }, [noticeFiles, deletedFileOrders, pendingFiles]);

  // 작성 화면 전체에서 드롭한 파일을 첨부파일 목록에 추가하는 함수
  const handleDropFiles = useCallback((e) => {
    const hasFiles = Array.from(e.dataTransfer?.types || []).includes("Files");
    if (!hasFiles) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.dataTransfer?.files?.length) return;
    handleSelectFiles(e.dataTransfer.files);
  }, [handleSelectFiles]);

  // 브라우저가 드롭 파일을 직접 열지 않도록 작성 화면 드래그 동작을 처리하는 함수
  const handleDragOverFiles = useCallback((e) => {
    const hasFiles = Array.from(e.dataTransfer?.types || []).includes("Files");
    if (!hasFiles) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
  }, []);

  // 신규 선택 파일 제거 (blob URL 해제 포함)
  const handleRemovePending = useCallback((id) => {
    // 지운 파일의 [사진 N]은 본문에서 빼고, 뒤 번호는 한 칸씩 당김
    const keys = orderKeysRef.current;
    const removedPos = keys.indexOf(`pending-${id}`) + 1;
    if (removedPos > 0) {
      const mapping = {};
      keys.forEach((_, i) => {
        const pos = i + 1;
        mapping[pos] = pos === removedPos ? null : pos > removedPos ? pos - 1 : pos;
      });
      orderKeysRef.current = keys.filter((k) => k !== `pending-${id}`);
      if (!isHumor) setFormContent((c) => renumberImageMarkers(c, mapping));
    }
    setPendingFiles((prev) => {
      const removed = prev.find((pf) => pf.id === id);
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl);
      return prev.filter((pf) => pf.id !== id);
    });
  }, [isHumor]);

  // ── 작성 화면 첨부파일 순서 ───────────────────────────────────
  // 기본 순서: 저장된 파일(image_order 순) → 새로 선택한 파일(선택 순)
  const allAttachKeys = useMemo(
    () => [
      ...noticeFiles.map((f) => `saved-${f.image_order}`),
      ...pendingFiles.map((pf) => `pending-${pf.id}`),
    ],
    [noticeFiles, pendingFiles]
  );

  // 화면에 그릴 첨부파일 목록 (사용자가 바꾼 순서 우선, 새로 추가된 파일은 맨 뒤)
  const orderedAttachments = useMemo(() => {
    const byKey = new Map([
      ...noticeFiles.map((f) => [`saved-${f.image_order}`, { key: `saved-${f.image_order}`, saved: f }]),
      ...pendingFiles.map((pf) => [`pending-${pf.id}`, { key: `pending-${pf.id}`, pending: pf }]),
    ]);
    return mergeAttachOrder(attachOrder, allAttachKeys).map((k) => byKey.get(k));
  }, [noticeFiles, pendingFiles, attachOrder, allAttachKeys]);

  orderKeysRef.current = orderedAttachments.map((a) => a.key);

  // 끌고 있는 첨부파일을 to 자리로 옮기는 함수
  // - 본문의 [사진 N] 번호도 바뀐 순번에 맞춰 함께 고침
  const moveAttachmentTo = useCallback((key, to) => {
    const prevKeys = orderKeysRef.current;
    const from = prevKeys.indexOf(key);
    if (from < 0 || from === to || to < 0 || to >= prevKeys.length) return;
    const nextKeys = [...prevKeys];
    nextKeys.splice(from, 1);
    nextKeys.splice(to, 0, key);
    const mapping = {};
    prevKeys.forEach((k, i) => {
      mapping[i + 1] = nextKeys.indexOf(k) + 1;
    });
    orderKeysRef.current = nextKeys;
    setAttachOrder(nextKeys);
    if (!isHumor) setFormContent((c) => renumberImageMarkers(c, mapping));
  }, [isHumor]);

  // 첨부 이미지의 [사진 N] 표시를 본문 커서 자리에 넣는 함수 (사진은 한 줄을 따로 차지)
  const insertImageMarker = useCallback((pos) => {
    const input = contentInputRef.current;
    const marker = `[사진 ${pos}]`;
    setFormContent((c) => {
      const start = input ? input.selectionStart ?? c.length : c.length;
      const end = input ? input.selectionEnd ?? start : start;
      const before = c.slice(0, start);
      const after = c.slice(end);
      const head = before && !before.endsWith("\n") ? "\n" : "";
      const tail = after.startsWith("\n") ? "" : "\n";
      const next = `${before}${head}${marker}${tail}${after}`;
      const caret = (before + head + marker + tail).length;
      requestAnimationFrame(() => {
        if (!input) return;
        input.focus();
        input.setSelectionRange(caret, caret);
      });
      return next;
    });
  }, []);

  // 목록 대표 이미지가 될 첨부파일 key (삭제 예약 제외, 첫 번째 이미지)
  const representativeKey = useMemo(() => {
    const first = orderedAttachments.find((a) =>
      a.saved
        ? !deletedFileOrders.has(Number(a.saved.image_order)) && getNoticeFileKind(a.saved.image_name) === "image"
        : getNoticeFileKind(a.pending.name) === "image"
    );
    return first?.key ?? null;
  }, [orderedAttachments, deletedFileOrders]);

  // 기존 파일 삭제 예약 토글 (재클릭 시 복원)
  const handleToggleDeleteFile = useCallback((imageOrder) => {
    setDeletedFileOrders((prev) => {
      const next = new Set(prev);
      if (next.has(imageOrder)) next.delete(imageOrder);
      else next.add(imageOrder);
      return next;
    });
  }, []);

  // ── 상세 뷰 미리보기 목록 (저장된 파일 중 미리보기 가능한 항목) ──
  const detailPreviewList = useMemo(() =>
    noticeFiles
      .map((f) => ({
        key: `saved-${f.image_order}`,
        url: `${API_BASE_URL}${f.image_path}`,
        name: f.image_name || "",
        kind: getNoticeFileKind(f.image_name),
      }))
      .filter((f) => ["image", "pdf", "excel"].includes(f.kind) && !!f.url),
    [noticeFiles]
  );

  // ── 작성 뷰 미리보기 목록 (화면에 보이는 첨부 순서, 삭제 예약 제외) ──
  const writePreviewList = useMemo(() =>
    orderedAttachments
      .filter((a) => !(a.saved && deletedFileOrders.has(Number(a.saved.image_order))))
      .map((a) => (a.saved
        ? {
          key: a.key,
          url: `${API_BASE_URL}${a.saved.image_path}`,
          name: a.saved.image_name || "",
          kind: getNoticeFileKind(a.saved.image_name),
        }
        : {
          key: a.key,
          url: a.pending.previewUrl || "",
          name: a.pending.name,
          kind: getNoticeFileKind(a.pending.name),
        }))
      .filter((f) => ["image", "pdf", "excel"].includes(f.kind) && !!f.url),
    [orderedAttachments, deletedFileOrders]
  );

  // 미리보기 오버레이 열기 (파일 key 기준으로 초기 인덱스 결정)
  const openPreview = useCallback((key, list) => {
    if (!list.length) return;
    const idx = list.findIndex((f) => f.key === key);
    setPreviewList(list);
    setPreviewIndex(idx >= 0 ? idx : 0);
    setPreviewOpen(true);
  }, []);

  // 유머 카드가 조회한 사진을 공통 미리보기 형식으로 넘기고, 선택한 사진부터 엽니다.
  const openPostImages = useCallback((startKey, images) => {
    openPreview(startKey, images.map(({ key, url, name }) => ({ key, url, name, kind: "image" })));
  }, [openPreview]);

  // 좋아요·웃겨요 반응 버튼 처리
  const handleToggleReaction = useCallback(async (row, reactionType) => {
    const ok = await toggleReaction({ idx: row.idx, reactionType });
    if (!ok) Swal.fire({ title: "실패", text: "반응을 저장하지 못했습니다.", icon: "error" });
  }, [toggleReaction]);

  // 피드에서 본인 글 수정 시 상세(첨부파일 포함)를 먼저 불러온 뒤 작성 화면으로 이동
  const handleEditFromFeed = useCallback(async (idx) => {
    const data = await loadDetail(idx);
    if (!data) {
      Swal.fire({ title: "오류", text: "글 정보를 불러오지 못했습니다.", icon: "error" });
      return;
    }
    openWrite(data);
  }, [loadDetail, openWrite]);

  // ── 화면 렌더링 분기 ──────────────────────────────────────────
  const renderContent = () => {
    if (loading || detailLoading) return <LoadingScreen />;

    // ──────────────────────────────────────────────────────────
    // 목록 뷰
    // - 대분류·중분류 필터 + 전체 공지사항 테이블
    // - 권한자(canWrite)에게만 글작성 버튼 노출
    // ──────────────────────────────────────────────────────────
    if (view === "list") {
      return (
        <MDBox sx={{ display: "flex", flexDirection: "column", height: "100%", ...selectableAreaSx }}>
          {/* 게시판 선택 탭 (고정 영역) */}
          <BoardTabs boards={BOARDS} value={board} onChange={handleChangeBoard} />

          {/* 필터 + 버튼 1행 (고정 영역) */}
          <MDBox
            pt={1} pb={1} px={1}
            sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, flexWrap: "wrap", flexShrink: 0, borderBottom: "1px solid #e8ecf0", background: "#fff" }}
          >
            {/* 좌측: 대분류 필터(공지사항·현장 공지사항) + 중분류 필터(공지사항·공유게시판·현장 공지사항) + 건수 */}
            <MDBox sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
              {boardConf.useCategory && (
                <select
                  value={filterLarge}
                  onChange={(e) => {
                    setFilterLarge(Number(e.target.value));
                    setFilterMiddle(0);
                    changeListPage(1);
                  }}
                  style={filterSelectSx}
                >
                  <option value={0}>전체 대분류</option>
                  {boardConf.largeOptions.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
              )}
              {boardConf.middleMap && (
                <>
                  <select
                    value={filterMiddle}
                    onChange={(e) => {
                      setFilterMiddle(Number(e.target.value));
                      changeListPage(1);
                    }}
                    style={{ ...filterSelectSx, opacity: boardConf.middleMap[filterLarge] ? 1 : 0.5 }}
                    disabled={!boardConf.middleMap[filterLarge]}
                  >
                    <option value={0}>전체 중분류</option>
                    {(boardConf.middleMap[filterLarge] || []).map((o) => (
                      <option key={o.value} value={o.value}>{o.label}</option>
                    ))}
                  </select>
                </>
              )}
              {/* 건수 - 항상 표시 */}
              <span style={{ fontSize: 12, color: "#888", whiteSpace: "nowrap" }}>
                {filteredRows.length}건
              </span>
            </MDBox>

            {/* 우측: 검색·새로고침·글작성 버튼 */}
            <MDBox sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <input
                type="text"
                value={filterText}
                onChange={(e) => {
                  setFilterText(e.target.value);
                  changeListPage(1);
                }}
                placeholder="검색어를 입력해주세요."
                style={{ ...filterSelectSx, minWidth: isMobile ? 120 : 160, paddingRight: 10 }}
              />
              <MDButton
                variant="gradient" color="info"
                onClick={reloadList}
                sx={{ fontSize: isMobile ? 11 : 13, minWidth: isMobile ? 70 : 90 }}
              >
                새로고침
              </MDButton>
              {canWrite && (
                <MDButton
                  variant="gradient" color="success"
                  onClick={() => openWrite(null)}
                  sx={{ fontSize: isMobile ? 11 : 13, minWidth: isMobile ? 70 : 90 }}
                >
                  글작성
                </MDButton>
              )}
            </MDBox>
          </MDBox>

          {/* 창작게시판: 카드 갤러리 목록 (스크롤 영역) */}
          {boardConf.layout === "gallery" && (
            <MDBox ref={listScrollRef} sx={{ flex: 1, overflowY: "auto", pt: 1 }}>
              <MDBox sx={sheetWrapSx(isMobile)}>
                <MDBox sx={sectionTitleSx}>작품 목록</MDBox>
                <BoardGallery
                  rows={pageRows}
                  onOpen={openDetail}
                  reactions={boardConf.reactions}
                  isMobile={isMobile}
                  emptyText={boardConf.emptyText}
                />
              </MDBox>
            </MDBox>
          )}

          {/* 유머게시판: 피드 목록 (스크롤 영역) */}
          {boardConf.layout === "feed" && (
            <MDBox sx={{ flex: 1, overflowY: "auto", pt: 1.5, background: "#f5f7fa" }}>
              <BoardFeed
                rows={filteredRows}
                emptyText={boardConf.emptyText}
                loginUserId={loginUserId}
                reactions={boardConf.reactions}
                onToggleReaction={handleToggleReaction}
                onEdit={handleEditFromFeed}
                onDelete={handleDelete}
                onOpenImages={openPostImages}
                loadFiles={fetchNoticeFiles}
                commentProps={commentProps}
                onSeen={logView}
              />
            </MDBox>
          )}

          {/* 피드 사진 미리보기 오버레이 */}
          {boardConf.layout === "feed" && (
            <PreviewOverlay
              open={previewOpen}
              files={previewList}
              currentIndex={previewIndex}
              onChangeIndex={setPreviewIndex}
              onClose={() => setPreviewOpen(false)}
            />
          )}

          {/* 공지사항 목록 테이블 (스크롤 영역) */}
          {boardConf.layout === "table" && (
            <MDBox ref={listScrollRef} sx={{ flex: 1, overflowY: "auto" }}>
              <MDBox sx={sheetWrapSx(isMobile)}>
                <MDBox sx={sectionTitleSx}>목록</MDBox>
                <MDBox sx={{ overflowX: "auto" }}>
                  {/* 게시 유효일은 공지사항에만 표시, 중분류가 없는 글은 "-"로 표시 */}
                  <table style={{ width: "100%", borderCollapse: "collapse", minWidth: boardConf.useExpire ? 1120 : boardConf.useCategory ? 1000 : 800, tableLayout: "fixed" }}>
                    <colgroup>
                      <col style={{ width: 50 }} />                              {/* 번호 */}
                      {boardConf.useCategory && <col style={{ width: isMobile ? 100 : 140 }} />}  {/* 대분류 */}
                      {boardConf.middleMap && <col style={{ width: isMobile ? 110 : 145 }} />}  {/* 중분류 */}
                      <col />                                                     {/* 제목 */}
                      <col style={{ width: isMobile ? 115 : 150 }} />            {/* 작성자 */}
                      {boardConf.useExpire && <col style={{ width: isMobile ? 105 : 125 }} />}  {/* 게시 유효일 */}
                      <col style={{ width: isMobile ? 140 : 165 }} />            {/* 작성일시 */}
                      {boardConf.showViews && <col style={{ width: 70 }} />}  {/* 조회 */}
                    </colgroup>
                    <thead>
                      <tr>
                        <th style={{ ...th2Cell, height: 38 }}>번호</th>
                        {boardConf.useCategory && <th style={{ ...th2Cell, height: 38 }}>대분류</th>}
                        {boardConf.middleMap && <th style={{ ...th2Cell, height: 38 }}>중분류</th>}
                        <th style={{ ...th2Cell, height: 38 }}>제목</th>
                        <th style={{ ...th2Cell, height: 38 }}>작성자</th>
                        {boardConf.useExpire && <th style={{ ...th2Cell, height: 38 }}>게시 유효일</th>}
                        <th style={{ ...th2Cell, height: 38 }}>작성일시</th>
                        {boardConf.showViews && <th style={{ ...th2Cell, height: 38 }}>조회</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {pageRows.length === 0 ? (
                        <tr>
                          <td style={{ ...td2CellCenter, padding: "16px" }} colSpan={4 + [boardConf.useCategory, boardConf.middleMap, boardConf.useExpire, boardConf.showViews].filter(Boolean).length}>
                            {boardConf.emptyText}
                          </td>
                        </tr>
                      ) : (
                        pageRows.map((row, i) => {
                          const rowIdx = row.idx ?? pageOffset + i + 1;
                          const writer = row.user_name
                            ? `${row.user_name}${row.position_name ? ` ${row.position_name}` : ""}`
                            : "-";
                          const fileCnt = Number(row.file_cnt) || 0;
                          return (
                            <tr
                              key={`${rowIdx}-${i}`}
                              onClick={() => openDetail(rowIdx)}
                              style={{ cursor: "pointer" }}
                            >
                              {/* 게시판마다 따로 매기는 번호 (최신 글이 가장 큰 번호) */}
                              <td style={{ ...td2CellCenter, height: 44 }}>{filteredRows.length - pageOffset - i}</td>
                              {boardConf.useCategory && <td style={{ ...td2CellCenter, height: 44 }}>{row.large_type_nm || "-"}</td>}
                              {boardConf.middleMap && <td style={{ ...td2CellCenter, height: 44 }}>{row.middle_type_nm || "-"}</td>}
                              <td style={{ ...td2CellLeft, height: 44, overflow: "hidden" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: 6, overflow: "hidden" }}>
                                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1 }}>
                                    {row.title || "-"}
                                  </span>
                                  {fileCnt > 0 && (
                                    <span style={{ display: "inline-flex", alignItems: "center", gap: 3, flexShrink: 0, color: "#1976d2", fontSize: 11, fontWeight: 700 }}>
                                      <Paperclip size={12} />
                                      {`첨부파일 ${fileCnt}개`}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td style={{ ...td2CellCenter, height: 44 }}>{writer}</td>
                              {boardConf.useExpire && <td style={{ ...td2CellCenter, height: 44 }}>{row.expire_dt || "-"}</td>}
                              <td style={{ ...td2CellCenter, height: 44 }}>{row.reg_dt || "-"}</td>
                              {boardConf.showViews && <td style={{ ...td2CellCenter, height: 44 }}>{Number(row.view_cnt) || 0}</td>}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </MDBox>
              </MDBox>
            </MDBox>
          )}

          {/* 공지사항·창작게시판 공통 페이지 선택 영역 */}
          {pageCount > 1 && (
            <MDBox sx={{ flexShrink: 0, display: "flex", justifyContent: "center", py: 1, borderTop: "1px solid #e8ecf0", background: "#fff" }}>
              <Pagination
                aria-label={`${boardConf.label} 페이지`}
                count={pageCount}
                page={currentPage}
                onChange={(_, nextPage) => changeListPage(nextPage)}
                getItemAriaLabel={(type, page) => type === "page" ? `${page}페이지` : type === "previous" ? "이전 페이지" : "다음 페이지"}
                color="primary"
                size="small"
              />
            </MDBox>
          )}
        </MDBox>
      );
    }

    // ──────────────────────────────────────────────────────────
    // 상세 뷰
    // - 선택한 공지사항의 분류·제목·작성자·작성일·유효일·본문 표시
    // - 권한자(canWrite)에게만 수정·삭제 버튼 노출
    // ──────────────────────────────────────────────────────────
    if (view === "detail") {
      const detailIdx = detail?.idx ?? null;

      return (
        <MDBox sx={{ display: "flex", flexDirection: "column", height: "100%", ...selectableAreaSx }}>
          {/* 상단 액션 버튼 영역 (고정 영역): 좌측 ← 이전, 우측 삭제·수정 */}
          <MDBox
            pt={1} pb={1} px={1}
            sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, flexWrap: "wrap", flexShrink: 0, borderBottom: "1px solid #e8ecf0", background: "#fff" }}
          >
            <MDButton
              variant="outlined" color="secondary"
              onClick={goList}
              sx={{ fontSize: isMobile ? 11 : 13 }}
            >
              ← 목록으로
            </MDButton>
            {canWrite && detail?.user_id === loginUserId && (
              <MDBox sx={{ display: "flex", gap: 1 }}>
                <MDButton
                  variant="gradient" color="error"
                  onClick={() => handleDelete(detailIdx)}
                  sx={{ fontSize: isMobile ? 11 : 13 }}
                >
                  삭제
                </MDButton>
                <MDButton
                  variant="gradient" color="info"
                  onClick={() => openWrite(detail)}
                  sx={{ fontSize: isMobile ? 11 : 13 }}
                >
                  수정
                </MDButton>
              </MDBox>
            )}
          </MDBox>

          {/* 공지 내용 영역 (스크롤 영역) */}
          <MDBox sx={{ flex: 1, overflowY: "auto" }}>
            {/* 공지사항·현장 공지(표 목록 게시판)는 문서형 상세, 창작·유머는 읽기 카드 */}
            {boardConf.layout === "table" ? (
              <>
                {/* 공지 기본 정보 테이블 */}
                <MDBox sx={{ ...sheetWrapSx(isMobile), mb: 2 }}>
                  {/* 로고 헤더 바 */}
                  <MDBox sx={noticeHeaderBarSx}>
                    <MDBox sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                      <img src={logo} alt="logo" style={{ height: isMobile ? 22 : 28 }} />
                    </MDBox>
                    <MDBox sx={noticeTitleSx(isMobile)}>{boardConf.label}</MDBox>
                    <MDBox sx={{ width: isMobile ? 90 : 110 }} />
                  </MDBox>
                  <MDBox sx={sectionTitleSx}>{boardConf.useCategory ? "공지 정보" : "글 정보"}</MDBox>
                  <table style={summaryTableSx}>
                    <colgroup>
                      <col style={{ width: isMobile ? 68 : 85 }} />
                      <col />
                      <col style={{ width: isMobile ? 68 : 85 }} />
                      <col />
                    </colgroup>
                    <tbody>
                      {/* 분류 행 (공유게시판은 대분류 없이 중분류만 표시) */}
                      {(boardConf.useCategory || boardConf.middleMap) && (
                        <tr>
                          {boardConf.useCategory && <td style={thCell}>대분류</td>}
                          {boardConf.useCategory && <td style={tdCell} colSpan={boardConf.middleMap ? 1 : 3}>{detail?.large_type_nm || "-"}</td>}
                          {boardConf.middleMap && <td style={thCell}>중분류</td>}
                          {boardConf.middleMap && <td style={tdCell} colSpan={boardConf.useCategory ? 1 : 3}>{detail?.middle_type_nm || "-"}</td>}
                        </tr>
                      )}
                      <tr>
                        <td style={thCell}>제목</td>
                        <td style={tdCell} colSpan={3}>{detail?.title || "-"}</td>
                      </tr>
                      <tr>
                        <td style={thCell}>작성자</td>
                        <td style={tdCell}>
                          {detail?.user_name
                            ? `${detail.user_name}${detail.position_name ? ` ${detail.position_name}` : ""}`
                            : "-"}
                        </td>
                        <td style={thCell}>작성일</td>
                        <td style={tdCell}>{detail?.reg_dt || "-"}</td>
                      </tr>
                      {/* 게시 유효일(공지사항만)과 조회수 */}
                      <tr>
                        {boardConf.useExpire && <td style={thCell}>게시 유효일</td>}
                        {boardConf.useExpire && <td style={tdCell}>{detail?.expire_dt || "-"}</td>}
                        <td style={thCell}>조회수</td>
                        <td style={tdCell} colSpan={boardConf.useExpire ? 1 : 3}>{Number(detail?.view_cnt) || 0}</td>
                      </tr>
                    </tbody>
                  </table>
                </MDBox>

                {/* 공지 본문과 기존 공지에 삽입된 사진을 표시하는 영역 */}
                <MDBox sx={{ ...sheetWrapSx(isMobile), mb: 2 }}>
                  <MDBox sx={sectionTitleSx}>{boardConf.useCategory ? "문서 내용" : "내용"}</MDBox>
                  <MDBox sx={{ p: 2, minHeight: boardConf.useCategory ? 120 : 60, background: "#fff" }}>
                    {detail?.content || (!boardConf.useCategory && noticeFiles.length > 0) ? (
                      <PostBody
                        content={detail?.content}
                        files={noticeFiles}
                        showUnplaced={false}
                        onOpenImage={(key) => openPreview(key, detailPreviewList)}
                      />
                    ) : (
                      <span style={{ fontSize: 13, opacity: 0.5 }}>내용이 없습니다.</span>
                    )}
                  </MDBox>
                </MDBox>
              </>
            ) : (
              /* 창작·유머 게시글: 가운데 읽기 카드에 제목·작성자·본문·반응 */
              <MDBox sx={{ ...sheetWrapSx(isMobile), mt: 1, mb: 2, ...articleCardSx }}>
                <MDBox sx={sectionTitleSx}>{boardConf.label}</MDBox>
                <PostArticle
                  post={detail}
                  files={noticeFiles}
                  reactions={boardConf.reactions}
                  onToggleReaction={handleToggleReaction}
                  onOpenImage={(key) => openPreview(key, detailPreviewList)}
                  isMobile={isMobile}
                  showViews={boardConf.showViews}
                />
              </MDBox>
            )}

            {/* 첨부파일 영역 (창작·유머는 글 카드와 같은 폭) */}
            <MDBox sx={{ ...sheetWrapSx(isMobile), mb: 2, ...(boardConf.layout === "table" ? {} : articleCardSx) }}>
              <MDBox sx={sectionTitleSx}>첨부파일</MDBox>
              <MDBox sx={{ p: "10px 12px", display: "flex", flexDirection: "column", gap: 1, ...(boardConf.layout === "table" ? {} : { px: isMobile ? 2 : 3 }) }}>
                <MDBox sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
                  <MDBox component="span" sx={{ fontWeight: 700, color: "#1f4e79", fontSize: 12 }}>첨부파일 목록</MDBox>
                  <MDBox component="span" sx={{ fontWeight: 700, color: "#1f4e79", fontSize: 12, ml: 0.5 }}>({noticeFiles.length}/{MAX_NOTICE_FILES})</MDBox>
                </MDBox>
                {noticeFiles.length === 0 ? (
                  <MDBox component="span" sx={{ fontSize: 11, color: "#8a93a3" }}>첨부된 파일이 없습니다.</MDBox>
                ) : (
                  <MDBox sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                    {noticeFiles.map((f) => {
                      const kind = getNoticeFileKind(f.image_name);
                      const canPreview = kind === "image" || kind === "pdf" || kind === "excel";
                      const previewKey = `saved-${f.image_order}`;
                      const fileUrl = `${API_BASE_URL}${f.image_path}`;
                      const fileViewUrl = toHeadOfficeDocumentViewUrl(fileUrl);
                      const fileName = f.image_name || "-";
                      const thumbLabel = kind === "pdf" ? "PDF" : kind === "excel" ? "XLSX" : getFileExtLabel(f.image_name);
                      return (
                        <MDBox key={`nf-${f.image_order}`} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, border: "1px solid #d7dce3", borderRadius: "6px", px: 1, py: 0.5, backgroundColor: "#fafbfc" }}>
                          <MDBox sx={attachmentThumbBoxSx}>
                            {kind === "image" ? (
                              canPreview ? (
                                <MDBox component="button" type="button" onClick={() => openPreview(previewKey, detailPreviewList)} sx={{ border: "none", background: "none", p: 0, width: "100%", height: "100%", cursor: "pointer" }}>
                                  <MDBox component="img" src={fileViewUrl} alt={fileName} sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
                                </MDBox>
                              ) : (
                                <MDBox component="img" src={fileViewUrl} alt={fileName} sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
                              )
                            ) : kind === "pdf" ? (
                              <MDBox component={canPreview ? "button" : "span"} type={canPreview ? "button" : undefined} onClick={canPreview ? () => openPreview(previewKey, detailPreviewList) : undefined} sx={{ ...pdfThumbButtonSx, cursor: canPreview ? "pointer" : "default" }}>
                                <MDBox component="iframe" title={`pdf-thumb-saved-${f.image_order}`} src={toPdfThumbSrc(fileViewUrl)} loading="lazy" sx={pdfThumbFrameSx} />
                                <MDBox component="span" sx={pdfThumbLabelSx}>PDF</MDBox>
                              </MDBox>
                            ) : canPreview ? (
                              <MDBox component="button" type="button" onClick={() => openPreview(previewKey, detailPreviewList)} sx={{ border: "none", width: "100%", height: "100%", cursor: "pointer", fontSize: 13, fontWeight: 800, color: "#2e7d32", backgroundColor: "#e8f5e9" }}>
                                {thumbLabel}
                              </MDBox>
                            ) : (
                              <MDBox component="span" sx={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "#1f4e79", backgroundColor: "#edf4ff" }}>
                                {thumbLabel}
                              </MDBox>
                            )}
                          </MDBox>

                          {canPreview ? (
                            <button type="button" onClick={() => openPreview(previewKey, detailPreviewList)} style={{ border: "none", background: "none", padding: 0, fontSize: "12px", color: "#1f4e79", textDecoration: "underline", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, textAlign: "left", cursor: "pointer" }}>
                              {fileName}
                            </button>
                          ) : (
                            <a href={fileUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: "12px", color: "#1f4e79", textDecoration: "underline", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, textAlign: "left" }}>
                              {fileName}
                            </a>
                          )}

                          <IconButton size="small" component="a" href={buildFileDownloadUrl(f.image_path)} download target="_blank" rel="noopener noreferrer" sx={{ width: 30, height: 30, borderRadius: "8px", border: "1px solid #c7d2e6", backgroundColor: "#f5f8ff", color: "#1f4e79", mr: 1, "&:hover": { backgroundColor: "#eaf2ff", borderColor: "#95afd6" } }}>
                            <Download size={17} />
                          </IconButton>
                        </MDBox>
                      );
                    })}
                  </MDBox>
                )}
              </MDBox>
            </MDBox>

            {/* 댓글 영역 (창작·유머 게시판, 글 카드와 같은 폭) */}
            {boardConf.layout !== "table" && detailIdx && (
              <MDBox sx={{ ...sheetWrapSx(isMobile), mb: 2, ...articleCardSx }}>
                <MDBox sx={sectionTitleSx}>{`댓글 ${Number(detail?.comment_cnt) || 0}`}</MDBox>
                <MDBox sx={{ px: isMobile ? 2 : 3, py: 1 }}>
                  <CommentSection noticeIdx={detailIdx} loginUserId={loginUserId} {...commentProps} />
                </MDBox>
              </MDBox>
            )}

            <PreviewOverlay
              open={previewOpen}
              files={previewList}
              currentIndex={previewIndex}
              onChangeIndex={setPreviewIndex}
              onClose={() => setPreviewOpen(false)}
            />
          </MDBox>
        </MDBox>
      );
    }

    // ──────────────────────────────────────────────────────────
    // 작성·수정 뷰
    // - 대분류 → 중분류(연동) → 제목 → 게시유효일 → 본문
    // - "← 이전": 수정 시 상세로, 신규 시 목록으로 복귀
    // ──────────────────────────────────────────────────────────
    if (view === "write") {
      // 선택된 대분류에 해당하는 중분류 목록
      const middleOptions = boardConf.middleMap?.[formLargeType] || [];

      // 저장된 첨부파일 한 줄 (삭제 예약 시 흐리게 표시)
      const renderSavedAttachment = (f) => {
        const isDeleted = deletedFileOrders.has(Number(f.image_order));
        const kind = getNoticeFileKind(f.image_name);
        const canPreview = (kind === "image" || kind === "pdf" || kind === "excel") && !isDeleted;
        const previewKey = `saved-${f.image_order}`;
        const fileUrl = `${API_BASE_URL}${f.image_path}`;
        const fileViewUrl = toHeadOfficeDocumentViewUrl(fileUrl);
        const fileName = f.image_name || "-";
        const thumbLabel = kind === "pdf" ? "PDF" : kind === "excel" ? "XLSX" : getFileExtLabel(f.image_name);
        return (
          <MDBox key={`ef-${f.image_order}`} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, border: "1px solid #d7dce3", borderRadius: "6px", px: 1, py: 0.5, backgroundColor: "#fafbfc", opacity: isDeleted ? 0.45 : 1, filter: isDeleted ? "blur(1px)" : "none" }}>
            <MDBox sx={attachmentThumbBoxSx}>
              {kind === "image" ? (
                canPreview ? (
                  <MDBox component="button" type="button" onClick={() => openPreview(previewKey, writePreviewList)} sx={{ border: "none", background: "none", p: 0, width: "100%", height: "100%", cursor: "pointer" }}>
                    <MDBox component="img" src={fileViewUrl} alt={fileName} sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  </MDBox>
                ) : (
                  <MDBox component="img" src={fileViewUrl} alt={fileName} sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
                )
              ) : kind === "pdf" ? (
                <MDBox component={canPreview ? "button" : "span"} type={canPreview ? "button" : undefined} onClick={canPreview ? () => openPreview(previewKey, writePreviewList) : undefined} sx={{ ...pdfThumbButtonSx, cursor: canPreview ? "pointer" : "default" }}>
                  <MDBox component="iframe" title={`pdf-thumb-saved-${f.image_order}`} src={toPdfThumbSrc(fileViewUrl)} loading="lazy" sx={pdfThumbFrameSx} />
                  <MDBox component="span" sx={pdfThumbLabelSx}>PDF</MDBox>
                </MDBox>
              ) : canPreview ? (
                <MDBox component="button" type="button" onClick={() => openPreview(previewKey, writePreviewList)} sx={{ border: "none", width: "100%", height: "100%", cursor: "pointer", fontSize: 13, fontWeight: 800, color: "#2e7d32", backgroundColor: "#e8f5e9" }}>
                  {thumbLabel}
                </MDBox>
              ) : (
                <MDBox component="span" sx={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "#1f4e79", backgroundColor: "#edf4ff" }}>
                  {thumbLabel}
                </MDBox>
              )}
            </MDBox>

            {isDeleted ? (
              <MDBox component="span" sx={{ fontSize: 12, color: "#6b7280", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, textAlign: "left" }}>{fileName}</MDBox>
            ) : canPreview ? (
              <button type="button" onClick={() => openPreview(previewKey, writePreviewList)} style={{ border: "none", background: "none", padding: 0, fontSize: "12px", color: "#1f4e79", textDecoration: "underline", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, textAlign: "left", cursor: "pointer" }}>
                {fileName}
              </button>
            ) : (
              <a href={fileUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: "12px", color: "#1f4e79", textDecoration: "underline", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, textAlign: "left" }}>
                {fileName}
              </a>
            )}

            <MDBox sx={{ display: "inline-flex", alignItems: "center", gap: "4px", mr: 1 }}>
              <IconButton size="small" component="a" href={buildFileDownloadUrl(f.image_path)} download target="_blank" rel="noopener noreferrer" sx={{ width: 30, height: 30, borderRadius: "8px", border: "1px solid #c7d2e6", backgroundColor: "#f5f8ff", color: "#1f4e79", "&:hover": { backgroundColor: "#eaf2ff", borderColor: "#95afd6" } }}>
                <Download size={17} />
              </IconButton>
              <IconButton size="small" color={isDeleted ? "warning" : "error"} onClick={() => handleToggleDeleteFile(Number(f.image_order))} sx={{ width: 30, height: 30, borderRadius: "8px", border: "1px solid #e2b4b4", backgroundColor: isDeleted ? "#fff4e5" : "#fff1f1", "&:hover": { backgroundColor: isDeleted ? "#ffe8c2" : "#ffe3e3" } }}>
                {isDeleted ? <RotateCcw size={17} /> : <Trash2 size={17} />}
              </IconButton>
            </MDBox>
          </MDBox>
        );
      };

      // 새로 선택한 첨부파일 한 줄 (연두색 배경)
      const renderPendingAttachment = (pf) => {
        const kind = getNoticeFileKind(pf.name);
        const canPreview = (kind === "image" || kind === "pdf" || kind === "excel") && !!pf.previewUrl;
        const previewKey = `pending-${pf.id}`;
        const pendingFileName = pf.name || "-";
        const pendingExtLabel = getFileExtLabel(pf.name);
        return (
          <MDBox key={`pf-${pf.id}`} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, border: "1px solid #d6ead3", borderRadius: "6px", px: 1, py: 0.5, backgroundColor: "#f6fff3" }}>
            <MDBox sx={{ display: "flex", alignItems: "center", gap: 0.75, flex: 1 }}>
              <MDBox sx={attachmentThumbBoxSx}>
                {kind === "image" && pf.previewUrl ? (
                  <MDBox component="button" type="button" onClick={() => openPreview(previewKey, writePreviewList)} sx={{ border: "none", background: "none", width: "100%", height: "100%", p: 0, cursor: "pointer" }}>
                    <MDBox component="img" src={pf.previewUrl} alt={pendingFileName} sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  </MDBox>
                ) : kind === "pdf" && pf.previewUrl ? (
                  <MDBox component="button" type="button" onClick={() => openPreview(previewKey, writePreviewList)} sx={{ ...pdfThumbButtonSx, cursor: "pointer" }}>
                    <MDBox component="iframe" title={`pdf-thumb-pending-${pf.id}`} src={toPdfThumbSrc(pf.previewUrl)} loading="lazy" sx={pdfThumbFrameSx} />
                    <MDBox component="span" sx={pdfThumbLabelSx}>PDF</MDBox>
                  </MDBox>
                ) : canPreview ? (
                  <MDBox component="button" type="button" onClick={() => openPreview(previewKey, writePreviewList)} sx={{ border: "none", width: "100%", height: "100%", cursor: "pointer", fontSize: 13, fontWeight: 800, color: "#2e7d32", backgroundColor: "#e8f5e9" }}>
                    {kind === "excel" ? "XLSX" : pendingExtLabel}
                  </MDBox>
                ) : (
                  <MDBox component="span" sx={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "#1f4e79", backgroundColor: "#edf4ff" }}>
                    {pendingExtLabel}
                  </MDBox>
                )}
              </MDBox>
              {canPreview ? (
                <button type="button" onClick={() => openPreview(previewKey, writePreviewList)} style={{ border: "none", background: "none", padding: 0, fontSize: "12px", textDecoration: "underline", cursor: "pointer", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, textAlign: "left", color: "#1f4e79" }}>
                  {pendingFileName}
                </button>
              ) : (
                <a href={pf.previewUrl} target="_blank" rel="noopener noreferrer" style={{ padding: 0, fontSize: "12px", textDecoration: "underline", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1, textAlign: "left", color: "#1f4e79" }}>
                  {pendingFileName}
                </a>
              )}
            </MDBox>
            <IconButton size="small" color="error" onClick={() => handleRemovePending(pf.id)} sx={{ width: 30, height: 30, borderRadius: "8px", border: "1px solid #e2b4b4", backgroundColor: "#fff1f1", mr: 1, "&:hover": { backgroundColor: "#ffe3e3" } }}>
              <Trash2 size={17} />
            </IconButton>
          </MDBox>
        );
      };


      return (
        <MDBox
          onDragOver={handleDragOverFiles}
          onDrop={handleDropFiles}
          sx={{ display: "flex", flexDirection: "column", height: "100%", ...selectableAreaSx }}
        >
          {/* 상단 버튼 영역 (고정 영역): 좌측 ← 취소, 우측 저장 */}
          <MDBox
            pt={1} pb={1} px={1}
            sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, flexShrink: 0, borderBottom: "1px solid #e8ecf0", background: "#fff" }}
          >
            <MDButton
              variant="outlined" color="secondary"
              onClick={() => (editIdx ? setView("detail") : goList())}
              sx={{ fontSize: isMobile ? 11 : 13 }}
            >
              ← 취소 후 목록으로 이동
            </MDButton>
            <MDButton
              variant="gradient" color="success"
              onClick={handleSave}
              disabled={saving}
              sx={{ fontSize: isMobile ? 11 : 13, minWidth: isMobile ? 80 : 100 }}
            >
              {saving ? "저장중..." : "저장"}
            </MDButton>
          </MDBox>

          {/* 폼 입력 영역 (스크롤 영역) */}
          <MDBox sx={{ flex: 1, overflowY: "auto" }}>
            {/* 글 정보 입력 테이블 (공지사항은 분류·게시 유효일 포함) */}
            <MDBox sx={{ ...sheetWrapSx(isMobile), mb: 2 }}>
              <MDBox sx={sectionTitleSx}>{boardConf.useCategory ? "공지 정보" : `${boardConf.label} 글쓰기`}</MDBox>
              <table style={summaryTableSx}>
                <colgroup>
                  <col style={{ width: isMobile ? 68 : 85 }} />
                  <col />
                  <col style={{ width: isMobile ? 68 : 85 }} />
                  <col />
                </colgroup>
                <tbody>
                  {/* 대분류 선택(공지사항·현장 공지사항) / 중분류 선택(공지사항·공유게시판·현장 공지사항) */}
                  {(boardConf.useCategory || boardConf.middleMap) && (
                    <tr>
                      {boardConf.useCategory && (
                      <>
                      <td style={thCell}>대분류</td>
                      <td style={writeTdCell} colSpan={boardConf.middleMap ? 1 : 3}>
                        <TextField
                          select
                          fullWidth
                          size="small"
                          value={formLargeType || ""}
                          onChange={(e) => {
                            setFormLargeType(Number(e.target.value));
                            setFormMiddleType(0);
                          }}
                          SelectProps={{ native: true }}
                          inputProps={{ style: { fontSize: isMobile ? 11 : 13 } }}
                          sx={formTextFieldSx}
                        >
                          <option value="">선택</option>
                          {boardConf.largeOptions.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </TextField>
                      </td>
                      </>
                      )}
                      {boardConf.middleMap && (
                      <>
                      <td style={thCell}>중분류</td>
                      <td style={writeTdCell} colSpan={boardConf.useCategory ? 1 : 3}>
                        <TextField
                          select
                          fullWidth
                          size="small"
                          value={formMiddleType || ""}
                          onChange={(e) => setFormMiddleType(Number(e.target.value))}
                          SelectProps={{ native: true }}
                          disabled={boardConf.useCategory && middleOptions.length === 0}
                          inputProps={{ style: { fontSize: isMobile ? 11 : 13 } }}
                          sx={formTextFieldSx}
                        >
                          {/* 중분류 없이 저장할 수 있는 게시판은 빈 값을 "-"로 표시 */}
                          <option value="">{boardConf.middleOptional ? "-" : "선택"}</option>
                          {middleOptions.map((o) => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                          ))}
                        </TextField>
                      </td>
                      </>
                      )}
                    </tr>
                  )}
                  {/* 유머는 제목을 생략할 수 있고, 다른 게시판은 기존 제목 입력을 사용합니다. */}
                  <tr>
                    <td style={thCell}>{isHumor ? "제목 (선택)" : "제목"}</td>
                    <td style={writeTdCell} colSpan={3}>
                      <TextField
                        fullWidth
                        size="small"
                        placeholder={isHumor ? "제목 없이 게시할 수 있습니다" : "제목을 입력하세요"}
                        value={formTitle}
                        onChange={(e) => setFormTitle(e.target.value)}
                        inputProps={{ style: { fontSize: isMobile ? 11 : 13 } }}
                        sx={formTextFieldSx}
                      />
                    </td>
                  </tr>
                  {/* 게시 유효일 입력 (공지사항만, 미입력 시 무제한 = 2099-12-31 저장) */}
                  {boardConf.useExpire && (
                    <tr>
                      <td style={thCell}>게시 유효일</td>
                      <td style={writeTdCell} colSpan={3}>
                        <MDBox sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                          <KoreanDateField
                            size="small"
                            value={formExpireDt}
                            onChange={(e) => setFormExpireDt(e.target.value)}
                            inputProps={{ style: { fontSize: isMobile ? 11 : 13 } }}
                            sx={{ ...formTextFieldSx, width: isMobile ? 150 : 170 }}
                          />
                          {!formExpireDt && (
                            <span style={{ fontSize: isMobile ? 10 : 11, color: "#8a93a3" }}>
                              입력하지 않을 시 무제한입니다.
                            </span>
                          )}
                        </MDBox>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </MDBox>

            {/* 본문 입력 textarea */}
            <MDBox sx={{ ...sheetWrapSx(isMobile), mb: 2 }}>
              <MDBox sx={sectionTitleSx}>{boardConf.useCategory ? "문서 내용" : "내용"}</MDBox>
              <MDBox sx={{ p: 1 }}>
                <TextField
                  fullWidth multiline minRows={10}
                  size="small"
                  placeholder={isHumor ? "짧은 유머를 적거나 사진을 첨부하세요" : "내용을 입력하세요"}
                  value={formContent}
                  onChange={(e) => setFormContent(e.target.value)}
                  inputRef={contentInputRef}
                  inputProps={{ style: { fontSize: 13, lineHeight: 1.7 } }}
                  sx={{
                    "& .MuiOutlinedInput-root": {
                      borderRadius: 1,
                      "& fieldset": { borderColor: "#cfd8e3" },
                    },
                  }}
                />
                {/* 창작게시판의 본문 사진 배치 안내 */}
                {canPlaceImages && (
                  <MDBox sx={{ mt: 0.75, fontSize: 11, color: "#8a93a3", lineHeight: 1.5 }}>
                    첨부한 사진의 [본문에 넣기]를 누르면 커서 자리에 [사진 N]이 들어가고, 글을 볼 때 그 자리에 사진이 보입니다.
                  </MDBox>
                )}
              </MDBox>
            </MDBox>

            {/* 첨부파일 입력 */}
            <MDBox sx={{ ...sheetWrapSx(isMobile), mb: 2 }}>
              <MDBox sx={sectionTitleSx}>첨부파일</MDBox>
              <MDBox sx={{ p: "10px 12px", display: "flex", flexDirection: "column", gap: 1 }}>
                {/* 헤더: 제목 + 카운트 + 파일선택 버튼 */}
                <MDBox sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <MDBox sx={{ display: "inline-flex", alignItems: "center", gap: 0.75 }}>
                    <MDBox component="span" sx={{ fontWeight: 700, color: "#1f4e79", fontSize: 12 }}>첨부파일 목록</MDBox>
                    <MDBox component="span" sx={{ fontWeight: 700, color: "#1f4e79", fontSize: 12, ml: 0.5 }}>
                      ({(noticeFiles.length - deletedFileOrders.size) + pendingFiles.length}/{MAX_NOTICE_FILES})
                    </MDBox>
                  </MDBox>
                  <MDButton variant="outlined" color="info" size="small" onClick={() => fileInputRef.current?.click()} sx={{ fontSize: 11, py: 0.3, px: 1.2 }}>
                    파일 선택
                  </MDButton>
                  <input ref={fileInputRef} type="file" multiple style={{ display: "none" }} onChange={(e) => { handleSelectFiles(e.target.files); e.target.value = ""; }} />
                </MDBox>

                {/* 첨부파일 목록 (저장된 파일 + 새로 선택한 파일, 손잡이를 끌어 순서 변경) */}
                {orderedAttachments.length > 0 && (
                  <MDBox sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
                    {orderedAttachments.map((a, pos) => {
                      const isRepresentative = canPlaceImages && a.key === representativeKey;
                      return (
                        <MDBox
                          key={a.key}
                          data-attach-key={a.key}
                          // 끌고 있는 파일이 이 줄 위로 오면 이 자리로 옮김
                          onDragOver={(e) => {
                            if (dragAttachKey === null) return;
                            e.preventDefault();
                            e.stopPropagation();
                            if (dragAttachKey !== a.key) moveAttachmentTo(dragAttachKey, pos);
                          }}
                          // 놓는 순간 끌기 표시 해제 (끌던 줄이 다시 그려져 dragend가 오지 않는 경우 대비)
                          onDrop={(e) => {
                            if (dragAttachKey === null) return;
                            e.preventDefault();
                            e.stopPropagation();
                            setDragAttachKey(null);
                          }}
                          sx={{ display: "flex", alignItems: "center", gap: 0.75, opacity: dragAttachKey === a.key ? 0.5 : 1, transition: "opacity .1s" }}
                        >
                          {/* 순번 손잡이: 끌어서 순서 변경, 손잡이에서 위·아래 화살표 키로도 한 칸씩 이동 */}
                          <MDBox
                            component="button"
                            type="button"
                            draggable
                            aria-label={`${pos + 1}번 첨부파일 순서 바꾸기`}
                            title="끌어서 순서 바꾸기"
                            onDragStart={(e) => {
                              setDragAttachKey(a.key);
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", a.key);
                              const rowEl = e.currentTarget.closest("[data-attach-key]");
                              if (rowEl) e.dataTransfer.setDragImage(rowEl, 24, 24);
                            }}
                            onDragEnd={() => setDragAttachKey(null)}
                            onKeyDown={(e) => {
                              if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                                e.preventDefault();
                                moveAttachmentTo(a.key, pos + (e.key === "ArrowUp" ? -1 : 1));
                              }
                            }}
                            sx={attachOrderHandleSx}
                          >
                            <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true">
                              <circle cx="2.5" cy="3" r="1.5" /><circle cx="7.5" cy="3" r="1.5" />
                              <circle cx="2.5" cy="8" r="1.5" /><circle cx="7.5" cy="8" r="1.5" />
                              <circle cx="2.5" cy="13" r="1.5" /><circle cx="7.5" cy="13" r="1.5" />
                            </svg>
                            <span>{pos + 1}</span>
                          </MDBox>
                          <MDBox sx={{ flex: 1, minWidth: 0, position: "relative" }}>
                            {a.saved ? renderSavedAttachment(a.saved) : renderPendingAttachment(a.pending)}
                            {/* 사진 설명과 창작게시판의 본문 사진 배치 버튼 */}
                            {(() => {
                              const name = a.saved ? a.saved.image_name : a.pending.name;
                              const removed = a.saved && deletedFileOrders.has(Number(a.saved.image_order));
                              if (removed || getNoticeFileKind(name) !== "image") return null;
                              const markerUsed = canPlaceImages && new RegExp(`\\[사진\\s*${pos + 1}\\]`).test(formContent);
                              return (
                                <MDBox sx={{ display: "flex", alignItems: "center", gap: 0.75, mt: 0.5 }}>
                                  <TextField
                                    fullWidth
                                    size="small"
                                    placeholder="사진 설명 (선택)"
                                    value={captionMap[a.key] ?? (a.saved?.image_caption || "")}
                                    onChange={(e) => {
                                      const value = e.target.value.slice(0, MAX_CAPTION_LENGTH);
                                      setCaptionMap((prev) => ({ ...prev, [a.key]: value }));
                                    }}
                                    inputProps={{ "aria-label": `${pos + 1}번 사진 설명` }}
                                    sx={captionFieldSx}
                                  />
                                  {canPlaceImages && (
                                    <MDButton
                                      variant="outlined"
                                      color="info"
                                      size="small"
                                      onClick={() => insertImageMarker(pos + 1)}
                                      sx={{ fontSize: 11, py: 0.3, px: 1.2, flexShrink: 0, whiteSpace: "nowrap" }}
                                    >
                                      {markerUsed ? "본문에 또 넣기" : "본문에 넣기"}
                                    </MDButton>
                                  )}
                                </MDBox>
                              );
                            })()}
                            {/* 창작 갤러리의 대표 이미지 표시 */}
                            {isRepresentative && <MDBox component="span" sx={attachRepBadgeSx}>대표</MDBox>}
                          </MDBox>
                        </MDBox>
                      );
                    })}
                  </MDBox>
                )}

                {noticeFiles.length === 0 && pendingFiles.length === 0 && (
                  <MDBox component="span" sx={{ fontSize: 11, color: "#8a93a3" }}>
                    {boardConf.useCategory
                      ? `첨부된 파일이 없습니다. (모든 형식, 최대 ${MAX_NOTICE_FILES}개)`
                      : isHumor
                        ? `사진은 첨부 순서대로 한 장씩 볼 수 있습니다. (최대 ${MAX_NOTICE_FILES}개)`
                        : `첨부된 파일이 없습니다. 첫 번째 사진이 목록의 대표 이미지로 보입니다. (최대 ${MAX_NOTICE_FILES}개)`}
                  </MDBox>
                )}
              </MDBox>
            </MDBox>

            <PreviewOverlay
              open={previewOpen}
              files={previewList}
              currentIndex={previewIndex}
              onChangeIndex={setPreviewIndex}
              onClose={() => setPreviewOpen(false)}
            />
          </MDBox>
        </MDBox>
      );
    }

    return null;
  };

  return (
    <DashboardLayout>
      <DashboardNavbar title="📋 게시판" />
      <MDBox sx={{ display: "flex", flexDirection: "column", height: "calc(100vh - 80px)", overflow: "hidden" }}>
        {renderContent()}
      </MDBox>
    </DashboardLayout>
  );
}

export default HeadofficeNotice;

// ── 스타일 상수 정의 ──────────────────────────────────────────
// ElectronicPaymentManageTab과 동일한 디자인 톤 유지

// 섹션 카드 래퍼 스타일 (반응형 폰트 포함)
const sheetWrapSx = (isMobile) => ({
  border: "1px solid #cfd8e3",
  borderRadius: 2,
  overflow: "hidden",
  background: "#fff",
  mx: 1,
  mb: 2,
  boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
  fontSize: isMobile ? 11 : 12,
});

// 창작·유머 상세의 글·첨부·댓글 카드 폭 (가운데 800px, 좁은 화면은 좌우 8px 여백)
const articleCardSx = {
  width: "calc(100% - 16px)",
  maxWidth: 800,
  mx: "auto",
};

// 섹션 제목 헤더 스타일
const sectionTitleSx = {
  background: "#e9f0fb",
  borderBottom: "1px solid #cfd8e3",
  padding: "4px 6px",
  fontWeight: 800,
  color: "#1f4e79",
};

// 상세 테이블 헤더 셀 (레이블)
const thCell = {
  border: "1px solid #cfd8e3",
  background: "#f3f6fb",
  padding: "4px 5px",
  textAlign: "center",
  fontWeight: 800,
  whiteSpace: "nowrap",
};

// 상세 테이블 데이터 셀 (값 표시)
const tdCell = {
  border: "1px solid #cfd8e3",
  padding: "4px 8px",
  background: "#fff",
};

// 목록 테이블 헤더 셀
const th2Cell = {
  border: "1px solid #cfd8e3",
  background: "#f3f6fb",
  padding: "4px 5px",
  textAlign: "center",
  fontWeight: 800,
  whiteSpace: "nowrap",
};

// 목록 테이블 데이터 셀 (가운데 정렬)
const td2CellCenter = {
  border: "1px solid #cfd8e3",
  padding: "4px 5px",
  textAlign: "center",
  verticalAlign: "middle",
  background: "#fff",
};

// 목록 테이블 데이터 셀 (좌측 정렬, 제목 컬럼)
const td2CellLeft = {
  ...td2CellCenter,
  textAlign: "left",
  padding: "4px 8px",
};

// 요약 정보 테이블 공통 스타일
export const summaryTableSx = {
  width: "100%",
  borderCollapse: "collapse",
  tableLayout: "fixed",
};

// 필터 바 select 스타일 (버튼 높이 36px 통일)
const filterSelectSx = {
  border: "1px solid #cfd8e3",
  borderRadius: 4,
  padding: "0 10px",
  fontSize: 13,
  background: "#fff",
  outline: "none",
  cursor: "pointer",
  minWidth: 140,
  height: FORM_CONTROL_HEIGHT,
  boxSizing: "border-box",
};

// 작성 폼 입력 셀 (TextField 등 입력 요소 포함, 세로 중앙 정렬)
const writeTdCell = {
  border: "1px solid #cfd8e3",
  padding: "3px 6px",
  background: "#fff",
  verticalAlign: "middle",
};

// 작성 폼 TextField 공통 스타일 (테두리 제거, 폰트 크기·여백 통일)
const formTextFieldSx = {
  "& .MuiOutlinedInput-root": {
    "& fieldset": { border: "none" },
  },
  "& .MuiInputBase-input": {
    fontSize: 13,
    padding: "4px 6px",
  },
  "& .MuiInputBase-input::placeholder": {
    fontSize: 13,
    opacity: 0.55,
  },
};

// 첨부파일 썸네일 박스 스타일 (이미지·PDF·엑셀 공통)
export const attachmentThumbBoxSx = {
  width: 62,
  height: 92,
  borderRadius: "6px",
  overflow: "hidden",
  flexShrink: 0,
  border: "1px solid #d0d7e2",
  backgroundColor: "#f1f4f8",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
};

// 전역 선택 제한을 덮어 화면 텍스트를 드래그로 선택할 수 있게 하는 영역 스타일
const selectableAreaSx = {
  userSelect: "text",
  "& *": {
    userSelect: "text",
  },
};

// PDF 첨부파일을 스크롤 없는 썸네일 카드로 보여주는 공통 스타일
export const pdfThumbButtonSx = {
  width: "100%",
  height: "100%",
  border: "none",
  p: 0,
  backgroundColor: "#fff",
  position: "relative",
};

export const pdfThumbLabelSx = {
  position: "absolute",
  right: 4,
  bottom: 4,
  px: 0.5,
  py: 0.1,
  borderRadius: "4px",
  fontSize: 9,
  fontWeight: 800,
  color: "#fff",
  backgroundColor: "rgba(198, 40, 40, 0.9)",
  lineHeight: 1.2,
};

export const pdfThumbFrameSx = {
  width: "100%",
  height: "100%",
  border: 0,
  pointerEvents: "none",
  backgroundColor: "#fff",
};

// PDF 썸네일용 iframe src 조립 (toolbar·네비게이션 숨김 파라미터 포함)
export function toPdfThumbSrc(fileUrl) {
  const baseUrl = String(fileUrl ?? "").trim();
  if (!baseUrl) return "";
  return `${baseUrl}#page=1&view=FitH&toolbar=0&navpanes=0&scrollbar=0`;
}

// 파일명 → 확장자 뱃지 레이블 추출 (JPEG → JPG 정규화)
export function getFileExtLabel(fileName) {
  const name = String(fileName || "");
  const dot = name.lastIndexOf(".");
  if (dot < 0) return "FILE";
  const ext = name.substring(dot + 1).toUpperCase();
  if (ext === "JPEG") return "JPG";
  return ext || "FILE";
}

// 상세 뷰 로고 헤더 바 스타일 (ElectronicPaymentSheetTab 동일 톤)
export const noticeHeaderBarSx = {
  display: "grid",
  gridTemplateColumns: "1fr 2fr 1fr",
  alignItems: "center",
  background: "#1f4e79",
  padding: "4px 8px",
};

// 상세 뷰 헤더 타이틀 스타일
export const noticeTitleSx = (isMobile) => ({
  textAlign: "center",
  color: "#fff",
  fontWeight: 800,
  letterSpacing: 1,
  fontSize: isMobile ? 15 : 19,
});

// 본문의 [사진 N] 번호를 mapping(이전 번호 → 새 번호, null이면 표시 삭제)대로 바꾸는 함수
function renumberImageMarkers(content, mapping) {
  return String(content || "").replace(IMAGE_MARKER_RE, (marker, n) => {
    if (!(n in mapping)) return marker;
    return mapping[n] == null ? "" : `[사진 ${mapping[n]}]`;
  });
}

// 첨부 이미지 설명 입력칸 스타일
const captionFieldSx = {
  "& .MuiOutlinedInput-root": {
    background: "#fff",
    "& fieldset": { borderColor: "#d7dce3" },
    "&:hover fieldset": { borderColor: "#95afd6" },
  },
  "& .MuiInputBase-input": { padding: "6px 8px" },
};

// 사용자가 정한 첨부 순서(order)에 현재 존재하는 key만 남기고, 순서에 없는 새 key는 뒤에 붙이는 함수
function mergeAttachOrder(order, allKeys) {
  const keySet = new Set(allKeys);
  const kept = order.filter((k) => keySet.has(k));
  const keptSet = new Set(kept);
  return [...kept, ...allKeys.filter((k) => !keptSet.has(k))];
}

// 첨부파일 순번 손잡이 (점 6개 + 순번, 끌어서 순서 변경)
const attachOrderHandleSx = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: "7px",
  flexShrink: 0,
  minWidth: 46,
  height: 40,
  px: 1,
  border: "1px solid transparent",
  borderRadius: "8px",
  background: "transparent",
  color: "#1f4e79",
  fontSize: 13,
  fontWeight: 700,
  lineHeight: 1,
  whiteSpace: "nowrap",
  cursor: "grab",
  "& svg": { fill: "#8a93a3" },
  "&:hover, &:focus-visible": { borderColor: "#cfd8e3", backgroundColor: "#f3f6fb" },
  "&:active": { cursor: "grabbing" },
};

// 대표 이미지 배지 (첨부 줄 왼쪽 위 모서리)
const attachRepBadgeSx = {
  position: "absolute",
  top: -6,
  left: 6,
  display: "inline-flex",
  alignItems: "center",
  height: 18,
  px: 0.75,
  borderRadius: "4px",
  background: "#1f4e79",
  color: "#fff",
  fontSize: 10,
  fontWeight: 800,
  lineHeight: 1,
  pointerEvents: "none",
};

// 파일명 → PreviewOverlay kind 결정 (미지원 형식은 "file" 반환)
export function getNoticeFileKind(fileName) {
  const ext = String(fileName || "").split(".").pop().toLowerCase();
  if (["jpg", "jpeg", "png", "gif", "webp", "bmp"].includes(ext)) return "image";
  if (ext === "pdf") return "pdf";
  if (["xls", "xlsx"].includes(ext)) return "excel";
  return "file";
}
