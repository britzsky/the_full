// 식수관리 화면(현장 탭·본사 메뉴)의 엑셀 다운로드 공통 함수
// - 한 거래처 식수 표를 시트로 그리는 함수
// - 전체 거래처 식수 데이터를 조회해 거래처별 시트를 만드는 함수
import dayjs from "dayjs";
import api from "api/api";
import { parseNumber, calculateTotal } from "utils/dinerTotalCalc";

// "구분" 날짜 표시: 화면과 같은 "YYYY-MM-DD (요일)" 형식
const WEEKDAY_LABELS = ["일", "월", "화", "수", "목", "금", "토"];
const formatDinerDateLabel = (date) => {
  const d = dayjs(date);
  return `${d.format("YYYY-MM-DD")} (${WEEKDAY_LABELS[d.day()]})`;
};

const borderThin = {
  top: { style: "thin", color: { argb: "FF686D76" } },
  left: { style: "thin", color: { argb: "FF686D76" } },
  bottom: { style: "thin", color: { argb: "FF686D76" } },
  right: { style: "thin", color: { argb: "FF686D76" } },
};

// 숫자 컬럼별 월 합계와 평균(값이 있는 날만 나눔)을 계산하는 함수 (화면 합계·평균 행과 같은 계산)
const calcSummary = (rows, visibleColumns, numericCols) => {
  const totals = {};
  const avgs = {};
  const counts = {};

  visibleColumns.forEach((key) => {
    if (numericCols.includes(key)) {
      totals[key] = 0;
      counts[key] = 0;
    }
  });

  (rows || []).forEach((row) => {
    visibleColumns.forEach((key) => {
      if (!numericCols.includes(key)) return;
      const val = parseNumber(row?.[key]);
      totals[key] += val;
      if (val > 0) counts[key] += 1;
    });
  });

  Object.keys(totals).forEach((key) => {
    const c = counts[key] || 0;
    avgs[key] = c > 0 ? Math.round(totals[key] / c) : 0;
  });

  return { totals, avgs };
};

