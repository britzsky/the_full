/* eslint-disable react/function-component-definition */
import React, { useEffect, useMemo, useRef, useState } from "react";
import PropTypes from "prop-types";
import { Modal, Box, Typography } from "@mui/material";
import MDButton from "components/MDButton";
import api from "api/api";
import { filterTallyRowsByVisibility } from "utils/tallyBudgetWeeks";
import {
  sumSourceByKey,
  tallyRowsToMap,
  getCompareTypes,
  buildCompareItems,
} from "utils/tallyCompare";

// -------------------------------------------------------------
// 회계 -> 집계표 비교 모달 (보기 전용)
// 법인카드·개인구매 탭과 거래처 자료 입력에서 조회 중인 거래처·연월의
// 화면 기준 금액과 집계표(이익률 제외 원가 보기) 금액을 type별·일자별로 비교한다.
// -------------------------------------------------------------

// 비교 요약 표의 기준 금액 열 이름 (모달을 연 메뉴별)
const SOURCE_LABEL_BY_SCREEN = {
  purchase: "거래처 자료 입력 기준",
  headoffice: "본사 법인카드 기준",
  accountcard: "현장 법인카드 기준",
  person: "개인구매 기준",
};

// 금액을 천 단위 콤마 문자열로 바꾸는 함수
const formatAmount = (value) => Number(value || 0).toLocaleString();

// 집계표 화면(layouts/tallysheet) 표와 같은 셀 모양 (검은 글씨, 가운데 정렬, 진회색 테두리)
const tallyTableSx = {
  "& th, & td": {
    border: "1px solid #686D76",
    textAlign: "center",
    whiteSpace: "nowrap",
    fontSize: "12px",
    padding: "4px",
    color: "black",
  },
  "& th": { backgroundColor: "#f0f0f0" },
};

