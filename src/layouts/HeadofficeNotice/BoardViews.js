/* eslint-disable react/prop-types */
/* eslint-disable react/function-component-definition */
// ── 본사 게시판 화면 조각 모음 ────────────────────────────────
// 게시판 탭, 창작게시판 갤러리, 유머게시판 피드, 반응 버튼, 댓글 영역
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Box, IconButton, Popover, Tab, Tabs, TextField, Tooltip } from "@mui/material";
import {
  BicepsFlexed,
  ChevronLeft,
  ChevronRight,
  Frown,
  HandHeart,
  Heart,
  HeartHandshake,
  ImageIcon,
  Laugh,
  MessageCircle,
  Pencil,
  SmilePlus,
  Sparkles,
  ThumbsUp,
  Trash2,
  Eye,
} from "lucide-react";
import Swal from "sweetalert2";

import MDBox from "components/MDBox";
import MDButton from "components/MDButton";
import { toHeadOfficeDocumentViewUrl } from "utils/headOfficeDocumentImageUtils";

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || "http://localhost:8080";
const MAX_COMMENT_LENGTH = 1000; // 댓글 최대 글자 수 (DB VARCHAR(1000))
const FEED_COMMENT_LIMIT = 3; // 유머 피드에 기본으로 표시하는 댓글 수
const FEED_BODY_LINES = 5;    // 유머 피드에서 접힌 상태로 보여주는 본문 줄 수 (자동 줄바꿈 포함 화면 기준)
const FEED_IMAGE_HEIGHT = { xs: 320, sm: 420 }; // 유머 사진 영역 높이 (모바일·데스크톱 px)
// 유머 피드 조회 기준: 카드가 절반 이상 보인 채로 1초 머물면 조회 1회 (같은 화면에 머무는 동안 카드당 1회)
// ponytail: 카드 높이가 화면의 2배를 넘으면(본문·댓글을 크게 펼친 경우) 절반이 동시에 보이지 않아 집계되지 않음, 필요하면 화면 대비 비율 기준 추가
const FEED_VIEW_RATIO = 0.5;
const FEED_VIEW_DWELL_MS = 1000;

// ── ERP 공통 색상 (공지사항 화면과 같은 값) ──────────────────
const C = {
  navy: "#1f4e79",
  border: "#cfd8e3",
  borderSoft: "#e6ebf1",
  headBg: "#e9f0fb",
  labelBg: "#f3f6fb",
  text: "#1f2937",
  body: "#344054",
  muted: "#8a93a3",
  sub: "#6b7280",
};

// ── 반응 버튼 색상 (종류별로 눌렀을 때만 색이 들어감) ─────────
const REACTION_TONE = {
  red: { color: "#c0392b", bg: "#fdf1f0", border: "#efc2bd" },
  amber: { color: "#a16207", bg: "#fdf6e3", border: "#ecd59a" },
  navy: { color: C.navy, bg: C.headBg, border: "#95afd6" },
  violet: { color: "#6b46c1", bg: "#f5f1fc", border: "#d5c7ef" },
  rose: { color: "#be185d", bg: "#fdf2f7", border: "#f1c3d8" },
  green: { color: "#2f7d4f", bg: "#eef7f1", border: "#bddfc9" },
  orange: { color: "#c2410c", bg: "#fff4ed", border: "#f4ceb4" },
  slate: { color: "#475569", bg: "#f1f4f8", border: "#c9d2de" },
};

// ── 반응 종류 정의 ────────────────────────────────────────────
// type: DB reaction_type 값 (백엔드 NoticeReactionToggle 허용 목록과 같아야 함)
export const REACTIONS = {
  LIKE: { type: "LIKE", label: "좋아요", Icon: ThumbsUp, tone: "navy" },
  LOVE: { type: "LOVE", label: "최고예요", Icon: Heart, tone: "red", fill: true },
  LAUGH: { type: "LAUGH", label: "웃겨요", Icon: Laugh, tone: "amber" },
  WOW: { type: "WOW", label: "놀라워요", Icon: Sparkles, tone: "violet" },
  TOUCHED: { type: "TOUCHED", label: "감동이에요", Icon: HandHeart, tone: "rose" },
  EMPATHY: { type: "EMPATHY", label: "공감돼요", Icon: HeartHandshake, tone: "green" },
  CHEER: { type: "CHEER", label: "응원해요", Icon: BicepsFlexed, tone: "orange" },
  SAD: { type: "SAD", label: "슬퍼요", Icon: Frown, tone: "slate" },
};

// 글 하나의 반응 종류별 개수 (훅에서 reaction_summary를 풀어 reaction_counts로 넣어둠)
const countOf = (row, type) => Number(row?.reaction_counts?.[type]) || 0;

// 글 하나에 달린 반응 수 합계 (갤러리 카드에 표시)
const totalReactionCount = (row, reactions) => reactions.reduce((sum, { type }) => sum + countOf(row, type), 0);

// 서버 파일 경로 → 화면 표시용 이미지 주소
const toImageUrl = (path) => (path ? toHeadOfficeDocumentViewUrl(`${API_BASE_URL}${path}`) : "");

// 작성자 표시 문자열 (이름 + 직급)
export const writerText = (row) =>
  row?.user_name ? `${row.user_name}${row.position_name ? ` ${row.position_name}` : ""}` : "-";