// 한 거래처의 식수 표를 시트의 startRow부터 그리는 함수 (제목, 머리글, 일자별 행, 합계·평균 행)
// 반환값: 표의 마지막 행 번호 (다음 거래처 표 시작 위치 계산용)
const writeDinersBlock = (
  ws,
  startRow,
  { accountName, reportDateLabel, workingDayText, headerRows, visibleColumns, rows, holidayDays, numericCols }
) => {
  const totalCols = 1 + visibleColumns.length;
  const summaryRows = calcSummary(rows, visibleColumns, numericCols);

  // 제목: ■ {거래처명} / {년-월} (학교·산업체는 근무일수 포함)
  ws.getCell(startRow, 1).value = `■ ${accountName} / ${reportDateLabel}${workingDayText}`;
  ws.mergeCells(startRow, 1, startRow, totalCols);
  ws.getCell(startRow, 1).font = { bold: true, size: 12 };
  ws.getCell(startRow, 1).alignment = { vertical: "middle", horizontal: "left" };
  ws.getRow(startRow).height = 24;

  // 머리글(rowSpan/colSpan) 구조를 화면과 같게 생성
  const headerStartRow = startRow + 1;
  const occupied = new Set();

  headerRows.forEach((row, rowIdx) => {
    const rowNo = headerStartRow + rowIdx;
    let colCursor = 1;

    row.forEach((cell) => {
      while (occupied.has(`${rowNo}:${colCursor}`)) colCursor += 1;

      const rowSpan = Number(cell?.rowSpan) || 1;
      const colSpan = Number(cell?.colSpan) || 1;
      const endRow = rowNo + rowSpan - 1;
      const endCol = colCursor + colSpan - 1;

      ws.getCell(rowNo, colCursor).value = cell?.label ?? "";
      if (rowSpan > 1 || colSpan > 1) {
        ws.mergeCells(rowNo, colCursor, endRow, endCol);
      }

      for (let r = rowNo; r <= endRow; r += 1) {
        for (let c = colCursor; c <= endCol; c += 1) {
          occupied.add(`${r}:${c}`);
          const hCell = ws.getCell(r, c);
          hCell.border = borderThin;
          hCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F0F0" } };
          hCell.font = { bold: true };
          hCell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
        }
      }

      colCursor = endCol + 1;
    });
  });

  // 일자별 식수 행 (일요일·공휴일 빨강, 토요일 파랑 배경)
  const dataStartRow = headerStartRow + headerRows.length;
  rows.forEach((row, rowIdx) => {
    const excelRow = dataStartRow + rowIdx;

    const dinerDayOfWeek = dayjs(row?.diner_date).day();
    const dinerIsHoliday = holidayDays.has(dayjs(row?.diner_date).date());
    const dinerCellBgArgb =
      dinerDayOfWeek === 0 || dinerIsHoliday
        ? "FFFFE5E5"
        : dinerDayOfWeek === 6
        ? "FFDDF0FF"
        : null;

    ws.getCell(excelRow, 1).value = formatDinerDateLabel(row?.diner_date);
    ws.getCell(excelRow, 1).border = borderThin;
    ws.getCell(excelRow, 1).alignment = { vertical: "middle", horizontal: "center" };
    if (dinerCellBgArgb) {
      ws.getCell(excelRow, 1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: dinerCellBgArgb },
      };
    }

    visibleColumns.forEach((key, colIdx) => {
      const colNo = colIdx + 2;
      const cell = ws.getCell(excelRow, colNo);

      if (numericCols.includes(key)) {
        cell.value = parseNumber(row?.[key]);
        cell.numFmt = "#,##0";
      } else {
        cell.value = row?.[key] ?? "";
      }

      cell.border = borderThin;
      cell.alignment = { vertical: "middle", horizontal: "center" };
    });
  });

  // 본문 아래에 붙는 합계 행(화면 테이블과 동일)
  const sumRowNo = dataStartRow + rows.length;
  ws.getCell(sumRowNo, 1).value = "합계";
  ws.getCell(sumRowNo, 1).alignment = { vertical: "middle", horizontal: "center" };
  ws.getCell(sumRowNo, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEB3B" } };
  ws.getCell(sumRowNo, 1).font = { bold: true };
  ws.getCell(sumRowNo, 1).border = borderThin;

  visibleColumns.forEach((key, colIdx) => {
    const colNo = colIdx + 2;
    const cell = ws.getCell(sumRowNo, colNo);
    if (numericCols.includes(key) && key !== "total") {
      cell.value = parseNumber(summaryRows.totals[key]);
      cell.numFmt = "#,##0";
    } else {
      cell.value = "";
    }
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEB3B" } };
    cell.font = { bold: true };
    cell.border = borderThin;
  });

  // 합계 행 바로 아래 평균 행
  const avgRowNo = sumRowNo + 1;
  ws.getCell(avgRowNo, 1).value = "평균";
  ws.getCell(avgRowNo, 1).alignment = { vertical: "middle", horizontal: "center" };
  ws.getCell(avgRowNo, 1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB2EBF2" } };
  ws.getCell(avgRowNo, 1).font = { bold: true };
  ws.getCell(avgRowNo, 1).border = borderThin;

  visibleColumns.forEach((key, colIdx) => {
    const colNo = colIdx + 2;
    const cell = ws.getCell(avgRowNo, colNo);
    if (numericCols.includes(key) && key !== "total") {
      cell.value = parseNumber(summaryRows.avgs[key]);
      cell.numFmt = "#,##0";
    } else {
      cell.value = "";
    }
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFB2EBF2" } };
    cell.font = { bold: true };
    cell.border = borderThin;
  });

  // 열 너비: 구분 14, 비고 70, 나머지 11 (여러 표를 쌓으면 열마다 가장 넓은 값 유지)
  const keepWiderWidth = (colNo, width) => {
    const column = ws.getColumn(colNo);
    if (!column.width || column.width < width) column.width = width;
  };
  keepWiderWidth(1, 14);
  visibleColumns.forEach((key, colIdx) => {
    keepWiderWidth(colIdx + 2, key === "note" ? 70 : 11);
  });

  return avgRowNo;
};

// 한 거래처의 식수 표를 새 시트로 그리는 함수 (해당 거래처 다운로드용)
const addDinersSheet = (workbook, sheetName, options) => {
  writeDinersBlock(workbook.addWorksheet(sheetName), 1, options);
};

// 추가 식단가 응답을 화면 컬럼 정보({ idx, name, priceKey })로 바꾸는 함수
const toExtraDietCols = (data) => {
  const row = Array.isArray(data) ? data[0] || {} : data || {};
  return Array.from({ length: 5 }, (_, i) => {
    const idx = i + 1;
    const name = row[`extra_diet${idx}_name`];
    if (!name || name.trim() === "") return null;
    return { idx, name, priceKey: `extra_diet${idx}_price` };
  }).filter(Boolean);
};

// 선택 월 전체 거래처 식수를 한 번에 조회해 한 시트에 거래처별 표를 위에서 아래로 이어 그리는 함수
// getStructure(accountId, accountType, extraDietCols): 각 화면의 거래처별 머리글·컬럼 구성
const addAllAccountsDinersSheets = async (
  workbook,
  { accounts, year, month, holidayDays, numericCols, getStructure }
) => {
  const daysInMonth = dayjs(`${year}-${month}-01`).daysInMonth();
  const reportDateLabel = `${year}-${String(month).padStart(2, "0")}`;
  const ws = workbook.addWorksheet("식수관리");
  const BLOCK_GAP = 1; // 거래처 표 사이 빈 줄 수
  let nextStartRow = 1;

  // 응답: { diners: 월 전체 거래처 일자별 식수, extraDiet: 거래처별 추가 식단가 이름 }
  const res = await api.get("/Operate/AccountDinnersNumberAllList", { params: { year, month } });
  const diners = Array.isArray(res.data?.diners) ? res.data.diners : [];
  const extraDiets = Array.isArray(res.data?.extraDiet) ? res.data.extraDiet : [];

  // 거래처별 식수 행 묶음
  const dinersByAccount = new Map();
  diners.forEach((item) => {
    const key = String(item.account_id);
    if (!dinersByAccount.has(key)) dinersByAccount.set(key, []);
    dinersByAccount.get(key).push(item);
  });

  // 거래처별 추가 식단가 행 (거래처당 첫 행 사용, 단건 조회와 같은 기준)
  const extraDietByAccount = new Map();
  extraDiets.forEach((item) => {
    const key = String(item.account_id);
    if (!extraDietByAccount.has(key)) extraDietByAccount.set(key, item);
  });

  // 조회 대상 거래처마다 표 하나씩 아래로 이어 그림 (데이터 없는 거래처도 빈 표 출력)
  accounts.forEach((acc) => {
    const items = dinersByAccount.get(String(acc.account_id)) || [];
    const extraDietCols = toExtraDietCols(extraDietByAccount.get(String(acc.account_id)));
    const { headerRows, visibleColumns } = getStructure(
      acc.account_id,
      acc.account_type,
      extraDietCols
    );

    // 월 일수만큼 행을 만들고 저장된 날은 값을 채운 뒤 화면과 같은 기준으로 계를 다시 계산
    const rows = Array.from({ length: daysInMonth }, (_, i) => {
      const found = items.find((item) => Number(item.diner_date) === i + 1);
      const row = { ...(found || {}), diner_date: dayjs(`${year}-${month}-${i + 1}`).toDate() };
      return {
        ...row,
        total: calculateTotal(row, acc.account_type, extraDietCols, acc.account_id, year, month),
      };
    });

    // 학교·산업체만 제목에 근무일수 표시 (화면과 같이 working_day가 있는 첫 행 기준)
    const isWorkingDayVisible = acc.account_type === "학교" || acc.account_type === "산업체";
    const workingDayItem = items.find(
      (item) => item.working_day !== undefined && item.working_day !== null
    );
    const workingDayText = isWorkingDayVisible
      ? ` / 근무일수 ${parseNumber(workingDayItem?.working_day)}`
      : "";

    const lastRow = writeDinersBlock(ws, nextStartRow, {
      accountName: String(acc.account_name || acc.account_id),
      reportDateLabel,
      workingDayText,
      headerRows,
      visibleColumns,
      rows,
      holidayDays,
      numericCols,
    });
    nextStartRow = lastRow + BLOCK_GAP + 1;
  });
};

// 만든 엑셀 파일을 브라우저에서 내려받게 하는 함수
const downloadWorkbook = async (workbook, fileName) => {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.URL.revokeObjectURL(url);
};

export { addDinersSheet, addAllAccountsDinersSheets, downloadWorkbook };
