import type { DurationBucket, MonthlyViewPoint, PeakHourWindow } from "../../utils/historyStats";

/** 时长档位的配色：粉→深紫的连续阶，最后一档给「无时长信息」留灰色 */
export const DURATION_DONUT_COLORS = [
  "#f9a8d4",
  "#f472b6",
  "#ec4899",
  "#db2777",
  "#9d174d",
  "#cbd5e1",
];

/**
 * 视频时长分布（环形图）。
 *
 * 用环形而不是条形：这是"构成"问题（我偏好哪种长度），扇形一眼能看出主次；
 * 而「什么时候看」那种带时间轴的才适合柱状。
 *
 * 两个实现要点：
 * - 环用 `stroke-dasharray` 画，而不是拼 arc 路径——单一档位占满 100% 时路径要特判整圆，
 *   dasharray 天然没有这个问题；
 * - 占比**直接标在环上**（≥5% 的档才标，否则文字会叠在一起），颜色到档位的对应关系
 *   交给下方图例。图例不再用 `truncate`：之前窄栏里标签被截成「15…」，
 *   正是"看不出怎么分的"的根因。
 */
export const DurationDonut = ({ buckets }: { buckets: DurationBucket[] }) => {
  const shown = buckets.filter((bucket) => bucket.contents > 0);
  const total = shown.reduce((sum, bucket) => sum + bucket.contents, 0);
  const known = shown
    .filter((bucket) => bucket.label !== "无时长信息")
    .reduce((sum, bucket) => sum + bucket.contents, 0);

  if (total === 0) {
    return <p className="text-sm text-gray-400 dark:text-neutral-500">本期没有记录</p>;
  }

  const size = 188;
  const center = size / 2;
  const radius = 54;
  const labelRadius = radius + 17;
  const circumference = 2 * Math.PI * radius;

  let cursor = 0;
  const slices = shown.map((bucket) => {
    const share = bucket.contents / total;
    const length = share * circumference;
    const midAngle = -90 + ((cursor + length / 2) / circumference) * 360;
    const radians = (midAngle * Math.PI) / 180;
    const cos = Math.cos(radians);
    const slice = {
      bucket,
      share,
      color: DURATION_DONUT_COLORS[buckets.indexOf(bucket) % DURATION_DONUT_COLORS.length],
      length,
      offset: cursor,
      labelX: center + labelRadius * Math.cos(radians),
      labelY: center + labelRadius * Math.sin(radians),
      anchor: (cos > 0.25 ? "start" : cos < -0.25 ? "end" : "middle") as "start" | "end" | "middle",
      showLabel: share >= 0.05,
    };
    cursor += length;
    return slice;
  });

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg viewBox={`0 0 ${size} ${size}`} className="h-full w-full">
          {/* 只把环旋转到 12 点方向；标签单独画在未旋转的坐标系里，否则文字会跟着转 */}
          <g transform={`rotate(-90 ${center} ${center})`}>
            {slices.map((slice) => (
              <circle
                key={slice.bucket.label}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={24}
                strokeDasharray={`${slice.length} ${circumference - slice.length}`}
                strokeDashoffset={-slice.offset}
              >
                <title>{`${slice.bucket.label} · ${slice.bucket.contents} 个视频`}</title>
              </circle>
            ))}
          </g>

          {slices
            .filter((slice) => slice.showLabel)
            .map((slice) => (
              <text
                key={`label-${slice.bucket.label}`}
                x={slice.labelX}
                y={slice.labelY}
                textAnchor={slice.anchor}
                dominantBaseline="middle"
                fontSize={11}
                className="fill-gray-500 dark:fill-neutral-400"
              >
                {Math.round(slice.share * 100)}%
              </text>
            ))}
        </svg>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-semibold tabular-nums text-gray-900 dark:text-neutral-100">
            {known}
          </span>
          <span className="text-[10px] text-gray-400 dark:text-neutral-500">个视频</span>
        </div>
      </div>

      <ul className="mt-4 w-full space-y-2">
        {slices.map((slice) => (
          <li key={slice.bucket.label} className="flex items-center gap-2 text-sm">
            <span
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: slice.color }}
            />
            <span className="min-w-0 flex-1 text-gray-700 dark:text-neutral-200">
              {slice.bucket.label}
            </span>
            <span className="shrink-0 text-xs tabular-nums text-gray-400 dark:text-neutral-500">
              {Math.round(slice.share * 100)}%
            </span>
            <span className="w-16 shrink-0 text-right text-xs font-medium tabular-nums text-gray-700 dark:text-neutral-200">
              {slice.bucket.contents} 个
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** 报告里的时长展示：统计是估算值，不展开到秒 */
export const formatReportDuration = (seconds: number): string => {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0 分钟";
  const totalMinutes = Math.round(seconds / 60);
  if (totalMinutes < 60) return `${Math.max(1, totalMinutes)} 分钟`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours} 小时 ${minutes} 分` : `${hours} 小时`;
};

export const formatReportPercent = (ratio: number): string =>
  Number.isFinite(ratio) ? `${Math.round(ratio * 100)}%` : "—";

/** 年报里的月度趋势：折线 + 面积，强调走势变化而不是单月高低 */
export const ReportMonthlyBars = ({ points }: { points: MonthlyViewPoint[] }) => {
  const width = 720;
  const height = 170;
  const padL = 26;
  const padR = 14;
  const padT = 16;
  const padB = 26;
  const innerW = width - padL - padR;
  const innerH = height - padT - padB;
  const max = Math.max(1, ...points.map((point) => point.uniqueContents));
  const count = points.length;
  const xOf = (index: number) =>
    count <= 1 ? padL + innerW / 2 : padL + (innerW * index) / (count - 1);
  const yOf = (value: number) => padT + innerH - (Math.max(0, value) / max) * innerH;
  const coords = points.map((point, index) => ({
    x: xOf(index),
    y: yOf(point.uniqueContents),
    point,
  }));
  if (coords.length === 0) return null;
  const baseY = padT + innerH;
  const line = coords
    .map((coord, index) => `${index === 0 ? "M" : "L"}${coord.x.toFixed(1)},${coord.y.toFixed(1)}`)
    .join(" ");
  const area = `${line} L${coords[coords.length - 1].x.toFixed(1)},${baseY} L${coords[0].x.toFixed(
    1,
  )},${baseY} Z`;
  const peakIndex = coords.reduce(
    (best, coord, index) =>
      coord.point.uniqueContents > coords[best].point.uniqueContents ? index : best,
    0,
  );

  return (
    <div className="mt-3">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="w-full"
        role="img"
        aria-label="月度趋势折线图"
      >
        <defs>
          <linearGradient id="monthlyTrendArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#fb7299" stopOpacity="0.26" />
            <stop offset="100%" stopColor="#fb7299" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {[0, 0.5, 1].map((ratio) => (
          <line
            key={ratio}
            x1={padL}
            x2={width - padR}
            y1={padT + innerH * ratio}
            y2={padT + innerH * ratio}
            stroke="currentColor"
            className="text-gray-200 dark:text-neutral-700"
            strokeWidth="1"
            strokeDasharray={ratio === 1 ? "0" : "3 4"}
          />
        ))}
        <path d={area} fill="url(#monthlyTrendArea)" />
        <path
          d={line}
          fill="none"
          stroke="#fb7299"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={1}
          className="ui-line"
        />
        {coords.map((coord, index) => (
          <g key={coord.point.month}>
            <circle
              cx={coord.x}
              cy={coord.y}
              r={index === peakIndex ? 4 : 2.8}
              fill="#fff"
              stroke="#fb7299"
              strokeWidth="2"
            >
              <title>{`${coord.point.month.slice(0, 4)} 年 ${Number(
                coord.point.month.slice(5),
              )} 月 · ${coord.point.uniqueContents} 个视频`}</title>
            </circle>
            <text
              x={coord.x}
              y={height - 8}
              textAnchor="middle"
              className="fill-current text-[10px] text-gray-400 dark:text-neutral-500"
            >
              {Number(coord.point.month.slice(5))}月
            </text>
          </g>
        ))}
        {points[peakIndex]?.uniqueContents > 0 ? (
          <text
            x={coords[peakIndex].x}
            y={Math.max(12, coords[peakIndex].y - 8)}
            textAnchor="middle"
            className="fill-current text-[10px] font-medium text-pink-500"
          >
            {coords[peakIndex].point.uniqueContents}
          </text>
        ) : null}
      </svg>
    </div>
  );
};

export const ProportionBar = ({
  segments,
}: {
  segments: Array<{ label: string; value: number; color: string }>;
}) => {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  return (
    <div>
      <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-neutral-800">
        {total > 0
          ? segments.map((segment) => (
              <div
                key={segment.label}
                style={{
                  width: `${(segment.value / total) * 100}%`,
                  backgroundColor: segment.color,
                }}
                title={`${segment.label} ${segment.value}`}
              />
            ))
          : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5">
        {segments.map((segment) => (
          <span
            key={segment.label}
            className="flex items-center gap-1.5 text-xs text-gray-500 dark:text-neutral-400"
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: segment.color }} />
            {segment.label}
            <span className="font-medium text-gray-700 dark:text-neutral-200">{segment.value}</span>
          </span>
        ))}
      </div>
    </div>
  );
};

/** 把坐标轴上限抬到"好看"的整数，并按 3 等分给刻度 */
export const buildAxisTicks = (peak: number): { max: number; ticks: number[] } => {
  const niceStep = (raw: number): number => {
    if (raw <= 0) return 1;
    const magnitude = 10 ** Math.floor(Math.log10(raw));
    const normalized = raw / magnitude;
    const step =
      normalized <= 1.5
        ? 1.5
        : normalized <= 2
          ? 2
          : normalized <= 3
            ? 3
            : normalized <= 5
              ? 5
              : 10;
    return step * magnitude;
  };
  const step = niceStep(Math.max(1, peak) / 3);
  const max = Math.max(3, Math.round(step * 3));
  return { max, ticks: [0, step, step * 2, step * 3].map((value) => Math.round(value)) };
};

/**
 * 时段分布图：24 根柱子，一小时一根，在总览页与「最近在看的 UP 主」各占一半。
 *
 * 设计参照 B 站自己的"24 小时观看分布"：
 * - 左侧 Y 轴刻度 + 横向网格线，柱子上不再写数字（24 根柱子塞 24 个数字必然挤，
 *   具体数值交给 hover）；
 * - 横轴每 3 小时一个 `H:00`（`buildHourAxisLabels()` 为其余小时留空串占位，刻度与柱子仍然对齐）；
 * - 柱子按时间段上色，扫一眼就能看出作息。
 */
export const HourSlotChart = ({
  values,
  labels,
  highlight,
}: {
  values: number[];
  labels: string[];
  highlight?: PeakHourWindow | null;
}) => {
  const { max, ticks } = buildAxisTicks(Math.max(3, ...values));
  const plotHeight = "h-[188px]";

  return (
    <div className="mt-3">
      <div className="flex gap-2">
        {/* Y 轴刻度：从上到下与网格线一一对应 */}
        <div
          className={`flex ${plotHeight} w-9 shrink-0 flex-col justify-between text-right text-[10px] leading-none tabular-nums text-gray-400 dark:text-neutral-500`}
        >
          {ticks
            .slice()
            .reverse()
            .map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
        </div>

        <div className="relative min-w-0 flex-1">
          {/* 网格线 */}
          <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
            {ticks.map((tick) => (
              <div key={tick} className="border-t border-gray-100 dark:border-neutral-800" />
            ))}
          </div>
          {/* 柱子 */}
          <div className={`relative flex ${plotHeight} items-end gap-[2px]`}>
            {values.map((value, hour) => (
              <div
                key={hour}
                className="flex h-full min-w-0 flex-1 items-end"
                title={`${hour}:00–${hour + 1}:00 · ${value} 个视频`}
              >
                <div
                  className="w-full rounded-t"
                  style={{
                    height: `${Math.max(value > 0 ? 2 : 0, Math.round((value / max) * 100))}%`,
                    background:
                      highlight && hour >= highlight.startHour && hour < highlight.endHour
                        ? "var(--peak-bar)"
                        : "var(--hour-bar)",
                  }}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 横轴：与柱子同宽同间距 */}
      <div className="mt-1 flex gap-2">
        <div className="w-9 shrink-0" />
        <div className="flex min-w-0 flex-1 gap-[2px]">
          {labels.map((label, hour) => (
            <span
              key={hour}
              className="min-w-0 flex-1 whitespace-nowrap text-center text-[9px] leading-none text-gray-400 dark:text-neutral-500"
            >
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};
