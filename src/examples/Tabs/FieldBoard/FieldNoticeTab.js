/* eslint-disable react/function-component-definition */
import React, { useEffect, useMemo, useState } from "react";
import { IconButton, Pagination, useMediaQuery, useTheme } from "@mui/material";
import { Download, Paperclip } from "lucide-react";
import Swal from "sweetalert2";

import MDBox from "components/MDBox";
import MDButton from "components/MDButton";
import LoadingScreen from "layouts/loading/loadingscreen";
import PreviewOverlay from "utils/PreviewOverlay";
import { buildFileDownloadUrl } from "utils/fileDownloadUrl";
import { toHeadOfficeDocumentViewUrl } from "utils/headOfficeDocumentImageUtils";
import { API_BASE_URL } from "config";
import { FORM_CONTROL_HEIGHT, FORM_CONTROL_FONT_SIZE } from "utils/formControlSize";
import logo from "assets/images/the-full-logo4.png";
import useHeadofficeNoticeData, { FIELD_LARGE_TYPE_OPTIONS, FIELD_MIDDLE_TYPE_MAP, MAX_NOTICE_FILES } from "layouts/HeadofficeNotice/data/HeadofficeNoticeData";
import { PostBody, writerText } from "layouts/HeadofficeNotice/BoardViews";
// 본사 공지사항 상세와 같은 문서형 스타일·첨부파일 썸네일 함수
import {
  attachmentThumbBoxSx,
  getFileExtLabel,
  getNoticeFileKind,
  noticeHeaderBarSx,
  noticeTitleSx,
  pdfThumbButtonSx,
  pdfThumbFrameSx,
  pdfThumbLabelSx,
  summaryTableSx,
  toPdfThumbSrc,
} from "layouts/HeadofficeNotice";

// 본사 게시판의 현장 공지(board_type=FIELD) 글
const FIELD_BOARD_TYPE = "FIELD";
const PAGE_SIZE = 15;                       // 목록 한 페이지 글 수
const NEW_POST_MS = 3 * 24 * 60 * 60 * 1000; // 작성 후 3일 이내 글에 N 표시

// 작성 후 3일 이내 글인지 확인하는 함수 (reg_dt: "YYYY-MM-DD HH:mm:ss")
const isNewPost = (regDt) => {
  const time = new Date(String(regDt || "").replace(" ", "T")).getTime();
  return Number.isFinite(time) && Date.now() - time < NEW_POST_MS;
};

