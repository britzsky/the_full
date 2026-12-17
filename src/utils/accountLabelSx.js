// 거래처 선택칸(TextField) 라벨 옆 테두리 끊김(노치) 여백을 맞추는 공통 스타일
// 라벨 글자 크기와 노치(legend) 글자 크기는 테마(inputLabel)가 함께 맞추므로 여기서는 오른쪽 여백만 없앤다
const accountLabelSx = {
  "& .MuiInputLabel-root.MuiInputLabel-shrink ~ .MuiInputBase-root .MuiOutlinedInput-notchedOutline legend": {
    paddingRight: 0,
  },
};

export default accountLabelSx;