export default function TallyCompareModal({
  open,
  onClose,
  screen,
  accountId,
  accountName,
  year,
  month,
  itemTypeFilter,
  purchaseType,
}) {
  // 조회 상태: loading(불러오는 중), error(오류 문구), tallyRows(집계표 행), sourceRows(화면 기준 일자별 금액)
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [tallyRows, setTallyRows] = useState([]);
  const [sourceRows, setSourceRows] = useState([]);

  // 선택한 달의 일수
  const daysInMonth = useMemo(
    () => new Date(Number(year), Number(month), 0).getDate(),
    [year, month]
  );

  // 모달이 열리면 집계표(원가 보기)와 화면 기준 금액을 함께 조회하는 처리
  useEffect(() => {
    if (!open || !accountId) return undefined;

    let cancelled = false;
    const params = { account_id: accountId, year, month };

    setLoading(true);
    setError("");
    Promise.all([
      api.get("/Operate/TallySheetList", { params: { ...params, cost_yn: "Y" } }),
      api.get("/Account/TallyCompareSourceList", { params: { ...params, screen } }),
    ])
      .then(([tallyRes, sourceRes]) => {
        if (cancelled) return;
        // 집계표 화면과 같은 숨김 행 규칙 적용
        setTallyRows(filterTallyRowsByVisibility(tallyRes.data || [], year, month, accountId));
        setSourceRows(sourceRes.data || []);
      })
      .catch(() => {
        if (cancelled) return;
        setTallyRows([]);
        setSourceRows([]);
        setError("집계표 금액을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, accountId, year, month, screen]);

  // 화면 기준 금액(key별)과 집계표 금액(type별) 묶음
  const sourceMap = useMemo(() => sumSourceByKey(sourceRows), [sourceRows]);
  const tallyMap = useMemo(() => tallyRowsToMap(tallyRows, daysInMonth), [tallyRows, daysInMonth]);

  // 비교 대상 type별 화면 기준·집계표·차이 목록
  const compareItems = useMemo(() => {
    const types = getCompareTypes({ screen, itemTypeFilter, purchaseType, sourceMap, tallyMap });
    return buildCompareItems({ types, sourceMap, tallyMap, daysInMonth });
  }, [screen, itemTypeFilter, purchaseType, sourceMap, tallyMap, daysInMonth]);

  // 비교 대상 type별 금액이 다른 날짜 (일자 표 강조용)
  const diffDaysByType = useMemo(() => {
    const map = {};
    compareItems.forEach((item) => {
      map[item.type] = new Set(item.diffDays);
    });
    return map;
  }, [compareItems]);

  // 일자 표에 보여줄 집계표 행 (총합 행 제외)
  // 집계표 화면과 같은 순서: 1 → 1042 → 기타 항목(조회 순서) → 법인카드(1000) → 개인구매(1008) → 소모품(1002) → 식자재(1003)
  const tableRows = useMemo(() => {
    const rows = tallyRows.filter((row) => row?.name !== "총합" && tallyMap[String(row?.type ?? "")]);
    const byType = (type) => rows.filter((row) => String(row?.type ?? "") === type);
    const fixedTypes = ["1", "1042", "1000", "1008", "1002", "1003"];
    const otherRows = rows.filter((row) => !fixedTypes.includes(String(row?.type ?? "")));
    return [
      ...byType("1"),
      ...byType("1042"),
      ...otherRows,
      ...byType("1000"),
      ...byType("1008"),
      ...byType("1002"),
      ...byType("1003"),
    ];
  }, [tallyRows, tallyMap]);

  // 일자 표 마지막 총합 행의 일자별 합계와 전체 합계
  const totalRow = useMemo(() => {
    const days = {};
    let total = 0;
    tableRows.forEach((row) => {
      const item = tallyMap[String(row.type)];
      Object.entries(item.days).forEach(([d, value]) => {
        days[d] = (days[d] || 0) + value;
      });
      total += item.total;
    });
    return { days, total };
  }, [tableRows, tallyMap]);

  const dayList = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1), [daysInMonth]);

  // 일자 표 칸 폭(px): 구분 / 일자 / 합계, 헤더 표와 본문 표가 같이 씀
  const NAME_COL_WIDTH = 150;
  const DAY_COL_WIDTH = 85;
  const TOTAL_COL_WIDTH = 110;
  const tableWidth = NAME_COL_WIDTH + DAY_COL_WIDTH * daysInMonth + TOTAL_COL_WIDTH;
  const tableColGroup = (
    <colgroup>
      <col style={{ width: NAME_COL_WIDTH }} />
      {dayList.map((d) => (
        <col key={d} style={{ width: DAY_COL_WIDTH }} />
      ))}
      <col style={{ width: TOTAL_COL_WIDTH }} />
    </colgroup>
  );

  // 본문 표를 가로로 스크롤하면 헤더 표도 같은 위치로 옮기는 처리
  const headScrollRef = useRef(null);
  const bodyScrollRef = useRef(null);
  const handleBodyScroll = (e) => {
    if (headScrollRef.current) headScrollRef.current.scrollLeft = e.currentTarget.scrollLeft;
  };

  // 본문 세로 스크롤바 폭(px): 헤더 오른쪽을 이만큼 비워 헤더·본문의 보이는 폭과 가로 스크롤 끝을 같게 맞춤
  const [bodyScrollbarWidth, setBodyScrollbarWidth] = useState(0);
  useEffect(() => {
    const el = bodyScrollRef.current;
    if (!el) return undefined;
    const update = () => {
      setBodyScrollbarWidth(el.offsetWidth - el.clientWidth);
      if (headScrollRef.current) headScrollRef.current.scrollLeft = el.scrollLeft;
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    return () => observer.disconnect();
  }, [open, loading, error, tableRows]);

  // 일자 헤더 배경색 (집계표 화면과 같이 일요일 빨강, 토요일 파랑)
  const getDayHeaderBg = (d) => {
    const dow = new Date(Number(year), Number(month) - 1, d).getDay();
    if (dow === 0) return "#ffe5e5";
    if (dow === 6) return "#ddf0ff";
    return undefined;
  };

  return (
    <Modal open={open} onClose={onClose}>
      <Box
        sx={{
          position: "absolute",
          top: "50%",
          left: "50%",
          transform: "translate(-50%, -50%)",
          width: "min(1400px, 95vw)",
          bgcolor: "background.paper",
          borderRadius: 2,
          boxShadow: 24,
          p: 3,
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* 모달 제목 및 닫기 버튼 영역 */}
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
          <Typography variant="h6">
            📋 집계표 비교 — {accountName ? `${accountName} / ` : ""}
            {year}년 {month}월
          </Typography>
          <MDButton color="info" size="small" onClick={onClose}>
            닫기
          </MDButton>
        </Box>
        <Typography sx={{ fontSize: 12, color: "#888", mb: 1.5 }}>
          저장된 값 기준 · 이익률 제외(원가) 금액
        </Typography>

        {/* 조회 중·오류 안내 영역 */}
        {loading && <Typography sx={{ fontSize: 14, py: 2 }}>불러오는 중...</Typography>}
        {!loading && error && (
          <Typography sx={{ fontSize: 14, py: 2, color: "#c62828" }}>{error}</Typography>
        )}

        {!loading && !error && (
          <>
            {/* 비교 요약 영역: type별 메뉴 기준 · 집계표 · 차이 */}
            <Box sx={{ mb: 1.5, ...tallyTableSx, "& table": { width: "100%", borderCollapse: "collapse" } }}>
              {compareItems.length === 0 ? (
                <Typography sx={{ fontSize: 14, py: 1 }}>비교할 금액이 없습니다.</Typography>
              ) : (
                <table>
                  <thead>
                    <tr>
                      <th>구분</th>
                      <th>{SOURCE_LABEL_BY_SCREEN[screen]}</th>
                      <th>집계표</th>
                      <th>차이</th>
                    </tr>
                  </thead>
                  <tbody>
                    {compareItems.map((item) => (
                      <tr key={item.type}>
                        <td>{item.name}</td>
                        <td>{formatAmount(item.sourceTotal)}</td>
                        <td>{formatAmount(item.tallyTotal)}</td>
                        {/* 합계와 모든 날짜가 같으면 일치, 합계만 같고 날짜가 다르면 일자 불일치 일수, 그 외는 차이 금액 */}
                        <td
                          style={{
                            fontWeight: 700,
                            color: item.matched ? "#2e7d32" : "#c62828",
                            background: item.matched ? "#e8f5e9" : "#fdecea",
                          }}
                        >
                          {item.matched
                            ? "일치"
                            : item.diff === 0
                              ? `일자 불일치 ${item.diffDays.length}일`
                              : formatAmount(item.diff)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Box>

            {/* 일자별 집계표 영역: 헤더 표는 세로로 움직이지 않게 스크롤 밖에 두고, 본문 표만 스크롤하며 가로 위치만 헤더에 맞춤 */}
            <Box
              sx={{
                flex: 1,
                minHeight: 0,
                display: "flex",
                flexDirection: "column",
                ...tallyTableSx,
                // 헤더·본문 표가 같은 칸 폭을 쓰도록 고정 폭 배치
                "& table": {
                  borderCollapse: "separate",
                  borderSpacing: 0,
                  tableLayout: "fixed",
                  width: `${tableWidth}px`,
                  minWidth: "100%",
                },
                // 구분 칸은 가로 스크롤에도 왼쪽에 고정, 긴 거래처명은 말줄임
                "& td:first-of-type, & th:first-of-type": {
                  position: "sticky",
                  left: 0,
                  background: "#f0f0f0",
                  zIndex: 1,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                },
                "& .total-row": { backgroundColor: "#FFE3A9", fontWeight: "bold" },
              }}
            >
              {/* 일자 헤더 표 영역 (세로 스크롤 없음, 본문 세로 스크롤바 폭만큼 오른쪽을 비움) */}
              <Box
                ref={headScrollRef}
                sx={{
                  flexShrink: 0,
                  overflow: "hidden",
                  mr: `${bodyScrollbarWidth}px`,
                  // 헤더 아래 선은 헤더 상자 테두리로 그리고, 본문의 고정된 구분 칸이 이 선을 덮지 않도록 헤더 상자를 본문보다 위에 둠
                  position: "relative",
                  zIndex: 2,
                  borderBottom: "1px solid #686D76",
                  "& thead th": { borderBottom: "none" },
                }}
              >
                <table>
                  {tableColGroup}
                  <thead>
                    <tr>
                      <th>구분</th>
                      {dayList.map((d) => (
                        <th key={d} style={{ backgroundColor: getDayHeaderBg(d) }}>
                          {d}일
                        </th>
                      ))}
                      <th>합계</th>
                    </tr>
                  </thead>
                </table>
              </Box>

              {/* 거래처별 일자 금액 본문 표 영역 (세로·가로 스크롤) */}
              <Box
                ref={bodyScrollRef}
                onScroll={handleBodyScroll}
                sx={{ flex: 1, minHeight: 0, overflow: "auto" }}
              >
                <table>
                  {tableColGroup}
                  <tbody>
                    {tableRows.map((row) => {
                      const type = String(row.type);
                      const item = tallyMap[type];
                      const diffDays = diffDaysByType[type];
                      return (
                        <tr key={type}>
                          <td title={item.name}>{item.name}</td>
                          {dayList.map((d) => {
                            const isDiff = !!diffDays && diffDays.has(d);
                            return (
                              <td
                                key={d}
                                style={isDiff ? { color: "#d32f2f", background: "#fdecea", fontWeight: 700 } : undefined}
                              >
                                {formatAmount(item.days[d])}
                              </td>
                            );
                          })}
                          <td>{formatAmount(item.total)}</td>
                        </tr>
                      );
                    })}
                    <tr className="total-row">
                      <td>총합</td>
                      {dayList.map((d) => (
                        <td key={d}>{formatAmount(totalRow.days[d])}</td>
                      ))}
                      <td>{formatAmount(totalRow.total)}</td>
                    </tr>
                  </tbody>
                </table>
              </Box>
            </Box>
          </>
        )}
      </Box>
    </Modal>
  );
}

TallyCompareModal.propTypes = {
  open: PropTypes.bool.isRequired,
  onClose: PropTypes.func.isRequired,
  screen: PropTypes.oneOf(["headoffice", "accountcard", "person", "purchase"]).isRequired,
  accountId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  accountName: PropTypes.string,
  year: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  month: PropTypes.oneOfType([PropTypes.string, PropTypes.number]).isRequired,
  itemTypeFilter: PropTypes.string,
  purchaseType: PropTypes.string,
};

TallyCompareModal.defaultProps = {
  accountId: "",
  accountName: "",
  itemTypeFilter: "0",
  purchaseType: "0",
};