// 현장관리 → 공지사항 탭: 본사가 작성한 현장 공지를 현장이 조회만 하는 화면
function FieldNoticeTab() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const { rows, loading, detail, detailLoading, noticeFiles, loadList, loadDetail } = useHeadofficeNoticeData();

  // 현재 화면 모드: "list"(목록) | "detail"(상세)
  const [view, setView] = useState("list");
  // 본문 사진 확대 미리보기 상태
  const [previewIndex, setPreviewIndex] = useState(-1);
  // 목록 필터 상태 (대분류·중분류 0 = 전체, 제목 검색어, 현재 페이지)
  const [filterLarge, setFilterLarge] = useState(0);
  const [filterMiddle, setFilterMiddle] = useState(0);
  const [filterText, setFilterText] = useState("");
  const [page, setPage] = useState(1);

  // 대분류·중분류·제목 검색으로 거른 목록과 현재 페이지 글
  const filteredRows = rows.filter((row) => {
    if (filterLarge && Number(row.large_type) !== filterLarge) return false;
    if (filterMiddle && Number(row.middle_type) !== filterMiddle) return false;
    const keyword = filterText.trim().toLowerCase();
    return !keyword || String(row.title || "").toLowerCase().includes(keyword);
  });
  const pageCount = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageOffset = (currentPage - 1) * PAGE_SIZE;
  const pageRows = filteredRows.slice(pageOffset, pageOffset + PAGE_SIZE);

  // 탭 진입 시 현장 공지 목록 조회
  useEffect(() => {
    loadList(FIELD_BOARD_TYPE);
  }, [loadList]);

  // 목록에서 선택한 공지의 상세·첨부파일을 조회하는 함수
  const openDetail = async (idx) => {
    const data = await loadDetail(idx);
    if (!data) {
      Swal.fire({ title: "오류", text: "공지 내용을 불러오지 못했습니다.", icon: "error" });
      return;
    }
    setView("detail");
  };

  // 상세에서 목록으로 돌아가며 목록을 다시 조회하는 함수
  const goList = () => {
    setView("list");
    loadList(FIELD_BOARD_TYPE);
  };

  // 첨부파일 중 미리보기 가능한 파일 목록 (이미지·PDF·엑셀, 본문 사진 확대도 같은 목록 사용)
  const previewFiles = useMemo(
    () =>
      noticeFiles
        .map((f) => ({
          key: `saved-${f.image_order}`,
          url: `${API_BASE_URL}${f.image_path}`,
          name: f.image_name || "",
          kind: getNoticeFileKind(f.image_name),
        }))
        .filter((f) => ["image", "pdf", "excel"].includes(f.kind)),
    [noticeFiles]
  );
  // 파일 key로 미리보기 모달을 여는 함수
  const openPreview = (key) => setPreviewIndex(Math.max(0, previewFiles.findIndex((f) => f.key === key)));

  if (loading || detailLoading) return <LoadingScreen />;

  // 공지 상세 화면 (본사 공지사항·전자결재 문서와 같은 문서형)
  if (view === "detail") {
    return (
      <MDBox sx={{ userSelect: "text", "& *": { userSelect: "text" } }}>
        {/* 목록 이동 버튼 영역 */}
        <MDBox sx={{ mb: 1.5 }}>
          <MDButton variant="outlined" color="secondary" onClick={goList} sx={{ fontSize: isMobile ? 11 : 13 }}>
            ← 목록으로
          </MDButton>
        </MDBox>

        {/* 공지 기본 정보 테이블 (로고 헤더 바 + 분류·제목·작성자·작성일) */}
        <MDBox sx={{ ...sheetWrapSx, mb: 2, fontSize: isMobile ? 11 : 12 }}>
          <MDBox sx={noticeHeaderBarSx}>
            <MDBox sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <img src={logo} alt="logo" style={{ height: isMobile ? 22 : 28 }} />
            </MDBox>
            <MDBox sx={noticeTitleSx(isMobile)}>공지사항</MDBox>
            <MDBox sx={{ width: isMobile ? 90 : 110 }} />
          </MDBox>
          <MDBox sx={docSectionTitleSx}>공지 정보</MDBox>
          <table style={summaryTableSx}>
            <colgroup>
              <col style={{ width: isMobile ? 68 : 85 }} />
              <col />
              <col style={{ width: isMobile ? 68 : 85 }} />
              <col />
            </colgroup>
            <tbody>
              <tr>
                <td style={docThCell}>대분류</td>
                <td style={docTdCell}>
                  {detail?.large_type_nm ? <MDBox component="span" sx={categoryBadgeSx(detail.large_type)}>{detail.large_type_nm}</MDBox> : "-"}
                </td>
                <td style={docThCell}>중분류</td>
                <td style={docTdCell}>{detail?.middle_type_nm || "-"}</td>
              </tr>
              <tr>
                <td style={docThCell}>제목</td>
                <td style={docTdCell} colSpan={3}>{detail?.title || "-"}</td>
              </tr>
              <tr>
                <td style={docThCell}>작성자</td>
                <td style={docTdCell}>{writerText(detail)}</td>
                <td style={docThCell}>작성일</td>
                <td style={docTdCell}>{detail?.reg_dt || "-"}</td>
              </tr>
            </tbody>
          </table>
        </MDBox>

        {/* 공지 본문 (본문에 넣은 사진은 그 자리에 표시) */}
        <MDBox sx={{ ...sheetWrapSx, mb: 2, fontSize: isMobile ? 11 : 12 }}>
          <MDBox sx={docSectionTitleSx}>문서 내용</MDBox>
          <MDBox sx={{ p: 2, minHeight: 120, background: "#fff" }}>
            {detail?.content ? (
              <PostBody content={detail.content} files={noticeFiles} showUnplaced={false} onOpenImage={openPreview} />
            ) : (
              <span style={{ fontSize: 13, opacity: 0.5 }}>내용이 없습니다.</span>
            )}
          </MDBox>
        </MDBox>

        {/* 첨부파일 목록 (썸네일·파일명 누르면 미리보기, 오른쪽 끝 내려받기) */}
        <MDBox sx={{ ...sheetWrapSx, mb: 2, fontSize: isMobile ? 11 : 12 }}>
          <MDBox sx={docSectionTitleSx}>첨부파일</MDBox>
          <MDBox sx={{ p: "10px 12px", display: "flex", flexDirection: "column", gap: 1 }}>
            <MDBox component="span" sx={{ fontWeight: 700, color: "#1f4e79", fontSize: 12 }}>{`첨부파일 목록 (${noticeFiles.length}/${MAX_NOTICE_FILES})`}</MDBox>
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
                      {/* 썸네일 (이미지·PDF 첫 장·확장자) */}
                      <MDBox sx={attachmentThumbBoxSx}>
                        {kind === "image" ? (
                          <MDBox component="button" type="button" onClick={() => openPreview(previewKey)} sx={{ border: "none", background: "none", p: 0, width: "100%", height: "100%", cursor: "pointer" }}>
                            <MDBox component="img" src={fileViewUrl} alt={fileName} sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
                          </MDBox>
                        ) : kind === "pdf" ? (
                          <MDBox component="button" type="button" onClick={() => openPreview(previewKey)} sx={{ ...pdfThumbButtonSx, cursor: "pointer" }}>
                            <MDBox component="iframe" title={`pdf-thumb-${f.image_order}`} src={toPdfThumbSrc(fileViewUrl)} loading="lazy" sx={pdfThumbFrameSx} />
                            <MDBox component="span" sx={pdfThumbLabelSx}>PDF</MDBox>
                          </MDBox>
                        ) : canPreview ? (
                          <MDBox component="button" type="button" onClick={() => openPreview(previewKey)} sx={{ border: "none", width: "100%", height: "100%", cursor: "pointer", fontSize: 13, fontWeight: 800, color: "#2e7d32", backgroundColor: "#e8f5e9" }}>
                            {thumbLabel}
                          </MDBox>
                        ) : (
                          <MDBox component="span" sx={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "#1f4e79", backgroundColor: "#edf4ff" }}>
                            {thumbLabel}
                          </MDBox>
                        )}
                      </MDBox>

                      {/* 파일명 (미리보기 가능하면 모달, 아니면 새 창) */}
                      {canPreview ? (
                        <button type="button" onClick={() => openPreview(previewKey)} style={{ ...fileNameSx, border: "none", background: "none", padding: 0, cursor: "pointer" }}>
                          {fileName}
                        </button>
                      ) : (
                        <a href={fileUrl} target="_blank" rel="noopener noreferrer" style={fileNameSx}>
                          {fileName}
                        </a>
                      )}

                      {/* 내려받기 버튼 (줄 오른쪽 끝) */}
                      <IconButton size="small" component="a" href={buildFileDownloadUrl(f.image_path)} download target="_blank" rel="noopener noreferrer" aria-label={`${fileName} 내려받기`} sx={{ width: 30, height: 30, borderRadius: "8px", border: "1px solid #c7d2e6", backgroundColor: "#f5f8ff", color: "#1f4e79", mr: 1, "&:hover": { backgroundColor: "#eaf2ff", borderColor: "#95afd6" } }}>
                        <Download size={17} />
                      </IconButton>
                    </MDBox>
                  );
                })}
              </MDBox>
            )}
          </MDBox>
        </MDBox>

        {/* 첨부파일·본문 사진 미리보기 모달 */}
        <PreviewOverlay
          open={previewIndex >= 0}
          files={previewFiles}
          currentIndex={Math.max(0, previewIndex)}
          onChangeIndex={setPreviewIndex}
          onClose={() => setPreviewIndex(-1)}
        />
      </MDBox>
    );
  }

  // 공지 목록 화면 (본사 공지사항 목록과 같은 표 형태)
  return (
    <MDBox sx={sheetWrapSx}>
      {/* 대분류·중분류·제목 검색 필터와 건수 영역 */}
      <MDBox sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", py: 1, pl: 0.5, pr: 1, borderBottom: "1px solid #e8ecf0" }}>
        <select
          value={filterLarge}
          onChange={(e) => {
            setFilterLarge(Number(e.target.value));
            setFilterMiddle(0);
            setPage(1);
          }}
          style={filterControlSx}
        >
          <option value={0}>전체 대분류</option>
          {FIELD_LARGE_TYPE_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        {/* 중분류 필터 (선택한 대분류에 중분류가 있을 때만 사용 가능) */}
        <select
          value={filterMiddle}
          onChange={(e) => {
            setFilterMiddle(Number(e.target.value));
            setPage(1);
          }}
          disabled={!FIELD_MIDDLE_TYPE_MAP[filterLarge]}
          style={{ ...filterControlSx, opacity: FIELD_MIDDLE_TYPE_MAP[filterLarge] ? 1 : 0.5 }}
        >
          <option value={0}>전체 중분류</option>
          {(FIELD_MIDDLE_TYPE_MAP[filterLarge] || []).map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
        <input
          type="text"
          value={filterText}
          onChange={(e) => {
            setFilterText(e.target.value);
            setPage(1);
          }}
          placeholder="제목 검색"
          style={{ ...filterControlSx, minWidth: isMobile ? 120 : 200, cursor: "text" }}
        />
        <span style={{ fontSize: 12, color: "#888", whiteSpace: "nowrap" }}>{`${filteredRows.length}건`}</span>
      </MDBox>

      {/* 공지 목록 표: 번호·대분류·중분류·제목(새 글·첨부 표시)·작성자·작성일 */}
      <MDBox sx={{ overflowX: "auto" }}>
        <table style={{ width: "100%", minWidth: 760, borderCollapse: "collapse", tableLayout: "fixed" }}>
          <colgroup>
            <col style={{ width: 60 }} />
            <col style={{ width: isMobile ? 90 : 120 }} />
            <col style={{ width: isMobile ? 90 : 120 }} />
            <col />
            <col style={{ width: isMobile ? 110 : 150 }} />
            <col style={{ width: isMobile ? 95 : 120 }} />
          </colgroup>
          <thead>
            <tr>
              <th style={thCell}>번호</th>
              <th style={thCell}>대분류</th>
              <th style={thCell}>중분류</th>
              <th style={thCell}>제목</th>
              <th style={thCell}>작성자</th>
              <th style={thCell}>작성일</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td style={{ ...tdCell, padding: 24, color: "#8a93a3" }} colSpan={6}>
                  {rows.length === 0 ? "등록된 공지사항이 없습니다." : "검색 조건에 맞는 공지사항이 없습니다."}
                </td>
              </tr>
            ) : (
              pageRows.map((row, i) => (
                <MDBox
                  component="tr"
                  key={row.idx}
                  onClick={() => openDetail(row.idx)}
                  sx={{ cursor: "pointer", "&:hover td": { background: "#f7f9fc" } }}
                >
                  <td style={tdCell}>{filteredRows.length - pageOffset - i}</td>
                  <td style={tdCell}>
                    {row.large_type_nm ? <MDBox component="span" sx={categoryBadgeSx(row.large_type)}>{row.large_type_nm}</MDBox> : "-"}
                  </td>
                  <td style={tdCell}>{row.middle_type_nm || "-"}</td>
                  <td style={{ ...tdCell, textAlign: "left", padding: "0 12px" }}>
                    <MDBox sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
                      {/* 제목 + 새 글(N) 표시 (남는 폭 차지) */}
                      <MDBox sx={{ display: "flex", alignItems: "center", gap: 0.75, flex: 1, minWidth: 0 }}>
                        <MDBox component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: 700, color: "#1f2937" }}>
                          {row.title || "-"}
                        </MDBox>
                        {isNewPost(row.reg_dt) && <MDBox component="span" sx={newBadgeSx}>N</MDBox>}
                      </MDBox>
                      {/* 첨부파일 개수 (제목 칸 오른쪽 끝, 본사 공지사항 목록과 같은 표시) */}
                      {Number(row.file_cnt) > 0 && (
                        <MDBox component="span" sx={{ display: "inline-flex", alignItems: "center", gap: "3px", flexShrink: 0, color: "#1976d2", fontSize: 11, fontWeight: 700 }}>
                          <Paperclip size={12} />
                          {`첨부파일 ${row.file_cnt}개`}
                        </MDBox>
                      )}
                    </MDBox>
                  </td>
                  <td style={tdCell}>{writerText(row)}</td>
                  <td style={tdCell}>{String(row.reg_dt || "").slice(0, 10) || "-"}</td>
                </MDBox>
              ))
            )}
          </tbody>
        </table>
      </MDBox>

      {/* 페이지 선택 영역 (2페이지 이상일 때) */}
      {pageCount > 1 && (
        <MDBox sx={{ display: "flex", justifyContent: "center", py: 1, borderTop: "1px solid #e8ecf0" }}>
          <Pagination count={pageCount} page={currentPage} onChange={(_, next) => setPage(next)} color="primary" size="small" />
        </MDBox>
      )}
    </MDBox>
  );
}

