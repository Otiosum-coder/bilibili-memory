import { describe, expect, it } from "vitest";
import {
  getTrendChartForRange,
  getTrendChartOptions,
} from "./dashboardCharts";

describe("趋势图表规则", () => {
  for (const days of [7, 30, 90]) {
    it(days + " 天切换时沿用柱状图", () => {
      expect(getTrendChartForRange(days, "bar")).toBe("bar");
    });

    it(days + " 天切换时沿用折线图", () => {
      expect(getTrendChartForRange(days, "line")).toBe("line");
    });

    it(days + " 天不支持热力图时回退到柱状图", () => {
      expect(getTrendChartForRange(days, "heatmap")).toBe("bar");
    });

    it(days + " 天只可按柱状、折线顺序切换", () => {
      expect(getTrendChartOptions(days)).toEqual([
        { value: "bar", label: "柱状" },
        { value: "line", label: "折线" },
      ]);
    });
  }

  it("切到 365 天时沿用柱状图，不自动改成热力图", () => {
    expect(getTrendChartForRange(365, "bar")).toBe("bar");
  });

  it("365 天支持继续使用已选的热力图", () => {
    expect(getTrendChartForRange(365, "heatmap")).toBe("heatmap");
  });

  it("365 天不支持折线图时回退到柱状图", () => {
    expect(getTrendChartForRange(365, "line")).toBe("bar");
  });

  it("365 天只可按柱状、热力顺序切换", () => {
    expect(getTrendChartOptions(365)).toEqual([
      { value: "bar", label: "柱状" },
      { value: "heatmap", label: "热力" },
    ]);
  });
});
