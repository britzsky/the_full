import React, {
  useCallback,
  useDeferredValue,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import PropTypes from "prop-types";
import { Box, Divider, IconButton, MenuItem, Popover, TextField, Typography } from "@mui/material";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import FilterAltIcon from "@mui/icons-material/FilterAlt";
import MDBox from "components/MDBox";
import MDButton from "components/MDButton";

// 응답에서 목록 배열을 꺼내는 함수 (list·data·배열 형식 지원)
export const extractRows = (data) => {
  const rows = data?.list ?? data?.data ?? data;
  if (!Array.isArray(rows)) throw new Error(data?.message || "목록 응답을 확인할 수 없습니다.");
  return rows;
};

// 표 높이에 맞춰 페이지당 건수를 계산하는 훅
export function useTablePageSize() {
  const [container, tableRef] = useState(null);
  const [pageSize, setPageSize] = useState(1);

  useLayoutEffect(() => {
    if (!container) return undefined;
    const table = container.querySelector("table");
    const measure = () => {
      const rows = Array.from(table.tBodies[0].rows);
      const rowHeight = Math.max(
        0,
        ...rows
          .filter((row) => row.cells.length > 1)
          .map((row) => row.getBoundingClientRect().height)
      );
      if (!rowHeight || !container.clientHeight) return;
      const available = container.clientHeight - table.tHead.getBoundingClientRect().height;
      setPageSize(Math.max(1, Math.floor(available / rowHeight)));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    // 표 크기가 바뀌면 다시 측정
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    observer.observe(table);
    return () => observer.disconnect();
  }, [container]);

  return { tableRef, pageSize };
}

// 공고·파출업체 입력칸 기본 높이와 글자 크기
export const fieldSx = {
  "& .MuiInputBase-root": { minHeight: 40, backgroundColor: "#fff" },
  "& .MuiInputBase-input, & .MuiInputLabel-root": { fontSize: 12 },
};
// 목록 상단 검색창 스타일 (높이 35px, 글자 12px)
export const toolbarSx = {
  pt: 1,
  // 입력칸 공통 높이(40px)보다 우선하도록 선택자를 한 단계 더 구체적으로 지정
  "& .MuiFormControl-root .MuiInputBase-root": { height: 35, minHeight: 35, fontSize: 12 },
  // 입력 글자 세로 가운데 보정
  "& .MuiInputBase-input": { paddingTop: 0, paddingBottom: "2px" },
  // 셀렉트에서 고른 값 글자 세로 가운데 보정 (위 여백 2px로 1px 내림, 테마 셀렉트 여백이 !important라 같이 지정)
  "& .MuiInputBase-root .MuiSelect-select": { paddingTop: "2px !important" },
  // 빈 칸 라벨 세로 가운데 보정
  "& .MuiInputLabel-root:not(.MuiInputLabel-shrink)": {
    transform: "translate(14px, 9px) scale(1)",
  },
};
// 카드 남은 높이를 채우고 바깥 스크롤 방지
export const managementContentSx = {
  width: "100%",
  minWidth: 0,
  minHeight: 0,
  display: "flex",
  flexDirection: "column",
  overflow: "hidden",
  "& > *:not([data-management-table])": { flexShrink: 0 },
};
// 표 영역 가로·세로 스크롤
export const tableContainerSx = {
  width: "100%",
  minWidth: 0,
  maxWidth: "100%",
  flex: "1 1 0%",
  minHeight: 0,
  overflowX: "auto",
  overflowY: "auto",
  WebkitOverflowScrolling: "touch",
};
// 공통 표 스타일 (열 너비 고정, 헤더 고정)
export const tableSx = {
  minWidth: "100%",
  tableLayout: "fixed",
  borderCollapse: "separate",
  borderSpacing: 0,
  "& th": {
    position: "sticky",
    top: 0,
    bgcolor: "#f0f2f5",
    fontWeight: 700,
    zIndex: 2,
  },
  "& th, & td": {
    padding: { xs: "4px", md: "6px" },
    border: "1px solid #686D76",
    fontSize: { xs: 11, md: 12 },
    color: "#344767",
    textAlign: "center",
    verticalAlign: "middle",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
  },
  "& td": { backgroundColor: "#fff" },
  "& .MuiTypography-root": { fontSize: "inherit" },
  "& tbody tr:hover td": { backgroundColor: "#f5f7fa" },
};

// 페이지 이동 버튼 (전자결재 목록과 같은 모양)
// page는 0부터 시작
export function PageButtons({ page, count, pageSize, onChange }) {
  // 전체 페이지 수 (빈 목록도 1페이지)
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const current = page + 1;
  // 현재 페이지 주변 최대 5개 번호
  const start = Math.max(1, Math.min(current - 2, totalPages - 4));
  const numbers = Array.from({ length: Math.min(5, totalPages) }, (_, index) => start + index);
  const buttonSx = { minWidth: 32, px: 0 };
  return (
    <MDBox
      sx={{
        px: 1,
        py: 1,
        borderTop: "1px solid #eceff3",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 1,
      }}
    >
      {/* 이전·번호·다음 버튼 */}
      <MDBox sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
        <MDButton
          size="small"
          variant="outlined"
          color="dark"
          disabled={current <= 1}
          onClick={() => onChange(page - 1)}
          sx={buttonSx}
        >
          {"<"}
        </MDButton>
        {numbers.map((number) => (
          <MDButton
            key={number}
            size="small"
            variant={number === current ? "contained" : "outlined"}
            color={number === current ? "info" : "dark"}
            onClick={() => onChange(number - 1)}
            sx={buttonSx}
          >
            {number}
          </MDButton>
        ))}
        <MDButton
          size="small"
          variant="outlined"
          color="dark"
          disabled={current >= totalPages}
          onClick={() => onChange(page + 1)}
          sx={buttonSx}
        >
          {">"}
        </MDButton>
      </MDBox>
      {/* 전체 건수와 현재 페이지 안내 */}
      <MDBox sx={{ fontSize: 12, color: "#6b7280" }}>
        총 {count}건 - {current}/{totalPages}페이지
      </MDBox>
    </MDBox>
  );
}

PageButtons.propTypes = {
  page: PropTypes.number.isRequired,
  count: PropTypes.number.isRequired,
  pageSize: PropTypes.number.isRequired,
  onChange: PropTypes.func.isRequired,
};

// 열 필터 팝업의 값 체크 항목 (긴 값은 한 줄 말줄임)
const FILTER_OPTION_SX = {
  display: "flex",
  alignItems: "center",
  minWidth: 0,
  minHeight: 28,
  margin: 0,
  gap: "6px",
  cursor: "pointer",
  "& input": { flexShrink: 0, margin: 0, width: 14, height: 14, cursor: "pointer" },
  "& span": {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 1.35,
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
};

// 한글·숫자 크기순 비교기 (비교할 때마다 새로 만들면 값이 많을 때 느려져 한 번만 생성)
const koreanCollator = new Intl.Collator("ko", { numeric: true, sensitivity: "base" });

// 빈 값을 맨 뒤로 보내고 숫자를 크기순으로 비교하는 한글 정렬
export const compareSortValue = (aValue, bValue) => {
  const aText = String(aValue ?? "").trim();
  const bText = String(bValue ?? "").trim();
  if (!aText && !bText) return 0;
  if (!aText) return 1;
  if (!bText) return -1;
  return koreanCollator.compare(aText, bText);
};

// 필터 팝업에 한 번에 그리는 최대 값 개수 (나머지는 값 검색으로 좁혀서 표시)
const OPTION_RENDER_LIMIT = 100;
// 필터 팝업의 빈 값 표시 이름
const filterOptionLabel = (value) => value || "(빈 값)";

// 열 머리글 정렬·값 필터 팝업
// 검색어·체크 상태를 팝업 안에서만 관리해 입력할 때 인력 표 전체를 다시 그리지 않음
export function ColumnFilterPopover({ menu, previous, sortDirection, onSort, onApply, onClose }) {
  const { anchor, options, allOptions } = menu;
  // 값 검색어와 입력이 끊기지 않도록 늦춰 반영하는 목록용 검색어
  const [menuSearch, setMenuSearch] = useState("");
  const deferredSearch = useDeferredValue(menuSearch);
  // 적용 전 체크 상태 (기존 필터가 없으면 후보 전체 체크)
  const [draftValues, setDraftValues] = useState(() => previous || new Set(options));

  // 검색어가 들어간 후보 값 목록과 그중 체크된 개수
  const searchedOptions = useMemo(() => {
    const keyword = deferredSearch.trim().toLowerCase();
    if (!keyword) return options;
    return options.filter((value) => filterOptionLabel(value).toLowerCase().includes(keyword));
  }, [options, deferredSearch]);
  const checkedCount = useMemo(
    () => searchedOptions.filter((value) => draftValues.has(value)).length,
    [searchedOptions, draftValues]
  );
  const shownOptions = searchedOptions.slice(0, OPTION_RENDER_LIMIT);

  // 체크 상태 변경 (전체 선택은 화면에 안 그린 값까지 검색 결과 전체에 적용)
  const changeDraftValues = (values, checked) => {
    setDraftValues((prev) => {
      const next = new Set(prev);
      values.forEach((value) => (checked ? next.add(value) : next.delete(value)));
      return next;
    });
  };

  // 체크한 값으로 열 필터 적용 (모든 값 체크 시 필터 해제, 다른 열 조건으로 숨은 기존 선택값은 유지)
  const applyColumnFilter = () => {
    const selected = new Set(searchedOptions.filter((value) => draftValues.has(value)));
    if (!previous && options.every((value) => selected.has(value))) {
      onApply(null);
      return;
    }
    const visibleOptions = new Set(options);
    previous?.forEach((value) => {
      if (!visibleOptions.has(value)) selected.add(value);
    });
    onApply(allOptions.every((value) => selected.has(value)) ? null : selected);
  };

  // 가벼운 기본 체크박스 한 줄 (값이 많아도 빠르게 그리기 위함)
  const optionRow = (key, label, checked, onChange, ref) => (
    <label key={key} title={label} className="filter-option">
      <input
        type="checkbox"
        ref={ref}
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span>{label}</span>
    </label>
  );

  return (
    <Popover
      open
      anchorEl={anchor}
      onClose={onClose}
      anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      transformOrigin={{ vertical: "top", horizontal: "right" }}
      PaperProps={{ role: "dialog", "aria-label": "열 정렬 및 필터" }}
    >
      <Box sx={{ width: 260, maxWidth: "100%", py: 0.5 }}>
        <MenuItem selected={sortDirection === "asc"} onClick={() => onSort("asc")}>
          오름차순 정렬
        </MenuItem>
        <MenuItem selected={sortDirection === "desc"} onClick={() => onSort("desc")}>
          내림차순 정렬
        </MenuItem>
        <MenuItem disabled={!sortDirection} onClick={() => onSort(null)}>
          이 열 정렬 해제
        </MenuItem>
        <MenuItem disabled={!previous} onClick={() => onApply(null)}>
          이 열 필터 지우기
        </MenuItem>
        <Divider />
        <Box sx={{ p: 1.25 }}>
          <TextField
            label="값 검색"
            size="small"
            fullWidth
            autoFocus
            value={menuSearch}
            onChange={(event) => setMenuSearch(event.target.value)}
          />
          {/* 후보 값 체크 목록 (검색 반영 중에는 흐리게 표시) */}
          <Box
            sx={{
              mt: 1,
              maxHeight: 190,
              overflowX: "hidden",
              overflowY: "auto",
              opacity: menuSearch !== deferredSearch ? 0.6 : 1,
              "& .filter-option": FILTER_OPTION_SX,
            }}
          >
            {searchedOptions.length ? (
              <>
                {optionRow(
                  "__all__",
                  menuSearch.trim()
                    ? `검색 결과 전체 선택 (${searchedOptions.length})`
                    : `전체 선택 (${searchedOptions.length})`,
                  checkedCount === searchedOptions.length,
                  (checked) => changeDraftValues(searchedOptions, checked),
                  (element) => {
                    if (element)
                      element.indeterminate =
                        checkedCount > 0 && checkedCount < searchedOptions.length;
                  }
                )}
                {shownOptions.map((value) =>
                  optionRow(value, filterOptionLabel(value), draftValues.has(value), (checked) =>
                    changeDraftValues([value], checked)
                  )
                )}
                {searchedOptions.length > shownOptions.length && (
                  <Typography
                    variant="caption"
                    color="text.secondary"
                    sx={{ py: 0.5, display: "block" }}
                  >
                    외 {searchedOptions.length - shownOptions.length}개 값은 검색어로 좁혀 주세요.
                  </Typography>
                )}
              </>
            ) : (
              <Typography variant="caption" sx={{ py: 1, display: "block" }}>
                일치하는 값이 없습니다.
              </Typography>
            )}
          </Box>
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 1 }}>
            <MDButton size="small" variant="outlined" color="dark" onClick={onClose}>
              취소
            </MDButton>
            <MDButton
              size="small"
              variant="contained"
              color="info"
              disabled={!searchedOptions.length}
              onClick={applyColumnFilter}
            >
              적용
            </MDButton>
          </Box>
        </Box>
      </Box>
    </Popover>
  );
}

ColumnFilterPopover.propTypes = {
  menu: PropTypes.shape({
    anchor: PropTypes.instanceOf(Element),
    options: PropTypes.arrayOf(PropTypes.string).isRequired,
    allOptions: PropTypes.arrayOf(PropTypes.string).isRequired,
  }).isRequired,
  previous: PropTypes.instanceOf(Set),
  sortDirection: PropTypes.oneOf(["asc", "desc", null]),
  onSort: PropTypes.func.isRequired,
  onApply: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};

ColumnFilterPopover.defaultProps = {
  previous: undefined,
  sortDirection: null,
};

// 여러 값을 가진 칸(배열)은 값마다 필터 후보로 나누고, 빈 배열은 빈 값으로 취급
const filterValues = (value) => (Array.isArray(value) ? (value.length ? value : [""]) : [value]);

// 열 머리글 정렬·값 필터 상태와 머리글 버튼·팝업을 함께 관리하는 훅
// getValue(row, key)는 필터·정렬에 쓰는 화면 표시값(여러 값이면 배열)을 돌려줘야 하며 매번 같은 함수여야 함
// 작성 중인 신규 행(_isNew)은 필터와 관계없이 항상 맨 위에 표시
export function useColumnFilters(rows, getValue) {
  // 열별 표시할 값 Set (필터 없는 열은 키 없음)
  const [filters, setFilters] = useState({});
  // 정렬 기준 열과 방향 (null이면 조회 순서)
  const [sort, setSort] = useState(null);
  // 열린 필터 팝업 (기준 위치·열·후보 값, null이면 닫힘)
  const [menu, setMenu] = useState(null);
  // 팝업 후보 계산용 최신 목록 (셀 입력마다 머리글을 다시 그리지 않도록 참조로 읽음)
  const rowsRef = useRef(rows);
  rowsRef.current = rows;

  // 지정한 필터를 모두 통과하는지 확인 (여러 값 칸은 하나라도 선택값이면 통과)
  const matches = useCallback(
    (row, active) =>
      Object.entries(active).every(([key, values]) =>
        filterValues(getValue(row, key)).some((value) => values.has(value))
      ),
    [getValue]
  );
  // 정렬 비교용 값 (여러 값은 이어 붙임)
  const sortValue = useCallback(
    (row, key) => filterValues(getValue(row, key)).join(", "),
    [getValue]
  );

  // 목록에 열 필터와 정렬을 적용하는 함수
  const applyFilters = useCallback(
    (list) => {
      const matched = list.filter((row) => row._isNew || matches(row, filters));
      if (!sort) return matched;
      const sign = sort.direction === "asc" ? 1 : -1;
      return matched
        .map((row, index) => ({ row, index }))
        .sort(
          (a, b) =>
            Number(Boolean(b.row._isNew)) - Number(Boolean(a.row._isNew)) ||
            sign * compareSortValue(sortValue(a.row, sort.key), sortValue(b.row, sort.key)) ||
            a.index - b.index
        )
        .map(({ row }) => row);
    },
    [filters, sort, matches, sortValue]
  );

  // 머리글 버튼 클릭 시 다른 열 필터를 통과한 값만 후보로 모아 팝업 열기
  const openMenu = useCallback(
    (anchor, key) => {
      const others = { ...filters };
      delete others[key];
      const options = new Set();
      const allOptions = new Set();
      rowsRef.current.forEach((row) => {
        if (row._isNew) return;
        const passes = matches(row, others);
        filterValues(getValue(row, key)).forEach((value) => {
          allOptions.add(value);
          if (passes) options.add(value);
        });
      });
      setMenu({
        anchor,
        key,
        options: [...options].sort(compareSortValue),
        allOptions: [...allOptions],
      });
    },
    [filters, getValue, matches]
  );

  // 필터·정렬 버튼이 붙은 머리글 내용 (필터 적용 시 깔때기 아이콘)
  const headerLabel = useCallback(
    (label, key) => {
      const active = Boolean(filters[key]) || sort?.key === key;
      return (
        <Box sx={{ display: "inline-flex", alignItems: "center", maxWidth: "100%" }}>
          <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>
            {label}
          </Box>
          <IconButton
            size="small"
            color={active ? "info" : "inherit"}
            sx={{ p: 0, width: 14, height: 20, flexShrink: 0 }}
            aria-label={`${label} 필터${filters[key] ? " 적용됨" : ""}`}
            aria-haspopup="dialog"
            onClick={(event) => openMenu(event.currentTarget, key)}
          >
            {filters[key] ? (
              <FilterAltIcon sx={{ fontSize: 13 }} />
            ) : (
              <ArrowDropDownIcon sx={{ fontSize: 17 }} />
            )}
          </IconButton>
        </Box>
      );
    },
    [filters, sort, openMenu]
  );

  // 열린 열의 정렬·필터 팝업
  const popover = menu && (
    <ColumnFilterPopover
      menu={menu}
      previous={filters[menu.key]}
      sortDirection={sort?.key === menu.key ? sort.direction : null}
      onSort={(direction) => {
        setSort(direction ? { key: menu.key, direction } : null);
        setMenu(null);
      }}
      onApply={(values) => {
        setFilters((prev) => {
          const next = { ...prev };
          if (values === null) delete next[menu.key];
          else next[menu.key] = values;
          return next;
        });
        setMenu(null);
      }}
      onClose={() => setMenu(null)}
    />
  );

  // 모든 열 필터와 정렬 해제
  const clearFilters = useCallback(() => {
    setFilters({});
    setSort(null);
  }, []);

  return { applyFilters, headerLabel, popover, clearFilters };
}

// 끌어서 줄일 수 있는 최소 열 너비(px)
const MIN_COLUMN_WIDTH = 32;

// 머리글 경계를 끌어 열 너비를 바꾸고 브라우저에 저장하는 훅 (인력관리·공고사본·파출업체 공용)
// columnWidths가 null이면 기본 너비, 값이 있으면 그 합계로 표 너비 고정 (화면보다 넓으면 가로 스크롤)
export function useColumnWidths(storageKey, columnCount) {
  // 브라우저에 저장된 열 너비 (열 개수가 다르거나 값이 깨졌으면 기본 너비)
  const [columnWidths, setColumnWidths] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      return Array.isArray(saved) && saved.length === columnCount && saved.every(Number.isFinite)
        ? saved
        : null;
    } catch {
      return null;
    }
  });

  // 머리글 오른쪽 경계를 끌어 열 너비 조절 (시작 시 지금 보이는 너비로 고정 후 끈 열만 변경, 놓으면 저장)
  const startColumnResize = useCallback(
    (event, index) => {
      event.preventDefault();
      const startX = event.clientX;
      const startWidths = [...event.currentTarget.closest("tr").children].map((th) =>
        Math.round(th.getBoundingClientRect().width)
      );
      let latestWidths = startWidths;
      const moveResize = (moveEvent) => {
        latestWidths = startWidths.map((width, i) =>
          i === index ? Math.max(MIN_COLUMN_WIDTH, width + moveEvent.clientX - startX) : width
        );
        setColumnWidths(latestWidths);
      };
      const endResize = () => {
        window.removeEventListener("mousemove", moveResize);
        window.removeEventListener("mouseup", endResize);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        localStorage.setItem(storageKey, JSON.stringify(latestWidths));
      };
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
      window.addEventListener("mousemove", moveResize);
      window.addEventListener("mouseup", endResize);
    },
    [storageKey]
  );

  // 머리글 경계 더블클릭 시 모든 열을 기본 너비로 되돌림
  const resetColumnWidths = useCallback(() => {
    localStorage.removeItem(storageKey);
    setColumnWidths(null);
  }, [storageKey]);

  const customTableWidth = columnWidths
    ? columnWidths.reduce((sum, width) => sum + width, 0)
    : null;
  return { columnWidths, startColumnResize, resetColumnWidths, customTableWidth };
}

