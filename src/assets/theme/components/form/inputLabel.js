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
import typography from "assets/theme/base/typography";

// 입력 요소 공통 글자 크기
import { FORM_CONTROL_FONT_SIZE } from "utils/formControlSize";

const { text, info } = colors;
const { size } = typography;

const inputLabel = {
  styleOverrides: {
    root: {
      fontSize: FORM_CONTROL_FONT_SIZE,
      color: text.main,
      lineHeight: 0.9,

      // 기본 크기 외곽선 칸(높이 40px) 안 라벨을 세로 가운데에 둔다
      "&.MuiInputLabel-outlined:not(.MuiInputLabel-sizeSmall):not(.MuiInputLabel-shrink)": {
        transform: "translate(14px, 14px) scale(1)",
      },

      "&.Mui-focused": {
        color: info.main,
      },

      "&.MuiInputLabel-shrink": {
        lineHeight: 1.5,
        fontSize: size.md,

        "~ .MuiInputBase-root .MuiOutlinedInput-notchedOutline legend": {
          fontSize: "0.85em",
        },
      },
    },

    sizeSmall: {
      // 빈 칸 안 안내 라벨도 입력 글자와 같은 13px
      fontSize: FORM_CONTROL_FONT_SIZE,
      lineHeight: 1.625,

      "&.MuiInputLabel-shrink": {
        lineHeight: 1.6,
        fontSize: size.sm,

        // 테두리 틈(legend) 크기: 입력칸 글자 크기와 관계없이 떠 있는 라벨 크기(size.sm × 0.75)에 맞춤
        "~ .MuiInputBase-root .MuiOutlinedInput-notchedOutline legend": {
          fontSize: `calc(${size.sm} * 0.75)`,
        },
      },
    },
  },
};

export default inputLabel;
