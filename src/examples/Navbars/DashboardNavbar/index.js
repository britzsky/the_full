/* eslint-disable react/function-component-definition */
import { useState, useEffect, useMemo } from "react";
import PropTypes from "prop-types";

// @mui
import AppBar from "@mui/material/AppBar";
import Toolbar from "@mui/material/Toolbar";
import IconButton from "@mui/material/IconButton";
import Menu from "@mui/material/Menu";
import Icon from "@mui/material/Icon";
import Badge from "@mui/material/Badge";
import ArrowRightIcon from "@mui/icons-material/ArrowRight";
import useTheme from "@mui/material/styles/useTheme";
import useMediaQuery from "@mui/material/useMediaQuery";

// ✅ 승인 Dialog
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Select from "@mui/material/Select";
import MenuItem from "@mui/material/MenuItem";
import Divider from "@mui/material/Divider";

// MD
import MDBox from "components/MDBox";
import MDTypography from "components/MDTypography";
import MDButton from "components/MDButton";

// Example
import NotificationItem from "examples/Items/NotificationItem";
import api from "api/api";
import Swal from "sweetalert2";
import { useNavigate } from "react-router-dom";
import { syncSharedAuthCookiesFromStorage } from "utils/sharedAuthSession";

// ✅ 프로필 모달
import UserProfileModal from "examples/Navbars/DefaultNavbar/UserProfileModal";

// Styles
import { navbar, navbarContainer, navbarIconButton } from "examples/Navbars/DashboardNavbar/styles";

// Context
import { useMaterialUIController, setTransparentNavbar, setMiniSidenav } from "context";

// 문자열 환경값 공백 제거
const normalizeText = (value) => (value == null ? "" : String(value).trim());
const recruitmentReadEvent = "recruitment-join-notification-read";

// 오늘 확인한 입사 알림을 브라우저에서 계정별로 저장합니다.
const readRecruitmentJoinNotifications = (storageKey) => {
  try {
    const read = JSON.parse(localStorage.getItem(storageKey));
    if (read?.date && Array.isArray(read.keys)) return { ...read, storageKey };
  } catch {
    // 저장소에 접근할 수 없는 경우에는 현재 화면에서만 확인 상태를 유지합니다.
  }
  return null;
};

// ERP API 주소의 도메인을 기준으로 공개 웹 주소를 결정한다.
const resolveTheFullWebBaseUrl = () => {
  const apiBaseUrl = normalizeText(process.env.REACT_APP_API_BASE_URL);
  const currentOrigin = typeof window !== "undefined" ? window.location.origin : "";

  let hostname = "";
  let protocol = typeof window !== "undefined" ? window.location.protocol : "https:";

  if (apiBaseUrl) {
    try {
      // "/api"처럼 상대경로인 경우 현재 접속 origin을 기준으로 파싱한다.
      const parsedApiUrl = new URL(apiBaseUrl, currentOrigin || undefined);
      hostname = parsedApiUrl.hostname;
      protocol = parsedApiUrl.protocol;
    } catch (error) {
      // API 주소 파싱에 실패하면 아래에서 현재 접속 호스트를 기준으로 판단한다.
    }
  }

  // API 주소로 호스트를 판단하지 못했다면 현재 접속 중인 호스트를 사용한다.
  if (!hostname && typeof window !== "undefined") {
    hostname = window.location.hostname;
  }

  // 운영 ERP IP/도메인(thefull.kr, WebConfig.java의 CORS 허용 목록과 동일)을 쓰는 환경이면 공개 웹 도메인으로 연결한다.
  const PROD_ERP_HOSTNAMES = ["52.64.151.137", "thefull.kr", "www.thefull.kr", "remote.thefull.kr"];
  if (PROD_ERP_HOSTNAMES.includes(hostname) || hostname === "thefull.co.kr") {
    return "https://thefull.co.kr";
  }

  // 그 외에는 같은 호스트의 로컬 공개 웹 포트를 사용한다.
  // ERP가 HTTPS면 공개 웹도 HTTPS(npm run dev:https)여야 같은 호스트의 Secure 쿠키를 함께 쓸 수 있다.
  if (hostname) {
    return `${protocol}//${hostname}:8181`;
  }

  return "http://localhost:8181";
};