export default FieldNoticeTab;

// 카드 테두리 영역 스타일 (본사 게시판과 같은 톤)
const sheetWrapSx = {
  border: "1px solid #cfd8e3",
  borderRadius: 2,
  overflow: "hidden",
  background: "#fff",
  boxShadow: "0 2px 10px rgba(0,0,0,0.06)",
};

// 목록 표 헤더·데이터 셀 (본사 공지사항 목록과 같은 톤)
const thCell = {
  height: 38,
  border: "1px solid #cfd8e3",
  background: "#f3f6fb",
  padding: "0 6px",
  textAlign: "center",
  fontSize: 12,
  fontWeight: 800,
  color: "#1f4e79",
  whiteSpace: "nowrap",
};
const tdCell = {
  height: 44,
  border: "1px solid #e3e8ef",
  padding: "0 6px",
  textAlign: "center",
  verticalAlign: "middle",
  fontSize: 12,
  color: "#4b5563",
  background: "#fff",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
};

// 필터 셀렉트·검색 입력칸 (공통 입력칸 높이·글자 크기)
const filterControlSx = {
  height: FORM_CONTROL_HEIGHT,
  boxSizing: "border-box",
  border: "1px solid #cfd8e3",
  borderRadius: 4,
  padding: "0 10px",
  fontSize: FORM_CONTROL_FONT_SIZE,
  background: "#fff",
  outline: "none",
  cursor: "pointer",
  minWidth: 130,
};

