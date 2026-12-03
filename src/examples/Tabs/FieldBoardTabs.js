import React, { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  Tabs,
  Tab,
  Box,
  Card,
  Dialog,
  DialogContent,
  DialogActions,
  FormControlLabel,
  Checkbox,
  Button,
  IconButton,
  Popper,
  Paper,
  MenuList,
  MenuItem,
  ClickAwayListener,
} from "@mui/material";
import { X, ZoomIn, ChevronDown } from "lucide-react";
import MDBox from "components/MDBox";
import { useNavigate } from "react-router-dom";
import LoadingScreen from "layouts/loading/loadingscreen";
import api from "api/api";
import { getHygienePendingSummary } from "utils/HygieneCardBoard";
import dayjs from "dayjs";

import RecordSheetTab from "./FieldBoard/RecordSheetTab";
import TallySheetTab from "./FieldBoard/TallySheetTab";
import DinersNumberSheetTab from "./FieldBoard/DinersNumberSheetTab";
import HandoverSheetTab from "./FieldBoard/HandoverSheetTab";
import HygieneSheetTab from "./FieldBoard/HygieneSheetTab";
import PropertySheetTab from "./FieldBoard/PropertySheetTab";
import MenuManagementTab from "./FieldBoard/MenuManagementTab";
// 자격/보건 서류 관리 탭 (면허증/보건증/위생교육/보수교육)
import AccountMembersFilesTab from "./FieldBoard/AccountMembersFilesTab";
// 구입요청 탭 (현장 영양사 구입요청서 작성)
import PurchaseRequestTab from "./FieldBoard/PurchaseRequestTab";
// 지점업로드 탭 (급식일자·구분별 식단표/식판 사진 업로드)
import BranchUploadTab from "./FieldBoard/BranchUploadTab";
// 공지사항 탭 (본사가 작성한 현장 공지 조회 전용)
import FieldNoticeTab from "./FieldBoard/FieldNoticeTab";
import FieldBoardPurchaseNotificationButton from "utils/FieldBoardPurchaseNotificationButton";

import HeaderWithLogout from "components/Common/HeaderWithLogout";
import { clearSharedAuthCookies } from "utils/sharedAuthSession";
import PreviewOverlay from "utils/PreviewOverlay";
import { confirmTabLeave } from "utils/unsavedChangesGuard";
import {
  fetchPendingWeekOverAlerts,
  WEEK_OVER_SAVED_EVENT,
  WEEK_OVER_REASON_EXAMPLE,
  WEEK_OVER_PLAN_EXAMPLE,
} from "utils/tallyBudgetWeeks";

// 현장관리 진입 공지 팝업 이미지 (public/fieldboard-notice.png 파일을 교체해서 사용, 없으면 이미지 영역 숨김)
const NOTICE_IMAGE_SRC = `${process.env.PUBLIC_URL}/fieldboard-notice.png`;
// 이번 달 집계표 입력 마감 시각 (말일 밤 11시)
const TALLY_CLOSE_AT = dayjs().endOf("month").hour(23).minute(0).second(0).millisecond(0);
// 마감 안내 노출 시작 시각 (말일이 속한 주의 월요일 0시, 마지막 주 시작)
const NOTICE_START_AT = TALLY_CLOSE_AT.startOf("day")
  .subtract((TALLY_CLOSE_AT.day() + 6) % 7, "day")
  .valueOf();
// 공지 노출 마감 시각 (집계표 마감 시각까지 표시)
const NOTICE_END_AT = TALLY_CLOSE_AT.valueOf();

// 공지 본문 강조 스타일 (빨간 강조)
const noticeRed = { color: "#d32f2f", fontWeight: 700 };

// 마감 일시 표시 문구 (예: 10월 31일(토) 밤 11시 (23:00))
const TALLY_CLOSE_LABEL = `${TALLY_CLOSE_AT.month() + 1}월 ${TALLY_CLOSE_AT.date()}일(${"일월화수목금토"[TALLY_CLOSE_AT.day()]
  }) 밤 11시 (23:00)`;