// 작성일시를 "방금 전 / N분 전 / N시간 전 / 어제 / MM.DD" 형태로 바꾸는 함수
// 서버 시각이 브라우저보다 앞서 있으면(로컬 개발 환경) 날짜로 표시
// withTime: 하루가 지난 글을 "어제" 대신 "MM.DD HH:mm" (다른 해는 "YYYY.MM.DD HH:mm")로 표시 (댓글용)
export function formatPostTime(regDt, withTime = false) {
  const text = String(regDt || "");
  if (!text) return "-";
  const date = new Date(text.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return text;
  const diffMin = Math.floor((Date.now() - date.getTime()) / 60000);
  const md = `${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;
  const sameYear = date.getFullYear() === new Date().getFullYear();
  const dateText = sameYear ? md : `${date.getFullYear()}.${md}`;
  if (diffMin < 0) return `${md} ${text.slice(11, 16)}`;
  if (diffMin < 1) return "방금 전";
  if (diffMin < 60) return `${diffMin}분 전`;
  if (diffMin < 60 * 24) return `${Math.floor(diffMin / 60)}시간 전`;
  if (withTime) return `${dateText} ${text.slice(11, 16)}`;
  if (diffMin < 60 * 48) return "어제";
  return dateText;
}

// ── 본문 안 사진 위치 표시 ([사진 N]) ────────────────────────
// N = 첨부파일 순번 (작성 화면 손잡이 번호, 서버 image_order 정렬 기준 위치)
export const IMAGE_MARKER_RE = /\[사진\s*(\d+)\]/g;

// 미리보기용으로 본문에서 사진 위치 표시를 지우는 함수 (갤러리 카드, 접힌 피드)
export const stripImageMarkers = (text) =>
  String(text || "").replace(IMAGE_MARKER_RE, "").replace(/\n{3,}/g, "\n\n").trim();

// 첨부파일 목록 → 순번(1부터)별 이미지 정보 (이미지가 아닌 파일 순번은 비어 있음)
export function buildPostImages(files) {
  const byPos = new Map();
  [...(files || [])]
    .sort((a, b) => Number(a.image_order) - Number(b.image_order))
    .forEach((f, i) => {
      const ext = String(f.image_name || "").split(".").pop().toLowerCase();
      if (!f.image_path || !["jpg", "jpeg", "png", "gif", "webp", "bmp"].includes(ext)) return;
      byPos.set(i + 1, {
        key: `saved-${f.image_order}`,
        url: `${API_BASE_URL}${f.image_path}`,
        viewUrl: toImageUrl(f.image_path),
        name: f.image_name || "",
        caption: String(f.image_caption || "").trim(),
      });
    });
  return byPos;
}

// 본문 속 사진 한 장 (사진 + 선택 캡션)
// - 사진은 원래 크기로 두고, 본문 칸보다 크거나 640px보다 길 때만 줄임
function PostFigure({ image, onOpen }) {
  return (
    <MDBox component="figure" sx={{ m: "20px 0", textAlign: "center" }}>
      <MDBox
        component="button"
        type="button"
        aria-label={`${image.caption || image.name} 크게 보기`}
        onClick={() => onOpen && onOpen(image.key)}
        sx={{
          display: "inline-block",
          maxWidth: "100%",
          p: 0,
          border: `1px solid ${C.borderSoft}`,
          borderRadius: "8px",
          overflow: "hidden",
          background: C.labelBg,
          verticalAlign: "top",
          cursor: onOpen ? "zoom-in" : "default",
          transition: "border-color .15s, box-shadow .15s",
          "&:hover": onOpen ? { borderColor: "#95afd6", boxShadow: "0 3px 12px rgba(31,78,121,0.10)" } : {},
          "&:focus-visible": { outline: "2px solid #95afd6", outlineOffset: 2 },
        }}
      >
        <img
          src={image.viewUrl}
          alt={image.caption || image.name}
          loading="lazy"
          style={{ display: "block", maxWidth: "100%", maxHeight: 640, width: "auto", height: "auto" }}
        />
      </MDBox>
      {image.caption && (
        <MDBox component="figcaption" sx={{ mt: 1, fontSize: 13, lineHeight: 1.5, color: C.sub, wordBreak: "keep-all" }}>
          {image.caption}
        </MDBox>
      )}
    </MDBox>
  );
}

// ── 수정·삭제 아이콘 버튼 (첨부파일 다운로드·삭제 버튼과 같은 모양) ──
const ACTION_TONE = {
  edit: { Icon: Pencil, color: C.navy, bg: "#f5f8ff", border: "#c7d2e6", hoverBg: "#eaf2ff", hoverBorder: "#95afd6" },
  delete: { Icon: Trash2, color: "#d32f2f", bg: "#fff1f1", border: "#e2b4b4", hoverBg: "#ffe3e3", hoverBorder: "#d99a9a" },
};

export function ActionIconButton({ kind, label, onClick, size = 30 }) {
  const t = ACTION_TONE[kind];
  const { Icon } = t;
  return (
    <Tooltip title={label} arrow>
      <IconButton
        size="small"
        aria-label={label}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        sx={{
          width: size,
          height: size,
          borderRadius: "8px",
          border: `1px solid ${t.border}`,
          backgroundColor: t.bg,
          color: t.color,
          transition: "background-color .15s, border-color .15s",
          "&:hover": { backgroundColor: t.hoverBg, borderColor: t.hoverBorder },
        }}
      >
        <Icon size={Math.round(size * 0.53)} strokeWidth={2.1} />
      </IconButton>
    </Tooltip>
  );
}

// ──────────────────────────────────────────────────────────────
// 창작·유머 게시글 상세 (폭은 감싸는 카드가 정함, 가운데 800px)
// - 제목 → 작성자·작성일 → 본문(사진 포함) → 반응 순서의 글 형태
// ──────────────────────────────────────────────────────────────
// showViews: 작성자 줄 오른쪽에 조회수 표시 여부 (창작게시판)
export function PostArticle({ post, files, reactions, onToggleReaction, onOpenImage, isMobile, showViews = false }) {
  const imageCnt = buildPostImages(files).size;
  const commentCnt = Number(post?.comment_cnt) || 0;
  const fullDate = String(post?.reg_dt || "").slice(0, 16).replace(/-/g, ".");

  return (
    <MDBox component="article" sx={{ px: isMobile ? 2 : 3, pt: isMobile ? 2.5 : 3.5, pb: 3 }}>
      {/* 제목 */}
      <MDBox
        component="h1"
        sx={{ m: 0, fontSize: isMobile ? 19 : 23, fontWeight: 800, lineHeight: 1.4, letterSpacing: "-0.01em", color: C.text, wordBreak: "keep-all", overflowWrap: "anywhere" }}
      >
        {post?.title || "제목 없음"}
      </MDBox>

      {/* 작성자·작성일 + 사진·댓글 수 */}
      <MDBox sx={{ display: "flex", alignItems: "center", gap: 1.25, mt: 2, pb: 2.25, borderBottom: `1px solid ${C.borderSoft}` }}>
        <Avatar name={post?.user_name} size={38} />
        <MDBox sx={{ flex: 1, minWidth: 0 }}>
          <MDBox sx={{ fontSize: 14, fontWeight: 800, color: C.text, lineHeight: 1.35 }}>{writerText(post)}</MDBox>
          <MDBox sx={{ fontSize: 12, color: C.muted, lineHeight: 1.35, fontVariantNumeric: "tabular-nums" }} title={post?.reg_dt || ""}>
            {fullDate}
            {/* "N분 전"처럼 상대 시간일 때만 덧붙임 */}
            {/(전|어제)$/.test(formatPostTime(post?.reg_dt)) && ` · ${formatPostTime(post?.reg_dt)}`}
          </MDBox>
        </MDBox>
        <MDBox sx={{ display: "flex", alignItems: "center", gap: 1.5, flexShrink: 0, fontSize: 12, color: C.sub, fontVariantNumeric: "tabular-nums" }}>
          {showViews && (
            <MDBox component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }} title="조회수">
              <Eye size={14} />
              {Number(post?.view_cnt) || 0}
            </MDBox>
          )}
          {imageCnt > 0 && (
            <MDBox component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }} title="사진 수">
              <ImageIcon size={14} />
              {imageCnt}
            </MDBox>
          )}
          <MDBox component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }} title="댓글 수">
            <MessageCircle size={14} />
            {commentCnt}
          </MDBox>
        </MDBox>
      </MDBox>

      {/* 본문 ([사진 N] 자리에 사진·캡션, 자리를 안 정한 사진은 본문 아래) */}
      {post?.content || imageCnt > 0 ? (
        <PostBody
          content={post?.content}
          files={files}
          showUnplaced
          onOpenImage={onOpenImage}
          sx={{ pt: 2.75, fontSize: isMobile ? 14 : 15, lineHeight: 1.8, color: "#273142" }}
        />
      ) : (
        <MDBox sx={{ pt: 2.75, fontSize: 14, color: C.muted }}>내용이 없습니다.</MDBox>
      )}

      {/* 반응 */}
      {reactions.length > 0 && post && (
        <MDBox sx={{ mt: 3.5, pt: 2.25, borderTop: `1px dashed ${C.borderSoft}`, display: "flex", flexDirection: "column", alignItems: "center", gap: 1.25 }}>
          <MDBox component="span" sx={{ fontSize: 12, fontWeight: 700, color: C.sub }}>이 글 어떠셨나요?</MDBox>
          <ReactionBar row={post} reactions={reactions} onToggle={onToggleReaction} />
        </MDBox>
      )}
    </MDBox>
  );
}

// ──────────────────────────────────────────────────────────────
// 게시글 본문 (글 사이 [사진 N] 자리에 해당 사진을 넣어 보여줌)
// - showUnplaced: 본문에 자리를 정하지 않은 사진을 본문 아래에 이어서 보여줄지 여부
// ──────────────────────────────────────────────────────────────
export function PostBody({ content, files, onOpenImage, showUnplaced = false, sx }) {
  const images = buildPostImages(files);
  const text = String(content || "");
  const parts = [];
  const used = new Set();
  let last = 0;

  Array.from(text.matchAll(IMAGE_MARKER_RE)).forEach((m) => {
    parts.push({ type: "text", value: text.slice(last, m.index) });
    const pos = Number(m[1]);
    if (images.has(pos) && !used.has(pos)) {
      parts.push({ type: "image", pos });
      used.add(pos);
    }
    last = m.index + m[0].length;
  });
  parts.push({ type: "text", value: text.slice(last) });

  const unplaced = showUnplaced ? Array.from(images.keys()).filter((pos) => !used.has(pos)) : [];

  return (
    <MDBox sx={{ fontSize: 13, lineHeight: 1.7, color: C.body, wordBreak: "break-word", userSelect: "text", ...sx }}>
      {parts.map((p, i) => {
        if (p.type === "image") {
          return <PostFigure key={`img-${p.pos}`} image={images.get(p.pos)} onOpen={onOpenImage} />;
        }
        // 사진 앞뒤 줄바꿈 한 줄은 사진 여백으로 대신함
        const value = p.value.replace(/^\n/, "").replace(/\n$/, "");
        if (!value) return null;
        // eslint-disable-next-line react/no-array-index-key
        return <MDBox key={`txt-${i}`} sx={{ whiteSpace: "pre-wrap" }}>{value}</MDBox>;
      })}
      {unplaced.map((pos) => (
        <PostFigure key={`rest-${pos}`} image={images.get(pos)} onOpen={onOpenImage} />
      ))}
    </MDBox>
  );
}

// 내가 누른 반응 종류 집합
const myReactionSet = (row) => new Set(String(row?.my_reactions || "").split(",").filter(Boolean));

// ── 작성자 이니셜 동그라미 ───────────────────────────────────
function Avatar({ name, size = 32 }) {
  return (
    <MDBox
      sx={{
        width: size,
        height: size,
        borderRadius: "50%",
        flexShrink: 0,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: C.headBg,
        border: `1px solid ${C.border}`,
        color: C.navy,
        fontSize: Math.round(size * 0.4),
        fontWeight: 800,
        lineHeight: 1,
      }}
    >
      {String(name || "?").trim().charAt(0) || "?"}
    </MDBox>
  );
}

// ──────────────────────────────────────────────────────────────
// 게시판 탭 (공지사항 / 창작게시판 / 유머게시판)
// - ERP 공통 탭(HeadOfficeTab 등)과 같은 회색 바탕·주황 인디케이터 스타일
// ──────────────────────────────────────────────────────────────
const TAB_NUMBER_ICONS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣"];

export function BoardTabs({ boards, value, onChange }) {
  const keys = Object.keys(boards);
  const tabIndex = Math.max(0, keys.indexOf(value));

  return (
    <Tabs
      value={tabIndex}
      onChange={(_, newIndex) => onChange(keys[newIndex])}
      variant="scrollable"
      scrollButtons="auto"
      sx={{
        flexShrink: 0,
        backgroundColor: "#f7f7f7",
        borderRadius: "16px 16px 0 0",
        "& .MuiTabs-indicator": {
          backgroundColor: "#ff9800",
          height: "3px",
          borderRadius: "3px",
        },
      }}
    >
      {keys.map((key, index) => (
        <Tab
          key={key}
          label={
            <Box display="flex" alignItems="center" gap={1}>
              <span>{TAB_NUMBER_ICONS[index]}</span>
              <span>{boards[key].label}</span>
            </Box>
          }
          sx={{
            fontSize: "0.8rem",
            minWidth: 120,
            textTransform: "none",
            color: tabIndex === index ? "#ff9800" : "#666",
            fontWeight: "bold",
            transition: "0.2s",
            "&:hover": {
              color: "#ff9800",
              opacity: 0.8,
            },
          }}
        />
      ))}
    </Tabs>
  );
}

// ──────────────────────────────────────────────────────────────
// 반응 영역
// - 이미 달린 반응만 칩(아이콘 + 개수)으로 보여주고, "+" 버튼으로 반응 선택창을 엶
// - 같은 반응을 다시 누르면 취소, 서버 응답 전 연타는 막음
// ──────────────────────────────────────────────────────────────
export function ReactionBar({ row, reactions, onToggle }) {
  const [pendingType, setPendingType] = useState(null); // 서버 응답 대기 중인 반응 종류
  const [pickerAnchor, setPickerAnchor] = useState(null); // 반응 선택창 기준 버튼
  const mine = myReactionSet(row);

  // 반응 누르기/취소 처리 (카드 클릭으로 번지지 않게 막음)
  const handleToggle = async (e, type) => {
    e.stopPropagation();
    setPickerAnchor(null);
    if (pendingType) return;
    setPendingType(type);
    await onToggle(row, type);
    setPendingType(null);
  };

  // 개수가 있거나 내가 누른 반응만 칩으로 표시
  const shown = reactions.filter(({ type }) => countOf(row, type) > 0 || mine.has(type));

  return (
    <MDBox sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
      {/* 달린 반응 칩 */}
      {shown.map(({ type, label, Icon, tone, fill }) => {
        const active = mine.has(type);
        const t = REACTION_TONE[tone];
        const cnt = countOf(row, type);
        return (
          <MDBox
            key={type}
            component="button"
            type="button"
            title={label}
            aria-pressed={active}
            aria-label={`${label} ${cnt}`}
            onClick={(e) => handleToggle(e, type)}
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.6,
              height: 30,
              px: 1.1,
              borderRadius: "15px",
              border: `1px solid ${active ? t.border : C.borderSoft}`,
              background: active ? t.bg : "#fff",
              color: active ? t.color : C.sub,
              fontSize: 12,
              fontWeight: 700,
              lineHeight: 1,
              cursor: pendingType ? "wait" : "pointer",
              transition: "background-color .15s, border-color .15s, color .15s",
              "&:hover": { borderColor: t.border, color: t.color },
              "&:focus-visible": { outline: `2px solid #95afd6`, outlineOffset: 1 },
            }}
          >
            <Icon size={15} strokeWidth={2.2} fill={active && fill ? "currentColor" : "none"} />
            <span style={{ fontVariantNumeric: "tabular-nums" }}>{cnt}</span>
          </MDBox>
        );
      })}

      {/* 반응 추가 버튼 (반응이 하나도 없으면 글자도 함께 표시) */}
      <MDBox
        component="button"
        type="button"
        aria-label="반응 남기기"
        aria-haspopup="true"
        onClick={(e) => {
          e.stopPropagation();
          setPickerAnchor(e.currentTarget);
        }}
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 0.6,
          height: 30,
          px: shown.length ? 0.9 : 1.1,
          borderRadius: "15px",
          border: `1px dashed ${C.border}`,
          background: "#fff",
          color: C.sub,
          fontSize: 12,
          fontWeight: 700,
          lineHeight: 1,
          cursor: "pointer",
          "&:hover": { borderColor: "#95afd6", color: C.navy, background: C.labelBg },
          "&:focus-visible": { outline: `2px solid #95afd6`, outlineOffset: 1 },
        }}
      >
        <SmilePlus size={15} strokeWidth={2.2} />
        {!shown.length && <span>반응 남기기</span>}
      </MDBox>

      {/* 반응 선택창 */}
      <Popover
        open={!!pickerAnchor}
        anchorEl={pickerAnchor}
        onClose={() => setPickerAnchor(null)}
        onClick={(e) => e.stopPropagation()}
        anchorOrigin={{ vertical: "top", horizontal: "left" }}
        transformOrigin={{ vertical: "bottom", horizontal: "left" }}
        slotProps={{ paper: { sx: { mt: -0.75, p: 0.75, borderRadius: "8px", border: `1px solid ${C.border}`, boxShadow: "0 6px 18px rgba(31,78,121,0.12)" } } }}
      >
        <MDBox sx={{ display: "grid", gridTemplateColumns: "repeat(4, 72px)", gap: 0.5 }}>
          {reactions.map(({ type, label, Icon, tone, fill }) => {
            const active = mine.has(type);
            const t = REACTION_TONE[tone];
            return (
              <MDBox
                key={type}
                component="button"
                type="button"
                aria-pressed={active}
                onClick={(e) => handleToggle(e, type)}
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 0.5,
                  height: 58,
                  border: `1px solid ${active ? t.border : "transparent"}`,
                  borderRadius: "6px",
                  background: active ? t.bg : "#fff",
                  color: t.color,
                  cursor: "pointer",
                  transition: "background-color .12s",
                  "&:hover": { background: t.bg },
                  "&:focus-visible": { outline: `2px solid #95afd6`, outlineOffset: -2 },
                }}
              >
                <Icon size={20} strokeWidth={2} fill={active && fill ? "currentColor" : "none"} />
                <MDBox component="span" sx={{ fontSize: 11, fontWeight: 700, color: active ? t.color : C.body, lineHeight: 1 }}>
                  {label}
                </MDBox>
              </MDBox>
            );
          })}
        </MDBox>
      </Popover>
    </MDBox>
  );
}