// 머리글 오른쪽 경계의 열 너비 조절 손잡이 (마우스를 올리면 파란 선 표시)
export const columnResizerSx = {
  position: "absolute",
  top: 0,
  right: 0,
  width: 5,
  height: "100%",
  cursor: "col-resize",
  zIndex: 1,
  "&:hover": { borderRight: "2px solid #1A73E8" },
};

// 스크롤 영역에 보이는 행만 그리기 위한 범위를 계산하는 훅 (전체 목록을 한 표에서 스크롤)
// 위아래 여유 행(overscan)을 같이 그리고, 안 그린 행 높이는 빈 줄로 채워 스크롤 길이를 유지
// 그릴 범위는 step 행 단위로만 바꿔 스크롤 중 다시 그리는 횟수를 줄임 (step은 overscan보다 작게)
export function useRowWindow(count, rowHeight = 25, overscan = 20, step = 10) {
  // 스크롤 영역 요소 (로딩 화면 뒤 표가 다시 그려져도 새 요소로 측정·감시를 다시 연결)
  const [element, ref] = useState(null);
  // 스크롤 위치(행 단위)와 보이는 행 수
  const [view, setView] = useState({ first: 0, visible: 40 });
  // 스크롤·크기 변경 시 보이는 범위를 다시 계산 (step 행 단위가 바뀔 때만 다시 그림)
  const measure = useCallback(() => {
    if (!element) return;
    const first = Math.floor(element.scrollTop / rowHeight / step) * step;
    // 단위로 내린 첫 행과 실제 첫 행의 차이(최대 step - 1행)만큼 아래를 더 그림
    const visible = Math.ceil(element.clientHeight / rowHeight) + step - 1;
    setView((current) =>
      current.first === first && current.visible === visible ? current : { first, visible }
    );
  }, [element, rowHeight, step]);
  useLayoutEffect(() => {
    measure();
    if (typeof ResizeObserver === "undefined" || !element) return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, measure]);
  const start = Math.min(count, Math.max(0, view.first - overscan));
  const end = Math.min(count, view.first + view.visible + overscan);
  return {
    ref,
    element,
    onScroll: measure,
    start,
    end,
    padTop: start * rowHeight,
    padBottom: (count - end) * rowHeight,
  };
}

