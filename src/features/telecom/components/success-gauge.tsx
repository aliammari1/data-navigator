"use client";

import { memo } from "react";
import { successGaugeChartModel } from "@/features/telecom/lib/telecom-presentation";

export const SuccessGauge = memo(function SuccessGauge({
  rate,
  size = 80,
}: {
  rate: number;
  size?: number;
}) {
  const {
    r,
    circ,
    dash,
    stroke: col,
    cx,
    cy,
    valueFontSize,
    labelFontSize,
    labelYOffset,
  } = successGaugeChartModel(rate, size);
  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`Success rate ${rate.toFixed(1)}%`}
    >
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke="#ffffff0a"
        strokeWidth="5"
        strokeDasharray={`${circ * 0.75} ${circ * 0.25}`}
        strokeLinecap="round"
        transform={`rotate(135 ${cx} ${cy})`}
      />
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill="none"
        stroke={col}
        strokeWidth="5"
        strokeDasharray={`${dash} ${circ}`}
        strokeLinecap="round"
        transform={`rotate(135 ${cx} ${cy})`}
        style={{ transition: "stroke-dasharray 1s ease" }}
      />
      <text
        x={cx}
        y={cy + 2}
        textAnchor="middle"
        fill={col}
        fontSize={valueFontSize}
        fontWeight="700"
      >
        {rate.toFixed(0)}%
      </text>
      <text
        x={cx}
        y={cy + labelYOffset}
        textAnchor="middle"
        fill="#6c7086"
        fontSize={labelFontSize}
      >
        Rate
      </text>
    </svg>
  );
});
