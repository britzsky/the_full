// 입력 요소(셀렉트·자동완성·입력칸) 공통 크기 기준
// 테마(assets/theme/components/form)와 각 화면 검색 줄이 같은 값을 쓰도록 한 곳에 모아 둔다.

// 검색 줄·툴바·팝업의 한 줄 입력 요소 높이: 버튼(MDButton) 높이와 같다
export const FORM_CONTROL_HEIGHT = 40;

// 입력 요소 안 글자 크기
export const FORM_CONTROL_FONT_SIZE = "13px";

// 한 줄 입력칸의 글자 줄 높이: 위아래 여백 10px씩과 합쳐 FORM_CONTROL_HEIGHT가 된다
export const FORM_CONTROL_LINE_HEIGHT = "20px";

// 검색 줄에서 높이를 직접 줘야 하는 입력 요소(Select·TextField·Autocomplete의 sx)에 펼쳐 넣는 값
export const FORM_CONTROL_SX = {
  "& .MuiInputBase-root": {
    height: FORM_CONTROL_HEIGHT,
    fontSize: FORM_CONTROL_FONT_SIZE,
  },
};
