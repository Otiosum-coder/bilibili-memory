/** 时间与时长格式化。抽出来是因为多个模块要用，且格式必须一致 */
const countFormatter = new Intl.NumberFormat("zh-CN");

export const formatCount = (value: number): string =>
  Number.isFinite(value) ? countFormatter.format(value) : String(value);

export interface DateTimeFormatOptions {
  /** 是否显示秒，默认 true */
  seconds?: boolean;
  /** 缺失或非法值的回退文本，默认 "—" */
  fallback?: string;
}

const pad2 = (value: number) => `${value}`.padStart(2, "0");

/** 毫秒时间戳 → `YYYY/M/D HH:mm:ss`（可选不显示秒） */
export const formatDateTime = (
  timestamp: number | undefined | null,
  { seconds = true, fallback = "—" }: DateTimeFormatOptions = {},
): string => {
  if (!timestamp) return fallback;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return fallback;
  const datePart = `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
  const timePart = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
  return seconds ? `${datePart} ${timePart}:${pad2(date.getSeconds())}` : `${datePart} ${timePart}`;
};

/** 不显示秒的毫秒时间戳格式（列表、存档里常用） */
export const formatDateTimeMinutes = (
  timestamp: number | undefined | null,
  fallback = "",
): string => formatDateTime(timestamp, { seconds: false, fallback });

/** 毫秒时间戳 → `YYYY/M/D`；缺失或非法值返回 fallback */
export const formatDate = (timestamp: number | undefined | null, fallback = ""): string => {
  if (!timestamp) return fallback;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return fallback;
  return `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`;
};

/** 秒 → `mm:ss` 或 `hh:mm:ss` */
export const formatDuration = (seconds: number | undefined | null): string => {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return "00:00";
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hours > 0
    ? `${pad2(hours)}:${pad2(minutes)}:${pad2(secs)}`
    : `${pad2(minutes)}:${pad2(secs)}`;
};