// 평소엔 글자만 보이고 누르거나 Tab으로 들어오면 입력칸이 되는 표 칸
// 스크롤할 때 새로 그리는 입력칸·드롭다운 수를 줄여 렌더를 가볍게 함 (칸을 나가면 다시 글자)
// editor는 입력 요소를 그리는 함수로, 받은 props(자동 포커스, 마우스로 누른 드롭다운 목록 바로 열기)를 입력 요소에 붙임
export function SheetCell({ editor, children, ...tdProps }) {
  const [editing, setEditing] = useState(false);
  // 마우스로 눌러 들어왔는지 (드롭다운 목록을 바로 열지 정함)
  const pointer = useRef(false);
  const editorProps = useMemo(
    () => ({
      autoFocus: true,
      ref: (node) => {
        if (!node || node.tagName !== "SELECT" || !pointer.current) return;
        pointer.current = false;
        try {
          node.showPicker?.();
        } catch {
          // 목록 열기를 지원하지 않는 브라우저는 포커스만 둠
        }
      },
    }),
    []
  );
  return (
    <td
      {...tdProps}
      tabIndex={editing ? -1 : 0}
      onMouseDown={() => {
        pointer.current = true;
      }}
      onFocus={(event) => {
        if (event.target === event.currentTarget) setEditing(true);
      }}
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        pointer.current = false;
        setEditing(false);
      }}
    >
      {editing ? editor(editorProps) : children}
    </td>
  );
}