// ──────────────────────────────────────────────────────────────
// 댓글 영역 (목록 + 입력)
// - 상세 카드는 전체 댓글을 표시하고, 피드는 화면 근처에서 조회해 원댓글 처음 3개를 표시
// - 답글은 원댓글 아래에 모두 펼쳐 표시하고 "답글 숨기기"로 접음 (답글의 답글도 같은 원댓글 아래에 등록)
// - 댓글마다 하트로 좋아요 누르기/취소
// - Enter 등록, Shift+Enter 줄바꿈 (한글 조합 중 Enter는 무시)
// ──────────────────────────────────────────────────────────────
export function CommentSection({ noticeIdx, loginUserId, loadComments, saveComment, updateComment, deleteComment, toggleCommentLike, dense = false, previewLimit, knownEmpty = false, inputRef }) {
  const [comments, setComments] = useState(knownEmpty ? [] : null); // null: 조회 중, 배열: 댓글·답글 목록
  const [showAll, setShowAll] = useState(false);  // 미리보기에서 전체 댓글을 펼쳤는지 여부
  const [shouldLoad, setShouldLoad] = useState(!previewLimit);
  const sectionRef = useRef(null);
  const latestRequest = useRef(0);
  const ownInputRef = useRef(null);
  const inputEl = inputRef || ownInputRef;         // 댓글 입력창 (피드 카드의 댓글 아이콘에서도 포커스)
  const [input, setInput] = useState("");          // 입력 중인 댓글 내용
  const [posting, setPosting] = useState(false);   // 등록 요청 중 여부
  const [replyTo, setReplyTo] = useState(null);    // 답글 입력창을 연 원댓글 { idx, name }, null이면 닫힘
  const [replyInput, setReplyInput] = useState(""); // 원댓글 밑 답글 입력창의 내용
  const replyInputRef = useRef(null);              // 원댓글 밑 답글 입력창
  const [hiddenReplies, setHiddenReplies] = useState(() => new Set()); // 답글을 접은 원댓글 번호 목록 (기본은 모두 펼침)
  const [editIdx, setEditIdx] = useState(null);    // 수정 중인 댓글 번호
  const [editText, setEditText] = useState("");    // 수정 중인 댓글 내용
  const [editSaving, setEditSaving] = useState(false); // 수정 저장 요청 중 여부

  // 댓글이 있는 피드 전체를 한꺼번에 요청하지 않도록, 화면 근처의 카드부터 불러옵니다.
  // 댓글이 없는 글은 조회하지 않고 빈 목록으로 시작합니다.
  useEffect(() => {
    if (shouldLoad || knownEmpty) return undefined;
    if (typeof IntersectionObserver === "undefined") {
      setShouldLoad(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setShouldLoad(true);
    }, { rootMargin: "200px" });
    observer.observe(sectionRef.current);
    return () => observer.disconnect();
  }, [shouldLoad, knownEmpty]);

  // 해당 글의 댓글 목록을 다시 조회하는 함수
  const refresh = useCallback(async () => {
    const request = ++latestRequest.current;
    const list = await loadComments(noticeIdx);
    // 등록 직후 다시 조회했다면 이전 미리보기 요청의 결과가 새 목록을 덮지 않도록 합니다.
    if (request === latestRequest.current) setComments(list || []);
  }, [loadComments, noticeIdx]);

  useEffect(() => {
    if (shouldLoad) refresh();
  }, [refresh, shouldLoad]);

  // 댓글·답글 저장 요청 (parentIdx가 있으면 답글), 성공 여부 반환
  const postComment = async (text, parentIdx) => {
    const content = text.trim();
    if (!content || posting) return false;
    setPosting(true);
    const ok = await saveComment({ idx: noticeIdx, content, parentIdx });
    setPosting(false);
    if (!ok) Swal.fire({ title: "실패", text: "댓글 등록 중 오류가 발생했습니다.", icon: "error" });
    return ok;
  };

  // 하단 입력창의 일반 댓글 등록 처리
  const handleSubmit = async () => {
    if (!(await postComment(input, null))) return;
    setInput("");
    // 새 댓글은 목록 끝에 추가되므로 등록 직후에는 전체를 펼쳐 보여줍니다.
    if (previewLimit) setShowAll(true);
    refresh();
  };

  // 원댓글 아래 답글 입력창의 답글 등록 처리 (등록 후 답글 목록을 펼침)
  const handleReplySubmit = async () => {
    const rootIdx = replyTo.idx;
    if (!(await postComment(replyInput, rootIdx))) return;
    setReplyInput("");
    setReplyTo(null);
    showReplies(rootIdx);
    refresh();
  };

  // 답글 달기: 원댓글 밑에 답글 입력창을 열고 앞에 상대 이름(@이름)을 넣음
  const startReply = (c, rootIdx) => {
    setReplyTo({ idx: rootIdx, name: c.user_name });
    setReplyInput((prev) => `@${c.user_name} ${prev.replace(MENTION_PREFIX_RE, "")}`);
    showReplies(rootIdx);
  };
  const cancelReply = () => {
    setReplyTo(null);
    setReplyInput("");
  };

  // 답글 입력창이 열리거나 대상이 바뀌면 입력창 끝으로 커서 이동
  useEffect(() => {
    const el = replyInputRef.current;
    if (!replyTo || !el) return;
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
  }, [replyTo]);

  // 원댓글 아래 답글 목록 펼침 / 접기
  const toggleReplies = (rootIdx) => {
    setHiddenReplies((prev) => {
      const next = new Set(prev);
      if (next.has(rootIdx)) next.delete(rootIdx);
      else next.add(rootIdx);
      return next;
    });
  };
  // 접어 둔 답글 목록을 다시 펼침 (답글 달기·등록 시)
  const showReplies = (rootIdx) => {
    setHiddenReplies((prev) => {
      const next = new Set(prev);
      next.delete(rootIdx);
      return next;
    });
  };

  // 본인 댓글 수정 시작 / 취소
  const startEdit = (c) => {
    setEditIdx(c.idx);
    setEditText(c.content || "");
  };
  const cancelEdit = () => {
    setEditIdx(null);
    setEditText("");
  };

  // 본인 댓글 수정 저장 처리
  const handleUpdate = async () => {
    const content = editText.trim();
    if (!content || editSaving) return;
    setEditSaving(true);
    const ok = await updateComment({ commentIdx: editIdx, content });
    setEditSaving(false);
    if (!ok) {
      Swal.fire({ title: "실패", text: "댓글 수정 중 오류가 발생했습니다.", icon: "error" });
      return;
    }
    cancelEdit();
    refresh();
  };

  // 본인 댓글 삭제 처리 (원댓글이면 달린 답글도 함께 삭제)
  const handleDelete = async (commentIdx, replyCount = 0) => {
    const confirm = await Swal.fire({
      title: "댓글을 삭제할까요?",
      text: replyCount > 0 ? `답글 ${replyCount}개도 함께 삭제됩니다.` : undefined,
      icon: "warning",
      showCancelButton: true,
      confirmButtonText: "삭제",
      cancelButtonText: "취소",
      confirmButtonColor: "#d32f2f",
    });
    if (!confirm.isConfirmed) return;
    const ok = await deleteComment({ idx: noticeIdx, commentIdx });
    if (!ok) {
      Swal.fire({ title: "실패", text: "댓글 삭제 중 오류가 발생했습니다.", icon: "error" });
      return;
    }
    if (replyTo?.idx === commentIdx) cancelReply();
    refresh();
  };

  // 원댓글 목록과 원댓글 번호별 답글 묶음 (둘 다 등록순)
  const roots = [];
  const repliesOf = new Map();
  (comments || []).forEach((c) => {
    if (c.parent_idx == null) roots.push(c);
    else repliesOf.set(String(c.parent_idx), [...(repliesOf.get(String(c.parent_idx)) || []), c]);
  });
  const hasMoreComments = Boolean(previewLimit && roots.length > previewLimit);
  const visibleRoots = hasMoreComments && !showAll ? roots.slice(0, previewLimit) : roots;
  const avatarSize = dense ? 26 : 28;

  // 댓글 좋아요 누르기/취소 후 해당 댓글의 좋아요 수와 내 좋아요 여부만 바로 반영
  const handleLike = async (c) => {
    const active = await toggleCommentLike(c.idx);
    if (active === null) {
      Swal.fire({ title: "실패", text: "좋아요 처리 중 오류가 발생했습니다.", icon: "error" });
      return;
    }
    setComments((list) => list.map((item) => (item.idx !== c.idx ? item : {
      ...item,
      liked_yn: active ? "Y" : "N",
      like_cnt: Math.max(0, (Number(item.like_cnt) || 0) + (active ? 1 : -1)),
    })));
  };

  // 댓글 한 건 표시 (원댓글·답글 공통, 인스타그램형 배치)
  // - 1줄: 이름·직책(굵게) + 내용, 오른쪽 끝 하트
  // - 2줄: 시간 · 좋아요 N개 · 답글 달기 · (본인) 수정 · 삭제
  const renderComment = (c, rootIdx, replyCount = 0) => {
    const editing = editIdx === c.idx;
    const liked = c.liked_yn === "Y";
    const likeCount = Number(c.like_cnt) || 0;
    return (
      <MDBox sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
        <Avatar name={c.user_name} size={c.parent_idx == null ? avatarSize : 22} />
        <MDBox sx={{ flex: 1, minWidth: 0 }}>
          {/* 이름과 내용 (이름 뒤에 내용을 이어서 표시) */}
          <MDBox sx={{ fontSize: 13, lineHeight: 1.5, color: C.body, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
            <MDBox component="span" sx={{ mr: 0.75, fontWeight: 800, color: C.text }}>{writerText(c)}</MDBox>
            {!editing && <CommentText content={c.content} />}
          </MDBox>

          {/* 시간·좋아요 수·답글 달기·본인 수정/삭제 줄 (수정 중에는 숨김) */}
          {!editing && (
            <MDBox sx={{ mt: 0.25, display: "flex", alignItems: "center", flexWrap: "wrap", columnGap: 1.5, fontSize: 11.5, lineHeight: 1, color: C.muted }}>
              <MDBox component="span">
                {formatPostTime(c.reg_dt, true)}
                {c.edited_yn === "Y" && " · 수정됨"}
              </MDBox>
              {likeCount > 0 && <MDBox component="span" sx={{ fontWeight: 700, color: C.sub }}>{`좋아요 ${likeCount}개`}</MDBox>}
              {/* 답글에 단 답글도 같은 원댓글 아래로 등록 */}
              <MDBox component="button" type="button" onClick={() => startReply(c, rootIdx)} sx={replyLinkSx}>
                답글 달기
              </MDBox>
              {c.user_id === loginUserId && (
                <>
                  <MDBox component="button" type="button" onClick={() => startEdit(c)} sx={replyLinkSx}>
                    수정
                  </MDBox>
                  <MDBox component="button" type="button" onClick={() => handleDelete(c.idx, replyCount)} sx={replyLinkSx}>
                    삭제
                  </MDBox>
                </>
              )}
            </MDBox>
          )}

          {editing && (
            /* 댓글 수정 입력 (Enter 저장, Shift+Enter 줄바꿈, Esc 취소) */
            <MDBox sx={{ mt: 0.5, display: "flex", flexDirection: "column", gap: 0.75 }}>
              <TextField
                fullWidth
                multiline
                autoFocus
                maxRows={6}
                size="small"
                value={editText}
                onChange={(e) => setEditText(e.target.value.slice(0, MAX_COMMENT_LENGTH))}
                onKeyDown={(e) => {
                  if (e.key === "Escape") cancelEdit();
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    handleUpdate();
                  }
                }}
                inputProps={{ "aria-label": "댓글 수정", style: { fontSize: 12.5, lineHeight: 1.5 } }}
                sx={commentInputSx}
              />
              <MDBox sx={{ display: "flex", justifyContent: "flex-end", gap: 0.75 }}>
                <MDButton variant="outlined" color="secondary" size="small" onClick={cancelEdit} sx={{ fontSize: 11, minWidth: 56 }}>
                  취소
                </MDButton>
                <MDButton variant="gradient" color="info" size="small" onClick={handleUpdate} disabled={editSaving || !editText.trim()} sx={{ fontSize: 11, minWidth: 56 }}>
                  {editSaving ? "저장중" : "저장"}
                </MDButton>
              </MDBox>
            </MDBox>
          )}
        </MDBox>

        {/* 댓글 좋아요 하트 (누르면 빨간 하트, 다시 누르면 취소) */}
        <IconButton
          aria-label={liked ? "좋아요 취소" : "좋아요"}
          aria-pressed={liked}
          onClick={() => handleLike(c)}
          sx={{ width: 26, height: 26, mt: "-3px", flexShrink: 0, color: liked ? "#ed4956" : C.muted, "&:hover": { color: liked ? "#ed4956" : C.text } }}
        >
          <Heart size={14} fill={liked ? "currentColor" : "none"} strokeWidth={2} />
        </IconButton>
      </MDBox>
    );
  };

  return (
    <MDBox ref={sectionRef} sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      {/* 댓글 목록 (피드에서 댓글이 없으면 입력창만 표시) */}
      {comments === null ? (
        <MDBox sx={{ fontSize: 12, color: C.muted }}>댓글을 불러오는 중...</MDBox>
      ) : roots.length === 0 ? (
        !previewLimit && <MDBox sx={{ fontSize: 12, color: C.muted }}>아직 댓글이 없습니다.</MDBox>
      ) : (
        <MDBox component="ul" sx={{ listStyle: "none", m: 0, p: 0, display: "flex", flexDirection: "column" }}>
          {visibleRoots.map((c) => {
            const replies = repliesOf.get(String(c.idx)) || [];
            const repliesOpen = !hiddenReplies.has(c.idx);
            return (
              <MDBox component="li" key={c.idx} sx={{ py: 0.75, "& + li": { borderTop: `1px solid ${C.borderSoft}` } }}>
                {renderComment(c, c.idx, replies.length)}

                {/* 원댓글에 달린 답글 (접힘 상태에서는 개수만 표시, 원댓글 본문 위치에 맞춰 들여씀) */}
                {replies.length > 0 && (
                  <MDBox sx={{ pl: `${avatarSize + 8}px` }}>
                    <MDBox component="button" type="button" aria-expanded={repliesOpen} onClick={() => toggleReplies(c.idx)} sx={{ ...replyLinkSx, gap: 0.75 }}>
                      <MDBox component="span" aria-hidden="true" sx={{ width: 20, borderTop: `1px solid ${C.muted}` }} />
                      {repliesOpen ? "답글 숨기기" : `답글 ${replies.length}개 보기`}
                    </MDBox>
                    {repliesOpen && (
                      <MDBox component="ul" sx={{ listStyle: "none", m: 0, p: 0, mt: 0.5, display: "flex", flexDirection: "column", gap: 0.75 }}>
                        {/* 답글 한 건: 앞에 ㄴ 모양 표시를 두고 한 칸 더 들여씀 */}
                        {replies.map((r) => (
                          <MDBox component="li" key={r.idx} sx={{ display: "flex", alignItems: "flex-start", gap: 0.75 }}>
                            <MDBox component="span" aria-hidden="true" sx={replyMarkSx} />
                            <MDBox sx={{ flex: 1, minWidth: 0 }}>{renderComment(r, c.idx)}</MDBox>
                          </MDBox>
                        ))}
                      </MDBox>
                    )}
                  </MDBox>
                )}

                {/* 답글 입력 줄: 답글 달기를 누른 댓글 밑에 ㄴ 표시와 함께 표시 (Enter 등록, Esc 취소) */}
                {replyTo?.idx === c.idx && (
                  <MDBox sx={{ pl: `${avatarSize + 8}px`, mt: 0.75, display: "flex", alignItems: "flex-end", gap: 0.75 }}>
                    <MDBox component="span" aria-hidden="true" sx={{ ...replyMarkSx, alignSelf: "flex-start", mt: "10px" }} />
                    <TextField
                      fullWidth
                      multiline
                      maxRows={4}
                      size="small"
                      inputRef={replyInputRef}
                      placeholder={`${replyTo.name}님에게 답글 남기기`}
                      value={replyInput}
                      onChange={(e) => setReplyInput(e.target.value.slice(0, MAX_COMMENT_LENGTH))}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") cancelReply();
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          handleReplySubmit();
                        }
                      }}
                      inputProps={{ "aria-label": `${replyTo.name}님에게 답글 입력`, style: { fontSize: 12.5, lineHeight: 1.5 } }}
                      sx={commentInputSx}
                    />
                    <MDButton variant="outlined" color="secondary" onClick={cancelReply} sx={{ fontSize: 12, minWidth: 56, height: 37, flexShrink: 0 }}>
                      취소
                    </MDButton>
                    <MDButton
                      variant="gradient"
                      color="info"
                      onClick={handleReplySubmit}
                      disabled={posting || !replyInput.trim()}
                      sx={{ fontSize: 12, minWidth: 64, height: 37, flexShrink: 0 }}
                    >
                      {posting ? "등록중" : "등록"}
                    </MDButton>
                  </MDBox>
                )}
              </MDBox>
            );
          })}
        </MDBox>
      )}

      {/* 이미 조회한 목록에서 기본 댓글과 전체 댓글을 전환합니다. */}
      {hasMoreComments && (
        <MDBox component="button" type="button" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)} sx={{ ...feedTextButtonSx, alignSelf: "flex-start" }}>
          {showAll ? "댓글 접기" : `댓글 ${comments.length}개 모두 보기`}
        </MDBox>
      )}

      {/* 하단 일반 댓글 입력 영역 */}
      <MDBox sx={{ display: "flex", gap: 1, alignItems: "flex-end" }}>
        <TextField
          fullWidth
          multiline
          maxRows={4}
          size="small"
          inputRef={inputEl}
          placeholder="댓글을 입력하세요 (Shift+Enter 줄바꿈)"
          value={input}
          onChange={(e) => setInput(e.target.value.slice(0, MAX_COMMENT_LENGTH))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          onClick={(e) => e.stopPropagation()}
          inputProps={{ "aria-label": "댓글 입력", style: { fontSize: 12.5, lineHeight: 1.5 } }}
          sx={commentInputSx}
        />
        <MDButton
          variant="gradient"
          color="info"
          onClick={handleSubmit}
          disabled={posting || !input.trim()}
          sx={{ fontSize: 12, minWidth: 64, height: 37, flexShrink: 0 }}
        >
          {posting ? "등록중" : "등록"}
        </MDButton>
      </MDBox>
    </MDBox>
  );
}