// 공지 팝업 제목과 본문 (이미지와 본문이 모두 없으면 팝업이 뜨지 않음)
const NOTICE_TITLE = "📢 월말 집계표 입력 마감 및 시스템 통제 안내";
const NOTICE_CONTENT = (
  <>
    <p style={{ margin: "0 0 10px" }}> 월말 마감 작업에 따른 시스템 통제 일정을 안내해 드립니다.</p>
    <p style={{ margin: "0 0 14px" }}>
      마감 시간 이후에는 자료 입력 및 수정이 불가능하오니, 기한 내에 빠짐없이 등록을 완료해 주시기
      바랍니다.
    </p>

    {/* 마감 대상 및 마감 일시 영역 */}
    <ul style={{ margin: "0 0 14px", paddingLeft: 4, listStyle: "none", display: "grid", gap: 4 }}>
      <li>
        📋 <b>마감 대상:</b> 이번 달 전체 집계표 등록 건
      </li>
      <li>
        ⏰ <b>마감 일시:</b> <span style={noticeRed}>{TALLY_CLOSE_LABEL}</span>
      </li>
    </ul>

    <p style={{ margin: "0 0 10px" }}>
      <span style={noticeRed}>🔒 마감 시각 이후에는 시스템이 자동으로 통제되어 추가 입력이 불가합니다.</span>
    </p>
    <p style={{ margin: 0 }}>
      ✅ 자료 누락으로 인한 불이익이 발생하지 않도록 마감 시각 전에 최종 등록 및 확인을 부탁드립니다.
    </p>
  </>
);
// 알림 종 목록에 고정으로 보여줄 공지 문구 (공지 기간에만 표시)
const NOTICE_BELL_LABEL = `월말 집계표 입력 마감 안내 (${TALLY_CLOSE_AT.format("M/D")} 23:00)`;
// 현재 시각이 공지 노출 기간(마지막 주 시작 ~ 마감 시각)인지 확인하는 함수
const isNoticePeriod = () => Date.now() >= NOTICE_START_AT && Date.now() <= NOTICE_END_AT;

// "24시간 동안 안보이기"를 누른 시각을 저장하는 localStorage 키
const NOTICE_HIDE_KEY = "fieldboard_notice_hide_at";
const NOTICE_HIDE_MS = 24 * 60 * 60 * 1000;

// 마지막 주 시작 ~ 마감 시각 사이이고, 숨김 시각으로부터 24시간이 지났는지 확인해 팝업 노출 여부를 정하는 함수
const shouldShowNotice = () => {
  if (!isNoticePeriod()) return false;
  try {
    const hideAt = Number(localStorage.getItem(NOTICE_HIDE_KEY) || 0);
    return Date.now() - hideAt >= NOTICE_HIDE_MS;
  } catch (e) {
    return true;
  }
};