SheetCell.defaultProps = { children: null };

SheetCell.propTypes = {
  editor: PropTypes.func.isRequired,
  children: PropTypes.node,
};

// 빈 칸 안내 글자 (연한 회색)
export const hintText = (text) => <span style={{ color: "#b0b6bf" }}>{text}</span>;

// 그리지 않은 행 높이만큼 채우는 빈 줄
export function SpacerRow({ height, colSpan }) {
  if (height <= 0) return null;
  return (
    <tr className="spacer" aria-hidden="true">
      <td colSpan={colSpan} style={{ height, padding: 0, border: "none" }} />
    </tr>
  );
}

SpacerRow.propTypes = {
  height: PropTypes.number.isRequired,
  colSpan: PropTypes.number.isRequired,
};

// 셀 값 비교용 문자열 (거래처 목록은 식별자를 이어 붙여 비교)
const cellValueKey = (value) =>
  Array.isArray(value)
    ? value.map((item) => item?.account_id ?? item).join(",")
    : String(value ?? "");

// 입력값의 숫자만 max자리까지 고르는 함수
const digitsOf = (value, max) =>
  String(value ?? "")
    .replace(/\D/g, "")
    .slice(0, max);
// 숫자를 sizes 자리씩 끊어 하이픈으로 잇는 함수 (입력 중이면 있는 만큼만)
const joinDigits = (digits, sizes) => {
  let at = 0;
  return sizes
    .map((size) => {
      const part = digits.slice(at, at + size);
      at += size;
      return part;
    })
    .filter(Boolean)
    .join("-");
};

