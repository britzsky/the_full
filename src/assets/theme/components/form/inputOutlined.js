/**
=========================================================
* Material Dashboard 2 React - v2.2.0
=========================================================

* Product Page: https://www.creative-tim.com/product/material-dashboard-react
* Copyright 2023 Creative Tim (https://www.creative-tim.com)

Coded by www.creative-tim.com

 =========================================================

* The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
*/

// Material Dashboard 2 React Base Styles
import colors from "assets/theme/base/colors";
import borders from "assets/theme/base/borders";

// Material Dashboard 2 React helper functions
import pxToRem from "assets/theme/functions/pxToRem";

// 입력 요소 공통 높이·글자 크기
import { FORM_CONTROL_FONT_SIZE, FORM_CONTROL_LINE_HEIGHT } from "utils/formControlSize";

const { inputBorderColor, info, grey, transparent } = colors;
const { borderRadius } = borders;

const inputOutlined = {
  styleOverrides: {
    root: {
      backgroundColor: transparent.main,
      // 입력칸·자동완성·셀렉트 글자 크기 앱 전체 13px 통일
      fontSize: FORM_CONTROL_FONT_SIZE,
      // 글자 줄 높이를 20px로 고정: 13px 기본값(1.4375em≈18.7px)이면 한글이 1px 위로 떠 보인다
      lineHeight: FORM_CONTROL_LINE_HEIGHT,
      borderRadius: borderRadius.md,

      "&:hover .MuiOutlinedInput-notchedOutline": {
        borderColor: inputBorderColor,
      },

      "&.Mui-focused": {
        "& .MuiOutlinedInput-notchedOutline": {
          borderColor: info.main,
        },
      },
    },

    notchedOutline: {
      borderColor: inputBorderColor,
    },

    // 한 줄 입력칸: 글자 줄 20px + 위아래 여백 10px = 버튼과 같은 40px
    input: {
      color: grey[700],
      padding: `${pxToRem(10)} ${pxToRem(12)}`,
      backgroundColor: transparent.main,
      "&:not(textarea)": {
        height: FORM_CONTROL_LINE_HEIGHT,
      },
      // 기본 선택칸(native select)은 글자가 위로 떠 보여 위 여백을 0.5px 더 준다(한글·숫자 모두 가운데)
      "&.MuiNativeSelect-select": {
        paddingTop: pxToRem(10.5),
        paddingBottom: pxToRem(9.5),
      },
    },

    inputSizeSmall: {
      fontSize: FORM_CONTROL_FONT_SIZE,
      padding: pxToRem(10),
    },

    multiline: {
      color: grey[700],
      padding: 0,
    },
  },
};

export default inputOutlined;