// 답글 입력 앞에 붙는 상대 이름(@이름 ) 부분
const MENTION_PREFIX_RE = /^@\S+\s*/;

// 댓글 본문 표시: 맨 앞 답글 대상(@이름)은 파란색으로 구분
function CommentText({ content = "" }) {
  const mention = content.match(MENTION_PREFIX_RE)?.[0];
  if (!mention) return content;
  return (
    <>
      <MDBox component="span" sx={{ color: C.navy, fontWeight: 700 }}>{mention}</MDBox>
      {content.slice(mention.length)}
    </>
  );
}

// 답글 앞 ㄴ 모양 표시 (왼쪽·아래 테두리로 그려 아바타 가운데 높이에 맞춤)
const replyMarkSx = {
  flexShrink: 0,
  width: 10,
  height: 9,
  mt: "2px",
  ml: 0.25,
  borderLeft: `1.5px solid ${C.muted}`,
  borderBottom: `1.5px solid ${C.muted}`,
  borderBottomLeftRadius: "2px",
};

// 답글 달기·답글 보기·취소 같은 작은 회색 링크 버튼 스타일
// 블록 배치(flex + fit-content)로 두어 감싸는 줄 높이의 영향을 받지 않고 버튼 높이만 차지
const replyLinkSx = {
  display: "flex",
  width: "fit-content",
  alignItems: "center",
  p: 0,
  minHeight: 18,
  fontFamily: "inherit",
  lineHeight: 1,
  border: 0,
  background: "none",
  color: C.sub,
  fontSize: 11.5,
  fontWeight: 700,
  cursor: "pointer",
  "&:hover": { color: C.text },
  "&:focus-visible": { outline: `2px solid ${C.navy}`, outlineOffset: 2 },
};