// 전화번호 형식 (입력할 때마다 하이픈을 넣음, 최대 12자리 0000-0000-0000)
// 02는 2-3/4-4, 050X는 4-3/4-4, 15XX~19XX 대표번호는 4-4, 휴대폰은 3-4-4, 나머지 지역번호는 3-3/4-4, 12자리는 4-4-4
// 숫자·하이픈·점·공백 말고 다른 글자(번호 두 개를 '/'로 적은 값 등)가 있으면 그대로 둠
export const formatPhone = (value) => {
  const text = String(value ?? "");
  if (/[^\d\s.-]/.test(text)) return text;
  const digits = digitsOf(text, 12);
  if (digits.length === 12) return joinDigits(digits, [4, 4, 4]);
  if (digits.startsWith("02")) return joinDigits(digits, [2, digits.length > 9 ? 4 : 3, 4]);
  if (digits.startsWith("050")) return joinDigits(digits, [4, digits.length > 11 ? 4 : 3, 4]);
  if (/^1[5-9]/.test(digits)) return joinDigits(digits, [4, 4]);
  if (digits.startsWith("01")) return joinDigits(digits, [3, 4, 4]);
  return joinDigits(digits, [3, digits.length > 10 ? 4 : 3, 4]);
};
// 날짜 형식 (YYYY-MM-DD, 숫자만 입력해도 하이픈을 넣음, 다른 글자가 있으면 그대로 둠)
export const formatDate = (value) => {
  const text = String(value ?? "");
  if (/[^\d\s./-]/.test(text)) return text;
  return joinDigits(digitsOf(text, 8), [4, 2, 2]);
};
// 시간 형식 (끝 두 자리를 분으로 보고 콜론을 넣음: 600 → 6:00, 1830 → 18:30, 다른 글자가 있으면 그대로 둠)
export const formatTime = (value) => {
  const text = String(value ?? "");
  if (/[^\d\s:]/.test(text)) return text;
  const digits = digitsOf(text, 4);
  return digits.length > 2 ? `${digits.slice(0, -2)}:${digits.slice(-2)}` : digits;
};
// 시간 표시 형식 (저장된 7:00 같은 값을 07:00으로 맞춤)
export const showTime = (value) => {
  const text = String(value ?? "").trim();
  return /^\d:\d\d/.test(text) ? `0${text}` : text;
};
// 출생연도 형식 (숫자 4자리)
export const formatYear = (value) => digitsOf(value, 4);