function FieldBoardTabs() {
  // 진입 공지 팝업 열림 여부와 "24시간 동안 안보이기" 체크 상태
  const [noticeOpen, setNoticeOpen] = useState(shouldShowNotice);
  const [noticeHideToday, setNoticeHideToday] = useState(false);
  // 공지 이미지 로드 실패 여부와 이미지 미리보기 오버레이 열림 여부
  const [noticeImageError, setNoticeImageError] = useState(false);
  const [noticeImageLoaded, setNoticeImageLoaded] = useState(false);
  const [noticePreviewOpen, setNoticePreviewOpen] = useState(false);
  const noticePreviewFiles = useMemo(
    () => [{ url: NOTICE_IMAGE_SRC, name: NOTICE_TITLE || "공지", kind: "image" }],
    []
  );
  // 식자재 예산 초과 후 초과사유·개선계획을 아직 작성하지 않은 주차 목록과 팝업 확인 여부
  const [weekOverAlerts, setWeekOverAlerts] = useState([]);
  const [weekOverConfirmed, setWeekOverConfirmed] = useState(false);
  // 첫 진입 화면은 공지사항 탭 (tabLabels의 9번)
  const [tabIndex, setTabIndex] = useState(9);
  const [contentTabIndex, setContentTabIndex] = useState(9);
  const [tabSwitchLoading, setTabSwitchLoading] = useState(false);
  const [, startTransition] = useTransition();
  const switchTimerRef = useRef(null);
  const TAB_SWITCH_DELAY_MS = 320;
  const navigate = useNavigate();
  // 묶음 탭 하위 메뉴의 기준 탭 요소, 묶음 번호와 닫힘 지연 타이머
  const [groupMenu, setGroupMenu] = useState({ anchor: null, groupIndex: -1 });
  const groupMenuTimerRef = useRef(null);
  // 구입요청 알림에서 선택한 작성 문서를 자동으로 여는 대상과 실행 토큰
  const [purchaseNotificationTarget, setPurchaseNotificationTarget] = useState({
    paymentId: "",
    token: 0,
  });

  const [hygienePending, setHygienePending] = useState(0);
  // 위생점검 화면 안에서는 저장 후 재조회 결과를 받고, 다른 탭에서는 진입·창 복귀 시 갱신합니다.
  useEffect(() => {
    const accountId = localStorage.getItem("account_id");
    if (!accountId || accountId === "null" || contentTabIndex === 1) return undefined;
    let generation = 0;
    const refresh = async () => {
      const request = ++generation;
      try {
        const { data } = await api.get("/Operate/HygieneList", { params: { account_id: accountId, include_inspections: "Y" } });
        if (request === generation) setHygienePending(getHygienePendingSummary(data || []).count);
      } catch (error) {
        console.error("위생 미조치 건수 조회 실패:", error);
      }
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      generation += 1;
      window.removeEventListener("focus", refresh);
    };
  }, [contentTabIndex]);
  // 위생 미조치 건수 배지(raised: 상단 탭에서는 제목 오른쪽 위로 올려 붙이고, 메뉴 안에서는 글자 줄 가운데)
  const renderHygieneBadge = (raised) =>
    hygienePending > 0 && (
      <Box
        component="span"
        aria-label={`위생 미조치 ${hygienePending}건`}
        sx={{
          ml: raised ? "-1px" : 0.75,
          // 숫자 글자가 왼쪽으로 1px 쏠려 보여 오른쪽 여백을 1px 더 둠 (픽셀 측정 기준)
          pl: "5px",
          pr: "6px",
          minWidth: 19,
          height: 18,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          alignSelf: raised ? "flex-start" : "center",
          transform: raised ? "translateY(-1px)" : "none",
          borderRadius: "9px",
          bgcolor: "#d84315",
          color: "#fff",
          boxShadow: raised ? "0 0 0 2px #f7f7f7" : "none",
          fontSize: 11,
          lineHeight: 1,
          fontWeight: 800,
          letterSpacing: "-0.2px",
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {hygienePending > 99 ? "99+" : hygienePending}
      </Box>
    );

  // 탭 변경 (현재 탭 화면에 미저장 변경이 있으면 저장 후 이동 / 취소 후 이동 / 취소 확인)
  const handleTabChange = async (_, newValue) => {
    if (newValue === tabIndex) return;
    if (!(await confirmTabLeave())) return;

    setTabIndex(newValue);
    setTabSwitchLoading(true);

    if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    switchTimerRef.current = setTimeout(() => {
      startTransition(() => {
        setContentTabIndex(newValue);
      });
    }, TAB_SWITCH_DELAY_MS);
  };

  useEffect(
    () => () => {
      if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
      clearTimeout(groupMenuTimerRef.current);
    },
    []
  );

  useEffect(() => {
    if (contentTabIndex === tabIndex && tabSwitchLoading) {
      setTabSwitchLoading(false);
    }
  }, [contentTabIndex, tabIndex, tabSwitchLoading]);

  // 공지 이미지를 미리 불러와 존재 여부를 확인한 뒤 팝업을 띄운다.
  // 숨김 상태로 진입한 뒤 알림 종에서 다시 열 때도 이미지 확인을 거치도록 noticeOpen 기준으로 실행
  useEffect(() => {
    if (!noticeOpen || noticeImageLoaded || noticeImageError) return undefined;
    let cancelled = false;
    const img = new Image();
    img.onload = () => !cancelled && setNoticeImageLoaded(true);
    img.onerror = () => !cancelled && setNoticeImageError(true);
    img.src = NOTICE_IMAGE_SRC;
    return () => {
      cancelled = true;
    };
  }, [noticeOpen]);

  const [budgetToday, setBudgetToday] = useState(() =>
    new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );

  // 한국 시각 자정과 화면 복귀 시 예산 알림 기준일을 갱신
  useEffect(() => {
    let timer;
    const refresh = () => {
      clearTimeout(timer);
      const date = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
      setBudgetToday(date);
      const nextMidnight = Date.parse(`${date}T00:00:00+09:00`) + 24 * 60 * 60 * 1000;
      timer = setTimeout(refresh, Math.max(1, nextMidnight - Date.now()));
    };
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  // 로그인 거래처의 예산 초과 미작성 주차(당월·전월)를 조회하는 함수 (진입 시, 알림 종을 열 때 호출)
  const loadWeekOverAlerts = useCallback(() => {
    const accountId = localStorage.getItem("account_id") || "";
    return fetchPendingWeekOverAlerts(accountId)
      .then(setWeekOverAlerts)
      .catch((e) => console.error("예산 초과 주차 조회 실패:", e));
  }, []);

  // 진입 시 조회하고, 집계표에서 초과사유·개선계획을 저장하면 바로 다시 조회
  useEffect(() => {
    loadWeekOverAlerts();
    window.addEventListener(WEEK_OVER_SAVED_EVENT, loadWeekOverAlerts);
    return () => window.removeEventListener(WEEK_OVER_SAVED_EVENT, loadWeekOverAlerts);
  }, [loadWeekOverAlerts, budgetToday]);

  // 공지 팝업 닫기:체크했으면 현재 시각을 저장해 24시간 동안 숨긴다.
  const handleNoticeClose = () => {
    if (noticeHideToday) {
      try {
        localStorage.setItem(NOTICE_HIDE_KEY, String(Date.now()));
      } catch (e) {
        // 저장 실패 시 다음 진입 때 다시 표시
      }
    }
    setNoticeOpen(false);
  };

  const handleLogout = () => {
    localStorage.removeItem("user_id");
    localStorage.removeItem("user_type");
    localStorage.removeItem("position");
    localStorage.removeItem("department");
    localStorage.removeItem("account_id");
    localStorage.removeItem("web_position");
    localStorage.removeItem("login_session_id");
    localStorage.removeItem("position_name");
    localStorage.removeItem("user_name");
    localStorage.removeItem("autoLogin");
    localStorage.removeItem("autoLoginUserId");
    localStorage.removeItem("autoLoginPassword");
    sessionStorage.removeItem("login_session_id");
    sessionStorage.removeItem("login_user_id");
    clearSharedAuthCookies();

    navigate("/authentication/sign-in", { replace: true });
  };

  const tabLabels = [
    "🔁 인수인계",
    "🧹 위생점검",
    "📦 기물관리",
    // "🍽️ 식단표 관리",
    "📋 자격/보건 서류 관리",
    "📅 출근부",
    "📋 집계표",
    "🍽️ 식수현황",
    "📤 지점업로드",
    "🛒 구매요청",
    "📢 공지사항",
  ];

  // 상단 탭 구성: children은 마우스 오버/클릭 시 하위 메뉴로 펼쳐지는 묶음 탭, index는 단일 탭
  // 배열 순서가 화면 표시 순서 (공지사항은 tabLabels 맨 뒤 번호지만 운영관리 하위 메뉴 맨 위에 표시)
  const tabGroups = [
    { label: "🏢 운영관리", children: [9, 0, 1, 2, 3] },
    { index: 4 },
    { index: 5 },
    { index: 6 },
    { index: 7 },
    { index: 8 },
  ];
  // 현재 선택된 화면이 속한 상단 탭 번호
  const topTabIndex = tabGroups.findIndex((g) =>
    g.children ? g.children.includes(tabIndex) : g.index === tabIndex
  );

  // 묶음 탭 하위 메뉴를 여는 함수 (닫힘 대기 중이면 취소)
  const openGroupMenu = (anchor, groupIndex) => {
    clearTimeout(groupMenuTimerRef.current);
    setGroupMenu({ anchor, groupIndex });
  };
  // 하위 메뉴를 즉시 닫는 함수
  const closeGroupMenu = () => {
    clearTimeout(groupMenuTimerRef.current);
    setGroupMenu({ anchor: null, groupIndex: -1 });
  };
  // 탭에서 메뉴로 마우스를 옮기는 동안 닫히지 않도록 잠시 뒤에 닫는 함수
  const closeGroupMenuSoon = () => {
    clearTimeout(groupMenuTimerRef.current);
    groupMenuTimerRef.current = setTimeout(closeGroupMenu, 150);
  };

  // 상단 단일 탭 클릭 시 해당 화면으로 전환 (묶음 탭은 하위 메뉴에서 선택)
  const handleTopTabChange = (event, newTop) => {
    const group = tabGroups[newTop];
    if (group.children) return;
    handleTabChange(event, group.index);
  };

  // 하위 메뉴에서 화면을 선택해 전환하는 함수
  const handleGroupItemClick = (index) => {
    closeGroupMenu();
    handleTabChange(null, index);
  };

  // 구입요청 탭 인덱스를 배열에서 동적으로 찾아 하드코딩 없이 사용한다.
  // MenuManagementTab 주석 해제 시에도 자동으로 올바른 인덱스를 가리킨다.
  const PURCHASE_TAB_INDEX = tabLabels.findIndex((l) => l.includes("구매요청"));

  const tabComponents = [
    <HandoverSheetTab key="handover" />,
    <HygieneSheetTab key="hygiene" onPendingCount={setHygienePending} />,
    <PropertySheetTab key="property" />,
    // <MenuManagementTab key="menu-management" />,
    <AccountMembersFilesTab key="account-files" />,
    <RecordSheetTab key="record" />,
    <TallySheetTab key="tally" />,
    <DinersNumberSheetTab key="diner" />,
    <BranchUploadTab key="branch-upload" />,
    <PurchaseRequestTab
      key="purchase-request"
      isActive={tabIndex === PURCHASE_TAB_INDEX}
      openHistoryPaymentId={purchaseNotificationTarget.paymentId}
      openHistoryToken={purchaseNotificationTarget.token}
    />,
    <FieldNoticeTab key="field-notice" />,
  ];

  // 승인·반려 알림을 누르면 구입요청 탭으로 전환하고 해당 상신 문서를 연다.
  const handleOpenPurchaseRequest = (paymentId) => {
    if (switchTimerRef.current) clearTimeout(switchTimerRef.current);
    setTabIndex(PURCHASE_TAB_INDEX);
    setContentTabIndex(PURCHASE_TAB_INDEX);
    setTabSwitchLoading(false);
    setPurchaseNotificationTarget({ paymentId, token: Date.now() });
  };
  const activeTabComponent = tabComponents[contentTabIndex] ?? tabComponents[tabIndex];

  return (
    <Card
      sx={{
        borderRadius: "16px",
        boxShadow: "0px 5px 15px rgba(0,0,0,0.1)",
      }}
    >
      <MDBox
        sx={{
          position: "sticky",
          top: 0,
          // 하위 탭의 sticky 버튼·헤더 영역(최대 1200)보다 위, 사이드메뉴(1250)·팝업(1300)보다 아래
          zIndex: 1210,
          backgroundColor: "#ffffff",
          borderBottom: "1px solid #eee",
        }}
      >
        <HeaderWithLogout
          showMenuButton
          title="현장관리"
          rightContent={(
            <FieldBoardPurchaseNotificationButton
              onOpenPurchaseRequest={handleOpenPurchaseRequest}
              notice={isNoticePeriod() ? NOTICE_BELL_LABEL : ""}
              onOpenNotice={() => {
                setNoticeHideToday(false);
                setNoticeOpen(true);
              }}
              weekOverAlerts={weekOverAlerts}
              onMenuOpen={loadWeekOverAlerts}
              onOpenWeekOver={() => setWeekOverConfirmed(false)}
            />
          )}
          onLogout={handleLogout}
        />

        <Tabs
          value={topTabIndex}
          onChange={handleTopTabChange}
          variant="scrollable"
          scrollButtons="auto"
          sx={{
            backgroundColor: "#f7f7f7",
            borderRadius: "0 0 0 0",
            "& .MuiTabs-indicator": {
              backgroundColor: "#ff9800",
              height: "3px",
              borderRadius: "3px",
            },
          }}
        >
          {tabGroups.map((group, groupIndex) => {
            const isGroup = Boolean(group.children);
            const active = topTabIndex === groupIndex;
            const label = isGroup ? group.label : tabLabels[group.index];
            return (
              <Tab
                key={isGroup ? group.label : label}
                label={
                  <Box display="flex" alignItems="center" gap={0.5}>
                    <span>{label}</span>
                    {group.children?.includes(1) && renderHygieneBadge(true)}
                    {isGroup && <ChevronDown size={14} />}
                  </Box>
                }
                {...(isGroup && {
                  onClick: (e) => openGroupMenu(e.currentTarget, groupIndex),
                  onMouseEnter: (e) => openGroupMenu(e.currentTarget, groupIndex),
                  onMouseLeave: closeGroupMenuSoon,
                })}
                sx={{
                  fontSize: "0.8rem",
                  minWidth: 120,
                  textTransform: "none",
                  color: active ? "#ff9800" : "#666",
                  fontWeight: "bold",
                  transition: "0.2s",
                  "&:hover": {
                    color: "#ff9800",
                    opacity: 0.8,
                  },
                }}
              />
            );
          })}
        </Tabs>

        {/* 묶음 탭 하위 메뉴 (마우스 오버 또는 클릭 시 펼침) */}
        <Popper
          open={Boolean(groupMenu.anchor)}
          anchorEl={groupMenu.anchor}
          placement="bottom-start"
          sx={{ zIndex: 1300 }}
        >
          <ClickAwayListener
            onClickAway={(e) => {
              if (groupMenu.anchor?.contains(e.target)) return;
              closeGroupMenu();
            }}
          >
            <Paper
              onMouseEnter={() => clearTimeout(groupMenuTimerRef.current)}
              onMouseLeave={closeGroupMenuSoon}
              sx={{
                minWidth: groupMenu.anchor?.offsetWidth || 160,
                borderRadius: "10px",
                boxShadow: "0 8px 24px rgba(0,0,0,0.12)",
                overflow: "hidden",
              }}
            >
              <MenuList sx={{ py: 0.5 }}>
                {(tabGroups[groupMenu.groupIndex]?.children || []).map((index) => (
                  <MenuItem
                    key={tabLabels[index]}
                    selected={tabIndex === index}
                    onClick={() => handleGroupItemClick(index)}
                    sx={{
                      // 테마 MenuItem 기본값(minHeight unset, 좁은 여백)보다 우선 적용
                      minHeight: "44px !important",
                      py: "10px !important",
                      px: 2,
                      fontSize: "0.85rem",
                      fontWeight: "bold",
                      color: tabIndex === index ? "#ff9800 !important" : "#666",
                      "&:hover": { color: "#ff9800 !important" },
                    }}
                  >
                    {tabLabels[index]}
                    {index === 1 && renderHygieneBadge(false)}
                  </MenuItem>
                ))}
              </MenuList>
            </Paper>
          </ClickAwayListener>
        </Popper>
      </MDBox>

      <MDBox p={2} sx={{ position: "relative" }}>
        {activeTabComponent}
        {tabSwitchLoading && (
          <MDBox
            sx={{
              position: "absolute",
              inset: 0,
              zIndex: 20,
              "& .loading-container": {
                height: "100%",
              },
            }}
          >
            <LoadingScreen />
          </MDBox>
        )}
      </MDBox>

      {/* 현장관리 진입 공지 팝업 (이미지 + 제목/본문) */}
      <Dialog
        open={noticeOpen && (noticeImageLoaded || (noticeImageError && Boolean(NOTICE_CONTENT)))}
        onClose={handleNoticeClose}
        PaperProps={{
          sx: {
            width: "100%",
            maxWidth: 600,
            m: 2,
            borderRadius: "16px",
            overflow: "hidden",
            boxShadow: "0 24px 48px rgba(120, 70, 0, 0.18)",
          },
        }}
      >
        {/* 공지 상단 라벨, 제목 및 닫기 아이콘 영역 */}
        <Box sx={{ display: "flex", alignItems: "center", gap: 1, px: 2.5, pt: 2.25, pb: 1.5 }}>
          <Box
            sx={{
              flexShrink: 0,
              px: 1,
              py: 0.25,
              borderRadius: "999px",
              backgroundColor: "#fff3e0",
              color: "#e65100",
              fontSize: "0.72rem",
              fontWeight: 700,
            }}
          >
            공지
          </Box>
          <Box sx={{ flex: 1, minWidth: 0, fontSize: "1.05rem", fontWeight: 700, color: "#222", wordBreak: "keep-all" }}>
            {NOTICE_TITLE}
          </Box>
          <IconButton size="small" onClick={handleNoticeClose} sx={{ color: "#888" }} aria-label="닫기">
            <X size={18} />
          </IconButton>
        </Box>

        <DialogContent sx={{ px: 2.5, pt: 0, pb: 2.5 }}>
          {/* 공지 이미지 영역: 누르면 공용 미리보기로 확대 */}
          {!noticeImageError && (
            <Box
              onClick={() => setNoticePreviewOpen(true)}
              sx={{
                borderRadius: "12px",
                overflow: "hidden",
                border: "1px solid #f0e6da",
                backgroundColor: "#fafafa",
                cursor: "zoom-in",
                transition: "transform 0.2s ease, box-shadow 0.2s ease",
                "&:hover": { transform: "translateY(-1px)", boxShadow: "0 8px 20px rgba(120, 70, 0, 0.12)" },
              }}
            >
              <img
                src={NOTICE_IMAGE_SRC}
                alt={NOTICE_TITLE || "공지 이미지"}
                style={{ display: "block", width: "100%", maxHeight: "55vh", objectFit: "contain" }}
                onError={() => setNoticeImageError(true)}
              />
            </Box>
          )}
          {!noticeImageError && (
            <Box
              sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 0.5, mt: 0.75, color: "#999", fontSize: "0.75rem" }}
            >
              <ZoomIn size={13} />
              이미지를 누르면 크게 볼 수 있습니다
            </Box>
          )}
          {/* 공지 본문 영역 */}
          {NOTICE_CONTENT && (
            <Box
              sx={{
                mt: noticeImageError ? 0 : 1.5,
                fontSize: "0.875rem",
                lineHeight: 1.7,
                color: "#4b4b4b",
                wordBreak: "keep-all",
              }}
            >
              {NOTICE_CONTENT}
            </Box>
          )}
        </DialogContent>
        {/* 24시간 동안 안보이기 체크 및 닫기 버튼 영역 */}
        <DialogActions
          sx={{
            justifyContent: "space-between",
            px: 2.5,
            py: 1.25,
            borderTop: "1px solid #f2f2f2",
            backgroundColor: "#fcfcfc",
          }}
        >
          <FormControlLabel
            control={(
              <Checkbox
                size="small"
                checked={noticeHideToday}
                onChange={(e) => setNoticeHideToday(e.target.checked)}
                sx={{ p: 0.5, mr: 0.5, color: "#bbb", "&.Mui-checked": { color: "#ff9800" } }}
              />
            )}
            label="24시간 동안 안보이기"
            sx={{
              m: 0,
              display: "flex",
              alignItems: "center",
              "& .MuiFormControlLabel-label": { fontSize: "0.85rem", lineHeight: 1, color: "#666" },
            }}
          />
          <Button
            variant="contained"
            onClick={handleNoticeClose}
            sx={{
              minWidth: 84,
              borderRadius: "8px",
              boxShadow: "none",
              backgroundColor: "#ff9800",
              color: "#fff !important",
              fontWeight: 700,
              "&:hover": { backgroundColor: "#f57c00", boxShadow: "none" },
              "&:active": { transform: "scale(0.98)" },
            }}
          >
            닫기
          </Button>
        </DialogActions>
      </Dialog>

      {/* 식자재 예산 초과 안내 팝업: 확인 버튼으로만 닫히고, 사유·계획을 작성할 때까지 진입 시마다 표시 */}
      <Dialog
        open={weekOverAlerts.length > 0 && !weekOverConfirmed && !noticeOpen}
        disableEscapeKeyDown
        PaperProps={{ sx: { width: "100%", maxWidth: 480, m: 2, borderRadius: "16px" } }}
      >
        <DialogContent sx={{ px: 2.5, pt: 2.5, pb: 1.5 }}>
          <Box sx={{ fontSize: "1.05rem", fontWeight: 700, color: "#d32f2f", mb: 1.5 }}>
            ⚠️ 식자재 예산 초과 안내
          </Box>
          {/* 미작성 초과 주차별 안내 문구 목록 */}
          {weekOverAlerts.map((w) => (
            <Box
              key={`${w.year}-${w.month}-${w.weekNo}`}
              sx={{ fontSize: "0.9rem", lineHeight: 1.7, color: "#333", mb: 1, wordBreak: "keep-all" }}
            >
              <b>{`${w.month}월 ${w.weekNo}주차(${dayjs(w.startDate).format("M/D")}~${dayjs(w.labelEndDate).format("M/D")})`}</b>
              {" 식자재 예산이 초과되었습니다."}
              <br />
              {"집계표에서 초과사유와 개선계획을 작성해 주세요. "}
              <span style={noticeRed}>{`(작성기한 ${dayjs(w.deadline).format("M/D")})`}</span>
            </Box>
          ))}
          {/* 초과사유·개선계획 작성 예시 영역 */}
          <Box sx={{ mt: 1.5, p: 1.5, borderRadius: "10px", backgroundColor: "#f7f7f7", fontSize: "0.8rem", lineHeight: 1.65, color: "#555", wordBreak: "keep-all" }}>
            <Box sx={{ fontWeight: 700, color: "#333" }}>초과사유(예시)</Box>
            <Box sx={{ mb: 1 }}>{WEEK_OVER_REASON_EXAMPLE}</Box>
            <Box sx={{ fontWeight: 700, color: "#333" }}>개선계획(예시)</Box>
            <Box>{WEEK_OVER_PLAN_EXAMPLE}</Box>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 2.5, py: 1.25, borderTop: "1px solid #f2f2f2" }}>
          <Button
            variant="contained"
            onClick={() => setWeekOverConfirmed(true)}
            sx={{
              minWidth: 84,
              borderRadius: "8px",
              boxShadow: "none",
              backgroundColor: "#d32f2f",
              color: "#fff !important",
              fontWeight: 700,
              "&:hover": { backgroundColor: "#b71c1c", boxShadow: "none" },
            }}
          >
            확인
          </Button>
        </DialogActions>
      </Dialog>

      {/* 공지 이미지 확대 미리보기 */}
      <PreviewOverlay
        open={noticePreviewOpen}
        files={noticePreviewFiles}
        currentIndex={0}
        onClose={() => setNoticePreviewOpen(false)}
        anchorX={1 / 2}
      />
    </Card>
  );
}

export default FieldBoardTabs;