// 댓글 입력창 공통 스타일 (등록·수정)
const commentInputSx = {
  "& .MuiOutlinedInput-root": {
    background: "#fff",
    borderRadius: "6px",
    "& fieldset": { borderColor: C.border },
    "&:hover fieldset": { borderColor: "#95afd6" },
  },
};

// ──────────────────────────────────────────────────────────────
// 창작게시판 갤러리 목록
// - 첫 번째 이미지를 썸네일로, 이미지가 없으면 본문 앞부분을 보여줌
// ──────────────────────────────────────────────────────────────
export function BoardGallery({ rows, onOpen, reactions, isMobile, emptyText }) {
  if (rows.length === 0) {
    return <MDBox sx={{ py: 5, textAlign: "center", fontSize: 12, color: C.muted }}>{emptyText}</MDBox>;
  }

  return (
    <MDBox
      component="ul"
      sx={{
        listStyle: "none",
        m: 0,
        p: isMobile ? 1 : 1.5,
        display: "grid",
        gridTemplateColumns: `repeat(auto-fill, minmax(${isMobile ? 150 : 210}px, 1fr))`,
        gap: isMobile ? 1 : 1.5,
      }}
    >
      {rows.map((row) => {
        const thumb = toImageUrl(row.thumb_path);
        const imageCnt = Number(row.image_cnt) || 0;
        const commentCnt = Number(row.comment_cnt) || 0;
        return (
          <MDBox component="li" key={row.idx} sx={{ minWidth: 0 }}>
            <MDBox
              component="button"
              type="button"
              onClick={() => onOpen(row.idx)}
              sx={{
                width: "100%",
                p: 0,
                textAlign: "left",
                display: "flex",
                flexDirection: "column",
                border: `1px solid ${C.border}`,
                borderRadius: "8px",
                overflow: "hidden",
                background: "#fff",
                cursor: "pointer",
                transition: "border-color .15s, box-shadow .15s",
                "&:hover": { borderColor: "#95afd6", boxShadow: "0 3px 10px rgba(31,78,121,0.08)" },
                "&:hover img": { transform: "scale(1.02)" },
                "&:focus-visible": { outline: `2px solid #95afd6`, outlineOffset: 2 },
              }}
            >
              {/* 썸네일 영역 (4:3 고정 비율) */}
              <MDBox sx={{ position: "relative", width: "100%", aspectRatio: "4 / 3", background: C.labelBg, overflow: "hidden", borderBottom: `1px solid ${C.borderSoft}` }}>
                {thumb ? (
                  <img
                    src={thumb}
                    alt={row.title || ""}
                    loading="lazy"
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", transition: "transform .25s ease" }}
                  />
                ) : (
                  <MDBox
                    sx={{
                      height: "100%",
                      p: 1.5,
                      fontSize: 12,
                      lineHeight: 1.7,
                      color: "#4a5568",
                      background: "#f7f9fc",
                      whiteSpace: "pre-wrap",
                      wordBreak: "break-word",
                      overflow: "hidden",
                      display: "-webkit-box",
                      WebkitLineClamp: 6,
                      WebkitBoxOrient: "vertical",
                    }}
                  >
                    {stripImageMarkers(row.content)}
                  </MDBox>
                )}
                {imageCnt > 1 && (
                  <MDBox
                    component="span"
                    sx={{ position: "absolute", right: 6, bottom: 6, display: "inline-flex", alignItems: "center", gap: 0.4, px: 0.75, height: 20, borderRadius: "4px", background: "rgba(17,24,39,0.62)", color: "#fff", fontSize: 11, fontWeight: 700, lineHeight: 1 }}
                  >
                    <ImageIcon size={11} />
                    {imageCnt}
                  </MDBox>
                )}
              </MDBox>

              {/* 제목 + 작성자·반응 수 */}
              <MDBox sx={{ px: 1.25, py: 1, display: "flex", flexDirection: "column", gap: 0.5 }}>
                <MDBox sx={{ fontSize: 13, fontWeight: 800, color: C.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {row.title || "-"}
                </MDBox>
                <MDBox sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                  <MDBox component="span" sx={{ fontSize: 11, color: C.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {writerText(row)} · {formatPostTime(row.reg_dt)}
                  </MDBox>
                  <MDBox component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1, flexShrink: 0, fontSize: 11, color: C.sub, fontVariantNumeric: "tabular-nums" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }} title="조회수">
                      <Eye size={12} />
                      {Number(row.view_cnt) || 0}
                    </span>
                    {/* 카드 폭이 좁아 반응은 종류 구분 없이 합계만 표시 */}
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }} title="반응 수">
                      <Heart size={12} />
                      {totalReactionCount(row, reactions)}
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                      <MessageCircle size={12} />
                      {commentCnt}
                    </span>
                  </MDBox>
                </MDBox>
              </MDBox>
            </MDBox>
          </MDBox>
        );
      })}
    </MDBox>
  );
}

