// 차량 운행기록부(업무용승용차 운행기록부) 엑셀 파일 만들기: 국세청 양식과 같은 칸·병합·서식으로 .xlsx를 만든다
import ExcelJS from "exceljs";
import { saveAs } from "file-saver";

// 기록부 머리글에 들어가는 회사 정보 (참고 양식 기준)
const COMPANY_NAME = "주식회사 더채움";
const COMPANY_BIZ_NO = "875-87-02456";

// 칸 테두리와 머리글 배경색
const THIN = { style: "thin", color: { argb: "FF000000" } };
const BORDER = { top: THIN, left: THIN, bottom: THIN, right: THIN };
// 참고 양식의 머리글 회색(#f0f0f0)
const HEAD_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF0F0F0" } };
// 글꼴 크기 (참고 양식보다 조금 키움)
const FONT_SIZE = 11;
// km는 소수점 없이 천 단위 쉼표만 붙인다
const KM_FORMAT = "#,##0";

// 운행기록부 엑셀 파일을 만들어 내려받는 함수
// rows: buildDriveLogRows의 rows, totals: 같은 함수의 totals, carType: 차종 문구
export const downloadDriveLogExcel = async ({ rows, totals, carNumber, carType, from, to }) => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("운행기록부");

  // 열 너비 (A~M, 참고 양식 순서: 일련번호 · 부서 · 성명 · 사용목적 · 사용일자 · 출발지 · 출발시 · 도착지 · 도착시 · 주행거리 · 출퇴근용 · 일반 업무용 · 비고)
  ws.columns = [
    { width: 9 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 16 },
    { width: 22 },
    { width: 14 },
    { width: 22 },
    { width: 14 },
    { width: 12 },
    { width: 12 },
    { width: 12 },
    { width: 18 },
  ];

  // 칸 하나에 값·정렬·테두리·글꼴을 넣는 함수
  const put = (
    addr,
    value,
    { bold = false, fill = null, align = "center", numFmt = null, size = FONT_SIZE } = {}
  ) => {
    const cell = ws.getCell(addr);
    cell.value = value;
    cell.font = { name: "맑은 고딕", size, bold };
    cell.alignment = { vertical: "middle", horizontal: align, wrapText: true };
    cell.border = BORDER;
    if (fill) cell.fill = fill;
    if (numFmt) cell.numFmt = numFmt;
  };
  // 범위(A1 또는 A1:B2)를 병합하고 범위 안 모든 칸에 테두리·글꼴·배경을 입힌 뒤 값을 넣는 함수
  const block = (range, value, opts = {}) => {
    const [a, b = a] = range.split(":");
    if (a !== b) ws.mergeCells(range);
    const top = ws.getCell(a);
    const end = ws.getCell(b);
    for (let row = top.row; row <= end.row; row += 1) {
      for (let col = top.col; col <= end.col; col += 1) {
        const cell = ws.getCell(row, col);
        cell.border = BORDER;
        cell.font = { name: "맑은 고딕", size: opts.size ?? FONT_SIZE, bold: !!opts.bold };
        if (opts.fill) cell.fill = opts.fill;
      }
    }
    put(a, value, opts);
  };

  // 1) 머리글: 과세기간 · 제목 · 상호 · 사업자등록번호
  block("A1:A2", "과세기간", { bold: true, fill: HEAD_FILL });
  block("B1:D2", `${from} ~ ${to}`);
  // 제목: 글자 16pt, 참고 양식처럼 회색 배경
  block("E1:H2", "업무용승용차 운행기록부", { bold: true, fill: HEAD_FILL, size: 16 });
  ws.getRow(1).height = 22;
  block("I1", "상호", { bold: true, fill: HEAD_FILL });
  block("J1:M1", COMPANY_NAME);
  block("I2", "사업자등록번호", { bold: true, fill: HEAD_FILL });
  block("J2:M2", COMPANY_BIZ_NO);

  // 2) 기본정보: 차종 · 자동차등록번호
  block("A4:M4", "1. 기본정보", { bold: true, align: "left" });
  block("A5:D5", "차종", { bold: true, fill: HEAD_FILL });
  block("E5:M5", "자동차등록번호", { bold: true, fill: HEAD_FILL });
  block("A6:D6", carType || "");
  block("E6:M6", carNumber || "");

  // 3) 사용 기록 표 머리글 (3줄)
  block("A8:M8", "2. 업무용 사용비율 계산", { bold: true, align: "left" });
  block("A9:A11", "일련번호", { bold: true, fill: HEAD_FILL });
  block("B9:C9", "사용자", { bold: true, fill: HEAD_FILL });
  block("B10:B11", "부서", { bold: true, fill: HEAD_FILL });
  block("C10:C11", "성명", { bold: true, fill: HEAD_FILL });
  block("D9:D11", "사용목적", { bold: true, fill: HEAD_FILL });
  block("E9:E11", "사용일자(요일)", { bold: true, fill: HEAD_FILL });
  block("F9:M9", "운행내역", { bold: true, fill: HEAD_FILL });
  block("F10:G10", "출발", { bold: true, fill: HEAD_FILL });
  block("H10:I10", "도착", { bold: true, fill: HEAD_FILL });
  block("J10:J11", "주행거리(Km)", { bold: true, fill: HEAD_FILL });
  block("K10:L10", "업무용주행거리누계(Km)", { bold: true, fill: HEAD_FILL });
  block("M10:M11", "비고", { bold: true, fill: HEAD_FILL });
  block("F11", "출발지", { bold: true, fill: HEAD_FILL });
  block("G11", "출발시누적거리(Km)", { bold: true, fill: HEAD_FILL });
  block("H11", "도착지", { bold: true, fill: HEAD_FILL });
  block("I11", "도착시누적거리(Km)", { bold: true, fill: HEAD_FILL });
  block("K11", "출퇴근용 (Km)", { bold: true, fill: HEAD_FILL });
  block("L11", "일반 업무용 (Km)", { bold: true, fill: HEAD_FILL });
  ws.getRow(11).height = 30;

  // 4) 운행 행: 최근 운행이 위에 오는 순서 (rows는 이미 뒤집혀 있음)
  let r = 12;
  rows.forEach((row) => {
    ws.getRow(r).height = 30;
    put(`A${r}`, row.no);
    put(`B${r}`, row.dept);
    put(`C${r}`, row.name);
    put(`D${r}`, row.purpose);
    put(`E${r}`, row.date);
    put(`F${r}`, row.origin);
    put(`G${r}`, row.before_km ?? "", { numFmt: KM_FORMAT });
    put(`H${r}`, row.dest);
    put(`I${r}`, row.after_km ?? "", { numFmt: KM_FORMAT });
    put(`J${r}`, row.drive_km ?? "", { numFmt: KM_FORMAT });
    put(`K${r}`, row.commute_km, { numFmt: KM_FORMAT });
    put(`L${r}`, row.business_km, { numFmt: KM_FORMAT });
    put(`M${r}`, row.note);
    r += 1;
  });

  // 5) 합계: 총주행거리 · 업무용주행거리누계 · 업무사용비율(%)
  block(`A${r}:I${r}`, "");
  block(`J${r}`, "총주행거리(Km)", { bold: true, fill: HEAD_FILL });
  block(`K${r}:L${r}`, "업무용주행거리누계(Km)", { bold: true, fill: HEAD_FILL });
  block(`M${r}`, "업무사용비율(%)", { bold: true, fill: HEAD_FILL });
  r += 1;
  put(`J${r}`, totals.total, { numFmt: "#,##0" });
  block(`K${r}:L${r}`, totals.business, { numFmt: "#,##0" });
  put(`M${r}`, totals.ratio, { numFmt: "0.0" });

  const buf = await wb.xlsx.writeBuffer();
  const compact = (d) => String(d || "").replace(/-/g, "");
  saveAs(
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `운행일지_${carNumber}_${compact(from)}_${compact(to)}.xlsx`
  );
};