// 표에서 바로 고친 칸인지 확인하는 함수 (신규 행은 모든 칸이 변경)
export const isCellChanged = (row, key) =>
  Boolean(row._isNew) ||
  Boolean(row._original && cellValueKey(row[key]) !== cellValueKey(row._original[key]));

// 누른 칸의 행·열을 강조하는 훅 (표를 감싼 영역에 activeCellHandlers, 표 스타일에 activeCellSx를 붙여 사용)
// 행은 tr의 data-row 값, 열은 칸 순서로 기억해 보이는 행만 다시 그려도 강조가 유지됨
export function useActiveCell() {
  const [active, setActive] = useState(null);
  // 마우스로 누르거나 키보드로 옮겨 간 칸의 행·열을 기억하는 함수
  const selectCell = useCallback((event) => {
    const cell = event.target.closest?.("td");
    const row = cell?.parentElement?.dataset.row;
    if (!row) return;
    const col = cell.cellIndex;
    setActive((current) => (current?.row === row && current.col === col ? current : { row, col }));
  }, []);
  // 누른 칸의 행·열은 연한 주황, 누른 칸은 진한 주황 (마우스 오버의 연한 파랑과 구분)
  const activeCellSx = useMemo(() => {
    if (!active) return {};
    const row = `& tbody tr[data-row=${JSON.stringify(active.row)}]`;
    const col = `td:nth-of-type(${active.col + 1})`;
    return {
      [`${row} > td, & tbody tr[data-row] > ${col}`]: { backgroundColor: "#fff4d6" },
      [`${row} > ${col}`]: { backgroundColor: "#ffe08a" },
    };
  }, [active]);
  const activeCellHandlers = useMemo(
    () => ({ onMouseDown: selectCell, onFocus: selectCell }),
    [selectCell]
  );
  return { activeCellHandlers, activeCellSx };
}