// ──────────────────────────────────────────────────────────────
// ──────────────────────────────────────────────────────────────
// 유머게시판 피드 카드 (사진이 있으면 사진 먼저, 글만 있으면 본문 먼저)
// ──────────────────────────────────────────────────────────────
function FeedCard({ row, loginUserId, reactions, onToggleReaction, onEdit, onDelete, onOpenImages, loadFiles, commentProps, onSeen }) {
  const commentInputRef = useRef(null); // 댓글 아이콘을 누르면 포커스할 댓글 입력창
  const cardRef = useRef(null);   // 화면 노출 감지 대상 카드
  const seenRef = useRef(false);  // 이번 화면에서 이미 조회로 기록했는지 여부

  // 카드가 기준 비율 이상 보인 채로 기준 시간이 지나면 조회 기록 (중간에 화면 밖으로 나가면 취소)
  useEffect(() => {
    const el = cardRef.current;
    if (!el || !onSeen || seenRef.current || typeof IntersectionObserver === "undefined") return undefined;
    let timer;
    const observer = new IntersectionObserver(([entry]) => {
      clearTimeout(timer);
      if (entry.intersectionRatio < FEED_VIEW_RATIO) return;
      timer = setTimeout(() => {
        seenRef.current = true;
        observer.disconnect();
        onSeen(row.idx);
      }, FEED_VIEW_DWELL_MS);
    }, { threshold: [0, FEED_VIEW_RATIO] });
    observer.observe(el);
    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [row.idx, onSeen]);
  const [images, setImages] = useState(null);             // 처음 넘기거나 확대할 때 가져오는 사진 목록
  const [imageIndex, setImageIndex] = useState(0);        // 현재 보이는 사진의 위치 (0부터)
  const [loadingImages, setLoadingImages] = useState(false);
  const [imageLoadError, setImageLoadError] = useState(false);

  const thumb = row.thumb_path && {
    key: "thumb",
    url: `${API_BASE_URL}${row.thumb_path}`,
    viewUrl: toImageUrl(row.thumb_path),
    name: "첨부 사진",
    caption: String(row.thumb_caption || "").trim(),
  };
  const image = images?.[imageIndex] || thumb;
  const imageCount = images?.length ?? Math.max(Number(row.image_cnt) || 0, thumb ? 1 : 0);
  const commentCount = Number(row.comment_cnt) || 0;
  const isMine = Boolean(loginUserId) && row.user_id === loginUserId;
  const focusCommentInput = () => commentInputRef.current?.focus();

  // 목록에서 받은 첫 사진을 먼저 표시하고, 조작할 때만 첨부 순서와 각 사진 설명을 조회합니다.
  // 조회에 실패하면 첫 사진을 유지하고 다음 조작에서 다시 조회할 수 있습니다.
  const getImages = async () => {
    if (images) return images;
    setLoadingImages(true);
    setImageLoadError(false);
    try {
      const files = await loadFiles(row.idx);
      const list = Array.from(buildPostImages(files).values());
      if (list.length > 0) {
        setImages(list);
        return list;
      }
    } finally {
      setLoadingImages(false);
    }
    setImageLoadError(true);
    return null;
  };

  // 화살표와 위치 점은 같은 사진 순서를 사용합니다. 현재 사진의 설명도 함께 바뀝니다.
  const selectImage = async (nextIndex) => {
    if (loadingImages || nextIndex === imageIndex || nextIndex < 0 || nextIndex >= imageCount) return;
    const list = await getImages();
    if (list?.[nextIndex]) setImageIndex(nextIndex);
  };

  // 큰 미리보기는 피드에서 선택한 사진부터 열고, 이미 조회한 사진 목록을 재사용합니다.
  const openCurrentImage = async () => {
    if (loadingImages) return;
    const list = await getImages();
    const current = list?.[imageIndex] || image;
    onOpenImages(current.key, list || [current]);
  };

  return (
    <MDBox ref={cardRef} component="article" sx={{ border: `1px solid ${C.border}`, borderRadius: "8px", background: "#fff", overflow: "hidden", boxShadow: "0 1px 4px rgba(0,0,0,0.04)" }}>
      {/* 작성자 정보와 본인 글에만 표시하는 수정·삭제 버튼 */}
      <MDBox sx={{ display: "flex", alignItems: "center", gap: 1, px: 1.75, py: 1.5 }}>
        <Avatar name={row.user_name} size={34} />
        <MDBox sx={{ flex: 1, minWidth: 0 }}>
          <MDBox sx={{ fontSize: 13, fontWeight: 800, color: C.text, lineHeight: 1.3 }}>{writerText(row)}</MDBox>
          {/* 작성 시각 · 조회수 (화면에 본 횟수) */}
          <MDBox sx={{ display: "flex", alignItems: "center", gap: 0.5, fontSize: 11, color: C.muted, lineHeight: 1.3, fontVariantNumeric: "tabular-nums" }}>
            {formatPostTime(row.reg_dt)}
            <span aria-hidden="true">·</span>
            <MDBox component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 0.4 }} title="조회수">
              <Eye size={11} />
              {Number(row.view_cnt) || 0}
            </MDBox>
          </MDBox>
        </MDBox>
        {isMine && (
          <MDBox sx={{ display: "flex", alignItems: "center", gap: 0.75 }}>
            <ActionIconButton kind="edit" label="글 수정" onClick={() => onEdit(row.idx)} />
            <ActionIconButton kind="delete" label="글 삭제" onClick={() => onDelete(row.idx)} />
          </MDBox>
        )}
      </MDBox>

      {/* 사진 높이를 고정하고 가운데를 맞춥니다. 넓은 사진은 좌우를 자르고 좁은 사진의 여백은 검정으로 채웁니다. */}
      {image ? (
        <MDBox component="figure" sx={{ m: 0 }}>
          <MDBox sx={{ position: "relative", height: FEED_IMAGE_HEIGHT, background: "#000", "&:hover .feed-caption, &:focus-within .feed-caption": { opacity: 1 } }}>
            <MDBox
              component="button"
              type="button"
              aria-label="사진 크게 보기"
              aria-disabled={loadingImages}
              onClick={openCurrentImage}
              sx={{ display: "flex", justifyContent: "center", width: "100%", height: "100%", overflow: "hidden", p: 0, border: 0, background: "none", cursor: "zoom-in", "&:focus-visible": { outline: `2px solid ${C.navy}`, outlineOffset: -2 } }}
            >
              <img
                src={image.viewUrl}
                alt={image.caption || image.name}
                loading="lazy"
                style={{ display: "block", width: "auto", height: "100%", maxWidth: "none", flexShrink: 0 }}
              />
            </MDBox>
            {/* 사진이 여러 장일 때만 양쪽 화살표를 표시하고, 처음과 끝에서는 해당 방향을 막습니다. */}
            {imageCount > 1 && (
              <>
                <IconButton aria-label="이전 사진" disabled={loadingImages || imageIndex === 0} onClick={() => selectImage(imageIndex - 1)} sx={{ ...feedArrowSx, left: 8 }}>
                  <ChevronLeft size={22} />
                </IconButton>
                <IconButton aria-label="다음 사진" disabled={loadingImages || imageIndex === imageCount - 1} onClick={() => selectImage(imageIndex + 1)} sx={{ ...feedArrowSx, right: 8 }}>
                  <ChevronRight size={22} />
                </IconButton>
              </>
            )}
            {/* 현재 사진의 설명: 사진에 마우스를 올리거나 키보드로 포커스하면 사진 아래쪽에 겹쳐 표시 */}
            {image.caption && (
              <MDBox
                component="figcaption"
                className="feed-caption"
                sx={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  bottom: 0,
                  px: 1.75,
                  pt: 3,
                  pb: 1.25,
                  fontSize: 12.5,
                  lineHeight: 1.5,
                  color: "#fff",
                  background: "linear-gradient(transparent, rgba(0,0,0,0.65))",
                  overflowWrap: "anywhere",
                  whiteSpace: "pre-wrap",
                  opacity: 0,
                  transition: "opacity .15s",
                  pointerEvents: "none",
                }}
              >
                {image.caption}
              </MDBox>
            )}
          </MDBox>

          {/* 위치 점은 현재 사진을 표시하고 원하는 사진으로 바로 이동하는 버튼입니다. */}
          {imageCount > 1 && (
            <MDBox role="group" aria-label="사진 선택" sx={{ display: "flex", justifyContent: "center", flexWrap: "wrap", px: 1, py: 0.25 }}>
              {Array.from({ length: imageCount }, (_, i) => i + 1).map((position) => {
                const selected = position === imageIndex + 1;
                return (
                  <IconButton
                    key={position}
                    aria-label={`${position}번 사진`}
                    aria-current={selected || undefined}
                    aria-disabled={loadingImages}
                    onClick={() => selectImage(position - 1)}
                    sx={{ width: 26, height: 26, "&.Mui-focusVisible": { outline: `2px solid ${C.navy}`, outlineOffset: -2 } }}
                  >
                    <MDBox component="span" sx={{ width: 7, height: 7, borderRadius: "50%", background: selected ? C.navy : C.muted }} />
                  </IconButton>
                );
              })}
            </MDBox>
          )}
          <MDBox role="status" sx={{ px: 1.75, color: C.sub, fontSize: 12 }}>
            {loadingImages && "사진을 불러오는 중입니다."}
            {imageLoadError && "사진 목록을 불러오지 못했습니다. 다시 눌러주세요."}
          </MDBox>

          {/* 사진 바로 아래에 반응을 두고, 본문을 이어서 표시합니다. */}
          <FeedActions {...{ row, reactions, onToggleReaction, focusCommentInput }} commentCount={commentCount} />
          <FeedText row={row} hasImage />
        </MDBox>
      ) : (
        <>
          {/* 글만 있는 게시물은 연한 배경 위에 제목과 본문을 먼저 보여줍니다. */}
          <FeedText row={row} />
          <FeedActions {...{ row, reactions, onToggleReaction, focusCommentInput }} commentCount={commentCount} />
        </>
      )}

      {/* 댓글 영역: 원댓글 처음 3개와 댓글 입력창을 항상 표시 */}
      <MDBox sx={{ px: 1.75, py: 1, background: "#fafbfc", borderTop: `1px solid ${C.borderSoft}` }}>
        <CommentSection noticeIdx={row.idx} loginUserId={loginUserId} dense previewLimit={FEED_COMMENT_LIMIT} knownEmpty={commentCount === 0} inputRef={commentInputRef} {...commentProps} />
      </MDBox>
    </MDBox>
  );
}

