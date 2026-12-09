// 파출업체 관리 탭 (구글 시트처럼 지역·거래처 칸을 묶어 보여 주고 업체 칸을 바로 고쳐 저장)
// 지역은 거래처 주소의 시·군·구로 자동으로 정해지고, 업체는 여러 지역에 속할 수 있음
import React, { useCallback, useMemo, useState } from "react";
import PropTypes from "prop-types";
import { Box, Checkbox, Menu, MenuItem, Popover, Stack, TextField } from "@mui/material";
import Swal from "sweetalert2";
import api from "api/api";
import useAccountDispatchAgencyData, {
  accountRegions,
  splitRegions,
} from "./accountDispatchAgencyData";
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
  formatPhone,
  SheetCell,
  hintText,
} from "utils/recruitmentScreenShared";

// 공급·정산 조건 항목
const conditionFields = [
  ["cook_available", "조리사 채용"],
  ["assistant_available", "조리원 채용"],
  ["early_start", "6시 출근 가능"],
  ["recent_dispatch", "최근 파출 여부"],
  ["tax_invoice", "세금계산서 가능"],
  ["income_report", "소득신고 가능"],
];
// 공급·정산 조건 칸과 지급 방식 칸의 선택 값
const conditionOptions = ["O", "X"];
const payTypeOptions = ["일급제", "월급제", "둘 다"];
// 지역 미지정 업체 묶음 이름
const NO_REGION = "지역 미지정";
// 표 열 이름·너비(px)·값 필드 (필드가 있는 열은 머리글 필터 제공, 너비는 머리글 글자와 필터 버튼이 다 보이는 크기)
// 특이사항은 긴 메모가 보이도록 넓게 두고, 화면보다 넓으면 가로 스크롤
const columns = [
  ["순서", 40],
  ["지역", 100, "region"],
  ["거래처", 130],
  ["업체명", 160, "name"],
  ["전화번호", 120, "phone"],
  ...conditionFields.map(([key, label]) => [label, 110, key]),
  ["일급제 / 월급제", 110, "pay_type"],
  ["특이사항", 480, "note"],
];
// 기본 열 너비 합계 (이보다 좁은 화면은 가로 스크롤)
const tableWidth = columns.reduce((sum, [, width]) => sum + width, 0);
// 새 업체 입력 행 초기값
const emptyRow = () => ({
  region: "",
  name: "",
  phone: "",
  pay_type: "",
  note: "",
  ...Object.fromEntries(conditionFields.map(([key]) => [key, ""])),
});
// 우클릭 메뉴의 안 쓰는 업체 사유 (직접 입력은 기타)
const UNUSED_REASONS = ["폐업", "전화안받음", "번호바뀜", "조리 구인 X"];
// 안 쓰는 업체 표시 색 (우클릭 메뉴 동그라미와 행 배경)
const UNUSED_COLOR = "#e53935";
// 안 쓰는 업체 행은 지역·거래처 병합 칸을 뺀 업체 칸 배경을 빨갛게
const unusedRowSx = {
  "& tbody tr.unused > td:not(.merged), & tbody tr.unused:hover > td:not(.merged)": {
    backgroundColor: "#ffcdd2",
  },
};
// 표 한 줄 높이(px) (useRowWindow 기본값과 같음)
const ROW_HEIGHT = 25;
// 병합 칸 안 거래처 한 줄 높이(px)
const LINE_HEIGHT = 16;
// 같은 지역 줄의 지역·거래처 칸을 병합 칸처럼 보이게 하는 모양
// 묶음 첫 줄 칸에 지역 묶음 높이만큼 내려오는 상자를 띄우고, 안쪽 가로선은 숨기고, 지역 끝줄은 진한 선
// 글자는 상자 위쪽에 붙이고, 묶음이 길면 스크롤해도 머리글 아래에 따라 내려옴 (overflow clip은 sticky를 막지 않음)
const mergedCellSx = {
  "& tbody td.merged, & tbody tr:hover td.merged": { backgroundColor: "#f8fafd" },
  "& tbody td.merged-inner": { borderBottomColor: "transparent" },
  "& tbody td.merged-host": { position: "relative", overflow: "visible", padding: 0 },
  "& tbody tr.group-end td": { borderBottomColor: "#98a2b3" },
  "& .merged-block": {
    position: "absolute",
    left: 0,
    right: 0,
    zIndex: 1,
    padding: "4px 8px 0",
    boxSizing: "border-box",
    overflow: "clip",
    textAlign: "left",
    lineHeight: `${LINE_HEIGHT}px`,
    backgroundColor: "#f8fafd",
  },
  "& .merged-sticky": { position: "sticky", top: ROW_HEIGHT + 4 },
  "& .merged-sticky > div": { overflow: "hidden", textOverflow: "ellipsis" },
};
// 병합 칸 높이에 들어가는 거래처 줄 (넘치면 마지막 줄을 '외 N곳'으로 줄임)
const accountLines = (members, size) => {
  const capacity = Math.max(1, Math.floor((size * ROW_HEIGHT - 4) / LINE_HEIGHT));
  const names = members.map((item) => item.account_name);
  if (names.length <= capacity) return names;
  return [
    ...names.slice(0, capacity - 1),
    `${names[capacity - 1]} 외 ${names.length - capacity}곳`,
  ];
};
// 필터·정렬에 쓰는 화면 표시값 (지역은 여러 값)
const columnValue = (row, key) =>
  key === "region" ? splitRegions(row.region) : String(row[key] ?? "").trim();