// 시트처럼 바로 입력하는 표 스타일 (얇은 격자선, 낮은 행, 머리글 고정, 고친 칸은 빨간 글자)
export const sheetTableSx = {
  ...tableContainerSx,
  "& table": { borderCollapse: "separate", borderSpacing: 0, tableLayout: "fixed" },
  "& th, & td": {
    borderRight: "1px solid #d0d5dd",
    borderBottom: "1px solid #d0d5dd",
    padding: "2px 4px",
    // 보이는 행만 그릴 때 위치 계산에 쓰는 고정 높이 (내용 24px + 아래 선 1px)
    height: 25,
    boxSizing: "border-box",
    fontSize: 12,
    color: "#344767",
    verticalAlign: "middle",
    textAlign: "center",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    backgroundColor: "#fff",
  },
  "& tr > :first-of-type": { borderLeft: "1px solid #d0d5dd" },
  "& tbody tr:hover td": { backgroundColor: "#f5f8ff" },
  "& th": {
    position: "sticky",
    top: 0,
    zIndex: 2,
    backgroundColor: "#f0f2f5",
    fontWeight: 700,
    borderTop: "1px solid #b8bec8",
    borderBottom: "1px solid #b8bec8",
  },
  "& th .column-resizer": columnResizerSx,
  "& td input:not([type=checkbox]), & td select": {
    width: "100%",
    minWidth: 0,
    border: "none",
    outline: "none",
    boxSizing: "border-box",
    paddingInline: 0,
    fontSize: 12,
    color: "inherit",
    textAlign: "center",
    // 테마의 transparent 색 이름과 겹치지 않게 투명색을 값으로 지정
    backgroundColor: "rgba(0, 0, 0, 0)",
  },
  "& td input::placeholder": { color: "#b0b6bf" },
  "& td input[type=checkbox]": {
    margin: 0,
    width: 14,
    height: 14,
    cursor: "pointer",
    verticalAlign: "middle",
  },
  // 고친 칸 (저장 전)
  "& td.changed": { color: "#d32f2f", fontWeight: 600, backgroundColor: "#fff5f5" },
  "& td.changed input[type=checkbox]": { accentColor: "#d32f2f" },
};