// 새 글(N) 배지
const newBadgeSx = {
  flexShrink: 0,
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 16,
  height: 16,
  borderRadius: "50%",
  background: "#d32f2f",
  color: "#fff",
  // 16px 원 안에서 N이 상하좌우 가운데 오는 크기 (10px은 1px 위로 쏠림)
  fontSize: 11,
  fontWeight: 800,
  lineHeight: 1,
};

// 대분류 코드별 알약 색 (배경, 글자)
const CATEGORY_COLORS = {
  101: ["#e3f2fd", "#1565c0"], // 운영
  102: ["#e8f5e9", "#2e7d32"], // 위생·안전
  103: ["#f3e5f5", "#7b1fa2"], // 인사·근태
  104: ["#fff3e0", "#e65100"], // 회계·구매
  105: ["#e0f7fa", "#00838f"], // 교육
  106: ["#eceff1", "#546e7a"], // 기타
};

// 대분류 알약 배지 스타일 (분류마다 색이 다름)
const categoryBadgeSx = (largeType) => {
  const [background, color] = CATEGORY_COLORS[Number(largeType)] || CATEGORY_COLORS[106];
  return {
    flexShrink: 0,
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    height: 22,
    px: 1,
    borderRadius: "999px",
    background,
    color,
    fontSize: 11,
    fontWeight: 700,
    lineHeight: "22px",
    whiteSpace: "nowrap",
  };
};

// 상세 문서 섹션 제목 헤더 (본사 공지사항 상세와 같은 톤)
const docSectionTitleSx = {
  background: "#e9f0fb",
  borderBottom: "1px solid #cfd8e3",
  padding: "4px 6px",
  fontWeight: 800,
  color: "#1f4e79",
};

// 상세 정보 표 레이블·값 셀
const docThCell = {
  border: "1px solid #cfd8e3",
  background: "#f3f6fb",
  padding: "4px 5px",
  textAlign: "center",
  fontWeight: 800,
  whiteSpace: "nowrap",
};
const docTdCell = {
  border: "1px solid #cfd8e3",
  padding: "4px 8px",
  background: "#fff",
};

// 첨부파일 이름 (밑줄 링크, 길면 말줄임)
const fileNameSx = {
  fontSize: "12px",
  color: "#1f4e79",
  textDecoration: "underline",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  flex: 1,
  textAlign: "left",
};
