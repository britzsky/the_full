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

// 입력 요소 공통 글자 크기
import { FORM_CONTROL_FONT_SIZE, FORM_CONTROL_LINE_HEIGHT } from "utils/formControlSize";

const { info, inputBorderColor, dark } = colors;
const { borderWidth } = borders;

const input = {
  styleOverrides: {
    root: {
      // 밑줄형 입력칸 글자 크기도 외곽선형과 같은 13px
      fontSize: FORM_CONTROL_FONT_SIZE,
      lineHeight: FORM_CONTROL_LINE_HEIGHT,
      color: dark.main,

      "&:hover:not(.Mui-disabled):before": {
        borderBottom: `${borderWidth[1]} solid ${inputBorderColor}`,
      },

      "&:before": {
        borderColor: inputBorderColor,
      },

      "&:after": {
        borderColor: info.main,
      },
    },
  },
};

export default input;