function DashboardNavbar({ absolute, light, isMini, title, showMenuButtonWhenMini }) {
  const NAVBAR_H = 48;
  // ✅ 승인대기/문의답변대기/알림 뱃지 자동 갱신 주기 (화면 전체 새로고침 없이 알림만 업데이트)
  const NOTIF_POLL_MS = 30000;
  // ------------------------------------------
  // 알림 관련 API 호출을 임시로 중단하는 스위치
  const DISABLE_NOTIFICATION_API = false;
  // ------------------------------------------

  const CONTACT_PENDING_ENDPOINTS = ["/ERP/ContactInquiryPendingList", "/User/ContactInquiryPendingList"];
  const THE_FULL_WEB_BASE_URL = resolveTheFullWebBaseUrl();

  // ✅ 모바일에서도 우측 아이콘 영역은 노출하고, 이름 텍스트만 숨김 처리
  const theme = useTheme();
  const isMdDown = useMediaQuery(theme.breakpoints.down("md")); // 900px 이하
  const isMobileLandscape = useMediaQuery("(max-width:899.95px) and (orientation: landscape)");
  const hideRightArea = false;

  const [controller, dispatch] = useMaterialUIController();
  const { miniSidenav, transparentNavbar, fixedNavbar, darkMode } = controller;
  // 초기 렌더 시 AppBar position 값이 비어 고정 겹침이 생기지 않도록 기본값을 즉시 지정
  const [navbarType, setNavbarType] = useState(fixedNavbar ? "sticky" : "static");

  const [openMenu, setOpenMenu] = useState(null);
  const [openProfile, setOpenProfile] = useState(false);
  const navigate = useNavigate();
  // ✅ 모바일/데스크탑 구분 없이 어느 화면에서도 우측 사용자/알림 영역을 항상 표시한다.
  const shouldShowRightArea = !hideRightArea;

  // 계약 만료 알림
  const [notifications, setNotifications] = useState([]);
  const [electronicPaymentNotifications, setElectronicPaymentNotifications] = useState([]);
  // KPI 평가 알림 (팀장확인요청 / 인사팀장확인요청 / 확인완료)
  const [evaluationNotifications, setEvaluationNotifications] = useState([]);
  const [recruitmentJoinCounts, setRecruitmentJoinCounts] = useState([]);
  const [recruitmentJoinRead, setRecruitmentJoinRead] = useState(null);
  const [notifLoading, setNotifLoading] = useState(false);

  const [userName, setUserName] = useState("");
  const [position_name, setPositionName] = useState("");

  const userId = localStorage.getItem("user_id");
  const recruitmentReadStorageKey = `recruitment-join-notification-read:${userId || ""}`;
  const department = normalizeText(localStorage.getItem("department"));
  const canViewRecruitmentJoinAlert = department === "3" || department === "6";
  const webPosition = String(localStorage.getItem("web_position") ?? "").trim().toUpperCase();
  const canViewPromotionAlert = webPosition === "P" || webPosition === "A";
  const canViewInquiryAlert = webPosition === "I" || webPosition === "A";
  const shouldAlwaysShowInquirySection = canViewInquiryAlert;
  // 설문 관리는 홈페이지 /survey/manage 권한(S/A)과 같은 기준으로 보여준다
  const canViewSurveyManage = webPosition === "S" || webPosition === "A";

  // 관리자 여부 체크 (사용자 승인 권한: 개발팀(6) + 팀장(1)만)
  const isAdmin = (() => {
    const pos = String(localStorage.getItem("position") ?? "");
    const dept = String(localStorage.getItem("department") ?? "");
    return dept === "6" && pos === "1";
  })();

  // ✅ 승인대기 Dialog 상태 (Navbar에만 존재!)
  const [approveOpen, setApproveOpen] = useState(false);
  const [approveRows, setApproveRows] = useState([]);
  const [approveOrigin, setApproveOrigin] = useState([]);
  const [approveLoading2, setApproveLoading2] = useState(false);

  const pendingCount = approveRows.length;

  // ✅ 문의 목록 Dialog 상태 (Navbar에만 존재)
  const [inquiryPendingOpen, setInquiryPendingOpen] = useState(false);
  const [inquiryPendingRows, setInquiryPendingRows] = useState([]);
  const [inquiryPendingLoading, setInquiryPendingLoading] = useState(false);

  // 이달 생일자 알림
  const [birthdayMemberOpen, setBirthdayMemberOpen] = useState(false);
  const [birthdayMemberRows, setBirthdayMemberRows] = useState([]);
  const [birthdayMemberLoading, setBirthdayMemberLoading] = useState(false);
  const [birthdayMemberSort, setBirthdayMemberSort] = useState({ key: "birthday", direction: "asc" });

  const inquiryPendingCount = (inquiryPendingRows || []).filter((row) => row?.answer_yn !== "Y").length;
  const birthdayMemberCount = birthdayMemberRows.length;
  const electronicPaymentNotifCount = electronicPaymentNotifications.length;
  const evaluationNotifCount = evaluationNotifications.length;
  const unreadRecruitmentJoinCounts = canViewRecruitmentJoinAlert
    ? recruitmentJoinCounts.map((row) => {
      if (!Array.isArray(row.join_keys)) return row;
      const readKeys = new Set(
        recruitmentJoinRead?.storageKey === recruitmentReadStorageKey &&
        recruitmentJoinRead.date === row.join_date
          ? recruitmentJoinRead.keys
          : []
      );
      const unreadKeys = row.join_keys.filter((key) => !readKeys.has(key));
      return { ...row, join_count: unreadKeys.length, join_keys: unreadKeys };
    }).filter((row) => Number(row.join_count) > 0)
    : [];
  const recruitmentJoinNotifCount = unreadRecruitmentJoinCounts.reduce(
    (total, row) => total + Number(row.join_count),
    0
  );
  const currentMonthText = `${new Date().getMonth() + 1}월`;
  const inquiryMenuItemTitle =
    inquiryPendingCount > 0 ? `문의 답변 대기 목록 (${inquiryPendingCount})` : "문의 답변 목록";
  const promotionMenuItemTitle = "홍보 게시글 이동";
  const surveyMenuItemTitle = "설문 관리 이동";

  // ------------------ 승인대기 목록 표시에 필요한 유틸 ------------------
  const DEPT_MAP = {
    0: "대표",
    1: "신사업팀",
    2: "회계팀",
    3: "인사팀",
    4: "영업팀",
    5: "운영팀",
    6: "개발팀",
    7: "현장",
    8: "급식사업부",
    9: "경영지원부",
    10: "콘텐츠전략팀",
  };

  const getUserTypeText = (v) => {
    const t = String(v ?? "");
    if (t === "1") return "ceo";
    if (t === "2") return "본사";
    if (t === "3") return "현장";
    if (t === "4") return "통합/유틸";
    return t;
  };

  const getDeptOrAccountText = (row) => {
    if (row?.account_name) return row.account_name;
    if (row?.account_id) return row.account_id;
    const d = row?.department;
    return DEPT_MAP?.[d] ?? String(d ?? "");
  };

  const getPositionText = (v) => {
    const p = Number(v);
    if (p === 0) return "대표";
    if (p === 1) return "팀장";
    if (p === 2) return "파트장";
    if (p === 4) return "실장";
    if (p >= 3 && p <= 7) return "매니저";
    if (p === 8) return "영양사";
    return String(v ?? "");
  };

  const pick = (r, ...keys) => {
    for (const k of keys) {
      if (r?.[k] !== undefined && r?.[k] !== null && String(r[k]).trim() !== "") return r[k];
    }
    return "";
  };

  // 생일 문자열을 월/일 정렬용 숫자로 변환한다.
  const getBirthdaySortValue = (birthday) => {
    const digits = String(birthday || "").replace(/\D/g, "");
    if (digits.length >= 4) {
      return Number(digits.slice(0, 4));
    }
    return 9999;
  };

  const getBirthdaySortDirectionMark = (sortState, key) => {
    if (!sortState || sortState.key !== key) return "";
    return sortState.direction === "asc" ? " ▲" : " ▼";
  };

  const compareBirthdayTextValue = (aValue, bValue) => {
    const aText = String(aValue ?? "").trim();
    const bText = String(bValue ?? "").trim();
    const aEmpty = !aText;
    const bEmpty = !bText;

    if (aEmpty && bEmpty) return 0;
    if (aEmpty) return 1;
    if (bEmpty) return -1;

    return aText.localeCompare(bText, "ko", { numeric: true, sensitivity: "base" });
  };

  const toggleBirthdayMemberSort = (key) => {
    setBirthdayMemberSort((prev) => {
      if (prev.key === key) {
        return { ...prev, direction: prev.direction === "asc" ? "desc" : "asc" };
      }
      return { key, direction: "asc" };
    });
  };

  const sortedBirthdayMemberRows = useMemo(() => {
    const rows = [...(birthdayMemberRows || [])];

    return rows.sort((a, b) => {
      const compareBirthday = getBirthdaySortValue(a?.birthday) - getBirthdaySortValue(b?.birthday);
      const compareAccountName = compareBirthdayTextValue(a?.account_name, b?.account_name);
      const compareName = compareBirthdayTextValue(a?.name, b?.name);

      if (birthdayMemberSort.key === "accountName") {
        if (compareAccountName !== 0) {
          return birthdayMemberSort.direction === "asc" ? compareAccountName : -compareAccountName;
        }
        if (compareBirthday !== 0) return compareBirthday;
        return compareName;
      }

      if (compareBirthday !== 0) {
        return birthdayMemberSort.direction === "asc" ? compareBirthday : -compareBirthday;
      }
      if (compareAccountName !== 0) return compareAccountName;
      return compareName;
    });
  }, [birthdayMemberRows, birthdayMemberSort]);

  // 문의관리 상세/목록 이동에 사용할 공개 웹 경로를 만든다.
  const buildInquiryManagePath = (inquiryId) => {
    const parsedId = Number(inquiryId);
    if (!Number.isInteger(parsedId) || parsedId <= 0) {
      return "/contact/manage";
    }

    return `/contact/manage/${parsedId}`;
  };

  // ERP 로컬 로그인 정보를 공개 웹 도메인 쿠키로 넘긴 뒤 새 탭을 연다.
  const openTheFullWebWithSession = ({ bridgePath, redirectPath }) => {
    const normalizedBridgePath =
      typeof bridgePath === "string" && bridgePath.startsWith("/") ? bridgePath : "/";
    const normalizedRedirectPath =
      typeof redirectPath === "string" && redirectPath.startsWith("/") ? redirectPath : "/";

    syncSharedAuthCookiesFromStorage();

    if (typeof document === "undefined") {
      return;
    }

    const userIdText = String(window.localStorage.getItem("user_id") || "").trim();
    const sessionIdText = String(window.localStorage.getItem("login_session_id") || "").trim();
    const webPositionText = String(window.localStorage.getItem("web_position") || "N").trim().toUpperCase() || "N";
    const positionText = String(window.localStorage.getItem("position") || "").trim();
    const departmentText = String(window.localStorage.getItem("department") || "").trim();

    if (!userIdText || !sessionIdText) {
      window.open(`${THE_FULL_WEB_BASE_URL}${normalizedRedirectPath}`, "_blank", "noopener");
      return;
    }

    const form = document.createElement("form");
    form.method = "POST";
    form.action = `${THE_FULL_WEB_BASE_URL}${normalizedBridgePath}`;
    form.target = "_blank";
    form.style.display = "none";

    [
      { name: "user_id", value: userIdText },
      { name: "session_id", value: sessionIdText },
      { name: "web_position", value: webPositionText },
      { name: "position", value: positionText },
      { name: "department", value: departmentText },
      { name: "redirect_path", value: normalizedRedirectPath },
    ].forEach(({ name, value }) => {
      const input = document.createElement("input");
      input.type = "hidden";
      input.name = name;
      input.value = value;
      form.appendChild(input);
    });

    document.body.appendChild(form);
    form.submit();
    document.body.removeChild(form);
  };

  const openInquiryManagePage = (inquiryId) => {
    // 문의답변 관리 화면으로 이동할 때 공개 웹 도메인에 세션 쿠키를 먼저 심는다.
    openTheFullWebWithSession({
      bridgePath: "/contact/manage/session",
      redirectPath: buildInquiryManagePath(inquiryId),
    });
  };

  // 문의관리 목록으로 이동할 때도 공개 웹 도메인에 세션 쿠키를 먼저 심는다.
  const openInquiryManageListPage = () => {
    openTheFullWebWithSession({
      bridgePath: "/contact/manage/session",
      redirectPath: buildInquiryManagePath(),
    });
  };

  // 홍보 게시판으로 이동할 때도 공개 웹 도메인에 세션 쿠키를 먼저 심는다.
  const openPromotionBoardPage = () => {
    openTheFullWebWithSession({
      bridgePath: "/promotion/session",
      redirectPath: "/promotion",
    });
  };

  // 설문 관리 화면으로 이동할 때도 공개 웹 도메인에 세션 쿠키를 먼저 심는다(브리지는 경로 공용).
  const openSurveyManagePage = () => {
    openTheFullWebWithSession({
      bridgePath: "/promotion/session",
      redirectPath: "/survey/manage",
    });
  };

  // ✅ 승인대기 목록 조회 (use_yn='N'만)  ※ approval_requested_* 로직 제거
  const fetchApprovePendingList = async (withLoading = false) => {
    if (DISABLE_NOTIFICATION_API) {
      setApproveRows([]);
      setApproveOrigin([]);
      if (withLoading) setApproveLoading2(false);
      return;
    }

    if (!isAdmin) return;

    try {
      if (withLoading) setApproveLoading2(true);

      // ✅ 백엔드에서 use_yn='N'만 내려주도록 맞추면 가장 깔끔합니다.
      const res = await api.get("/User/ApprovalPendingList");

      const raw =
        Array.isArray(res.data?.list) ? res.data.list :
          Array.isArray(res.data) ? res.data :
            Array.isArray(res.data?.data) ? res.data.data :
              [];

      const mapped = raw.map((r) => {
        const userId2 = pick(r, "user_id", "USER_ID", "userId");
        const userName2 = pick(r, "user_name", "USER_NAME", "userName");
        const userType = pick(r, "user_type", "USER_TYPE", "userType");
        const dept = pick(r, "department", "DEPARTMENT", "dept");
        const accId = pick(r, "account_id", "ACCOUNT_ID", "accountId");
        const accName = pick(r, "account_name", "ACCOUNT_NAME", "accountName");
        const position = pick(r, "position", "POSITION", "pos");
        const utilMemberType = pick(r, "util_member_type", "UTIL_MEMBER_TYPE", "utilMemberType");
        const useYn = String(pick(r, "use_yn", "USE_YN", "useYn") || "N").trim().toUpperCase();

        const utilLabel =
          String(utilMemberType) === "7" ? "통합" : String(utilMemberType) === "6" ? "유틸" : "통합/유틸";

        const userTypeName =
          pick(r, "user_type_name", "USER_TYPE_NAME", "userTypeName") ||
          (String(userType) === "4" ? utilLabel : getUserTypeText(userType));

        const deptOrAccountName =
          pick(r, "dept_or_account_name", "DEPT_OR_ACCOUNT_NAME", "deptOrAccountName") ||
          (accName || getDeptOrAccountText({ account_id: accId, department: dept }));

        const positionName =
          pick(r, "position_name", "POSITION_NAME", "positionName") ||
          (String(userType) === "4" ? utilLabel : getPositionText(position));

        return {
          ...r,
          user_id: userId2,
          user_name: userName2,
          user_type: userType,
          department: dept,
          account_id: accId,
          account_name: accName,
          position,
          util_member_type: utilMemberType,
          use_yn: useYn,
          user_type_name: userTypeName,
          dept_or_account_name: deptOrAccountName,
          position_name: positionName,
        };
      });

      // ✅ 핵심: use_yn === 'N'만
      const pending = mapped.filter((r) => r.use_yn === "N");

      setApproveRows(pending);
      setApproveOrigin(pending.map((r) => ({ user_id: r.user_id, use_yn: r.use_yn })));
    } catch (e) {
      console.error(e);
      setApproveRows([]);
      setApproveOrigin([]);
    } finally {
      if (withLoading) setApproveLoading2(false);
    }
  };

  // ✅ 문의 목록 조회 (answer_yn 전체)
  const fetchInquiryPendingList = async (withLoading = false) => {
    if (DISABLE_NOTIFICATION_API) {
      setInquiryPendingRows([]);
      if (withLoading) setInquiryPendingLoading(false);
      return;
    }

    if (!canViewInquiryAlert) {
      setInquiryPendingRows([]);
      return;
    }

    try {
      if (withLoading) setInquiryPendingLoading(true);

      let responseData = null;
      for (const endpoint of CONTACT_PENDING_ENDPOINTS) {
        try {
          // ERP 문의 목록 모달은 답변 여부와 상관없이 전체 목록을 조회한다.
          const res = await api.get(endpoint, { params: { answer_yn: "ALL" } });
          responseData = res.data;
          break;
        } catch (error) {
          const statusCode = Number(error?.response?.status || 0);
          if (statusCode && statusCode !== 404) {
            throw error;
          }
        }
      }

      const raw =
        Array.isArray(responseData?.list) ? responseData.list :
          Array.isArray(responseData) ? responseData :
            Array.isArray(responseData?.data) ? responseData.data :
              [];

      const mapped = raw
        .map((row) => {
          const inquiryId = Number(pick(row, "id", "ID", "inquiry_id", "INQUIRY_ID", "inquiryId"));
          if (!Number.isInteger(inquiryId) || inquiryId <= 0) {
            return null;
          }

          const answerYn = String(pick(row, "answer_yn", "ANSWER_YN", "answerYn") || "N").trim().toUpperCase();
          return {
            id: inquiryId,
            title: String(pick(row, "title", "TITLE") || "").trim(),
            business_name: String(pick(row, "business_name", "BUSINESS_NAME", "businessName") || "").trim(),
            manager_name: String(pick(row, "manager_name", "MANAGER_NAME", "managerName") || "").trim(),
            email: String(pick(row, "email", "EMAIL") || "").trim(),
            phone_number: String(pick(row, "phone_number", "PHONE_NUMBER", "phoneNumber") || "").trim(),
            answer_yn: answerYn === "Y" ? "Y" : "N",
          };
        })
        .filter(Boolean)
        .sort((beforeRow, afterRow) => {
          if (beforeRow.answer_yn !== afterRow.answer_yn) {
            return beforeRow.answer_yn === "N" ? -1 : 1;
          }
          return afterRow.id - beforeRow.id;
        });

      setInquiryPendingRows(mapped);
    } catch (error) {
      console.error("문의 답변 대기 조회 실패:", error);
      setInquiryPendingRows([]);
    } finally {
      if (withLoading) setInquiryPendingLoading(false);
    }
  };

  const openApproveDialog = async () => {
    setApproveRows([]);
    setApproveOrigin([]);
    setApproveOpen(true);
    await fetchApprovePendingList(true);
  };

  const openInquiryPendingDialog = async () => {
    setInquiryPendingRows([]);
    setInquiryPendingOpen(true);
    await fetchInquiryPendingList(true);
  };

  const openBirthdayMemberDialog = async () => {
    setBirthdayMemberSort({ key: "birthday", direction: "asc" });
    setBirthdayMemberRows([]);
    setBirthdayMemberOpen(true);
    await fetchBirthdayMemberList(true);
  };

  const changeUseYn = (userId2, value) => {
    setApproveRows((prev) =>
      prev.map((r) => (r.user_id === userId2 ? { ...r, use_yn: value } : r))
    );
  };

  const saveApprovals = async () => {
    const changed = approveRows
      .map((r) => ({ user_id: r.user_id, use_yn: String(r.use_yn ?? "N").trim().toUpperCase() }))
      .filter((cur) => {
        const org = approveOrigin.find((o) => o.user_id === cur.user_id);
        return !org || org.use_yn !== cur.use_yn;
      });

    if (!changed.length) {
      Swal.fire({ title: "알림", text: "변경된 항목이 없습니다.", icon: "info", confirmButtonText: "확인" });
      return;
    }

    try {
      const res = await api.post("/User/ApprovalSave", { list: changed, requester_id: userId });

      if (String(res?.data?.code) !== "200") {
        Swal.fire({
          title: "권한 없음",
          text: res?.data?.msg || "승인 권한이 없습니다.",
          icon: "error",
          confirmButtonText: "확인",
        });
        return;
      }

      Swal.fire({ title: "저장 완료", text: "승인 처리가 저장되었습니다.", icon: "success", confirmButtonText: "확인" });

      setApproveOpen(false);

      // ✅ 뱃지/목록 갱신
      fetchNotifications();
      fetchApprovePendingList(false);
    } catch (e) {
      console.error(e);
      Swal.fire({ title: "오류", text: "저장 중 오류가 발생했습니다.", icon: "error", confirmButtonText: "확인" });
    }
  };

  // accountissuesheettab.js 테이블 톤을 Navbar 모달 테이블에도 동일 적용
  const pendingTableBorderColor = "#cfd8e3";
  const pendingTableHeadBg = "#dbe7f5";

  const pendingTableWrapSx = {
    border: `1px solid ${pendingTableBorderColor}`,
    borderRadius: 1,
    overflow: "auto",
    background: "#fff",
  };

  const pendingTableStyle = {
    width: "100%",
    borderCollapse: "separate",
    borderSpacing: 0,
    tableLayout: "fixed",
    borderLeft: `1px solid ${pendingTableBorderColor}`,
    borderTop: `1px solid ${pendingTableBorderColor}`,
  };

  const pendingHeadCellStyle = {
    padding: "6px 8px",
    fontSize: 12,
    fontWeight: 700,
    color: "#344767",
    textAlign: "center",
    background: pendingTableHeadBg,
    whiteSpace: "nowrap",
    wordBreak: "keep-all",
    borderTop: `1px solid ${pendingTableBorderColor}`,
    borderRight: `1px solid ${pendingTableBorderColor}`,
    borderBottom: `1px solid ${pendingTableBorderColor}`,
  };

  const pendingBodyCellStyle = {
    padding: "4px 8px",
    fontSize: 12,
    textAlign: "center",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    borderRight: `1px solid ${pendingTableBorderColor}`,
    borderBottom: `1px solid ${pendingTableBorderColor}`,
    verticalAlign: "middle",
    background: "#fff",
  };
  const inquiryActionButtonSx = {
    minWidth: 92,
    minHeight: 0,
    height: 24,
    py: 0,
    px: 1,
    fontSize: 12,
    lineHeight: 1.2,
  };

  const approvalChangedAccentColor = "#d32f2f";

  const isApprovalUseYnChanged = (row) => {
    const current = String(row?.use_yn ?? "N").trim().toUpperCase();
    const original = approveOrigin.find((item) => item.user_id === row?.user_id);
    if (!original) return false;
    return current !== String(original.use_yn ?? "N").trim().toUpperCase();
  };

  const renderApprovalPendingTable = () => (
    <MDBox sx={pendingTableWrapSx}>
      <table style={pendingTableStyle}>
        <colgroup>
          <col style={{ width: 96 }} />
          <col style={{ width: 96 }} />
          <col style={{ width: 110 }} />
          <col style={{ width: 200 }} />
          <col style={{ width: 110 }} />
          <col style={{ width: 110 }} />
        </colgroup>
        <thead>
          <tr>
            <th style={pendingHeadCellStyle}>아이디</th>
            <th style={pendingHeadCellStyle}>성명</th>
            <th style={pendingHeadCellStyle}>구분</th>
            <th style={pendingHeadCellStyle}>부서/고객사</th>
            <th style={pendingHeadCellStyle}>직책</th>
            <th style={pendingHeadCellStyle}>승인여부</th>
          </tr>
        </thead>
        <tbody>
          {(approveRows || []).map((row) => {
            const useYnChanged = isApprovalUseYnChanged(row);
            return (
              <tr key={row.user_id}>
                <td style={pendingBodyCellStyle}>{row.user_id || "-"}</td>
                <td style={pendingBodyCellStyle}>{row.user_name || "-"}</td>
                <td style={pendingBodyCellStyle}>{row.user_type_name || "-"}</td>
                <td style={pendingBodyCellStyle} title={row.dept_or_account_name || "-"}>
                  {row.dept_or_account_name || "-"}
                </td>
                <td style={pendingBodyCellStyle}>{row.position_name || "-"}</td>
                <td style={pendingBodyCellStyle}>
                  <Select
                    size="small"
                    value={String(row.use_yn ?? "N").trim().toUpperCase()}
                    onChange={(e) => changeUseYn(row.user_id, e.target.value)}
                    displayEmpty
                    sx={{
                      height: 30,
                      minWidth: 70,
                      backgroundColor: "#f1f3f5",
                      "& .MuiOutlinedInput-notchedOutline": {
                        border: useYnChanged ? `1px solid ${approvalChangedAccentColor}` : "none !important",
                      },
                      "&:hover .MuiOutlinedInput-notchedOutline": {
                        border: useYnChanged ? `1px solid ${approvalChangedAccentColor}` : "none !important",
                      },
                      "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                        border: useYnChanged ? `1px solid ${approvalChangedAccentColor}` : "none !important",
                      },
                      "& .MuiSelect-select": {
                        fontSize: 12,
                        fontWeight: 700,
                        minHeight: "25px !important",
                        height: "25px",
                        padding: "0 26px 0 10px !important",
                        boxSizing: "border-box",
                        display: "flex !important",
                        alignItems: "center",
                        justifyContent: "center",
                        textAlign: "center",
                        lineHeight: 1,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        color: useYnChanged ? approvalChangedAccentColor : "#495057",
                      },
                    }}
                  >
                    <MenuItem value="N">N</MenuItem>
                    <MenuItem value="Y">Y</MenuItem>
                  </Select>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </MDBox>
  );

  const renderInquiryPendingTable = () => (
    <MDBox sx={pendingTableWrapSx}>
      <table style={pendingTableStyle}>
        <colgroup>
          <col style={{ width: 70 }} />
          <col style={{ width: 260 }} />
          <col style={{ width: 160 }} />
          <col style={{ width: 130 }} />
          <col style={{ width: 220 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: 130 }} />
        </colgroup>
        <thead>
          <tr>
            <th style={pendingHeadCellStyle}>NO</th>
            <th style={pendingHeadCellStyle}>제목</th>
            <th style={pendingHeadCellStyle}>업장명</th>
            <th style={pendingHeadCellStyle}>담당자</th>
            <th style={pendingHeadCellStyle}>이메일</th>
            <th style={pendingHeadCellStyle}>연락처</th>
            <th style={pendingHeadCellStyle}>문의답변</th>
          </tr>
        </thead>
        <tbody>
          {(inquiryPendingRows || []).map((row) => (
            <tr key={row.id}>
              <td style={pendingBodyCellStyle}>{row.id}</td>
              <td
                style={{
                  ...pendingBodyCellStyle,
                  textAlign: "left",
                  paddingLeft: "10px",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
                title={row.title || "-"}
              >
                {row.title || "-"}
              </td>
              <td style={pendingBodyCellStyle} title={row.business_name || "-"}>
                {row.business_name || "-"}
              </td>
              <td style={pendingBodyCellStyle} title={row.manager_name || "-"}>
                {row.manager_name || "-"}
              </td>
              <td style={pendingBodyCellStyle} title={row.email || "-"}>
                {row.email || "-"}
              </td>
              <td style={pendingBodyCellStyle} title={row.phone_number || "-"}>
                {row.phone_number || "-"}
              </td>
              <td style={pendingBodyCellStyle}>
                {row.answer_yn === "Y" ? (
                  <MDBox
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: "#dff3e0",
                      color: "#1b5e20",
                      borderRadius: "6px",
                      fontSize: 12,
                      fontWeight: 700,
                      px: 1.5,
                      py: 0.3,
                      whiteSpace: "nowrap",
                      minWidth: 72,
                    }}
                  >
                    답변 완료
                  </MDBox>
                ) : (
                  <MDButton
                    variant="outlined"
                    color="info"
                    size="small"
                    onClick={() => openInquiryManagePage(row.id)}
                    sx={inquiryActionButtonSx}
                  >
                    <MDBox component="span" color="inherit" sx={{ transform: "translateY(1px)" }}>
                      문의답변
                    </MDBox>
                  </MDButton>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </MDBox>
  );

  const renderBirthdayMemberTable = () => (
    <MDBox sx={pendingTableWrapSx}>
      <table style={pendingTableStyle}>
        <colgroup>
          <col style={{ width: 70 }} />
          <col style={{ width: 220 }} />
          <col style={{ width: 140 }} />
          <col style={{ width: 120 }} />
        </colgroup>
        <thead>
          <tr>
            <th style={pendingHeadCellStyle}>NO</th>
            <th
              style={{ ...pendingHeadCellStyle, cursor: "pointer", userSelect: "none" }}
              onClick={() => toggleBirthdayMemberSort("accountName")}
            >
              {`업장명${getBirthdaySortDirectionMark(birthdayMemberSort, "accountName")}`}
            </th>
            <th style={pendingHeadCellStyle}>성명</th>
            <th
              style={{ ...pendingHeadCellStyle, cursor: "pointer", userSelect: "none" }}
              onClick={() => toggleBirthdayMemberSort("birthday")}
            >
              {`생일${getBirthdaySortDirectionMark(birthdayMemberSort, "birthday")}`}
            </th>
          </tr>
        </thead>
        <tbody>
          {(sortedBirthdayMemberRows || []).map((row, index) => (
            <tr key={row.member_id || `${row.account_id || "account"}-${row.name || index}`}>
              <td style={pendingBodyCellStyle}>{index + 1}</td>
              <td style={pendingBodyCellStyle} title={row.account_name || "-"}>
                {row.account_name || "-"}
              </td>
              <td style={pendingBodyCellStyle} title={row.name || "-"}>
                {row.name || "-"}
              </td>
              <td style={pendingBodyCellStyle}>{row.birthday || "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </MDBox>
  );

  // ------------------ 기존 Navbar 로직 ------------------
  useEffect(() => {
    setNavbarType(fixedNavbar ? "sticky" : "static");

    function handleTransparentNavbar() {
      setTransparentNavbar(dispatch, (fixedNavbar && window.scrollY === 0) || !fixedNavbar);
    }

    window.addEventListener("scroll", handleTransparentNavbar);
    handleTransparentNavbar();

    return () => window.removeEventListener("scroll", handleTransparentNavbar);
  }, [dispatch, fixedNavbar]);

  useEffect(() => {
    const name = (localStorage.getItem("user_name") || "").trim();
    setUserName(name);
    const pn = (localStorage.getItem("position_name") || "").trim();
    setPositionName(pn);
  }, []);

  useEffect(() => {
    fetchNotifications();
    fetchElectronicPaymentNotifications();
    fetchEvaluationNotifications();
    if (isAdmin) fetchApprovePendingList(false);
    fetchInquiryPendingList(false);
    fetchBirthdayMemberList(false);
  }, [canViewInquiryAlert]);

  useEffect(() => {
    const syncRead = (event) => {
      if (event?.key && event.key !== recruitmentReadStorageKey) return;
      setRecruitmentJoinRead(readRecruitmentJoinNotifications(recruitmentReadStorageKey));
    };
    syncRead();
    window.addEventListener("storage", syncRead);
    window.addEventListener(recruitmentReadEvent, syncRead);
    return () => {
      window.removeEventListener("storage", syncRead);
      window.removeEventListener(recruitmentReadEvent, syncRead);
    };
  }, [recruitmentReadStorageKey]);

  useEffect(() => {
    fetchRecruitmentJoinCounts();
  }, [canViewRecruitmentJoinAlert, userId]);

  useEffect(() => {
    // ✅ 주기적 폴링: 탭이 보일 때만 승인대기/문의답변대기/알림 리스트 갱신
    const intervalId = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      fetchNotifications();
      fetchElectronicPaymentNotifications();
      fetchEvaluationNotifications();
      fetchRecruitmentJoinCounts();
      if (isAdmin) fetchApprovePendingList(false);
      fetchInquiryPendingList(false);
      fetchBirthdayMemberList(false);
    }, NOTIF_POLL_MS);

    return () => clearInterval(intervalId);
  }, [canViewInquiryAlert, isAdmin, canViewRecruitmentJoinAlert, userId]);

  // 상태별 건수와 확인 여부를 구분할 수 있는 직원별 식별값을 조회합니다.
  const fetchRecruitmentJoinCounts = async () => {
    if (DISABLE_NOTIFICATION_API || !canViewRecruitmentJoinAlert || !userId) {
      setRecruitmentJoinCounts([]);
      return;
    }
    try {
      const res = await api.get("/Operate/AccountRecJoinTodayCounts", { params: { user_id: userId } });
      const rows = Array.isArray(res.data) ? res.data : [];
      setRecruitmentJoinCounts(
        rows.filter((row) => ["D", "Y"].includes(row?.use_yn) && Number(row.join_count) > 0)
      );
    } catch (e) {
      console.error("오늘 실입사 알림 조회 실패:", e);
      setRecruitmentJoinCounts([]);
    }
  };

  const markRecruitmentJoinRead = ({ join_date: date, join_keys: keys }) => {
    if (!date || !Array.isArray(keys)) return;
    const stored = readRecruitmentJoinNotifications(recruitmentReadStorageKey);
    const previous = stored?.date === date ? stored.keys : [];
    const current =
      recruitmentJoinRead?.storageKey === recruitmentReadStorageKey && recruitmentJoinRead.date === date
        ? recruitmentJoinRead.keys
        : [];
    const next = { date, keys: [...new Set([...previous, ...current, ...keys])] };
    setRecruitmentJoinRead({ ...next, storageKey: recruitmentReadStorageKey });
    try {
      localStorage.setItem(recruitmentReadStorageKey, JSON.stringify(next));
      window.dispatchEvent(new Event(recruitmentReadEvent));
    } catch {
      // 브라우저 저장이 막혀도 현재 화면의 알림은 내려갑니다.
    }
  };

  const fetchNotifications = async () => {
    if (DISABLE_NOTIFICATION_API) {
      setNotifications([]);
      setNotifLoading(false);
      return;
    }

    if (!userId) {
      setNotifications([]);
      return;
    }

    try {
      setNotifLoading(true);
      const res = await api.get("/User/ContractEndAccountList", { params: { user_id: userId } });
      setNotifications(res.data || []);
    } catch (e) {
      console.error("알림 조회 실패:", e);
      setNotifications([]);
    } finally {
      setNotifLoading(false);
    }
  };

  const fetchBirthdayMemberList = async (withLoading = false) => {
    if (DISABLE_NOTIFICATION_API) {
      setBirthdayMemberRows([]);
      if (withLoading) setBirthdayMemberLoading(false);
      return;
    }

    if (!userId) {
      setBirthdayMemberRows([]);
      return;
    }

    try {
      if (withLoading) setBirthdayMemberLoading(true);

      const res = await api.get("/User/BirthdayMemberList", { params: { user_id: userId } });
      const raw =
        Array.isArray(res.data?.list) ? res.data.list :
          Array.isArray(res.data) ? res.data :
            Array.isArray(res.data?.data) ? res.data.data :
              [];

      const mapped = raw
        .map((row) => ({
          member_id: pick(row, "member_id", "MEMBER_ID", "memberId"),
          account_id: pick(row, "account_id", "ACCOUNT_ID", "accountId"),
          account_name: String(pick(row, "account_name", "ACCOUNT_NAME", "accountName") || "").trim(),
          name: String(pick(row, "name", "NAME") || "").trim(),
          birthday: String(pick(row, "birthday", "BIRTHDAY", "birthday_md", "BIRTHDAY_MD") || "").trim(),
        }))
        .filter((row) => row.member_id || row.account_name || row.name || row.birthday);

      setBirthdayMemberRows(mapped);
    } catch (error) {
      console.error("이달 생일자 조회 실패:", error);
      setBirthdayMemberRows([]);
    } finally {
      if (withLoading) setBirthdayMemberLoading(false);
    }
  };

  const fetchElectronicPaymentNotifications = async () => {
    if (DISABLE_NOTIFICATION_API) {
      setElectronicPaymentNotifications([]);
      return;
    }

    if (!userId) {
      setElectronicPaymentNotifications([]);
      return;
    }

    try {
      const res = await api.get("/HeadOffice/ElectronicPaymentNotificationList", {
        params: { user_id: userId },
      });
      setElectronicPaymentNotifications(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      console.error("전자결재 알림 조회 실패:", e);
      setElectronicPaymentNotifications([]);
    }
  };

  useEffect(() => {
    // 상세 모달에서 결재/반려 저장 완료 시 알림을 즉시 다시 읽는다.
    const handleElectronicPaymentNotifRefresh = () => {
      fetchElectronicPaymentNotifications();
    };

    window.addEventListener("electronic-payment-notification-refresh", handleElectronicPaymentNotifRefresh);
    return () => {
      window.removeEventListener("electronic-payment-notification-refresh", handleElectronicPaymentNotifRefresh);
    };
  }, []);

  // KPI 평가 알림 조회 (팀장확인요청 / 인사팀장확인요청 / 확인완료)
  const fetchEvaluationNotifications = async () => {
    if (DISABLE_NOTIFICATION_API || !userId) {
      setEvaluationNotifications([]);
      return;
    }
    try {
      const res = await api.get("/HeadOffice/EvaluationNotificationList", {
        params: { user_id: userId },
      });
      setEvaluationNotifications(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      console.error("KPI 평가 알림 조회 실패:", e);
      setEvaluationNotifications([]);
    }
  };

  // KPI 평가 알림 읽음 처리 ('확인완료' 타입만 user_read_dt 갱신 → 목록에서 제거)
  const markEvaluationNotificationRead = async (idx, notifyType) => {
    if (notifyType !== "확인완료") return;
    const idxText = String(idx ?? "").trim();
    const loginUserId = String(userId ?? "").trim();
    if (!idxText || !loginUserId) return;
    try {
      await api.post("/HeadOffice/EvaluationNotificationReadSave", {
        idx: idxText,
        user_id: loginUserId,
        notify_type: notifyType,
      });
      setEvaluationNotifications((prev) =>
        (prev || []).filter((row) => !(String(row?.idx) === idxText && row?.notify_type === notifyType))
      );
    } catch (e) {
      console.error("KPI 평가 알림 읽음 처리 실패:", e);
    }
  };

  // KPI 평가 관리 탭으로 이동 (idx가 있으면 해당 문서 자동 오픈)
  const goEvaluationManage = (idx) => {
    navigate("/humanresource/evaluation", {
      state: { activeTab: 1, openEvalIdx: idx ?? null },
    });
  };

  const markElectronicPaymentNotificationRead = async (paymentId, notifyType) => {
    const paymentIdText = String(paymentId ?? "").trim();
    const notifyTypeText = String(notifyType ?? "").trim();
    const loginUserId = String(userId ?? "").trim();

    if (!paymentIdText || !loginUserId) return;
    if (notifyTypeText !== "승인" && notifyTypeText !== "반려") return;

    try {
      await api.post("/HeadOffice/ElectronicPaymentNotificationReadSave", {
        payment_id: paymentIdText,
        user_id: loginUserId,
        notify_type: notifyTypeText,
      });
      // 결재요청 알림은 기존처럼 유지하고, 승인/반려 알림만 즉시 숨긴다.
      setElectronicPaymentNotifications((prev) =>
        (prev || []).filter((row) => {
          const rowPaymentId = String(row?.payment_id ?? "").trim();
          const rowNotifyType = String(row?.notify_type ?? "").trim();
          return !(rowPaymentId === paymentIdText && rowNotifyType === notifyTypeText);
        })
      );
    } catch (e) {
      console.error("전자결재 알림 읽음 처리 실패:", e);
    }
  };

  const goElectronicPaymentManage = (paymentId) => {
    const params = new URLSearchParams();
    params.set("tab", "1");
    if (paymentId != null && String(paymentId).trim() !== "") {
      params.set("payment_id", String(paymentId).trim());
    }
    // 같은 문서를 연속 클릭해도 상세 오픈 effect가 다시 실행되도록 토큰 추가
    params.set("open_ts", String(Date.now()));
    navigate(`/electronicpaymentmanager?${params.toString()}`);
  };

  const handleOpenMenu = async (event) => {
    setOpenMenu(event.currentTarget);
    fetchNotifications();
    fetchElectronicPaymentNotifications();
    fetchEvaluationNotifications();
    fetchRecruitmentJoinCounts();
    if (isAdmin) fetchApprovePendingList(false);
    fetchInquiryPendingList(false);
    fetchBirthdayMemberList(false);
  };

  const handleCloseMenu = () => setOpenMenu(null);

  // ✅ mini일 때만 “펼치기” 버튼 보이게
  const showSidenavToggle = Boolean(showMenuButtonWhenMini && miniSidenav);
  const handleToggleSidenav = () => setMiniSidenav(dispatch, !miniSidenav);

  const iconsStyle = { color: "#fff" };

  // 종 아이콘 배지에는 확인이 필요한 알림 건수를 합산합니다.
  const totalBadgeCount =
    electronicPaymentNotifCount +
    evaluationNotifCount +
    recruitmentJoinNotifCount +
    inquiryPendingCount +
    (isAdmin ? pendingCount : 0);

  // 확인이 필요한 알림이 있으면 배지를 강조합니다.
  const shouldBlinkNotificationBadge =
    (isAdmin && pendingCount > 0) ||
    inquiryPendingCount > 0 ||
    electronicPaymentNotifCount > 0 ||
    evaluationNotifCount > 0 ||
    recruitmentJoinNotifCount > 0;

  const renderMenu = () => {
    const showPromotionSection = canViewPromotionAlert;
    const showInquirySection = canViewInquiryAlert && (shouldAlwaysShowInquirySection || inquiryPendingCount > 0);
    const showSurveySection = canViewSurveyManage;
    const showHomepageSection = showInquirySection || showPromotionSection || showSurveySection;
    const showElectronicPaymentSection = electronicPaymentNotifCount > 0;
    const showEvaluationSection = evaluationNotifCount > 0;
    const showRecruitmentJoinSection = recruitmentJoinNotifCount > 0;
    const showApprovalSection = isAdmin && pendingCount > 0;
    const showBirthdaySection = birthdayMemberCount > 0;
    const showContractSection = notifications.length > 0;
    const hasAnyMenuItems =
      showHomepageSection ||
      showElectronicPaymentSection ||
      showEvaluationSection ||
      showRecruitmentJoinSection ||
      showApprovalSection ||
      showBirthdaySection ||
      showContractSection;

    return (
      <Menu
        anchorEl={openMenu}
        anchorReference={null}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        open={Boolean(openMenu)}
        onClose={handleCloseMenu}
        sx={{
          mt: 1,
          "& .MuiPaper-root": {
            backgroundColor: "#2F557A",
            backgroundImage: "none",
            color: "#fff",
            borderRadius: "12px",
            minWidth: 260,
            border: "1px solid rgba(255,255,255,0.18)",
          },
          "& .MuiBackdrop-root": { backgroundColor: "transparent" },
        }}
      >
        {/* 더채움 홈페이지 알림 영역(문의 답변·홍보 게시글·설문 관리 이동) */}
        {showHomepageSection && (
          <>
            <MDBox px={2} pt={1} pb={0.5}>
              <MDTypography variant="button" fontSize="0.72rem" sx={{ fontWeight: 700, color: "text.primary" }}>
                더채움 홈페이지
              </MDTypography>
            </MDBox>

            {showInquirySection && (
              <MDBox
                sx={{
                  cursor: "pointer",
                  "&:hover": { backgroundColor: "rgba(0,0,0,0.04)" },
                  borderRadius: "10px",
                }}
                onClick={async () => {
                  handleCloseMenu();
                  await openInquiryPendingDialog();
                }}
              >
                <NotificationItem
                  icon={<ArrowRightIcon sx={{ color: "#fff" }} />}
                  title={inquiryMenuItemTitle}
                />
              </MDBox>
            )}

            {showPromotionSection && (
              <MDBox
                sx={{
                  cursor: "pointer",
                  "&:hover": { backgroundColor: "rgba(0,0,0,0.04)" },
                  borderRadius: "10px",
                }}
                onClick={() => {
                  handleCloseMenu();
                  openPromotionBoardPage();
                }}
              >
                <NotificationItem
                  icon={<ArrowRightIcon sx={{ color: "#fff" }} />}
                  title={promotionMenuItemTitle}
                />
              </MDBox>
            )}

            {showSurveySection && (
              <MDBox
                sx={{
                  cursor: "pointer",
                  "&:hover": { backgroundColor: "rgba(0,0,0,0.04)" },
                  borderRadius: "10px",
                }}
                onClick={() => {
                  handleCloseMenu();
                  openSurveyManagePage();
                }}
              >
                <NotificationItem
                  icon={<ArrowRightIcon sx={{ color: "#fff" }} />}
                  title={surveyMenuItemTitle}
                />
              </MDBox>
            )}

            <Divider sx={{ mx: 2, my: 0.8, opacity: 0.7 }} />
          </>
        )}

        {showRecruitmentJoinSection && (
          <>
            <MDBox px={2} pt={1} pb={0.5}>
              <MDTypography variant="button" fontSize="0.72rem" sx={{ fontWeight: 700, color: "text.primary" }}>
                입사 알림
              </MDTypography>
            </MDBox>

            <NotificationItem
              icon={<ArrowRightIcon sx={{ color: "#fff" }} />}
              title={`채용 인원 ${recruitmentJoinNotifCount}명`}
              onClick={() => {
                markRecruitmentJoinRead({
                  join_date: unreadRecruitmentJoinCounts[0].join_date,
                  join_keys: unreadRecruitmentJoinCounts.flatMap((row) => row.join_keys ?? []),
                });
                handleCloseMenu();
                navigate("/fieldstaff2?recruitmentStatus=all&joinToday=Y");
              }}
            />

            <Divider sx={{ mx: 2, my: 0.8, opacity: 0.7 }} />
          </>
        )}

        {showEvaluationSection && (
          <>
            <MDBox px={2} pt={1} pb={0.5}>
              <MDTypography variant="button" fontSize="0.72rem" sx={{ fontWeight: 700, color: "text.primary" }}>
                KPI 평가 알림
              </MDTypography>
            </MDBox>

            {evaluationNotifications.map((n, nIdx) => (
              <MDBox
                key={`eval-${n.idx || "eval"}-${nIdx}`}
                sx={{ "&:hover": { backgroundColor: "rgba(255,255,255,0.10)" }, borderRadius: "10px" }}
              >
                <NotificationItem
                  icon={<ArrowRightIcon sx={{ color: "#fff" }} />}
                  title={n.notify_message || "KPI 평가 알림"}
                  onClick={async () => {
                    handleCloseMenu();
                    await markEvaluationNotificationRead(n.idx, n.notify_type);
                    goEvaluationManage(n.idx);
                  }}
                />
              </MDBox>
            ))}

            <Divider sx={{ mx: 2, my: 0.8, opacity: 0.7 }} />
          </>
        )}

        {showElectronicPaymentSection && (
          <>
            <MDBox px={2} pt={1} pb={0.5}>
              <MDTypography variant="button" fontSize="0.72rem" sx={{ fontWeight: 700, color: "text.primary" }}>
                전자결재 알림
              </MDTypography>
            </MDBox>

            {electronicPaymentNotifications.map((n, idx) => (
              <MDBox
                key={`${n.payment_id || "payment"}-${idx}`}
                sx={{ "&:hover": { backgroundColor: "rgba(255,255,255,0.10)" }, borderRadius: "10px" }}
              >
                <NotificationItem
                  icon={<ArrowRightIcon sx={{ color: "#fff" }} />}
                  title={n.notify_message || "전자결재 알림"}
                  onClick={async () => {
                    handleCloseMenu();
                    await markElectronicPaymentNotificationRead(n.payment_id, n.notify_type);
                    goElectronicPaymentManage(n.payment_id);
                  }}
                />
              </MDBox>
            ))}

            <Divider sx={{ mx: 2, my: 0.8, opacity: 0.7 }} />
          </>
        )}

        {showApprovalSection && (
          <>
            <MDBox px={2} pt={1} pb={0.5}>
              <MDTypography variant="button" fontSize="0.72rem" sx={{ fontWeight: 700, color: "text.primary" }}>
                사용자 승인 대기
              </MDTypography>
            </MDBox>

            <MDBox
              sx={{
                cursor: "pointer",
                "&:hover": { backgroundColor: "rgba(0,0,0,0.04)" },
                borderRadius: "10px",
              }}
              onClick={async () => {
                handleCloseMenu();
                await openApproveDialog();
              }}
            >
              <NotificationItem
                icon={<ArrowRightIcon sx={{ color: "#fff" }} />}
                title={`사용자 승인 대기 목록 (${pendingCount})`}
              />
            </MDBox>

            <Divider sx={{ mx: 2, my: 0.8, opacity: 0.7 }} />
          </>
        )}

        {showBirthdaySection && (
          <>
            <MDBox px={2} pt={1} pb={0.5}>
              <MDTypography variant="button" fontSize="0.72rem" sx={{ fontWeight: 700, color: "text.primary" }}>
                {`${currentMonthText}의 생일자 알림`}
              </MDTypography>
            </MDBox>

            <MDBox
              sx={{
                cursor: "pointer",
                "&:hover": { backgroundColor: "rgba(0,0,0,0.04)" },
                borderRadius: "10px",
              }}
              onClick={async () => {
                handleCloseMenu();
                await openBirthdayMemberDialog();
              }}
            >
              <NotificationItem
                icon={<ArrowRightIcon sx={{ color: "#fff" }} />}
                title={`${currentMonthText}의 생일자 목록 (${birthdayMemberCount})`}
              />
            </MDBox>

            <Divider sx={{ mx: 2, my: 0.8, opacity: 0.7 }} />
          </>
        )}

        {showContractSection && (
          <MDBox px={2} pt={1} pb={0.5}>
            <MDTypography variant="button" fontSize="0.72rem" sx={{ fontWeight: 700, color: "text.primary" }}>
              계약 만료 예정 업장
            </MDTypography>
          </MDBox>
        )}

        {showContractSection && notifLoading && (
          <MDBox px={2} py={1}>
            <MDTypography variant="button" fontSize="0.7rem" sx={{ color: "#fff" }}>
              알림을 불러오는 중입니다...
            </MDTypography>
          </MDBox>
        )}

        {!notifLoading && !hasAnyMenuItems && (
          <MDBox px={2} py={1}>
            <MDTypography variant="button" fontSize="0.7rem" color="text">
              새로운 알림이 없습니다.
            </MDTypography>
          </MDBox>
        )}

        {!notifLoading &&
          notifications.map((n, idx) => (
            <MDBox
              key={n.id || n.account_id || idx}
              sx={{ "&:hover": { backgroundColor: "rgba(255,255,255,0.10)" }, borderRadius: "10px" }}
            >
              <NotificationItem
                icon={<ArrowRightIcon sx={{ color: "#fff" }} />}
                title={n.title || n.message || `${n.account_name}(${n.contract_end})` || "알림"}
              />
            </MDBox>
          ))}
      </Menu>
    );
  };

  return (
    <>
      <AppBar
        position={absolute ? "absolute" : navbarType}
        color="inherit"
        sx={(theme2) => ({
          ...navbar(theme2, { transparentNavbar, absolute, light, darkMode }),
          backgroundColor: "#2F557A",
          backgroundImage: "none",
          paddingTop: 0,
          paddingBottom: 0,
          minHeight: NAVBAR_H,
          height: NAVBAR_H,
          "& .MuiToolbar-root": {
            minHeight: NAVBAR_H,
            height: NAVBAR_H,
            paddingTop: 0,
            paddingBottom: 0,
          },
          "@media (min-width:600px)": {
            minHeight: NAVBAR_H,
            height: NAVBAR_H,
            "& .MuiToolbar-root": { minHeight: NAVBAR_H, height: NAVBAR_H },
          },
        })}
      >
        <Toolbar
          variant="dense"
          disableGutters
          sx={(theme2) => ({
            ...navbarContainer(theme2),
            minHeight: NAVBAR_H,
            height: NAVBAR_H,
            paddingTop: 0,
            paddingBottom: 0,
            paddingLeft: theme2.spacing(1.5),
            paddingRight: theme2.spacing(1.5),
            flexWrap: "nowrap",
            // 모바일/태블릿에서는 햄버거(좌)와 우측 아이콘 영역이 한 줄로 유지되도록 강제
            ...(isMdDown || isMobileLandscape
              ? {
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }
              : {}),
            "@media (min-width:600px)": { minHeight: NAVBAR_H, height: NAVBAR_H },
          })}
        >
          {/* ✅ 왼쪽 */}
          <MDBox display="flex" alignItems="center" gap={1} sx={{ flex: 1, minWidth: 0 }}>
            {showSidenavToggle && (
              <IconButton
                size="small"
                onClick={handleToggleSidenav}
                sx={{
                  color: "white",
                  border: "2px solid rgba(255,255,255,0.6)",
                  borderRadius: "8px",
                  padding: "4px",
                  flex: "0 0 auto",
                }}
              >
                <Icon fontSize="small" sx={{ color: "white" }}>
                  menu_open
                </Icon>
              </IconButton>
            )}

            {!!title && (
              <MDTypography
                variant="button"
                fontWeight="bold"
                fontSize="16px"
                sx={{
                  color: "#fff",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {title}
              </MDTypography>
            )}
          </MDBox>

          {/* ✅ 오른쪽 */}
          {isMini || !shouldShowRightArea ? null : (
            <MDBox
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                flex: "0 0 auto",
                whiteSpace: "nowrap",
                flexWrap: "nowrap",
                gap: 0.5,
                minWidth: 0,
              }}
            >
              {userName && (
                <MDTypography
                  variant="caption"
                  sx={{
                    color: "rgba(255,255,255,0.92)",
                    fontWeight: 500,
                    letterSpacing: "-0.2px",
                    lineHeight: 1.1,
                    textAlign: "right",
                    mr: 0.5,
                  }}
                >
                  {userName}
                  <br />
                  {position_name}
                </MDTypography>
              )}

              <MDBox
                sx={{
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "nowrap",
                  whiteSpace: "nowrap",
                  gap: 0.25,
                }}
              >
                <IconButton
                  sx={{ ...navbarIconButton, color: "#fff" }}
                  size="medium"
                  disableRipple
                  onClick={() => setOpenProfile(true)}
                >
                  <Icon sx={iconsStyle}>account_circle</Icon>
                </IconButton>

                <IconButton
                  size="medium"
                  disableRipple
                  sx={{ ...navbarIconButton, color: "#fff" }}
                  aria-label="알림"
                  aria-controls="notification-menu"
                  aria-haspopup="true"
                  onClick={handleOpenMenu}
                >
                  <Badge
                    badgeContent={totalBadgeCount}
                    color="error"
                    max={99}
                    invisible={totalBadgeCount === 0}
                    sx={{
                      "& .MuiBadge-badge:not(.MuiBadge-invisible)": {
                        transform: "translate(60%, -34%)",
                        ...(shouldBlinkNotificationBadge
                          ? {
                            animation: "approveBlink 1.1s infinite",
                            boxShadow: "0 0 0 0 rgba(255,255,255,0.0)",
                          }
                          : {}),
                      },
                      "@keyframes approveBlink": {
                        "0%": { opacity: 1, boxShadow: "0 0 0 0 rgba(255,255,255,0.0)" },
                        "50%": { opacity: 0.9, boxShadow: "0 0 10px 2px rgba(255,255,255,0.55)" },
                        "100%": { opacity: 1, boxShadow: "0 0 0 0 rgba(255,255,255,0.0)" },
                      },
                    }}
                  >
                    <Icon sx={iconsStyle}>notifications</Icon>
                  </Badge>
                </IconButton>

                {renderMenu()}
              </MDBox>
            </MDBox>
          )}
        </Toolbar>
      </AppBar>

      <UserProfileModal open={openProfile} onClose={() => setOpenProfile(false)} />

      {/* ✅ 승인대기 Dialog: Navbar에만 1개 */}
      <Dialog open={approveOpen} onClose={() => setApproveOpen(false)} fullWidth maxWidth="lg">
        <DialogTitle sx={{ fontWeight: 800 }}>사용자 승인 대기 목록</DialogTitle>

        <DialogContent dividers sx={{ p: 2 }}>
          {approveLoading2 ? (
            <MDTypography variant="caption" color="text" sx={{ opacity: 0.7 }}>
              불러오는 중...
            </MDTypography>
          ) : approveRows?.length ? (
            renderApprovalPendingTable()
          ) : (
            <MDTypography variant="caption" color="text" sx={{ opacity: 0.7 }}>
              승인 대기 사용자가 없습니다.
            </MDTypography>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 2, py: 1.5 }}>
          <MDButton variant="outlined" color="secondary" onClick={() => setApproveOpen(false)}>
            닫기
          </MDButton>
          <MDButton color="info" onClick={saveApprovals} disabled={approveLoading2 || !approveRows?.length}>
            저장
          </MDButton>
        </DialogActions>
      </Dialog>

      {/* ✅ 문의 목록 Dialog: Navbar에만 1개 */}
      <Dialog open={inquiryPendingOpen} onClose={() => setInquiryPendingOpen(false)} fullWidth maxWidth="xl">
        <DialogTitle sx={{ px: 2, py: 1.5 }}>
          <MDBox display="flex" alignItems="center" justifyContent="space-between" gap={1}>
            <MDTypography variant="h6" fontWeight="bold">
              문의 목록
            </MDTypography>
            <MDButton
              color="info"
              size="small"
              onClick={openInquiryManageListPage}
              sx={{
                ...inquiryActionButtonSx,
                color: "#ffffff !important",
              }}
            >
              문의관리
            </MDButton>
          </MDBox>
        </DialogTitle>

        <DialogContent dividers sx={{ p: 2 }}>
          {inquiryPendingLoading ? (
            <MDTypography variant="caption" color="text" sx={{ opacity: 0.7 }}>
              불러오는 중...
            </MDTypography>
          ) : inquiryPendingRows?.length ? (
            renderInquiryPendingTable()
          ) : (
            <MDTypography variant="caption" color="text" sx={{ opacity: 0.7 }}>
              문의 내역이 없습니다.
            </MDTypography>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 2, py: 1.5 }}>
          <MDButton variant="outlined" color="secondary" onClick={() => setInquiryPendingOpen(false)}>
            닫기
          </MDButton>
        </DialogActions>
      </Dialog>

      <Dialog open={birthdayMemberOpen} onClose={() => setBirthdayMemberOpen(false)} fullWidth maxWidth="md">
        <DialogTitle sx={{ fontWeight: 800 }}>{`${currentMonthText}의 생일자 목록`}</DialogTitle>

        <DialogContent dividers sx={{ p: 2 }}>
          {birthdayMemberLoading ? (
            <MDTypography variant="caption" color="text" sx={{ opacity: 0.7 }}>
              불러오는 중...
            </MDTypography>
          ) : birthdayMemberRows?.length ? (
            renderBirthdayMemberTable()
          ) : (
            <MDTypography variant="caption" color="text" sx={{ opacity: 0.7 }}>
              {`${currentMonthText}의 생일자가 없습니다.`}
            </MDTypography>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 2, py: 1.5 }}>
          <MDButton variant="outlined" color="secondary" onClick={() => setBirthdayMemberOpen(false)}>
            닫기
          </MDButton>
        </DialogActions>
      </Dialog>
    </>
  );
}

DashboardNavbar.defaultProps = {
  absolute: false,
  light: false,
  isMini: false,
  title: "",
  showMenuButtonWhenMini: true,
};

DashboardNavbar.propTypes = {
  absolute: PropTypes.bool,
  light: PropTypes.bool,
  isMini: PropTypes.bool,
  title: PropTypes.string,
  showMenuButtonWhenMini: PropTypes.bool,
};

export default DashboardNavbar;
