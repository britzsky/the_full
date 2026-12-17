import React, { useState, useEffect, useLayoutEffect, useRef, useCallback } from "react";
import { Tabs, Tab, Box, Card, useMediaQuery } from "@mui/material";
import DashboardLayout from "examples/LayoutContainers/DashboardLayout";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";
import MDBox from "components/MDBox";

import HeadOfficeCorporateCardTab from "./Accounting/HeadOfficeCorporateCardTab";
import AccountCorporateCardTab from "./Accounting/AccountCorporateCardTab";
import AccountPersonPurchaseTab from "./Accounting/AccountPersonPurchaseTab";

// 로그인 유저의 부서/직책 코드와 아이디를 localStorage에서 가져오는 함수
const getUserCodes = () => {
  const dept = localStorage.getItem("department");
  const pos = localStorage.getItem("position");
  const userId = String(localStorage.getItem("user_id") || "").trim();

  return {
    // 실장(직책 4)은 대표급이므로 부서 권한도 대표(0) 기준으로 판단
    deptCode: Number(pos) === 4 ? 0 : dept != null ? Number(dept) : null,
    posCode: pos != null ? Number(pos) : null,
    userId,
  };
};

// 탭별 부서/직책/예외 유저 조건으로 접근 가능 여부를 판단하는 함수 (route 권한 체크와 동일 방식)
const hasAccess = (tab, deptCode, posCode, userId) => {
  const { allowedDepartments, allowedPositions, allowUserIds, accessMode = "AND" } = tab;

  // 예외 허용 유저는 부서/직책 조건과 상관없이 통과
  if (Array.isArray(allowUserIds) && userId && allowUserIds.includes(userId)) return true;

  const hasDeptCond = Array.isArray(allowedDepartments) && allowedDepartments.length > 0;
  const hasPosCond = Array.isArray(allowedPositions) && allowedPositions.length > 0;

  // 조건이 하나도 없으면 모두 접근 허용
  if (!hasDeptCond && !hasPosCond) return true;

  const deptOk = hasDeptCond && deptCode != null ? allowedDepartments.includes(deptCode) : false;
  const posOk = hasPosCond && posCode != null ? allowedPositions.includes(posCode) : false;

  if (accessMode === "OR") {
    if (hasDeptCond && hasPosCond) return deptOk || posOk;
    if (hasDeptCond) return deptOk;
    if (hasPosCond) return posOk;
    return true;
  } else {
    // AND: 없는 조건은 통과로 간주
    const finalDeptOk = hasDeptCond ? deptOk : true;
    const finalPosOk = hasPosCond ? posOk : true;
    return finalDeptOk && finalPosOk;
  }
};

// 탭 본문 최소 높이(px): 화면이 이보다 낮으면 페이지 스크롤을 잠그지 않고 기존처럼 스크롤
const MIN_TAB_BODY_HEIGHT = 400;

