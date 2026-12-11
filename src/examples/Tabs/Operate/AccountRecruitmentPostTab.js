// 공고사본 관리 탭 (전체 공고를 한 표에서 보고 칸을 바로 고쳐 저장)
import React, { useCallback, useMemo, useState } from "react";
import PropTypes from "prop-types";
import Swal from "sweetalert2";
import {
  Autocomplete,
  Box,
  Checkbox,
  MenuItem,
  Popover,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import useAccountRecruitmentPostData from "./accountRecruitmentPostData";
import LoadingScreen from "layouts/loading/loadingscreen";
import MDButton from "components/MDButton";
import {
  fieldSx,
  managementContentSx,
  toolbarSx,
  sheetTableSx,
  useColumnFilters,
  useRowWindow,
  useColumnWidths,
  useActiveCell,
  SpacerRow,
  isCellChanged,
  formatDate,
  formatTime,
  SheetCell,
  hintText,
} from "utils/recruitmentScreenShared";

// 공고 직책 목록 (저장 코드는 1부터 이 순서)
const positions = ["영양사", "조리팀장", "조리장", "조리사", "조리원", "유틸", "통합"];
// 게시 플랫폼 컬럼과 표시명 (원본 시트 M~X열 순서, 1 게시·0 미게시)
const platforms = [
  ["platform_worknet", "워크넷"],
  ["platform_saramin", "사람인"],
  ["platform_jobkorea", "잡코리아"],
  ["platform_albacheonguk", "알바천국"],
  ["platform_albamon", "알바몬"],
  ["platform_band", "밴드"],
  ["platform_dietitian_helper", "영양사도우미"],
  ["platform_foodnjob", "푸드앤잡"],
  ["platform_daangn", "당근"],
  ["platform_gyocharo", "교차로"],
  ["platform_byeoruk", "벼룩시장"],
  ["platform_etc", "기타"],
];
const statuses = ["구인중", "구인완료", "업장종료", "채용 보류", "퇴사자 재입사", "필요없음"];
// 표 열 이름·너비(px)·값 필드 (필드가 있는 열은 머리글 필터 제공)
const columns = [
  ["순서", 44],
  ["업장", 130, "account_name"],
  ["직책", 66, "position_type"],
  ["근무체계", 110, "work_system"],
  ["출근", 52, "start_time"],
  ["퇴근", 52, "end_time"],
  ["급여", 96, "salary"],
  ["구인현황", 90, "status"],
  ["최초게시일", 88, "first_posted_date"],
  ["게시일", 88, "posted_date"],
  ["마감일", 88, "closed_date"],
  ["게시월", 68, "posting_month"],
  ["게시 플랫폼", 180, "platforms"],
  ["비고", 150, "note"],
  ["추가 메모", 150, "extra_note"],
];
// 기본 열 너비 합계 (이보다 좁은 화면은 가로 스크롤)
const tableWidth = columns.reduce((sum, [, width]) => sum + width, 0);
// 새 공고 입력 행 초기값
const emptyRow = () => ({
  account_id: "",
  account_name: "",
  position_type: "",
  work_system_id: "",
  work_system: "",
  note: "",
  start_time: "",
  end_time: "",
  salary: "",
  status: "구인중",
  first_posted_date: "",
  posted_date: "",
  closed_date: "",
  posting_month: "",
  ...Object.fromEntries(platforms.map(([key]) => [key, 0])),
  extra_note: "",
});
// 직책 코드를 이름으로 바꾸는 함수 (예전 문자값은 그대로 표시)
const positionLabel = (value) => positions[Number(value) - 1] || value || "";
// 게시월 (게시일이 YYYY-MM-DD면 게시일 기준, 아니면 저장된 값)
const postingMonth = (row) =>
  /^\d{4}-\d{2}-\d{2}$/.test(row.posted_date || "")
    ? row.posted_date.slice(0, 7)
    : row.posting_month || "";
// 마감일이 오늘(한국 시간)보다 지난 공고인지 (마감일은 글자로 저장돼 시간대 보정 없음)
const isClosedPast = (row) => {
  const closed = formatDate(row.closed_date);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(closed)) return false;
  return closed < new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
};
// 게시한 플랫폼 이름 목록
const postedPlatforms = (row) =>
  platforms.filter(([key]) => Number(row[key]) === 1).map(([, label]) => label);
