import { useEffect, useRef, useState } from "react";
import { CHANGE_TYPE_COLOR, type DailyChangePoint } from "../../utils/followingStats";
import type { DailyViewPoint } from "../../utils/historyStats";

/** "2026-10-08" → "10/8" */
export const formatDayLabel = (day: string): string => {
  const [, month, date] = day.split("-");
  return `${Number(month)}/${Number(date)}`;
};

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Catmull-Rom 转三次贝塞尔，让折线不再是一段段生硬的折角 */
export const buildSmoothPath = (
  coords: Array<{ x: number; y: number }>,
  minY: number,
  maxY: number,
): string => {
  if (coords.length === 0) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;

  const points = coords.map((point) => ({
    x: point.x,
    y: clamp(point.y, minY, maxY),
  }));
  let path = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;

  for (let index = 0; index < points.length - 1; index += 1) {
    const p0 = points[index - 1] ?? points[index];
    const p1 = points[index];
    const p2 = points[index + 1];
    const p3 = points[index + 2] ?? p2;
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = clamp(p1.y + (p2.y - p0.y) / 6, minY, maxY);
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = clamp(p2.y - (p3.y - p1.y) / 6, minY, maxY);
    path += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(
      1,
    )}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  return path;
};

export const STACK_ORDER = ["followed", "unfollowed", "renamed", "accountGone"] as const;
export const STACK_TYPE = {
  followed: "followed",
  unfollowed: "unfollowed",
  renamed: "renamed",
  accountGone: "account_gone",
} as const;

/** 手写 SVG 堆叠柱状图：不引入图表库，保持扩展体积可控 */
export const DailyChangeChart = ({ points }: { points: DailyChangePoint[] }) => {
  const width = 760;
  const height = 220;
  const padLeft = 34;
  const padRight = 6;
  const padTop = 10;
  const padBottom = 24;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const max = Math.max(1, ...points.map((point) => point.total));
  const slot = plotWidth / Math.max(1, points.length);
  const barWidth = Math.max(2, Math.min(22, slot * 0.62));
  const tickStep = Math.max(1, Math.ceil(points.length / 6));

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full text-gray-500 dark:text-neutral-400"
      role="img"
      aria-label="每日关注变动趋势"
    >
      {[0, 0.5, 1].map((ratio) => {
        const y = padTop + plotHeight * (1 - ratio);
        return (
          <g key={ratio}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity={0.15}
              strokeWidth={1}
            />
            <text
              x={padLeft - 6}
              y={y + 3}
              textAnchor="end"
              fontSize={10}
              fill="currentColor"
              opacity={0.6}
            >
              {Math.round(max * ratio)}
            </text>
          </g>
        );
      })}

      {points.map((point, index) => {
        const x = padLeft + index * slot + (slot - barWidth) / 2;
        let cursorY = padTop + plotHeight;
        return (
          <g key={point.day}>
            {STACK_ORDER.map((key) => {
              const value = point[key];
              if (!value) return null;
              const segmentHeight = (value / max) * plotHeight;
              cursorY -= segmentHeight;
              return (
                <rect
                  key={key}
                  x={x}
                  y={cursorY}
                  width={barWidth}
                  height={segmentHeight}
                  fill={CHANGE_TYPE_COLOR[STACK_TYPE[key]]}
                  rx={1.5}
                />
              );
            })}
            <title>
              {`${point.day}　新增 ${point.followed} · 取关 ${point.unfollowed} · 改名 ${point.renamed} · 注销 ${point.accountGone}`}
            </title>
          </g>
        );
      })}

      {points.map((point, index) => {
        if (index % tickStep !== 0 && index !== points.length - 1) return null;
        const x = padLeft + index * slot + slot / 2;
        return (
          <text
            key={point.day}
            x={x}
            y={height - 6}
            textAnchor="middle"
            fontSize={10}
            fill="currentColor"
            opacity={0.6}
          >
            {formatDayLabel(point.day)}
          </text>
        );
      })}
    </svg>
  );
};

