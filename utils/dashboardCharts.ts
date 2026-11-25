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

/**
 * 切换时间范围时按「左右槽位」沿用图型，而不是按具体图型名。
 *
 * - 左槽永远是柱状；
 * - 右槽在短窗口是折线、在年窗口是热力，两者是同一个位置的两种画法。
 *
 * 这样用户在 7/30/90 天选了右侧的折线，再切到「近一年」时会落到右侧的热力，
 * 而不是跳回左侧的柱状，视觉上不会“左右横跳”。
 */
export const getTrendChartForRange = (
  days: number,
  current: TrendChartKind,
): TrendChartKind => {
  if (days === 365) {
    return current === "line" || current === "heatmap" ? "heatmap" : "bar";
  }
  return current === "line" || current === "heatmap" ? "line" : "bar";
};