// 필터·정렬에 쓰는 화면 표시값 (게시 플랫폼은 이름 목록)
const columnValue = (row, key) => {
  if (key === "position_type") return positionLabel(row.position_type);
  if (key === "posting_month") return postingMonth(row);
  if (key === "platforms") return postedPlatforms(row);
  return String(row[key] ?? "").trim();
};

// 거래처 검색 (입력한 글자가 거래처 이름이나 거래처 ID에 들어 있는 항목)
const filterAccountOptions = (options, { inputValue }) => {
  const keyword = String(inputValue || "")
    .trim()
    .toLowerCase();
  if (!keyword) return options;
  return options.filter(
    (item) =>
      String(item.account_name || "")
        .toLowerCase()
        .includes(keyword) ||
      String(item.account_id || "")
        .toLowerCase()
        .includes(keyword)
  );
};

// 공고 한 행 (값이 바뀐 행만 다시 그림)
const PostRow = React.memo(function PostRow({ row, number, ctx }) {
  const {
    updateRow,
    accountOptions,
    accountByName,
    workSystemOptions,
    workSystemByName,
    openPlatformEditor,
  } = ctx;
  // 고친 칸 표시용 class
  const changed = (key) => (isCellChanged(row, key) ? "changed" : undefined);
  // 글자 입력 칸 (평소엔 글자, 누르면 입력칸, 빈 칸은 placeholder를 연한 글자로)
  // format이 있으면 보여 줄 때와 입력할 때 형식을 맞춤
  const textCell = (key, label, extra = {}, format = null) => {
    const shownValue = (format ? format(row[key]) : row[key]) ?? "";
    return (
      <SheetCell
        key={key}
        className={changed(key)}
        title={row[key] || ""}
        aria-label={label}
        style={extra.style}
        editor={(editorProps) => (
          <input
            {...editorProps}
            aria-label={label}
            value={shownValue}
            onChange={(event) =>
              updateRow(row, { [key]: format ? format(event.target.value) : event.target.value })
            }
            {...extra}
          />
        )}
      >
        {shownValue || (extra.placeholder ? hintText(extra.placeholder) : "")}
      </SheetCell>
    );
  };
  return (
    <tr data-row={row._rid || row.id} className={isClosedPast(row) ? "closed-past" : undefined}>
      <td>{row._isNew ? "신규" : number}</td>
      {/* 업장 (평소엔 이름, 누르면 거래처 검색칸. 고르면 거래처에 연결, 직접 입력한 이름도 거래처 이름과 같으면 연결) */}
      <SheetCell
        className={changed("account_name")}
        title={row.account_name || ""}
        aria-label="업장"
        style={{ textAlign: "left" }}
        editor={({ autoFocus }) => (
          <Autocomplete
            options={accountOptions}
            // 거래처에 없는 이름을 입력해도 칸을 나갈 때 지우지 않음
            clearOnBlur={false}
            inputValue={row.account_name ?? ""}
            onInputChange={(_, name, reason) => {
              if (reason !== "input") return;
              const match = accountByName.get(name.trim());
              updateRow(row, {
                account_name: name,
                account_id: match ? String(match.account_id) : "",
              });
            }}
            onChange={(_, selected) => {
              if (!selected || typeof selected !== "object") return;
              updateRow(row, {
                account_name: selected.account_name,
                account_id: String(selected.account_id),
              });
            }}
            getOptionLabel={(item) => (typeof item === "string" ? item : item.account_name || "")}
            filterOptions={filterAccountOptions}
            isOptionEqualToValue={(a, b) => String(a.account_id) === String(b.account_id)}
            slotProps={{ popper: { sx: { minWidth: "240px !important" } } }}
            renderInput={(params) => (
              // 표 칸 입력 모양 그대로 쓰는 검색 입력칸
              <div ref={params.InputProps.ref}>
                <input
                  {...params.inputProps}
                  autoFocus={autoFocus}
                  aria-label="업장"
                  style={{ textAlign: "left" }}
                />
              </div>
            )}
          />
        )}
      >
        {row.account_name || ""}
      </SheetCell>
      <SheetCell
        className={changed("position_type")}
        aria-label="직책"
        editor={(editorProps) => (
          <select
            {...editorProps}
            aria-label="직책"
            value={String(row.position_type ?? "")}
            onChange={(event) => updateRow(row, { position_type: event.target.value })}
          >
            <option value="">선택</option>
            {positions.map((name, index) => (
              <option key={name} value={String(index + 1)}>
                {name}
              </option>
            ))}
          </select>
        )}
      >
        {positions[Number(row.position_type) - 1] || hintText("선택")}
      </SheetCell>
      {/* 근무체계 (누르면 근무체계 목록 검색칸. 고르거나 목록 이름과 같게 입력하면 근무체계에 연결) */}
      <SheetCell
        className={changed("work_system")}
        title={row.work_system || ""}
        aria-label="근무체계"
        editor={({ autoFocus }) => (
          <Autocomplete
            options={workSystemOptions}
            // 목록에 없는 근무체계 이름도 칸을 나갈 때 지우지 않음
            clearOnBlur={false}
            inputValue={row.work_system ?? ""}
            onInputChange={(_, name, reason) => {
              if (reason !== "input") return;
              const match = workSystemByName.get(name.trim());
              updateRow(row, { work_system: name, work_system_id: match ? String(match.idx) : "" });
            }}
            onChange={(_, selected) => {
              if (!selected || typeof selected !== "object") return;
              updateRow(row, {
                work_system: selected.work_system,
                work_system_id: String(selected.idx),
              });
            }}
            getOptionLabel={(item) => (typeof item === "string" ? item : item.work_system || "")}
            isOptionEqualToValue={(a, b) => String(a.idx) === String(b.idx)}
            slotProps={{ popper: { sx: { minWidth: "200px !important" } } }}
            renderInput={(params) => (
              // 표 칸 입력 모양 그대로 쓰는 근무체계 검색 입력칸
              <div ref={params.InputProps.ref}>
                <input {...params.inputProps} autoFocus={autoFocus} aria-label="근무체계" />
              </div>
            )}
          />
        )}
      >
        {row.work_system || ""}
      </SheetCell>
      {textCell("start_time", "출근", { placeholder: "06:00" }, formatTime)}
      {textCell("end_time", "퇴근", { placeholder: "18:00" }, formatTime)}
      {textCell("salary", "급여")}
      <SheetCell
        className={changed("status")}
        aria-label="구인현황"
        editor={(editorProps) => (
          <select
            {...editorProps}
            aria-label="구인현황"
            value={row.status ?? ""}
            onChange={(event) => updateRow(row, { status: event.target.value })}
          >
            {[...new Set([row.status ?? "", ...statuses])].map((item) => (
              <option key={item} value={item}>
                {item || "미입력"}
              </option>
            ))}
          </select>
        )}
      >
        {row.status || hintText("미입력")}
      </SheetCell>
      {textCell("first_posted_date", "최초게시일", {}, formatDate)}
      {textCell("posted_date", "게시일", {}, formatDate)}
      {textCell("closed_date", "마감일", {}, formatDate)}
      <td>{postingMonth(row)}</td>
      {/* 게시 플랫폼 (누르면 여러 개 고르는 선택창) */}
      <td
        className={platforms.some(([key]) => isCellChanged(row, key)) ? "changed" : undefined}
        title={postedPlatforms(row).join(", ")}
        style={{ textAlign: "left", cursor: "pointer" }}
        role="button"
        tabIndex={0}
        aria-label="게시 플랫폼 선택"
        onClick={(event) => openPlatformEditor(event.currentTarget, row)}
        onKeyDown={(event) => {
          if (event.key === "Enter") openPlatformEditor(event.currentTarget, row);
        }}
      >
        {postedPlatforms(row).join(", ") || <span style={{ color: "#b0b6bf" }}>선택</span>}
      </td>
      {textCell("note", "비고", { style: { textAlign: "left" } })}
      {textCell("extra_note", "추가 메모", { style: { textAlign: "left" } })}
    </tr>
  );
});