// 유머 글의 제목과 본문을 표시합니다. 제목 없는 글 카드는 첫 줄을 제목으로 사용합니다.
function FeedText({ row, hasImage = false }) {
  const [expanded, setExpanded] = useState(false);
  const [overflowing, setOverflowing] = useState(false); // 접힌 상태에서 본문이 기준 줄 수를 넘는지 여부
  const bodyRef = useRef(null);
  const content = String(row.content || "").replace(IMAGE_MARKER_RE, "").trim();
  const title = String(row.title || "").trim();
  const lines = content.split(/\r\n?|\n/);
  const useFirstLine = !hasImage && !title;
  const heading = useFirstLine ? lines[0] : title;
  const body = lines.slice(useFirstLine ? 1 : 0).join("\n");
  // 화면에 보이는 줄(자동 줄바꿈 포함) 기준으로 접습니다. 제목처럼 강조한 첫 줄도 본문이므로 5줄에 포함합니다.
  const bodyLines = useFirstLine ? FEED_BODY_LINES - 1 : FEED_BODY_LINES;
  const bodyAuthor = hasImage && !heading ? row.user_name : "";

  // 접힌 본문이 잘렸는지 확인 (카드 폭이 바뀌면 다시 확인, 펼친 동안은 마지막 결과 유지)
  useEffect(() => {
    const el = bodyRef.current;
    if (!el || expanded) return undefined;
    const check = () => setOverflowing(el.scrollHeight > el.clientHeight + 1);
    check();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(check);
    observer.observe(el);
    return () => observer.disconnect();
  }, [body, bodyLines, expanded]);

  if (!heading && !body) return null;

  return (
    <MDBox sx={hasImage ? { px: 1.75, pb: 0.5 } : { mx: 1.75, mb: 0.75, p: { xs: 2, sm: 3 }, borderRadius: "8px", background: C.labelBg }}>
      {heading && (
        <MDBox component="h3" sx={{ m: 0, mb: body ? 0.75 : 0, fontSize: hasImage ? 14 : { xs: 19, sm: 23 }, fontWeight: 800, color: C.text, lineHeight: 1.4, overflowWrap: "anywhere" }}>
          {heading}
        </MDBox>
      )}
      {body && (
        <MDBox
          ref={bodyRef}
          sx={{
            fontSize: hasImage ? 14 : 16,
            lineHeight: 1.7,
            color: C.body,
            whiteSpace: "pre-wrap",
            overflowWrap: "anywhere",
            // 접힌 상태: 화면 기준 bodyLines 줄까지만 표시하고 나머지는 말줄임
            ...(!expanded && { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: String(bodyLines), overflow: "hidden" }),
          }}
        >
          {bodyAuthor && <MDBox component="strong" sx={{ mr: 0.75, color: C.text }}>{bodyAuthor}</MDBox>}
          {body}
        </MDBox>
      )}
      {/* 본문이 잘렸을 때만 더보기 / 숨기기 버튼 표시 */}
      {overflowing && (
        <MDBox component="button" type="button" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)} sx={feedTextButtonSx}>
          {expanded ? "숨기기" : "더보기"}
        </MDBox>
      )}
    </MDBox>
  );
}

