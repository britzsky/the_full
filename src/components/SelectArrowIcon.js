import React from "react";
import PropTypes from "prop-types";

// 셀렉트 박스 공통 삼각형 아이콘: 닫혀 있으면 아래 삼각형, 열려 있으면 위 삼각형
// MUI가 열린 상태에 MuiSelect-iconOpen 클래스를 붙이므로 그걸로 구분한다
// crispEdges로 픽셀에 맞춰 그려 소수점 위치에서도 가장자리가 두 겹으로 번지지 않게 한다
function SelectArrowIcon({ className }) {
  const isOpen = className?.includes("MuiSelect-iconOpen");
  return (
    <svg className={className} width="10" height="5" viewBox="0 0 10 5" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <path d={isOpen ? "M0 5h10L5 0z" : "M0 0h10L5 5z"} />
    </svg>
  );
}

SelectArrowIcon.propTypes = { className: PropTypes.string };

export default SelectArrowIcon;
