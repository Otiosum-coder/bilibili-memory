export type TrendChartKind = "bar" | "line" | "heatmap";

export const getTrendChartOptions = (
  days: number,
): ReadonlyArray<{ value: TrendChartKind; label: string }> =>
  days === 365
    ? [
        { value: "bar", label: "柱状" },
        { value: "heatmap", label: "热力" },
      ]
    : [
        { value: "bar", label: "柱状" },
        { value: "line", label: "折线" },
      ];

/** 切换时间范围时沿用当前图型；新范围不支持时回退到柱状图。 */
export const getTrendChartForRange = (
  days: number,
  current: TrendChartKind,
): TrendChartKind =>
  getTrendChartOptions(days).some((option) => option.value === current) ? current : "bar";
