import { useCallback, useState } from "react";
import api from "api/api";

// 현장 공지(board_type=FIELD) 대분류 옵션 (본사 작성 화면·현장 조회 화면 공용, 이름은 백엔드 CASE WHEN과 동일)
export const FIELD_LARGE_TYPE_OPTIONS = [
  { value: 101, label: "운영" },
  { value: 102, label: "위생·안전" },
  { value: 103, label: "인사·근태" },
  { value: 104, label: "회계·구매" },
  { value: 105, label: "교육" },
  { value: 106, label: "기타" },
];

// 현장 공지 대분류별 중분류 옵션 (목록에 없는 대분류는 중분류 없음, 이름은 백엔드 CASE WHEN과 동일)
export const FIELD_MIDDLE_TYPE_MAP = {
  101: [{ value: 1011, label: "테마특식" }, { value: 1012, label: "메뉴개발" }],
};

// 게시글 첨부파일 최대 개수 (백엔드 MAX_NOTICE_FILE_COUNT와 동일)
export const MAX_NOTICE_FILES = 20;

// 로그인 사용자 ID (반응 여부 조회·반응/댓글 작성자 기준)
const getLoginUserId = () => String(localStorage.getItem("user_id") || "").trim();

// 서버의 반응 집계 문자열("LIKE:3,LAUGH:1")을 { LIKE: 3, LAUGH: 1 } 형태로 풀어 넣는 함수
const withReactionCounts = (item) => {
  if (!item) return item;
  const reaction_counts = {};
  String(item.reaction_summary || "").split(",").forEach((pair) => {
    const [type, cnt] = pair.split(":");
    if (type) reaction_counts[type] = Number(cnt) || 0;
  });
  return { ...item, reaction_counts };
};