// 사진 카드와 글 카드가 같은 반응과 댓글 버튼(누르면 댓글 입력창으로 이동)을 사용합니다.
function FeedActions({ row, reactions, onToggleReaction, focusCommentInput, commentCount }) {
  return (
    <MDBox sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, px: 1.75, py: 1 }}>
      <ReactionBar row={row} reactions={reactions} onToggle={onToggleReaction} />
      <MDBox
        component="button"
        type="button"
        aria-label={`댓글 ${commentCount}개, 댓글 입력`}
        onClick={focusCommentInput}
        sx={{ ...feedTextButtonSx, display: "inline-flex", alignItems: "center", gap: 0.6, ml: "auto" }}
      >
        <MessageCircle size={16} />
        {commentCount}
      </MDBox>
    </MDBox>
  );
}

// 사진 위에 겹치는 화살표와 본문·댓글을 펼치는 링크형 버튼의 스타일입니다.
const feedArrowSx = {
  position: "absolute",
  top: "50%",
  transform: "translateY(-50%)",
  width: 36,
  height: 36,
  background: "#fff",
  color: C.navy,
  boxShadow: "0 1px 4px rgba(31,41,55,0.18)",
  "&:hover": { background: C.headBg },
  "&.Mui-focusVisible": { outline: `2px solid ${C.navy}` },
  "&.Mui-disabled": { background: "#fff", opacity: 0.45 },
};

const feedTextButtonSx = {
  p: 0,
  minHeight: 24,
  border: 0,
  background: "none",
  color: C.navy,
  fontSize: 12,
  fontWeight: 700,
  cursor: "pointer",
  "&:hover": { textDecoration: "underline" },
  "&:focus-visible": { outline: `2px solid ${C.navy}`, outlineOffset: 2 },
};

// ──────────────────────────────────────────────────────────────
// 유머게시판 피드 목록 (가운데 한 줄 카드)

// ──────────────────────────────────────────────────────────────
export function BoardFeed({ rows, emptyText, ...cardProps }) {
  if (rows.length === 0) {
    return <MDBox sx={{ py: 5, textAlign: "center", fontSize: 12, color: C.muted }}>{emptyText}</MDBox>;
  }

  return (
    <MDBox sx={{ maxWidth: 680, mx: "auto", px: 1, pb: 2, display: "flex", flexDirection: "column", gap: 1.5 }}>
      {rows.map((row) => (
        <FeedCard key={row.idx} row={row} {...cardProps} />
      ))}
    </MDBox>
  );
}