export const TREND_CHART_HEIGHT = "h-[260px] sm:h-[300px]";
export const TREND_SUMMARY_HEIGHT = "min-h-[64px] sm:min-h-[48px] lg:min-h-[32px]";
export const HOUR_HEADER_HEIGHT = "min-h-[60px] sm:min-h-[44px] xl:min-h-[20px]";

/** SVG 坐标跟随实际容器，宽屏只扩展横轴，不放大整张图的高度和文字。 */
export const useTrendChartSize = () => {
  const ref = useRef<SVGSVGElement | null>(null);
  const [size, setSize] = useState({ width: 760, height: 300 });

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => {
      const bounds = element.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      const width = Math.round(bounds.width);
      const height = Math.round(bounds.height);
      setSize((previous) =>
        previous.width === width && previous.height === height ? previous : { width, height },
      );
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { ref, ...size };
};

/**
 * 手写 SVG 柱状图：每日看过的视频数。没有观看的日子保留 0 高度槽位，日期轴保持连续。
 *
 * 柱子用**不同视频数**而不是记录条数：B 站会在播放过程中反复刷新 view_at，
 * 一次连续观看可能留下几十条记录，用它当柱高会显得"一天看了几十个视频"。
 */
export const DailyViewChart = ({ points }: { points: DailyViewPoint[] }) => {
  const { ref, width, height } = useTrendChartSize();
  const padLeft = 30;
  const padRight = 6;
  const padTop = 10;
  const padBottom = 22;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const max = Math.max(1, ...points.map((point) => point.uniqueContents));
  const slot = plotWidth / Math.max(1, points.length);
  const barWidth = Math.max(1, Math.min(18, slot * 0.7));
  const tickStep = Math.max(1, Math.ceil(points.length / 7));

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${width} ${height}`}
      className={`${TREND_CHART_HEIGHT} block w-full text-gray-400 dark:text-neutral-500`}
      role="img"
      aria-label="每日观看的视频数"
    >
      <defs>
        <linearGradient id="dailyBarGradient" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#f472b6" />
          <stop offset="55%" stopColor="#ec4899" />
          <stop offset="100%" stopColor="#9d174d" />
        </linearGradient>
      </defs>

      {[0, 0.5, 1].map((ratio) => {
        const y = padTop + plotHeight * (1 - ratio);
        return (
          <g key={ratio}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity={0.15}
              strokeWidth={1}
            />
            <text
              x={padLeft - 6}
              y={y + 3}
              textAnchor="end"
              fontSize={10}
              fill="currentColor"
              opacity={0.6}
            >
              {Math.round(max * ratio)}
            </text>
          </g>
        );
      })}

      {points.map((point, index) => {
        const barHeight = (point.uniqueContents / max) * plotHeight;
        const x = padLeft + index * slot + (slot - barWidth) / 2;
        // 只报"多少个视频"。不报记录条数：两个时期的口径不同（早期是迁移快照，
        // 每个视频仅一条；之后是实时同步，每次观测一条），放一起会让人以为观看行为突变。
        const label = `${point.day} · ${point.uniqueContents} 个视频`;
        return (
          <g key={point.day}>
            <rect
              x={x}
              y={padTop + plotHeight - barHeight}
              width={barWidth}
              height={point.uniqueContents > 0 ? Math.max(barHeight, 2) : 0}
              rx={Math.min(3, barWidth / 2)}
              fill="url(#dailyBarGradient)"
              fillOpacity={0.92}
            />
            {/* 柱身只有几像素宽时鼠标很难命中，用整列透明热区承载原生提示 */}
            <rect
              x={padLeft + index * slot}
              y={padTop}
              width={slot}
              height={plotHeight}
              fill="transparent"
            >
              <title>{label}</title>
            </rect>
          </g>
        );
      })}

      {points.map((point, index) =>
        index % tickStep === 0 || index === points.length - 1 ? (
          <text
            key={`tick-${point.day}`}
            x={padLeft + index * slot + slot / 2}
            y={height - 6}
            textAnchor="middle"
            fontSize={10}
            fill="currentColor"
            opacity={0.6}
          >
            {formatDayLabel(point.day)}
          </text>
        ) : null,
      )}
    </svg>
  );
};

/** 折线图：与柱状图共用同一套坐标轴算法，只是把柱子换成折线 + 面积渐变 */
export const DailyViewLineChart = ({
  points,
  showPoints = true,
}: {
  points: DailyViewPoint[];
  showPoints?: boolean;
}) => {
  const { ref, width, height } = useTrendChartSize();
  const padLeft = 30;
  const padRight = 6;
  const padTop = 10;
  const padBottom = 22;
  const plotWidth = width - padLeft - padRight;
  const plotHeight = height - padTop - padBottom;
  const max = Math.max(1, ...points.map((point) => point.uniqueContents));
  const step = plotWidth / Math.max(1, points.length - 1);
  const tickStep = Math.max(1, Math.ceil(points.length / 7));
  const coords = points.map((point, index) => ({
    day: point.day,
    value: point.uniqueContents,
    x: padLeft + index * step,
    y: padTop + plotHeight * (1 - point.uniqueContents / max),
  }));
  const baseline = padTop + plotHeight;
  const curve = buildSmoothPath(coords, padTop, baseline);
  const area = `${curve} L ${coords[coords.length - 1]?.x ?? padLeft} ${baseline} L ${
    coords[0]?.x ?? padLeft
  } ${baseline} Z`;

  return (
    <svg
      ref={ref}
      viewBox={`0 0 ${width} ${height}`}
      className={`${TREND_CHART_HEIGHT} block w-full text-gray-400 dark:text-neutral-500`}
      role="img"
      aria-label="每日观看的视频数（折线）"
    >
      {[0, 0.5, 1].map((ratio) => {
        const y = padTop + plotHeight * (1 - ratio);
        return (
          <g key={ratio}>
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={y}
              y2={y}
              stroke="currentColor"
              strokeOpacity={0.15}
              strokeWidth={1}
            />
            <text
              x={padLeft - 6}
              y={y + 3}
              textAnchor="end"
              fontSize={10}
              fill="currentColor"
              opacity={0.6}
            >
              {Math.round(max * ratio)}
            </text>
          </g>
        );
      })}

      <path d={area} fill="#ec4899" fillOpacity={0.07} />
      <path
        d={curve}
        fill="none"
        stroke="#ec4899"
        strokeWidth={6}
        strokeOpacity={0.1}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <path
        d={curve}
        fill="none"
        stroke="#ec4899"
        strokeWidth={2.4}
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {coords.map((point) => (
        <g key={point.day} className="group">
          {point.value > 0 ? (
            <circle
              cx={point.x}
              cy={point.y}
              r={2.5}
              className={showPoints ? "" : "opacity-0 group-hover:opacity-100"}
              fill="#fff"
              stroke="#db2777"
              strokeWidth={1.4}
            />
          ) : null}
          {/* 命中区：点太小时用一整列承载原生提示 */}
          <rect
            x={point.x - step / 2}
            y={padTop}
            width={Math.max(1, step)}
            height={plotHeight}
            fill="transparent"
          >
            <title>{`${point.day} · ${point.value} 个视频`}</title>
          </rect>
        </g>
      ))}

      {points.map((point, index) =>
        index % tickStep === 0 || index === points.length - 1 ? (
          <text
            key={`tick-${point.day}`}
            x={padLeft + index * step}
            y={height - 6}
            textAnchor="middle"
            fontSize={10}
            fill="currentColor"
            opacity={0.6}
          >
            {formatDayLabel(point.day)}
          </text>
        ) : null,
      )}
    </svg>
  );
};
