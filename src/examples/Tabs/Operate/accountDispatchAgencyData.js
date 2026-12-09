import { useEffect, useState } from "react";
import api from "api/api";
import Swal from "sweetalert2";
import { extractRows } from "utils/recruitmentScreenShared";
import { useManagementRows } from "utils/recruitmentManagementData";

// 주소의 시·도 긴 이름을 짧은 이름으로 바꾸는 표 (파출 지역 이름과 같은 표기)
const sidoNames = {
  서울특별시: "서울",
  서울시: "서울",
  부산광역시: "부산",
  대구광역시: "대구",
  인천광역시: "인천",
  광주광역시: "광주",
  대전광역시: "대전",
  울산광역시: "울산",
  세종특별자치시: "세종",
  경기도: "경기",
  강원도: "강원",
  강원특별자치도: "강원",
  충청북도: "충북",
  충청남도: "충남",
  전라북도: "전북",
  전북특별자치도: "전북",
  전라남도: "전남",
  경상북도: "경북",
  경상남도: "경남",
  제주도: "제주",
  제주특별자치도: "제주",
};
const shortSido = new Set(Object.values(sidoNames));
// 주소를 [시·도, 나머지 낱말]로 나누는 함수 (시·도가 없으면 빈 값)
const splitPlace = (text) => {
  const words = String(text || "")
    .replace(/[,()]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const sido = sidoNames[words[0]] || (shortSido.has(words[0]) ? words[0] : "");
  return [sido, sido ? words.slice(1) : words];
};

// 거래처마다 주소로 정한 파출 지역 목록 (거래처 순서와 같음)
// 지역은 '시·도 시·군·자치구' (일반구가 있는 시는 시까지, 세종은 시·도만)
// 시·도를 빼고 적은 주소는 같은 시·군을 적은 다른 거래처 주소에서 시·도를 가져옴
export function accountRegions(accounts) {
  const places = accounts.map((item) => splitPlace(item.account_address));
  const sidoOf = {};
  places.forEach(([sido, words]) => {
    if (sido && words[0]) sidoOf[words[0]] = sido;
  });
  return places.map(([sido, words]) => {
    const fullSido = sido || sidoOf[words[0]] || "";
    return fullSido === "세종" ? fullSido : [fullSido, words[0]].filter(Boolean).join(" ");
  });
}

// 업체 지역 값을 지역 목록으로 나누는 함수 (여러 지역은 쉼표로 이어 저장)
export const splitRegions = (value) =>
  String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

// 파출업체 목록과 거래처 목록(지역 묶음·검색용)을 관리하는 훅
export default function useAccountDispatchAgencyData() {
  const data = useManagementRows("/Operate/DispatchAgencies");
  // 거래처 목록 (주소 포함, 주소로 지역을 정함)
  const [accounts, setAccounts] = useState([]);
  // 거래처 목록을 다시 조회할 때 올리는 번호
  const [lookupVersion, setLookupVersion] = useState(0);

  // 거래처 목록 조회
  useEffect(() => {
    let active = true;
    api
      .get("/Account/AccountList", { params: { account_type: "0" } })
      .then(({ data: response }) => {
        // 식별자 없는 항목과 '전체' 항목 제외
        if (active)
          setAccounts(
            extractRows(response).filter((item) => item.account_id && item.account_name !== "전체")
          );
      })
      .catch(() => {
        if (active) Swal.fire("실패", "거래처 목록을 불러오지 못했습니다. 새로고침해 주세요.", "error");
      });
    return () => {
      // 다시 조회하거나 탭을 닫으면 이전 응답 무시
      active = false;
    };
  }, [lookupVersion]);

  return { data, accounts, setLookupVersion };
}