PostRow.propTypes = {
  row: PropTypes.objectOf(PropTypes.any).isRequired,
  number: PropTypes.number.isRequired,
  ctx: PropTypes.shape({
    updateRow: PropTypes.func,
    accountOptions: PropTypes.arrayOf(PropTypes.object),
    accountByName: PropTypes.instanceOf(Map),
    workSystemOptions: PropTypes.arrayOf(PropTypes.object),
    workSystemByName: PropTypes.instanceOf(Map),
    openPlatformEditor: PropTypes.func,
  }).isRequired,
};

export default function AccountRecruitmentPostTab() {
  const { data, accounts, workSystems, setLookupVersion } =
    useAccountRecruitmentPostData();
  // 목록 검색어·구인현황·게시월 조건
  const [query, setQuery] = useState("");
  // 검색창 입력값 (Enter를 누르면 검색어로 적용)
  const [queryInput, setQueryInput] = useState("");
  const [status, setStatus] = useState("");
  // 업장 칸 거래처 선택 목록 (식별자 없는 항목과 '전체' 항목 제외)
  const accountOptions = useMemo(
    () => accounts.filter((item) => item.account_id && item.account_name !== "전체"),
    [accounts]
  );
  // 게시일 연도·월 조건 (빈 값이면 전체)
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  // 게시 플랫폼 선택창 (기준 칸과 대상 행 식별값, null이면 닫힘)
  const [platformEditor, setPlatformEditor] = useState(null);
  const { applyFilters, headerLabel, popover, clearFilters } = useColumnFilters(
    data.rows,
    columnValue
  );

  // 위쪽 검색 조건으로 거른 공고 목록 (작성 중인 신규 행은 항상 표시)
  const searched = useMemo(
    () =>
      data.rows.filter((row) => {
        if (row._isNew) return true;
        const text = `${row.account_name || ""} ${row.note || ""} ${positionLabel(
          row.position_type
        )}`.toLowerCase();
        return (
          text.includes(query.trim().toLowerCase()) &&
          (!status || row.status === status) &&
          (!year || String(row.posted_date || "").startsWith(year)) &&
          (!month || String(row.posted_date || "").slice(5, 7) === month)
        );
      }),
    [data.rows, query, status, year, month]
  );
  // 열 머리글 필터·정렬까지 적용한 표시 목록
  const visibleRows = useMemo(() => applyFilters(searched), [applyFilters, searched]);
  // 스크롤 위치에서 실제로 그릴 행 범위
  const {
    ref: scrollRef,
    onScroll,
    start,
    end,
    padTop,
    padBottom,
  } = useRowWindow(visibleRows.length);
  // 누른 칸의 행·열 강조
  const { activeCellHandlers, activeCellSx } = useActiveCell();
  // 머리글 경계를 끌어 바꾼 열 너비 (브라우저에 저장, 더블클릭하면 기본 너비)
  const { columnWidths, startColumnResize, resetColumnWidths, customTableWidth } = useColumnWidths(
    "accountRecruitmentPost.columnWidths",
    columns.length
  );
  // 연도 선택 목록 (공고 게시일에 있는 연도, 최신순)
  const yearOptions = useMemo(
    () =>
      [
        ...new Set(
          data.rows
            .map((row) => String(row.posted_date || "").slice(0, 4))
            .filter((value) => /^\d{4}$/.test(value))
        ),
      ]
        .sort()
        .reverse(),
    [data.rows]
  );
  // 표시 중인 공고의 플랫폼별 게시 건수
  const statistics = useMemo(() => {
    const counts = new Map();
    visibleRows.forEach((row) => {
      platforms.forEach(([key, label]) => {
        if (Number(row[key]) === 1) counts.set(label, (counts.get(label) || 0) + 1);
      });
    });
    return [...counts].sort((a, b) => b[1] - a[1]);
  }, [visibleRows]);
  // 행에 넘기는 값 변경 함수와 이름별 업장·근무체계 (같은 객체를 유지해 바뀐 행만 다시 그림)
  const ctx = useMemo(
    () => ({
      updateRow: data.updateRow,
      accountOptions,
      accountByName: new Map(
        accounts.map((item) => [String(item.account_name || "").trim(), item])
      ),
      workSystemOptions: workSystems,
      workSystemByName: new Map(
        workSystems.map((item) => [String(item.work_system || "").trim(), item])
      ),
      openPlatformEditor: (anchor, row) => setPlatformEditor({ anchor, key: row._rid || row.id }),
    }),
    [data.updateRow, accountOptions, accounts, workSystems]
  );
  // 선택창이 가리키는 최신 행 (선택 결과가 바로 보이도록 매번 목록에서 찾음)
  const editingRow =
    platformEditor && data.rows.find((row) => (row._rid || row.id) === platformEditor.key);

  // 업장·직책을 확인하고 바뀐 공고를 저장하는 함수 (게시월은 게시일 기준으로 다시 계산)
  const save = () => {
    if (
      data.changedRows.some((row) => !String(row.account_name || "").trim() || !row.position_type)
    ) {
      Swal.fire("안내", "업장과 직책을 입력해 주세요.", "warning");
      return;
    }
    data.saveChanged((row) => ({ ...row, posting_month: postingMonth(row) }));
  };

  // 공고 표 (검색창 입력 중에는 다시 그리지 않음)
  const tableView = useMemo(
    () => (
      <Box
        ref={scrollRef}
        onScroll={onScroll}
        {...activeCellHandlers}
        data-management-table
        sx={{
          ...sheetTableSx,
          ...activeCellSx,
          // 마감일이 지난 공고의 마감일 칸은 연한 빨강 배경 (마우스 오버·선택 강조보다 우선)
          '& tbody tr.closed-past > td[aria-label="마감일"]': { backgroundColor: "#ffe3e3" },
        }}
      >
        <table
          style={{ width: customTableWidth ?? "100%", minWidth: customTableWidth ?? tableWidth }}
        >
          <thead>
            <tr>
              {columns.map(([label, width, key], index) => (
                <th key={label} title={label} style={{ width: columnWidths?.[index] ?? width }}>
                  {key ? headerLabel(label, key) : label}
                  <span
                    className="column-resizer"
                    title="끌어서 열 너비 조절 · 더블클릭하면 기본 너비"
                    onMouseDown={(event) => startColumnResize(event, index)}
                    onDoubleClick={resetColumnWidths}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <SpacerRow height={padTop} colSpan={columns.length} />
            {visibleRows.slice(start, end).map((row, index) => (
              <PostRow key={row._rid || row.id} row={row} number={start + index + 1} ctx={ctx} />
            ))}
            <SpacerRow height={padBottom} colSpan={columns.length} />
            {!visibleRows.length && (
              <tr>
                <td colSpan={columns.length} style={{ padding: 40 }}>
                  {data.loading ? "공고를 불러오는 중입니다." : "조회된 공고가 없습니다."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Box>
    ),
    [
      visibleRows,
      start,
      end,
      padTop,
      padBottom,
      scrollRef,
      onScroll,
      ctx,
      headerLabel,
      data.loading,
      columnWidths,
      customTableWidth,
      startColumnResize,
      resetColumnWidths,
      activeCellHandlers,
      activeCellSx,
    ]
  );

  // 처음 목록을 불러오는 동안 공통 로딩 화면 표시
  if (data.loading && !data.rows.length) return <LoadingScreen />;

  return (
    <Box sx={managementContentSx}>
      {/* 검색 조건과 작업 버튼 영역 */}
      <Stack
        direction="row"
        flexWrap="wrap"
        justifyContent="flex-end"
        alignItems="center"
        gap={{ xs: 1, md: 2 }}
        mb={1}
        sx={toolbarSx}
      >
        <TextField
          size="small"
          label="업장·직책·비고 검색"
          value={queryInput}
          onChange={(event) => setQueryInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") setQuery(queryInput);
          }}
          sx={{ ...fieldSx, width: { xs: "100%", md: 240 } }}
        />
        <TextField
          select
          size="small"
          label="구인현황"
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          sx={{ ...fieldSx, minWidth: 140 }}
        >
          <MenuItem value="">전체</MenuItem>
          {statuses.map((item) => (
            <MenuItem key={item} value={item}>
              {item}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="게시 연도"
          value={year}
          onChange={(event) => setYear(event.target.value)}
          // 빈 값일 때도 "전체" 표시
          SelectProps={{ displayEmpty: true }}
          InputLabelProps={{ shrink: true }}
          sx={{ ...fieldSx, minWidth: 110 }}
        >
          <MenuItem value="">전체</MenuItem>
          {yearOptions.map((item) => (
            <MenuItem key={item} value={item}>
              {item}년
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="게시 월"
          value={month}
          onChange={(event) => setMonth(event.target.value)}
          // 빈 값일 때도 "전체" 표시
          SelectProps={{ displayEmpty: true }}
          InputLabelProps={{ shrink: true }}
          sx={{ ...fieldSx, minWidth: 90 }}
        >
          <MenuItem value="">전체</MenuItem>
          {Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0")).map(
            (item) => (
              <MenuItem key={item} value={item}>
                {Number(item)}월
              </MenuItem>
            )
          )}
        </TextField>
        <MDButton
          size="small"
          variant="outlined"
          color="dark"
          onClick={() => {
            setQuery("");
            setQueryInput("");
            setStatus("");
            setYear("");
            setMonth("");
            clearFilters();
          }}
        >
          초기화
        </MDButton>
        <MDButton
          size="small"
          variant="contained"
          color="info"
          disabled={data.loading}
          onClick={() => {
            data.setError("");
            data.reload();
            setLookupVersion((current) => current + 1);
          }}
        >
          새로고침
        </MDButton>
        <MDButton
          size="small"
          variant="contained"
          color="success"
          onClick={() => data.addRow(emptyRow())}
        >
          공고 추가
        </MDButton>
        <MDButton
          size="small"
          variant="outlined"
          color="dark"
          disabled={!data.changedRows.length || data.saving}
          onClick={data.discardChanges}
        >
          변경 취소
        </MDButton>
        <MDButton
          size="small"
          variant="contained"
          color="info"
          disabled={!data.changedRows.length || data.saving}
          onClick={save}
        >
          {data.saving
            ? "저장 중…"
            : `저장${data.changedRows.length ? ` (${data.changedRows.length})` : ""}`}
        </MDButton>
      </Stack>
      {/* 플랫폼별 게시 건수 요약 영역 */}
      {statistics.length > 0 && (
        <Stack
          direction="row"
          flexWrap="wrap"
          gap={1.5}
          mb={1}
          alignItems="center"
          sx={{ p: 1, backgroundColor: "#f0f2f5", border: "1px solid #cfd8e3" }}
        >
          <Typography variant="caption" fontWeight={700}>
            플랫폼별 게시 건수
          </Typography>
          {statistics.map(([name, count]) => (
            <Typography variant="caption" key={name}>
              {name} <strong>{count}건</strong>
            </Typography>
          ))}
          <Typography variant="caption" sx={{ ml: "auto", color: "#6b7280" }}>
            총 {visibleRows.length}건
          </Typography>
        </Stack>
      )}
      {tableView}
      {popover}
      {/* 게시 플랫폼 선택창 (여러 개 선택, 체크 1·해제 0) */}
      {editingRow && (
        <Popover
          open
          anchorEl={platformEditor.anchor}
          onClose={() => setPlatformEditor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
          PaperProps={{ role: "dialog", "aria-label": "게시 플랫폼 선택" }}
        >
          <Box sx={{ py: 0.5, minWidth: 180 }}>
            {platforms.map(([key, label]) => (
              <MenuItem
                key={key}
                dense
                onClick={() =>
                  data.updateRow(editingRow, { [key]: Number(editingRow[key]) === 1 ? 0 : 1 })
                }
              >
                <Checkbox
                  size="small"
                  checked={Number(editingRow[key]) === 1}
                  sx={{ p: 0.5, mr: 1 }}
                />
                {label}
              </MenuItem>
            ))}
          </Box>
        </Popover>
      )}
    </Box>
  );
}
