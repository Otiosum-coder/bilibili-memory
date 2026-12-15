import type { DailyViewPoint } from "../../utils/historyStats";
import { TREND_CHART_HEIGHT } from "./dailyCharts";

/** 热力图的 5 档配色。0 档是"当天没有记录"，用中性色避免被误读成"很少" */
export const HEAT_LEVEL_CLASS = [
  "fill-gray-100 dark:fill-neutral-800",
  "fill-pink-100 dark:fill-pink-900",
  "fill-pink-200 dark:fill-pink-800",
  "fill-pink-400 dark:fill-pink-600",
  "fill-pink-600 dark:fill-pink-400",
  "fill-pink-800 dark:fill-pink-300",
];

/** 档位数（不含"无记录"）。评审结论：5 档 + 无记录 = 6 个色块，再多深浅就分不出来了 */
export const HEAT_BUCKET_COUNT = 5;
export const WEEKDAY_SHORT = ["一", "二", "三", "四", "五", "六", "日"];

/** 分档步长的候选值，取第一个满足「4 档装得下最大值」的 */
export const HEAT_STEP_CANDIDATES = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000];

/**
 * 热力图的分档：**按具体数量区间**分，而不是按百分比排名。
 *
 * 参考图（GitHub / B 站贡献图）的图例写的是 "1-10 / 11-50 / 51-100 …"——
 * 用户看到的应该是"那天看了 37 个视频落在哪一档"，而不是"落在第 3 个四分位"。
 * 步长从候选值里挑一个能把最大值装进 4 档的，图例因此永远是人能读的整数。
 */
export const buildHeatStep = (max: number): number =>
  HEAT_STEP_CANDIDATES.find((step) => step * HEAT_BUCKET_COUNT >= max) ??
  Math.max(1, Math.ceil(max / HEAT_BUCKET_COUNT));

export const heatLevelOf = (value: number, step: number): number =>
  value <= 0 ? 0 : Math.min(HEAT_BUCKET_COUNT, Math.ceil(value / step));

/** 第 i 档的数量区间文案；0 档是"无记录"，最后一档是开区间 */
export const heatLevelLabel = (index: number, step: number): string => {
  if (index === 0) return "无记录";
  if (index === HEAT_BUCKET_COUNT) return `${step * (HEAT_BUCKET_COUNT - 1) + 1}+`;
  return `${step * (index - 1) + 1}–${step * index}`;
};

/**
 * 热力图（仿 GitHub 贡献图）：列 = 周，行 = 周一…周日。
 *
 * 数据就是当前的日序列，所以**配合"近一年"窗口才有意义**；短窗口会是一条窄条，
 * 这是刻意的——不为了好看而偷偷换一套数据口径。
 */
export const DailyViewHeatmap = ({ points }: { points: DailyViewPoint[] }) => {
  const width = 760;
  const padLeft = 22;
  const padTop = 16;
  const padRight = 6;
  const max = Math.max(1, ...points.map((point) => point.uniqueContents));
  const step = buildHeatStep(max);

  // 第一天是周几 → 前面补几个空格，让每一列都对齐到自然周
  const firstDate = new Date(`${points[0]?.day ?? "1970-01-01"}T00:00:00`);
  const lead = (firstDate.getDay() + 6) % 7;
  const total = lead + points.length;
  const cols = Math.max(1, Math.ceil(total / 7));
  const gap = 2;
  const cell = Math.max(8, Math.min(16, Math.floor((width - padLeft - padRight) / cols) - gap));
  const height = padTop + 7 * (cell + gap) + 16;

  // 月份标签：某列的起始日进入新月份时标一次，太挤就跳过
  const monthLabels: Array<{ col: number; text: string }> = [];
  let lastMonth = -1;
  for (let col = 0; col < cols; col += 1) {
    const firstIndex = col * 7 - lead;
    const point = points[Math.max(0, firstIndex)];
    if (!point) continue;
    const month = new Date(`${point.day}T00:00:00`).getMonth();
    if (month !== lastMonth && firstIndex >= 0) {
      lastMonth = month;
      if (monthLabels.length === 0 || col - monthLabels[monthLabels.length - 1].col >= 3) {
        monthLabels.push({ col, text: `${month + 1} 月` });
      }
    }
  }

  return (
    <div className={`${TREND_CHART_HEIGHT} flex flex-col`}>
      {/* 图例直接写数量区间：颜色深浅对应"那天看了多少个视频"，不是相对排名 */}
      <div className="flex flex-wrap justify-end gap-x-3 gap-y-1 pb-1 text-[10px] text-gray-400 dark:text-neutral-500">
        {HEAT_LEVEL_CLASS.map((className, index) => (
          <span key={className} className="flex items-center gap-1">
            <span className={`h-2.5 w-2.5 rounded-[2px] ${className.replace("fill-", "bg-")}`} />
            {heatLevelLabel(index, step)}
          </span>
        ))}
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="min-h-0 w-full flex-1"
        role="img"
        aria-label="每日观看热度"
      >
        {monthLabels.map((label) => (
          <text
            key={`${label.col}-${label.text}`}
            x={padLeft + label.col * (cell + gap)}
            y={10}
            fontSize={10}
            className="fill-gray-400 dark:fill-neutral-500"
          >
            {label.text}
          </text>
        ))}

        {WEEKDAY_SHORT.map((label, row) =>
          row % 2 === 0 ? (
            <text
              key={label}
              x={padLeft - 6}
              y={padTop + row * (cell + gap) + cell * 0.8}
              textAnchor="end"
              fontSize={9}
              className="fill-gray-400 dark:fill-neutral-500"
            >
              {label}
            </text>
          ) : null,
        )}

        {points.map((point, index) => {
          const position = lead + index;
          const col = Math.floor(position / 7);
          const row = position % 7;
          return (
            <rect
              key={point.day}
              x={padLeft + col * (cell + gap)}
              y={padTop + row * (cell + gap)}
              width={cell}
              height={cell}
              rx={2}
              className={HEAT_LEVEL_CLASS[heatLevelOf(point.uniqueContents, step)]}
            >
              <title>{`${point.day} · ${point.uniqueContents} 个视频`}</title>
            </rect>
          );
        })}
      </svg>
    </div>
  );
};