// 지역 거래처 한 곳의 표시 문구 (거래처명 · 주소)
const regionAccountLabel = (item) =>
  `${item.account_name} · ${String(item.account_address || "").trim()}`;

// 지역 묶음의 지역·거래처 칸 (offset은 묶음 안 줄 순서)
// shown인 줄의 칸에 묶음 전체 높이의 상자를 그려 병합 칸처럼 보임 (묶음 첫 줄, 또는 스크롤로 첫 줄이 안 그려질 때 화면 첫 줄)
function GroupCells({ group, offset, shown }) {
  const className = `merged${offset < group.size - 1 ? " merged-inner" : ""}${
    shown ? " merged-host" : ""
  }`;
  // 묶음 첫 줄 위치부터 묶음 끝줄 아래 선 바로 위까지 덮는 상자 위치
  const blockStyle = { top: -offset * ROW_HEIGHT, height: group.size * ROW_HEIGHT - 1 };
  return (
    <>
      <td className={className} title={group.region || NO_REGION}>
        {shown && (
          <div className="merged-block" style={blockStyle}>
            <div className="merged-sticky">
              <b style={{ whiteSpace: "normal" }}>{group.region || NO_REGION}</b>
            </div>
          </div>
        )}
      </td>
      <td className={className} title={group.members.map(regionAccountLabel).join("\n")}>
        {shown && (
          <div className="merged-block" style={blockStyle}>
            <div className="merged-sticky">
              {accountLines(group.members, group.size).map((line) => (
                <div key={line}>{line}</div>
              ))}
            </div>
          </div>
        )}
      </td>
    </>
  );
}

GroupCells.propTypes = {
  group: PropTypes.shape({
    region: PropTypes.string,
    size: PropTypes.number,
    members: PropTypes.arrayOf(PropTypes.object),
  }).isRequired,
  offset: PropTypes.number.isRequired,
  shown: PropTypes.bool.isRequired,
};

