import React, { useRef } from "react";
import PropTypes from "prop-types";
import { Autocomplete, Icon, InputAdornment, TextField } from "@mui/material";
import api from "api/api";
import useDispatchPersonAutocompleteData from "./dispatchPersonAutocompleteData";
import { formatSensitiveFieldInputValue } from "./maskingUtils";

// 파출직원 등록 모달 2열 배치 (왼쪽 항목명, 오른쪽 입력칸)
export const dispatchFormGridSx = {
  display: "grid",
  gridTemplateColumns: "72px 1fr",
  columnGap: 2,
  rowGap: 1.5,
  alignItems: "center",
  mt: 2,
};

// 왼쪽 항목명 글자
export const dispatchLabelSx = {
  fontSize: "0.8125rem",
  fontWeight: 600,
  color: "#5b6472",
  whiteSpace: "nowrap",
};

// 모달 제목 아래 구분선
export const dispatchTitleSx = { pb: 1.5, borderBottom: "1px solid #eceff3" };

// 이름 행 아래 점선
export const dispatchDividerSx = { gridColumn: "1 / -1", borderTop: "1px dashed #e3e6ea" };

// 일반 입력칸 스타일
export const dispatchFieldSx = {
  "& .MuiInputBase-root": {
    minHeight: 40,
    fontSize: "0.875rem",
    borderRadius: "8px",
    bgcolor: "#fff",
  },
  // 한글이 아래로 쏠려 보여 1px 올림
  "& .MuiInputBase-input": { fontSize: "0.875rem", position: "relative", top: "-1px" },
  "& .MuiOutlinedInput-notchedOutline": { borderColor: "#dfe3e8" },
  "& .MuiInputBase-root:hover .MuiOutlinedInput-notchedOutline": { borderColor: "#b0b8c4" },
  // 잠긴 칸 회색 배경
  "& .MuiInputBase-root.Mui-disabled": { bgcolor: "#f5f6f8" },
};

// 직책 선택칸 스타일 (일반 입력칸과 같은 모양)
export const dispatchSelectSx = {
  height: 40,
  fontSize: "0.875rem",
  borderRadius: "8px",
  // 선택값 글자가 위로 떠 보여 2px 내림
  "& .MuiSelect-select": {
    fontSize: "0.875rem",
    pl: "10px !important",
    position: "relative",
    top: "2px",
  },
  "& .MuiSelect-icon": { display: "inline-block", right: 10, color: "#7b809a" },
  "& .MuiOutlinedInput-notchedOutline": { borderColor: "#dfe3e8" },
  "&:hover .MuiOutlinedInput-notchedOutline": { borderColor: "#b0b8c4" },
};

// 고른 기존 인력의 직책·파출업체를 입력값에 채우는 함수
// 연락처·주민번호·계좌는 비워 두면 저장 때 서버가 채움
// 기존 인력이면 그 인력, 신규 입력이면 null 반환
export const applyDispatchPersonToForm = (form, person, wasPicked) => {
  form.name = person.name;
  form.member_id = person.member_id;
  if (person.member_id) {
    Object.assign(form, {
      phone: "",
      rrn: "",
      account_number: "",
      position_type: String(person.position_type || "5"),
      dispatch_account: person.dispatch_account || "",
    });
    return person;
  }
  // 선택을 풀면 채워 둔 값 초기화
  if (wasPicked)
    Object.assign(form, {
      phone: "",
      rrn: "",
      account_number: "",
      position_type: "5",
      dispatch_account: "",
    });
  return null;
};

// 기존 인력의 연락처·주민번호·계좌 칸 표시값과 잠금 여부 (파출등록 창은 마스킹 없이 실제 값 표시·수정 허용)
// 수정하지 않은 칸은 입력값이 비어 있어 저장 때 서버가 인력 마스터 값으로 채움
export const dispatchSensitiveFieldProps = (key, picked, formValue) => {
  if (!picked) return { defaultValue: formValue, disabled: false };
  const { stored } = picked;
  // 저장값을 못 불러온 경우 서버 저장값 사용 안내
  if (!stored) {
    return {
      defaultValue: key === "phone" ? picked.phone || "" : "",
      placeholder: "등록된 정보 사용",
      disabled: true,
    };
  }
  const value = stored[key] || "";
  return {
    defaultValue: formatSensitiveFieldInputValue(key, value),
    placeholder: value ? undefined : "등록된 정보 없음",
    disabled: false,
  };
};