// 회계 > 본사 법인카드 / 현장 법인카드 / 개인구매 관리를 한 화면에서 탭으로 보여주는 컴포넌트
function AccountingTab_3() {
  const [tabIndex, setTabIndex] = useState(0);
  // 한 번이라도 열었던 탭 key 목록 (열었던 탭은 숨김 처리만 해서 거래처·필터 선택값을 유지)
  const [openedTabKeys, setOpenedTabKeys] = useState([]);

  const handleTabChange = (_, newValue) => setTabIndex(newValue);

  // 세 탭이 같이 쓰는 거래처·연·월 (한 탭에서 조회하면 다른 탭도 같은 거래처·연월로 조회)
  const [sharedFilter, setSharedFilter] = useState({ accountId: "", year: 0, month: 0 });
  const handleSharedFilterChange = useCallback((next) => {
    setSharedFilter((prev) =>
      prev.accountId === next.accountId && prev.year === next.year && prev.month === next.month
        ? prev
        : next
    );
  }, []);

  const numberIcons = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣"];

  const { deptCode, posCode, userId } = getUserCodes();

  // 직책 -> (0: 대표, 1: 팀장, 2: 파트장, 3: 매니저, 4: 실장)
  // 부서 -> (0: 대표, 1: 신사업팀, 2: 회계팀, 3: 인사팀, 4: 영업팀, 5: 운영팀, 6: 개발팀, 7: 현장, 8: 급식사업부, 9: 경영지원부, 10: 콘텐츠전략팀)

  // 탭 목록과 탭별 접근 권한 정의 (기존 메뉴별 권한과 동일)
  const tabConfig = [
    {
      key: "headoffice-corporatecard",
      label: "본사 법인카드",
      component: <HeadOfficeCorporateCardTab />,
      allowedDepartments: [0, 2, 4, 5, 6, 9], // 부서권한
      allowUserIds: [
        "sy9", // 전수연 매니저
        "nr1", // 지나리 매니저
      ],
      accessMode: "OR",
    },
    {
      key: "account-corporatecard",
      label: "현장 법인카드",
      component: <AccountCorporateCardTab />,
      allowedDepartments: [0, 2, 6, 9], // 부서권한
      accessMode: "OR",
      allowUserIds: [
        "nr1", // 지나리 매니저
      ],
    },
    {
      key: "account-personpurchase",
      label: "개인구매 관리",
      component: <AccountPersonPurchaseTab />,
      allowedDepartments: [0, 2, 6, 9], // 부서권한
      accessMode: "OR",
      allowUserIds: [
        "sy9", // 전수연 매니저
        "nr1", // 지나리 매니저
      ],
    },
  ];

  // 현재 유저 권한으로 볼 수 있는 탭 목록
  const visibleTabs = tabConfig.filter((tab) => hasAccess(tab, deptCode, posCode, userId));

  // 보이는 탭 수가 줄어 선택 인덱스가 범위를 벗어나면 첫 탭으로 보정
  useEffect(() => {
    if (tabIndex >= visibleTabs.length) {
      setTabIndex(0);
    }
  }, [visibleTabs.length, tabIndex]);

  // 현재 선택한 탭을 열었던 탭 목록에 추가
  const activeTabKey = visibleTabs[tabIndex]?.key;
  useEffect(() => {
    if (activeTabKey && !openedTabKeys.includes(activeTabKey)) {
      setOpenedTabKeys((prev) => [...prev, activeTabKey]);
    }
  }, [activeTabKey, openedTabKeys]);

  // PC 화면 여부 (세 탭 화면의 모바일·태블릿 기준과 동일)
  const isMobileTablet = useMediaQuery("(max-width:1279.95px)");
  // 카드, 상단 제목·탭 영역, 탭 본문 영역 ref (탭 본문 높이 측정용)
  const cardRef = useRef(null);
  const headerRef = useRef(null);
  const bodyRef = useRef(null);
  // 실제 화면에서 잰 탭 본문 높이(px), 측정 전이거나 모바일·태블릿이면 null
  const [tabBodyHeight, setTabBodyHeight] = useState(null);

  // 탭 본문 시작 위치와 아래 여백을 재서, 페이지 스크롤 없이 한 화면에 들어가는 탭 본문 높이를 계산
  useLayoutEffect(() => {
    if (isMobileTablet) {
      setTabBodyHeight(null);
      return undefined;
    }

    const measureTabBodyHeight = () => {
      const body = bodyRef.current;
      const card = cardRef.current;
      if (!body || !card) return;

      const px = (el, prop) => parseFloat(window.getComputedStyle(el)[prop]) || 0;
      // 문서 맨 위에서 탭 본문 내용이 시작하는 위치
      const top = body.getBoundingClientRect().top + window.scrollY + px(body, "paddingTop");
      // 탭 본문 아래 여백 + 카드 아래 테두리 + 대시보드 레이아웃 아래 여백
      const bottom =
        px(body, "paddingBottom") +
        px(card, "borderBottomWidth") +
        (card.parentElement ? px(card.parentElement, "paddingBottom") : 0);

      setTabBodyHeight(Math.floor(window.innerHeight - top - bottom));
    };

    measureTabBodyHeight();
    window.addEventListener("resize", measureTabBodyHeight);
    // 상단 제목·탭 영역 높이가 바뀌면 다시 측정
    const resizeObserver = new ResizeObserver(measureTabBodyHeight);
    if (headerRef.current) resizeObserver.observe(headerRef.current);

    return () => {
      window.removeEventListener("resize", measureTabBodyHeight);
      resizeObserver.disconnect();
    };
  }, [isMobileTablet, visibleTabs.length]);

  // 한 화면에 다 들어가는 PC 화면일 때만 페이지 스크롤과 오른쪽 스크롤바 자리를 없앰
  const lockPageScroll =
    !isMobileTablet && tabBodyHeight != null && tabBodyHeight >= MIN_TAB_BODY_HEIGHT;

  // 이 화면에 있는 동안만 html 스크롤 설정을 바꾸고, 화면을 떠나면 원래 값으로 되돌림
  useEffect(() => {
    if (!lockPageScroll) return undefined;

    const html = document.documentElement;
    const prevOverflowY = html.style.overflowY;
    const prevScrollbarGutter = html.style.scrollbarGutter;

    window.scrollTo(0, 0);
    html.style.overflowY = "hidden";
    html.style.scrollbarGutter = "auto";

    return () => {
      html.style.overflowY = prevOverflowY;
      html.style.scrollbarGutter = prevScrollbarGutter;
    };
  }, [lockPageScroll]);

  // 탭 화면 하나를 감싸는 영역 스타일 (PC는 잰 높이로 고정하고 로딩 화면도 그 높이 안에서 가운데 정렬)
  const tabPanelSx = isMobileTablet
    ? {}
    : {
      height:
        tabBodyHeight != null
          ? Math.max(tabBodyHeight, MIN_TAB_BODY_HEIGHT)
          : "calc(100vh - 143px)",
      "& .loading-container": { height: "100%" },
    };

  // 권한 있는 탭이 하나도 없을 때 안내 화면
  if (visibleTabs.length === 0) {
    return (
      <DashboardLayout>
        <Card sx={{ borderRadius: "16px", padding: 3 }}>
          <MDBox textAlign="center">조회 가능한 탭이 없습니다. (권한 확인 필요)</MDBox>
        </Card>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <Card ref={cardRef} sx={{ borderRadius: "16px", boxShadow: "0px 5px 15px rgba(0,0,0,0.1)" }}>
        {/* 상단 제목 및 탭 선택 영역 */}
        <MDBox
          ref={headerRef}
          sx={{
            position: "sticky",
            top: 15,
            zIndex: 10,
            backgroundColor: "#ffffff",
            borderBottom: "1px solid #eee",
          }}
        >
          <DashboardNavbar title="💳 법인카드·개인구매 관리" />
          <Tabs
            value={tabIndex}
            onChange={handleTabChange}
            variant="scrollable"
            scrollButtons="auto"
            sx={{
              backgroundColor: "#f7f7f7",
              borderRadius: "16px 16px 0 0",
              "& .MuiTabs-indicator": {
                backgroundColor: "#ff9800",
                height: "3px",
                borderRadius: "3px",
              },
            }}
          >
            {visibleTabs.map((tab, index) => (
              <Tab
                key={tab.key}
                label={
                  <Box display="flex" alignItems="center" gap={1}>
                    <span>{numberIcons[index]}</span>
                    <span>{tab.label}</span>
                  </Box>
                }
                sx={{
                  fontSize: "0.8rem",
                  minWidth: 140,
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
        </MDBox>
        {/* 선택한 탭의 화면 영역 (위 여백은 툴바 입력칸 라벨이 탭 줄에 가리지 않을 만큼 확보) */}
        <MDBox ref={bodyRef} px={2} pt={2} pb={2} sx={{ overflow: "hidden" }}>
          {/* 열었던 탭은 모두 유지하고 선택한 탭만 표시, 탭을 옮기면 공통 거래처·연월로 맞춰 조회 */}
          {visibleTabs.map((tab) =>
            tab.key === activeTabKey || openedTabKeys.includes(tab.key) ? (
              <Box
                key={tab.key}
                sx={{ ...tabPanelSx, display: tab.key === activeTabKey ? "block" : "none" }}
              >
                {React.cloneElement(tab.component, {
                  active: tab.key === activeTabKey,
                  sharedFilter,
                  onFilterChange: handleSharedFilterChange,
                })}
              </Box>
            ) : null
          )}
        </MDBox>
      </Card>
    </DashboardLayout>
  );
}

export default AccountingTab_3;