// 업체 한 행 (값이 바뀐 행만 다시 그림, group·offset·shown은 지역 묶음의 지역·거래처 칸 정보)
const AgencyRow = React.memo(function AgencyRow({ row, number, group, offset, shown, ctx }) {
  const { updateRow, openRegionEditor, openUnusedMenu } = ctx;
  // 고친 칸 표시용 class
  const changed = (key) => (isCellChanged(row, key) ? "changed" : undefined);
  // 글자 입력 칸 (평소엔 글자, 누르면 입력칸)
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
        {shownValue}
      </SheetCell>
    );
  };
  // 정해진 값 중에서 고르는 선택 칸 (평소엔 글자, 누르면 드롭다운 목록, 빈 값은 '미확인', 목록에 없는 기존 값도 그대로 표시)
  const selectCell = (key, label, options) => {
    const value = row[key] ?? "";
    return (
      <SheetCell
        key={key}
        className={changed(key)}
        title={value}
        aria-label={label}
        editor={(editorProps) => (
          <select
            {...editorProps}
            aria-label={label}
            value={value}
            onChange={(event) => updateRow(row, { [key]: event.target.value })}
            style={{ color: value ? undefined : "#b0b6bf" }}
          >
            <option value="" style={{ color: "#344767" }}>
              미확인
            </option>
            {(value && !options.includes(value) ? [value, ...options] : options).map((item) => (
              <option key={item} value={item} style={{ color: "#344767" }}>
                {item}
              </option>
            ))}
          </select>
        )}
      >
        {value || hintText("미확인")}
      </SheetCell>
    );
  };
  return (
    // 저장된 업체 행은 우클릭으로 안 쓰는 사유 지정·취소, 사유가 있으면 빨간 배경
    <tr
      data-row={row._rid || row.id}
      className={
        [group && offset === group.size - 1 && "group-end", row.unused_reason && "unused"]
          .filter(Boolean)
          .join(" ") || undefined
      }
      title={row.unused_reason ? `안 쓰는 업체: ${row.unused_reason}` : undefined}
      onContextMenu={row._isNew ? undefined : (event) => openUnusedMenu(event, row)}
    >
      <td>{row._isNew ? "신규" : number}</td>
      {/* 기존 업체는 지역 묶음 칸, 신규 업체는 담당 지역 칸 (누르면 자동 지역 중 여러 개 고르는 선택창) */}
      {group ? (
        <GroupCells group={group} offset={offset} shown={shown} />
      ) : (
        <>
          <td
            className={changed("region")}
            title={splitRegions(row.region).join(", ")}
            style={{ textAlign: "left", cursor: "pointer" }}
            role="button"
            tabIndex={0}
            aria-label="지역 선택"
            onClick={(event) => openRegionEditor(event.currentTarget, row)}
            onKeyDown={(event) => {
              if (event.key === "Enter") openRegionEditor(event.currentTarget, row);
            }}
          >
            {splitRegions(row.region).join(", ") || <span style={{ color: "#b0b6bf" }}>선택</span>}
          </td>
          <td />
        </>
      )}
      {textCell("name", "업체명", { style: { textAlign: "left" } })}
      {textCell("phone", "전화번호", {}, formatPhone)}
      {conditionFields.map(([key, label]) => selectCell(key, label, conditionOptions))}
      {selectCell("pay_type", "일급제 / 월급제", payTypeOptions)}
      {textCell("note", "특이사항", { style: { textAlign: "left" } })}
    </tr>
  );
});

AgencyRow.defaultProps = { group: null, offset: 0, shown: false };

AgencyRow.propTypes = {
  row: PropTypes.objectOf(PropTypes.any).isRequired,
  number: PropTypes.number.isRequired,
  group: PropTypes.objectOf(PropTypes.any),
  offset: PropTypes.number,
  shown: PropTypes.bool,
  ctx: PropTypes.shape({
    updateRow: PropTypes.func,
    openRegionEditor: PropTypes.func,
    openUnusedMenu: PropTypes.func,
  }).isRequired,
};

