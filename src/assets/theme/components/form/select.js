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

// Material Dashboard 2 React base styles
import colors from "assets/theme/base/colors";

// Material Dashboard 2 React helper functions
import pxToRem from "assets/theme/functions/pxToRem";

// 셀렉트 박스 공통 화살표 아이콘
import SelectArrowIcon from "components/SelectArrowIcon";

const { transparent } = colors;

const select = {
  defaultProps: {
    IconComponent: SelectArrowIcon,
  },

  styleOverrides: {
    select: {
      display: "grid",
      alignItems: "center",
      // 오른쪽은 화살표 아이콘 자리만큼 비워 둠
      // 위 1px은 한글이 박스 가운데보다 0.5px 위로 떠 보여 글자를 반 픽셀 내리는 여백
      padding: `${pxToRem(1)} ${pxToRem(30)} 0 ${pxToRem(12)} !important`,
      // 글자 크기는 지정하지 않고 입력칸 루트(13px)를 물려받음
      // 여기서 지정하면 화면 sx와 구체성이 같아 로딩 순서에 따라 표 칸 글자 크기가 바뀜

      "& .Mui-selected": {
        backgroundColor: transparent.main,
      },
    },

    selectMenu: {
      background: "none",
      height: "none",
      minHeight: "none",
      overflow: "unset",
    },

    // 셀렉트 박스 오른쪽 가운데 화살표 위치·색상
    icon: {
      display: "block",
      color: "#7b809a",
      right: pxToRem(10),
      top: "50%",
      transform: "translateY(-50%)",
      pointerEvents: "none",
    },

    // 열림 상태는 위 삼각형 아이콘으로 바꿔 보여주므로 MUI 기본 180도 회전은 끔
    iconOpen: {
      transform: "translateY(-50%)",
    },
  },
};

export default select;