export default function useHeadofficeNoticeData() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [noticeFiles, setNoticeFiles] = useState([]);

  // GET /HeadOffice/NoticeList?board_type={NOTICE|CREATIVE|HUMOR}
  const loadList = useCallback(async (boardType = "NOTICE") => {
    setLoading(true);
    try {
      const res = await api.get("/HeadOffice/NoticeList", {
        params: { board_type: boardType, login_user_id: getLoginUserId() },
      });
      setRows(Array.isArray(res.data) ? res.data.map(withReactionCounts) : []);
    } catch (e) {
      console.error("공지사항 목록 조회 실패:", e);
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  // GET /HeadOffice/NoticeDetail?idx={idx}
  const loadDetail = useCallback(async (idx) => {
    setDetailLoading(true);
    try {
      const [detailRes, filesRes] = await Promise.all([
        api.get("/HeadOffice/NoticeDetail", { params: { idx, login_user_id: getLoginUserId() } }),
        api.get("/HeadOffice/NoticeFileList", { params: { notice_idx: idx } }),
      ]);
      const detailData = detailRes.data ? withReactionCounts(detailRes.data) : null;
      setDetail(detailData);
      setNoticeFiles(Array.isArray(filesRes.data) ? filesRes.data : []);
      return detailData;
    } catch (e) {
      console.error("공지사항 상세 조회 실패:", e);
      setDetail(null);
      setNoticeFiles([]);
      return null;
    } finally {
      setDetailLoading(false);
    }
  }, []);

  // POST /HeadOffice/NoticeSave (upsert)
  // 반환값: { ok: true, idx } | { ok: false }
  const saveNotice = useCallback(async ({ editIdx, boardType, title, content, largeType, middleType, expireDt, userId }) => {
    setSaving(true);
    try {
      const res = await api.post("/HeadOffice/NoticeSave", {
        idx: editIdx || null,
        board_type: boardType || "NOTICE",
        title,
        content,
        large_type: largeType,
        middle_type: middleType,
        expire_dt: expireDt || null,
        user_id: userId,
      });
      const idx = res.data?.idx ? Number(res.data.idx) : (editIdx || null);
      return { ok: true, idx };
    } catch (e) {
      console.error("공지사항 저장 실패:", e);
      return { ok: false };
    } finally {
      setSaving(false);
    }
  }, []);

  // POST /HeadOffice/NoticeDelete
  const deleteNotice = useCallback(async ({ idx, userId }) => {
    setLoading(true);
    try {
      await api.post("/HeadOffice/NoticeDelete", { idx, user_id: userId });
      return true;
    } catch (e) {
      console.error("공지사항 삭제 실패:", e);
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  // 첨부파일 동기화: 삭제 대상 삭제 후 신규 파일 업로드
  // pendingFiles: Array<{ file: File, name: string }>
  // deletedFileOrders: Set<number> (삭제할 image_order)
  // 반환값: { uploadedOrders } = 업로드한 파일 순서대로 서버가 매긴 image_order 배열
  // pendingCaptions: pendingFiles와 같은 순서의 이미지 설명 배열 (선택)
  const syncNoticeFiles = useCallback(async ({ noticeIdx, pendingFiles, pendingCaptions = [], deletedFileOrders, existingFiles }) => {
    const uploadedOrders = [];
    if (!noticeIdx) return { uploadedOrders };

    // 삭제
    const toDelete = (existingFiles || []).filter((f) => deletedFileOrders.has(Number(f.image_order)));
    for (const f of toDelete) {
      try {
        await api.delete("/HeadOffice/NoticeFileDelete", {
          params: { notice_idx: noticeIdx, image_order: f.image_order, image_path: f.image_path || "" },
        });
      } catch (e) {
        console.error("공지 파일 삭제 실패:", e);
      }
    }

    // 업로드
    if (pendingFiles && pendingFiles.length > 0) {
      const formData = new FormData();
      formData.append("notice_idx", String(noticeIdx));
      pendingFiles.forEach((pf) => formData.append("files", pf.file));
      formData.append("captions", JSON.stringify(pendingFiles.map((_, i) => pendingCaptions[i] || "")));
      try {
        const res = await api.post("/HeadOffice/NoticeFilesUpload", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        (res.data?.files || []).forEach((f) => uploadedOrders.push(Number(f.image_order)));
      } catch (e) {
        console.error("공지 파일 업로드 실패:", e);
      }
    }
    return { uploadedOrders };
  }, []);

  // POST /HeadOffice/NoticeFileCaptionSave
  // captions: [{ image_order, caption }] → 저장된 첨부 이미지 설명 수정 (빈 값은 설명 삭제)
  const saveNoticeFileCaptions = useCallback(async ({ noticeIdx, captions }) => {
    try {
      await api.post("/HeadOffice/NoticeFileCaptionSave", { notice_idx: noticeIdx, captions });
      return true;
    } catch (e) {
      console.error("첨부 이미지 설명 저장 실패:", e);
      return false;
    }
  }, []);

  // POST /HeadOffice/NoticeFileReorder
  // orders: 화면 순서대로 나열한 현재 image_order 배열 → 서버에서 1부터 다시 매김
  const reorderNoticeFiles = useCallback(async ({ noticeIdx, orders }) => {
    try {
      await api.post("/HeadOffice/NoticeFileReorder", { notice_idx: noticeIdx, orders });
      return true;
    } catch (e) {
      console.error("첨부파일 순서 저장 실패:", e);
      return false;
    }
  }, []);

  // 신규 작성 시 이전 상세 첨부파일 초기화용
  const clearNoticeFiles = useCallback(() => {
    setNoticeFiles([]);
    setDetail(null);
  }, []);

  // 피드에서 사진을 눌렀을 때 해당 글의 첨부파일만 따로 조회하는 함수 (상세 상태는 건드리지 않음)
  const fetchNoticeFiles = useCallback(async (idx) => {
    try {
      const res = await api.get("/HeadOffice/NoticeFileList", { params: { notice_idx: idx } });
      return Array.isArray(res.data) ? res.data : [];
    } catch (e) {
      console.error("첨부파일 조회 실패:", e);
      return [];
    }
  }, []);

  // 목록 행과 열려 있는 상세 데이터에 같은 변경을 반영하는 함수 (반응·댓글 수 갱신용)
  const patchPost = useCallback((idx, patchFn) => {
    setRows((prev) => prev.map((r) => (Number(r.idx) === Number(idx) ? { ...r, ...patchFn(r) } : r)));
    setDetail((prev) => (prev && Number(prev.idx) === Number(idx) ? { ...prev, ...patchFn(prev) } : prev));
  }, []);

  // POST /HeadOffice/NoticeReactionToggle
  // 반응을 누르거나 취소하고 화면의 반응 수·내 반응 표시를 갱신. 실패 시 false 반환
  const toggleReaction = useCallback(async ({ idx, reactionType }) => {
    try {
      const res = await api.post("/HeadOffice/NoticeReactionToggle", {
        notice_idx: idx,
        reaction_type: reactionType,
        user_id: getLoginUserId(),
      });
      if (res.data?.code !== 200) return false;
      const active = !!res.data.active;
      patchPost(idx, (item) => {
        const mine = new Set(String(item.my_reactions || "").split(",").filter(Boolean));
        if (active) mine.add(reactionType);
        else mine.delete(reactionType);
        const counts = { ...(item.reaction_counts || {}) };
        counts[reactionType] = Math.max(0, (Number(counts[reactionType]) || 0) + (active ? 1 : -1));
        return { reaction_counts: counts, my_reactions: Array.from(mine).join(",") };
      });
      return true;
    } catch (e) {
      console.error("반응 저장 실패:", e);
      return false;
    }
  }, [patchPost]);

  // POST /HeadOffice/NoticeViewLog
  // 유머 피드 카드가 화면에 보였을 때 조회 기록을 남기고 화면의 조회수를 1 올림 (실패해도 화면 동작은 그대로)
  const logView = useCallback(async (idx) => {
    try {
      const res = await api.post("/HeadOffice/NoticeViewLog", { idx, login_user_id: getLoginUserId() });
      if (res.data?.code === 200) patchPost(idx, (item) => ({ view_cnt: (Number(item.view_cnt) || 0) + 1 }));
    } catch (e) {
      console.error("조회 기록 저장 실패:", e);
    }
  }, [patchPost]);

  // GET /HeadOffice/NoticeCommentList
  const loadComments = useCallback(async (idx) => {
    try {
      // user_id: 내가 좋아요 누른 댓글(liked_yn) 표시용
      const res = await api.get("/HeadOffice/NoticeCommentList", { params: { notice_idx: idx, user_id: getLoginUserId() } });
      return Array.isArray(res.data) ? res.data : [];
    } catch (e) {
      console.error("댓글 조회 실패:", e);
      return null;
    }
  }, []);

  // POST /HeadOffice/NoticeCommentSave → 성공 시 목록의 댓글 수 +1 (parentIdx가 있으면 해당 원댓글의 답글)
  const saveComment = useCallback(async ({ idx, content, parentIdx = null }) => {
    try {
      const res = await api.post("/HeadOffice/NoticeCommentSave", {
        notice_idx: idx,
        parent_idx: parentIdx,
        content,
        user_id: getLoginUserId(),
      });
      if (res.data?.code !== 200) return false;
      patchPost(idx, (item) => ({ comment_cnt: (Number(item.comment_cnt) || 0) + 1 }));
      return true;
    } catch (e) {
      console.error("댓글 저장 실패:", e);
      return false;
    }
  }, [patchPost]);

  // POST /HeadOffice/NoticeCommentUpdate → 본인 댓글 내용 수정
  const updateComment = useCallback(async ({ commentIdx, content }) => {
    try {
      const res = await api.post("/HeadOffice/NoticeCommentUpdate", {
        idx: commentIdx,
        content,
        user_id: getLoginUserId(),
      });
      return res.data?.code === 200;
    } catch (e) {
      console.error("댓글 수정 실패:", e);
      return false;
    }
  }, []);

  // POST /HeadOffice/NoticeCommentLikeToggle → 댓글 좋아요 누르기/취소, 결과 상태(true/false) 반환 (실패 시 null)
  const toggleCommentLike = useCallback(async (commentIdx) => {
    try {
      const res = await api.post("/HeadOffice/NoticeCommentLikeToggle", { comment_idx: commentIdx, user_id: getLoginUserId() });
      return res.data?.code === 200 ? Boolean(res.data.active) : null;
    } catch (e) {
      console.error("댓글 좋아요 실패:", e);
      return null;
    }
  }, []);

  // POST /HeadOffice/NoticeCommentDelete → 성공 시 목록의 댓글 수에서 삭제된 댓글·답글 수만큼 차감
  const deleteComment = useCallback(async ({ idx, commentIdx }) => {
    try {
      const res = await api.post("/HeadOffice/NoticeCommentDelete", { idx: commentIdx, user_id: getLoginUserId() });
      if (res.data?.code !== 200) return false;
      const removed = Number(res.data?.deleted_cnt) || 1;
      patchPost(idx, (item) => ({ comment_cnt: Math.max(0, (Number(item.comment_cnt) || 0) - removed) }));
      return true;
    } catch (e) {
      console.error("댓글 삭제 실패:", e);
      return false;
    }
  }, [patchPost]);

  return {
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
  };
}
