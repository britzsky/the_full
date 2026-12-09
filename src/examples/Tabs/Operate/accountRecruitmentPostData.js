import { useEffect, useState } from "react";
import api from "api/api";
import Swal from "sweetalert2";
import { extractRows } from "utils/recruitmentScreenShared";
import { useManagementRows } from "utils/recruitmentManagementData";

// 공고 목록과 팝업 선택 목록(업장·근무체계)을 관리하는 훅
export default function useAccountRecruitmentPostData() {
  const data = useManagementRows("/Operate/RecruitmentPosts");
  // 팝업의 업장·근무체계 선택 목록
  const [accounts, setAccounts] = useState([]);
  const [workSystems, setWorkSystems] = useState([]);
  // 선택 목록을 다시 조회할 때 올리는 번호
  const [lookupVersion, setLookupVersion] = useState(0);

  // 업장·근무체계 선택 목록 조회
  useEffect(() => {
    let active = true;
    // 업장 목록(거래처 구분 0)과 근무체계 목록을 함께 조회
    Promise.all([
      api.get("/Account/AccountList", { params: { account_type: "0" } }),
      api.get("/Operate/AccountMemberWorkSystemList"),
    ])
      .then(([accountResponse, workResponse]) => {
        // 이전 요청 응답은 무시
        if (!active) return;
        setAccounts(extractRows(accountResponse.data));
        setWorkSystems(extractRows(workResponse.data));
      })
      .catch(() => {
        if (active)
          Swal.fire(
            "실패",
            "업장·근무체계 목록을 불러오지 못했습니다. 새로고침 후 다시 확인해 주세요.",
            "error"
          );
      });
    return () => {
      // 다시 조회하거나 화면을 닫으면 이전 응답 무시
      active = false;
    };
  }, [lookupVersion]);

  return { data, accounts, workSystems, setLookupVersion };
}
