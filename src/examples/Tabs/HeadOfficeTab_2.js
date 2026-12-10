import React, { useState } from "react";
import { Tabs, Tab, Box, Card, Grid } from "@mui/material";
import MDBox from "components/MDBox";
import { useLocation, useNavigate } from "react-router-dom";

// 탭용 서브 컴포넌트 import
import ElectronicPayment from "./HeadOffice/ElectronicPaymentSheetTab";
import ElectronicPaymentManageTab from "./HeadOffice/ElectronicPaymentManageTab";
import EmployeeCorporateCardTab from "./Accounting/EmployeeCorporateCardTab";
import DashboardNavbar from "examples/Navbars/DashboardNavbar";

// 본사직원 법인카드 탭을 볼 수 있는 부서 (0: 대표, 2: 회계팀, 6: 개발팀, 9: 경영지원부)
const EMPLOYEE_CARD_DEPARTMENTS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

function HeadOfficeTab_2() {
  const [tabIndex, setTabIndex] = useState(0);
  const location = useLocation();
  const navigate = useNavigate();

  const searchParams = new URLSearchParams(location.search);
  const tabParam = searchParams.get("tab");
  const paymentIdParam = searchParams.get("payment_id") || "";
  const openTsParam = searchParams.get("open_ts") || "";

  // 로그인 부서가 본사직원 법인카드 탭 권한 부서인지 여부
  const deptCode = Number(localStorage.getItem("department"));
  const canSeeEmployeeCard =
    localStorage.getItem("department") !== null && EMPLOYEE_CARD_DEPARTMENTS.includes(deptCode);

  const tabLabels = ["전자결재 작성", "전자결재 관리"];
  const tabComponents = [
    <ElectronicPayment key="electronicpayment" />,
    <ElectronicPaymentManageTab
      key="electronicpaymentmanage"
      initialPaymentId={paymentIdParam}
      initialOpenToken={openTsParam}
    />,
  ];
  if (canSeeEmployeeCard) {
    tabLabels.push("본사직원 법인카드");
    tabComponents.push(<EmployeeCorporateCardTab key="employeecorporatecard" />);
  }

  // 주소의 tab 값(1, 2 …)으로 열 탭을 정함, 없거나 범위 밖이면 첫 탭
  React.useEffect(() => {
    const n = Number(tabParam);
    setTabIndex(Number.isInteger(n) && n > 0 && n < tabLabels.length ? n : 0);
  }, [tabParam, tabLabels.length]);

  const handleTabChange = (_, newValue) => {
    setTabIndex(newValue);

    const nextParams = new URLSearchParams(location.search);
    if (newValue > 0) {
      nextParams.set("tab", String(newValue));
    } else {
      nextParams.delete("tab");
    }
    // 결재 문서 바로 열기 값은 전자결재 관리 탭에서만 유지
    if (newValue !== 1) {
      nextParams.delete("payment_id");
      nextParams.delete("open_ts");
    }

    const nextSearch = nextParams.toString();
    navigate(
      { pathname: location.pathname, search: nextSearch ? `?${nextSearch}` : "" },
      { replace: true }
    );
  };
  // ✅ 이모지 아이콘
  const numberIcons = ["📝", "📋", "💳", "4️⃣", "5️⃣"];

  return (
    <Card
      sx={{
        display: "flex",
        flexDirection: "column",
        borderRadius: "16px",
        boxShadow: "0px 5px 15px rgba(0,0,0,0.1)",
        minHeight: "calc(100vh - 34px)",
      }}
    >
      <MDBox
        sx={{
          position: "sticky",
          top: 0, // PeopleCounting 탭과 동일한 상단 기준
          zIndex: 10,
          backgroundColor: "#ffffff",
          borderBottom: "1px solid #eee",
        }}
      >
        {/* 🔹 공통 헤더 사용 */}
        {/* <HeaderWithLogout showMenuButton title="📝관리표" /> */}
        <DashboardNavbar title="📝 전자결재 관리" />
        {/* 탭 상단 */}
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
          {tabLabels.map((label, index) => (
            <Tab
              key={label}
              label={
                <Box display="flex" alignItems="center" gap={1}>
                  <span>{numberIcons[index]}</span>
                  <span>{label}</span>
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
      </MDBox>
      {/* 탭 내용: 남은 카드 높이를 그대로 채우도록 flex로 연결 */}
      <MDBox px={2} pb={2} pt={2} sx={{ flex: 1, display: "flex", flexDirection: "column" }}>
        {tabComponents[tabIndex]}
      </MDBox>
    </Card>
  );
}

export default HeadOfficeTab_2;