// 이름 검색칸 스타일 (옅은 파란 배경)
const searchFieldSx = {
  ...dispatchFieldSx,
  "& .MuiInputBase-root": { ...dispatchFieldSx["& .MuiInputBase-root"], bgcolor: "#f3f7fd" },
  "& .MuiOutlinedInput-notchedOutline": { borderColor: "#b9d0f0" },
  "& .MuiInputBase-root:hover .MuiOutlinedInput-notchedOutline": { borderColor: "#7fa8e0" },
};

// 출근부 파출직원 이름 검색·입력칸 (비어 있으면 보고 있는 연·월 기준 이 업장 최근 출근 인력 표시)
function DispatchPersonAutocomplete({ accountId, year, month, onChange }) {
  const { input, setInput, selected, setSelected, options, error, recent } =
    useDispatchPersonAutocompleteData(accountId, year, month);
  // 저장값 조회 중 선택이 바뀌면 이전 응답을 무시하기 위한 요청 번호
  const storedRequestRef = useRef(0);

  // 고른 기존 인력의 저장값을 불러와 함께 전달하는 함수 (실패하면 저장값 없이 전달)
  const pickPerson = async (person) => {
    const sequence = ++storedRequestRef.current;
    let stored = null;
    try {
      const response = await api.get("/Account/DispatchPersonStoredIdentity", {
        params: { member_id: person.member_id },
      });
      if (Number(response.data?.code) === 200) stored = response.data?.data || {};
    } catch (failure) {
      stored = null;
    }
    if (sequence === storedRequestRef.current) onChange({ ...person, stored });
  };

  return (
    <Autocomplete
      freeSolo
      fullWidth
      openOnFocus
      // 목록 한 줄(이름·연락처·직책·마지막 근무일)이 줄바꿈되지 않게 드롭다운 폭을 내용에 맞춰 넓힘 (이름칸보다 좁아지지 않음)
      slotProps={{
        popper: {
          placement: "bottom-start",
          sx: { width: "fit-content !important", minWidth: 330 },
        },
        paper: { sx: { "& .MuiAutocomplete-option": { whiteSpace: "nowrap" } } },
      }}
      options={options}
      // 이름칸이 비어 있을 때 보이는 목록 제목
      groupBy={recent ? () => "최근 이 업장 근무" : undefined}
      filterOptions={(items) => items}
      value={selected}
      inputValue={input}
      getOptionLabel={(option) => (typeof option === "string" ? option : option.name || "")}
      isOptionEqualToValue={(option, value) => option.member_id === value.member_id}
      onInputChange={(_, value, reason) => {
        // 직접 입력하면 기존 인력 선택 해제
        setInput(value);
        if (reason === "input" || reason === "clear") {
          storedRequestRef.current += 1;
          setSelected(null);
          onChange({ name: value, member_id: "" });
        }
      }}
      onChange={(_, option) => {
        // 검색 결과를 고르면 인력 정보, 새 이름이면 빈 인력번호 전달
        const person = typeof option === "string" ? { name: option, member_id: "" } : option;
        setSelected(person?.member_id ? person : null);
        setInput(person?.name || "");
        if (person?.member_id) {
          pickPerson(person);
          return;
        }
        storedRequestRef.current += 1;
        onChange({ name: person?.name || "", member_id: "" });
      }}
      renderOption={(props, option) => (
        <li {...props} key={option.member_id}>
          {/* 동명이인 구분용 이름·연락처·직책 */}
          <span>
            {option.name} · {option.phone || "연락처 없음"} ·{" "}
            {String(option.position_type) === "4"
              ? "조리사"
              : String(option.position_type) === "5"
              ? "조리원"
              : "직책 미지정"}
            {/* 최근 출근 인력 목록의 이 업장 마지막 근무일 */}
            {option.last_day ? ` · 마지막 ${option.last_month}/${option.last_day}` : ""}
          </span>
        </li>
      )}
      renderInput={(params) => (
        // 검색 실패 문구 표시
        <TextField
          {...params}
          size="small"
          placeholder="이름 검색 또는 신규 입력"
          sx={searchFieldSx}
          error={Boolean(error)}
          helperText={error || undefined}
          InputProps={{
            ...params.InputProps,
            startAdornment: (
              <InputAdornment position="start">
                <Icon fontSize="small" sx={{ color: "#5a8bd6" }}>
                  search
                </Icon>
              </InputAdornment>
            ),
          }}
        />
      )}
    />
  );
}

DispatchPersonAutocomplete.propTypes = {
  accountId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  year: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  month: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  onChange: PropTypes.func.isRequired,
};

export default DispatchPersonAutocomplete;
