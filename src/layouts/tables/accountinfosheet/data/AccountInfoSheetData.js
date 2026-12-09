import { useState, useEffect } from "react";
import api from "api/api"; // ✅ axios 대신 공통 client import
import { sortAccountRows } from "utils/accountSort";

const normalizeDelYn = (value) =>
  String(value ?? "N")
    .trim()
    .toUpperCase() === "Y"
    ? "Y"
    : "N";

export default function useAccountInfosheetData(initialAccountId) {
  const [basicInfo, setBasicInfo] = useState({});
  const [priceRows, setPriceRows] = useState([]);
  const [etcRows, setEtcRows] = useState([]);
  const [managerRows, setManagerRows] = useState([]);
  const [eventRows, setEventRows] = useState([]);
  const [businessImgRows, setBusinessImgRows] = useState([]);
  const [accountList, setAccountList] = useState([]);
  const [loading, setLoading] = useState(false);

  // ✅ 전체 데이터 조회
  const fetchAllData = async (id) => {
    if (!id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [
        basicRes,
        priceRes,
        etcRes,
        managerRes,
        eventRes,
        imgRes,
      ] = await Promise.all([
        api.get("/Account/AccountInfoList", { params: { account_id: id } }),
        api.get("/Account/AccountInfoList_2", { params: { account_id: id } }),
        api.get("/Account/AccountInfoList_3", { params: { account_id: id } }),
        api.get("/Account/AccountInfoList_4", { params: { account_id: id } }),
        api.get("/Account/AccountInfoList_5", { params: { account_id: id } }),
        api.get("/Account/AccountBusinessImgList", { params: { account_id: id } }),
      ]);

      setBasicInfo(basicRes.data?.[0] || {});
      setPriceRows(priceRes.data || []);
      setEtcRows(etcRes.data || []);
      setManagerRows(managerRes.data || []);
      setEventRows(eventRes.data || []);
      setBusinessImgRows(imgRes.data || []);
    } catch (err) {
      console.error("데이터 조회 실패:", err);
    } finally {
      setLoading(false);
    }
  };

  // ✅ 거래처 검색 목록 최초 1회 조회 (고객사 관리 목록과 같은 V2 조회라 도소매 업장도 포함)
  useEffect(() => {
    const toList = (payload) => {
      if (Array.isArray(payload)) return payload;
      if (Array.isArray(payload?.data)) return payload.data;
      return [];
    };

    api
      .get("/Account/AccountListV2", { params: { account_type: "0", del_yn: "ALL" } })
      .then((res) => {
        const rows = (toList(res?.data) || []).map((item) => ({
          account_id: item.account_id,
          account_name: item.account_name,
          del_yn: normalizeDelYn(item?.del_yn),
          daycare_id: item.daycare_id ?? null,
        }));
        setAccountList(
          sortAccountRows(rows, {
            sortKey: "account_name",
            keepAllOnTop: true,
          })
        );
      })
      .catch((err) => console.error("데이터 조회 실패 (AccountList):", err));
  }, []);

  const saveData = async () => {
    try {
      await api.post("/account/membersheetSave", {
        account_id: initialAccountId,
        basicInfo,
        priceRows,
        etcRows,
        managerRows,
        eventRows,
      });
      alert("저장 성공!");
      fetchAllData(initialAccountId);
    } catch (err) {
      console.error("저장 실패:", err);
    }
  };

  return {
    basicInfo,
    priceRows,
    etcRows,
    managerRows,
    eventRows,
    businessImgRows,
    accountList,
    loading,
    setPriceRows,
    setEtcRows,
    setManagerRows,
    setEventRows,
    setBusinessImgRows,
    saveData,
    fetchAllData,
  };
}
