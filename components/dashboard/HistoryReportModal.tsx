import { useState } from "react";
import { Modal } from "../Modal";
import type { EventTypeTotals } from "../../utils/followingStats";
import {
  buildHourAxisLabels,
  formatHourWindow,
  type HistoryReport,
} from "../../utils/historyStats";
import { getTrendChartOptions, type TrendChartKind } from "../../utils/dashboardCharts";
import { DailyViewChart, DailyViewLineChart } from "./dailyCharts";
import { DailyViewHeatmap } from "./heatmap";
import {
  DurationDonut,
  HourSlotChart,
  ReportMonthlyBars,
  formatReportDuration,
  formatReportPercent,
} from "./reportCharts";

/** 报告内容用一个弹窗承载，不新开页面 */
export const HistoryReportModal = ({
  report,
  following,
  onClose,
}: {
  report: HistoryReport;
  /** 本期关注变动；null 表示没算（例如直接构造了报告对象） */
  following: EventTypeTotals | null;
  onClose: () => void;
}) => {
  const totalVideos = report.summary.uniqueContents;
  const dailyAverage =
    report.activeDays > 0 ? Math.round((totalVideos / report.activeDays) * 10) / 10 : 0;
  const hourAxisLabels = buildHourAxisLabels();
  const [dailyTrendView, setDailyTrendView] = useState<TrendChartKind>("bar");

  return (
    <Modal
      open
      onClose={onClose}
      ariaLabel={`${report.kindLabel} ${report.periodLabel}`}
      closeLabel="关闭报告"
      size="4xl"
      overlayClassName="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      panelClassName="relative max-h-[85vh] w-full overflow-y-auto rounded-2xl bg-white p-6 shadow-xl dark:bg-neutral-900"
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0 pr-10">
          <h2 className="text-xl font-bold text-gray-900 dark:text-neutral-100">
            {report.kindLabel}
          </h2>
          <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
            {report.periodLabel} · 本期 {report.totalDays} 天中有 {report.activeDays} 天有记录
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        {[
          { label: "看过的视频", value: totalVideos },
          { label: "完整播放", value: report.completedPlays },
          { label: "活跃天数", value: report.activeDays },
          { label: "日均视频数", value: dailyAverage },
          ...(report.kind === "year"
            ? [{ label: "最长连续", value: `${report.longestStreak} 天` }]
            : []),
        ].map((item) => (
          <div
            key={item.label}
            className="min-w-[7rem] flex-1 rounded-xl border border-gray-100 bg-gray-50 px-4 py-3 dark:border-neutral-800 dark:bg-neutral-800/50"
          >
            <p className="text-xs text-gray-500 dark:text-neutral-400">{item.label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums text-gray-900 dark:text-neutral-100">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <section className="mt-4 rounded-xl border border-gray-100 p-4 dark:border-neutral-800">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-gray-900 dark:text-neutral-100">
            本期观看时长
          </h3>
          <p className="text-xs text-gray-400 dark:text-neutral-500">按视频进度估算</p>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            {
              label: "累计时长",
              value: formatReportDuration(report.watchTime.totalSeconds),
            },
            {
              label: "日均时长",
              value: formatReportDuration(report.watchTime.averagePerActiveDaySeconds),
            },
            {
              label: "平均每个视频",
              value: formatReportDuration(report.watchTime.averagePerContentSeconds),
            },
            {
              label: "完整播放率",
              value: formatReportPercent(report.completion.completionRate),
            },
          ].map((item) => (
            <div key={item.label}>
              <p className="text-xs text-gray-500 dark:text-neutral-400">{item.label}</p>
              <StatValue value={item.value} />
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
          同一条视频重复观测只取最远进度，扩展未运行时的观看无法计入；
          {report.watchTime.totalContents > 0
            ? `已覆盖 ${report.watchTime.coveredContents}/${report.watchTime.totalContents} 个视频（${formatReportPercent(report.watchTime.coverageRatio)}）。`
            : "本期暂无可估算时长的记录。"}
        </p>
      </section>

      {report.monthlySeries?.length ? (
        <section className="mt-4 rounded-xl border border-gray-100 p-4 dark:border-neutral-800">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-neutral-100">月度趋势</h3>
            <p className="text-xs text-gray-400 dark:text-neutral-500">
              {report.periodLabel.slice(0, 4)} 年 · 按不同视频数
            </p>
          </div>
          <ReportMonthlyBars points={report.monthlySeries} />
        </section>
      ) : null}

      {/* 本期关注变动：报告原本只讲"看了什么"，这里补上"关注关系发生了什么" */}
      {following ? (
        <section className="mt-4 rounded-xl border border-gray-100 p-4 dark:border-neutral-800">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900 dark:text-neutral-100">
              本期关注变动
            </h3>
            <p className="text-xs text-gray-400 dark:text-neutral-500">按插件的关注同步记录统计</p>
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-5 gap-y-2 text-sm">
            <span className="text-gray-600 dark:text-neutral-300">
              新增关注{" "}
              <span className="text-lg font-semibold tabular-nums text-pink-600 dark:text-pink-400">
                {following.followed}
              </span>{" "}
              人
            </span>
            <span className="text-gray-600 dark:text-neutral-300">
              取关{" "}
              <span className="text-lg font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                {following.unfollowed}
              </span>{" "}
              人
            </span>
            <span className="text-gray-600 dark:text-neutral-300">
              改名{" "}
              <span className="text-lg font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                {following.renamed}
              </span>{" "}
              人
            </span>
            <span className="text-gray-600 dark:text-neutral-300">
              账号注销{" "}
              <span className="text-lg font-semibold tabular-nums text-gray-500 dark:text-neutral-400">
                {following.accountGone}
              </span>{" "}
              人
            </span>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
            只有插件建立关注基线之后发生的变动才有记录；刚装上插件的那一期这里会是 0。
          </p>
        </section>
      ) : null}

      <div className="mt-5 rounded-xl border border-gray-100 p-4 dark:border-neutral-800">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-gray-900 dark:text-neutral-100">
              每日观看趋势
            </h3>
            <p className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
              {report.kind === "year"
                ? "按每日不同视频数，热力模式查看年度活跃分布"
                : "按每日不同视频数，柱状比较高低，折线查看变化"}
            </p>
          </div>
          <div className="flex rounded-md border border-gray-200 p-0.5 text-[10px] dark:border-neutral-700">
            {getTrendChartOptions(report.kind === "year" ? 365 : 30).map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setDailyTrendView(option.value)}
                aria-pressed={dailyTrendView === option.value}
                className={`rounded px-2.5 py-1 transition-colors ${
                  dailyTrendView === option.value
                    ? "bg-pink-500 text-white"
                    : "text-gray-500 hover:bg-gray-50 dark:text-neutral-400 dark:hover:bg-neutral-800"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        {dailyTrendView === "heatmap" && report.kind === "year" ? (
          <DailyViewHeatmap points={report.series} />
        ) : dailyTrendView === "line" && report.kind !== "year" ? (
          <DailyViewLineChart points={report.series} />
        ) : (
          <DailyViewChart points={report.series} />
        )}
      </div>

      <div className="mt-4 space-y-4">
        <section className="rounded-xl border border-gray-100 p-4 dark:border-neutral-800">
          <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
            {/* 「最爱时段」并进这张图：它就是分布的最高点，单开一张卡只是占地方。
                  星期分布已废弃——"周几看得多"对回顾没有指导意义，"几点看得多"才有。 */}
            <h3 className="text-sm font-semibold text-gray-900 dark:text-neutral-100">
              24 小时时段分布（个视频）
            </h3>
            <p className="text-xs text-gray-500 dark:text-neutral-400">
              最爱时段{" "}
              <span className="font-semibold text-gray-900 dark:text-neutral-100">
                {formatHourWindow(report.peakHour)}
              </span>
              {report.peakHour ? ` · 共 ${report.peakHour.views} 个视频` : ""}
            </p>
          </div>
          <HourSlotChart values={report.hours} labels={hourAxisLabels} />
        </section>

        {/* 榜单与内容类型分布并排：单放一个 5 行的榜单，右边会空一大片；
              两个都带宽度的占比条，卡片的"形状"也立起来了 */}
        {/* 左窄右宽：UP 主榜单几十个字就够，扇形图要地方放环上的占比标注 */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <section className="rounded-xl border border-gray-100 p-4 dark:border-neutral-800">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-neutral-100">
                看得最多的 UP 主
              </h3>
              <span className="text-xs text-gray-400 dark:text-neutral-500">按观看时长</span>
            </div>
            <ul className="space-y-2">
              {report.topAuthors.map((author) => (
                <li key={author.mid} className="text-sm">
                  <div className="flex items-baseline gap-2">
                    <span
                      className="min-w-0 flex-1 truncate text-gray-700 dark:text-neutral-200"
                      title={author.name}
                    >
                      {author.name}
                    </span>
                    <span className="shrink-0 text-right text-xs tabular-nums text-gray-500 dark:text-neutral-400">
                      观看{" "}
                      <span className="font-medium text-gray-700 dark:text-neutral-200">
                        {formatReportDuration(author.watchSeconds)}
                      </span>
                      <span className="mx-1 text-gray-300 dark:text-neutral-600">·</span>
                      <span className="font-medium text-gray-700 dark:text-neutral-200">
                        {author.uniqueContents}
                      </span>{" "}
                      个视频
                    </span>
                  </div>
                  {/* 占比条：以榜首为满格，一眼看出梯队差距 */}
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-gray-100 dark:bg-neutral-800">
                    <div
                      className="h-full rounded-full bg-pink-400/80"
                      style={{
                        width: `${Math.round(
                          (author.watchSeconds /
                            Math.max(1, report.topAuthors[0]?.watchSeconds ?? 1)) *
                            100,
                        )}%`,
                      }}
                    />
                  </div>
                </li>
              ))}
              {report.topAuthors.length === 0 ? (
                <li className="text-sm text-gray-400 dark:text-neutral-500">本期没有记录</li>
              ) : null}
            </ul>
          </section>

          <section className="rounded-xl border border-gray-100 p-4 dark:border-neutral-800">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-gray-900 dark:text-neutral-100">
                视频时长分布
              </h3>
              <span className="text-xs text-gray-400 dark:text-neutral-500">按不同视频数</span>
            </div>
            <DurationDonut buckets={report.durationBuckets} />
            <p className="mt-3 text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
              缺时长的记录单列一档（灰），不会被算进「5 分钟以内」；
              数据面板里的「历史元数据回填」会把它们补上。
            </p>
          </section>
        </div>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-gray-400 dark:text-neutral-500">
        数字是去重后的视频数；「完整播放」按进度到达片尾计数（≥95% 或接口标记已看完），
        同一视频循环播放会分别计数。两者都只统计视频 / 番剧 / 课程，且都是插件定时观测到的
        下限——扩展没在运行、或循环短于同步间隔时会计少。
      </p>
    </Modal>
  );
};

/** 把「331 小时 48 分」这类统计值渲染为「数字大、单位小」的层级，
 *  避免数字与中文单位同字号同字重、整串发沉显得不协调。 */
export const StatValue = ({ value }: { value: string }) => {
  const parts = value.match(/\d[\d.,]*|[^\d.,]+/g) ?? [value];
  return (
    <p className="mt-1 text-lg font-semibold tabular-nums text-gray-900 dark:text-neutral-100">
      {parts.map((part, index) =>
        /^\d[\d.,]*$/.test(part) ? (
          <span key={index}>{part}</span>
        ) : part.trim() === "" ? (
          <span key={index}> </span>
        ) : (
          <span
            key={index}
            className="ml-0.5 text-sm font-medium text-gray-500 dark:text-neutral-400"
          >
            {part}
          </span>
        ),
      )}
    </p>
  );
};