export default function AccountDispatchAgencyTab() {
  const { data, accounts, setLookupVersion } = useAccountDispatchAgencyData();
  // 목록 검색어
  const [query, setQuery] = useState("");
  // 검색창 입력값 (Enter를 누르면 검색어로 적용)
  const [queryInput, setQueryInput] = useState("");
  // 신규 업체 지역 선택창 (기준 칸과 대상 행 식별값, null이면 닫힘)
  const [regionEditor, setRegionEditor] = useState(null);
  // 안 쓰는 업체 우클릭 메뉴 (마우스 위치와 대상 업체, null이면 닫힘)
  const [unusedMenu, setUnusedMenu] = useState(null);
  const { applyFilters, headerLabel, popover, clearFilters } = useColumnFilters(
    data.rows,
    columnValue
  );

  // 업체에 적힌 지역 이름
  const agencyRegions = useMemo(
    () => [...new Set(data.rows.flatMap((row) => splitRegions(row.region)))],
    [data.rows]
  );
  // 거래처 주소로 정한 지역별 거래처 목록
  const accountsByRegion = useMemo(() => {
    const byRegion = new Map();
    accountRegions(accounts).forEach((region, index) => {
      if (!byRegion.has(region)) byRegion.set(region, []);
      byRegion.get(region).push(accounts[index]);
    });
    return byRegion;
  }, [accounts]);
  // 신규 업체 지역 선택창의 지역 목록 (거래처 주소로 정한 지역과 업체에 쓰인 지역, 가나다순)
  const regions = useMemo(
    () =>
      [...new Set([...accountsByRegion.keys(), ...agencyRegions])]
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, "ko")),
    [agencyRegions, accountsByRegion]
  );

  // 검색어 조건 (지역 이름·그 지역 거래처 이름·업체 칸에서 찾음)
  const matchesSearch = useCallback(
    (regionList, ...words) => {
      const regionNames = regionList.flatMap((region) =>
        (accountsByRegion.get(region) || []).map((item) => item.account_name)
      );
      const text = [...regionList, ...regionNames, ...words].join(" ").toLowerCase();
      return text.includes(query.trim().toLowerCase());
    },
    [query, accountsByRegion]
  );
  // 검색어로 거른 업체 목록 (작성 중인 신규 행은 항상 표시)
  const searched = useMemo(
    () =>
      data.rows.filter(
        (row) =>
          row._isNew || matchesSearch(splitRegions(row.region), row.name, row.phone, row.note)
      ),
    [data.rows, matchesSearch]
  );
  // 열 머리글 필터·정렬까지 적용한 표시 목록
  const visibleRows = useMemo(() => applyFilters(searched), [applyFilters, searched]);
  // 표에 그릴 줄 (신규 행 → 지역별 업체 행, 지역 미지정은 맨 뒤)
  // 여러 지역 업체는 지역마다 한 줄씩 (열 머리글 지역 필터에서 고른 지역에만)
  // 줄마다 지역 묶음(지역·줄 수·거래처)과 묶음 안 줄 순서를 붙임
  // 업체 없이 거래처만 있는 지역은 지역·거래처 칸만 있는 줄로 보여 줌
  // (검색어와 열 머리글 필터를 같게 적용, 업체 칸은 빈 값으로 봄)
  const items = useMemo(() => {
    const groups = new Map();
    const fresh = [];
    visibleRows.forEach((row) => {
      if (row._isNew) {
        fresh.push({ row });
        return;
      }
      const regionList = splitRegions(row.region);
      (regionList.length ? regionList : [""]).forEach((region) => {
        if (regionList.length > 1 && !applyFilters([{ ...row, region }]).length) return;
        if (!groups.has(region)) groups.set(region, []);
        groups.get(region).push(row);
      });
    });
    [...accountsByRegion.keys()].forEach((region) => {
      if (
        region &&
        !groups.has(region) &&
        !agencyRegions.includes(region) &&
        matchesSearch([region]) &&
        applyFilters([{ region }]).length
      )
        groups.set(region, []);
    });
    const order = [...groups.keys()].sort((a, b) =>
      !a || !b ? Number(!a) - Number(!b) : a.localeCompare(b, "ko")
    );
    let number = 0;
    return [
      ...fresh,
      ...order.flatMap((region) => {
        const rows = groups.get(region);
        // 지역 묶음 (지역 이름, 묶음 줄 수, 이 지역 거래처)
        const group = {
          region,
          size: Math.max(rows.length, 1),
          members: accountsByRegion.get(region) || [],
        };
        if (!rows.length) return [{ group, offset: 0 }];
        return rows.map((row, offset) => {
          number += 1;
          return { row, number, group, offset };
        });
      }),
    ];
  }, [visibleRows, accountsByRegion, agencyRegions, matchesSearch, applyFilters]);
  // 스크롤 위치에서 실제로 그릴 줄 범위
  const { ref: scrollRef, onScroll, start, end, padTop, padBottom } = useRowWindow(items.length);
  // 누른 칸의 행·열 강조
  const { activeCellHandlers, activeCellSx } = useActiveCell();
  // 머리글 경계를 끌어 바꾼 열 너비 (브라우저에 저장, 더블클릭하면 기본 너비)
  // 저장 이름 끝의 v2는 기본 너비를 바꾸기 전에 저장된 너비를 쓰지 않기 위한 구분
  const { columnWidths, startColumnResize, resetColumnWidths, customTableWidth } = useColumnWidths(
    "accountDispatchAgency.columnWidths.v2",
    columns.length
  );
  // 행에 넘기는 값 변경 함수와 신규 업체 지역 선택창 여는 함수
  const ctx = useMemo(
    () => ({
      updateRow: data.updateRow,
      openRegionEditor: (anchor, row) => setRegionEditor({ anchor, key: row._rid || row.id }),
      // 업체 행 우클릭 시 마우스 위치에 안 쓰는 사유 메뉴 열기
      // 지역·거래처 병합 칸은 묶음 첫 줄 칸이 여러 줄을 덮고 있어 대상 업체가 어긋나므로 제외
      openUnusedMenu: (event, row) => {
        if (event.target.closest?.("td.merged")) return;
        event.preventDefault();
        setUnusedMenu({ mouseX: event.clientX - 2, mouseY: event.clientY - 4, row });
      },
    }),
    [data.updateRow]
  );

  // 우클릭 메뉴에서 고른 안 쓰는 사유를 바로 저장하는 함수 (빈 값이면 취소, 기타는 직접 입력)
  // 다른 칸에서 고치고 아직 저장하지 않은 값은 그대로 두고 목록만 다시 조회
  const saveUnusedReason = async (reason) => {
    const target = unusedMenu?.row;
    setUnusedMenu(null);
    if (!target) return;
    let value = reason;
    if (value === null) {
      const { value: typed } = await Swal.fire({
        title: "안 쓰는 사유 입력",
        input: "text",
        inputAttributes: { maxlength: "50" },
        showCancelButton: true,
        confirmButtonText: "저장",
        cancelButtonText: "취소",
        inputValidator: (text) => (!String(text || "").trim() ? "사유를 입력해 주세요." : null),
      });
      if (!typed) return;
      value = typed.trim();
    }
    try {
      const response = await api.put(
        `/Operate/DispatchAgencies/${encodeURIComponent(target.id)}/UnusedReason`,
        { unused_reason: value, user_id: localStorage.getItem("user_id") || "" }
      );
      if (Number(response.data?.code) !== 200)
        throw new Error(response.data?.message || "저장하지 못했습니다.");
      Swal.fire({
        toast: true,
        position: "top-end",
        icon: "success",
        title: value ? "안 쓰는 업체로 저장 완료" : "취소 완료",
        showConfirmButton: false,
        timer: 900,
      });
      await data.reload();
    } catch (failure) {
      Swal.fire(
        "오류",
        failure.response?.data?.message || failure.message || "저장하지 못했습니다.",
        "error"
      );
    }
  };
  // 지역 선택창에서 고치는 신규 업체 행과 그 행의 지역
  const editingRow =
    regionEditor && data.rows.find((row) => (row._rid || row.id) === regionEditor.key);
  const editingRegions = splitRegions(editingRow?.region);

  // 업체명을 확인하고 바뀐 업체를 담당 지역과 함께 저장하는 함수
  const save = () => {
    if (data.changedRows.some((row) => !String(row.name || "").trim())) {
      Swal.fire("안내", "업체명을 입력해 주세요.", "warning");
      return;
    }
    data.saveChanged();
  };

  // 업체 표 (검색창 입력 중에는 다시 그리지 않음)
  const tableView = useMemo(
    () => (
      <Box
        ref={scrollRef}
        onScroll={onScroll}
        {...activeCellHandlers}
        data-management-table
        sx={{ ...sheetTableSx, ...activeCellSx, ...mergedCellSx, ...unusedRowSx }}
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
            {/* 지역 묶음별 업체 행 (업체 없는 지역은 지역·거래처 칸만) */}
            {/* 병합 상자는 묶음 첫 줄에 그리고, 첫 줄이 스크롤로 안 그려지면 화면 첫 줄에 그림 */}
            {items.slice(start, end).map((item, index) => {
              const shown = item.offset === 0 || index === 0;
              return item.row ? (
                <AgencyRow
                  key={`${item.row._rid || item.row.id}:${item.group?.region ?? ""}`}
                  row={item.row}
                  number={item.number || 0}
                  group={item.group}
                  offset={item.offset}
                  shown={Boolean(item.group) && shown}
                  ctx={ctx}
                />
              ) : (
                <tr key={`region:${item.group.region}`} className="group-end">
                  <td />
                  <GroupCells group={item.group} offset={0} shown />
                  <td colSpan={columns.length - 3} style={{ color: "#b0b6bf" }}>
                    등록된 업체 없음
                  </td>
                </tr>
              );
            })}
            <SpacerRow height={padBottom} colSpan={columns.length} />
            {!visibleRows.length && (
              <tr>
                <td colSpan={columns.length} style={{ padding: 40 }}>
                  {data.loading ? "업체를 불러오는 중입니다." : "조회된 업체가 없습니다."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Box>
    ),
    [
      items,
      visibleRows.length,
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
          label="거래처·업체·전화번호 검색"
          value={queryInput}
          onChange={(event) => setQueryInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") setQuery(queryInput);
          }}
          sx={{ ...fieldSx, width: { xs: "100%", sm: 240 } }}
        />
        <MDButton
          size="small"
          variant="outlined"
          color="dark"
          onClick={() => {
            setQuery("");
            setQueryInput("");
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
          업체 추가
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
          {/* 숨긴 "저장 (000)"과 실제 문구를 한 칸에 겹쳐 버튼 너비를 세 자리 기준으로 고정 */}
          <span style={{ display: "inline-grid" }}>
            <span aria-hidden="true" style={{ gridArea: "1 / 1", visibility: "hidden" }}>
              저장 (000)
            </span>
            <span style={{ gridArea: "1 / 1", justifySelf: "center" }}>
              {data.saving
                ? "저장 중…"
                : `저장${data.changedRows.length ? ` (${data.changedRows.length})` : ""}`}
            </span>
          </span>
        </MDButton>
      </Stack>
      {tableView}
      {popover}
      {/* 신규 업체 지역 선택창 (거래처 주소로 정한 지역 중 여러 개 선택, 가나다순으로 쉼표로 이어 저장) */}
      {editingRow && (
        <Popover
          open
          anchorEl={regionEditor.anchor}
          onClose={() => setRegionEditor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
          PaperProps={{ role: "dialog", "aria-label": "지역 선택", sx: { maxHeight: 360 } }}
        >
          <Box sx={{ py: 0.5, minWidth: 180 }}>
            {regions.map((region) => {
              const checked = editingRegions.includes(region);
              return (
                <MenuItem
                  key={region}
                  dense
                  onClick={() =>
                    data.updateRow(editingRow, {
                      region: regions
                        .filter((item) =>
                          item === region ? !checked : editingRegions.includes(item)
                        )
                        .join(","),
                    })
                  }
                >
                  <Checkbox size="small" checked={checked} sx={{ p: 0.5, mr: 1 }} />
                  {region}
                </MenuItem>
              );
            })}
          </Box>
        </Popover>
      )}
      {/* 업체 행 우클릭 메뉴 (사용 중이면 안 쓰는 사유 선택, 빨간 행이면 사유와 취소) */}
      <Menu
        open={Boolean(unusedMenu)}
        onClose={() => setUnusedMenu(null)}
        anchorReference="anchorPosition"
        anchorPosition={
          unusedMenu ? { top: unusedMenu.mouseY, left: unusedMenu.mouseX } : undefined
        }
      >
        {unusedMenu?.row.unused_reason
          ? [
              <MenuItem key="reason" disabled sx={{ fontSize: 13 }}>
                안 쓰는 업체: {unusedMenu.row.unused_reason}
              </MenuItem>,
              <MenuItem key="cancel" onClick={() => saveUnusedReason("")} sx={{ fontSize: 13 }}>
                취소 (다시 사용)
              </MenuItem>,
            ]
          : [...UNUSED_REASONS, null].map((reason) => (
              <MenuItem
                key={reason ?? "etc"}
                onClick={() => saveUnusedReason(reason)}
                sx={{ fontSize: 13, display: "flex", alignItems: "center", gap: 1 }}
              >
                <Box
                  sx={{
                    width: 14,
                    height: 14,
                    borderRadius: "50%",
                    bgcolor: UNUSED_COLOR,
                    border: "1px solid rgba(0,0,0,0.15)",
                  }}
                />
                {reason ?? "기타 (직접 입력)"}
              </MenuItem>
            ))}
      </Menu>
    </Box>
  );
}
