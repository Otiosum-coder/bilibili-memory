import { LoaderCircle, RefreshCw } from "lucide-react";
import { Switch } from "./Switch";

interface SyncSettingCardProps {
  title: string;
  description: string;
  enabled: boolean;
  onEnabledChange: (checked: boolean) => void;
  /** 预设间隔（分钟）→ 展示文案 */
  intervalLabels: Record<number, string>;
  intervalMinutes: number;
  onIntervalChange: (minutes: number) => void;
  onManualSync: () => void;
  syncBusy: boolean;
  tone?: "blue" | "pink";
}

/** 设置页的「自动同步 + 间隔预设 + 立即同步」单项卡片。 */
export const SyncSettingCard = ({
  title,
  description,
  enabled,
  onEnabledChange,
  intervalLabels,
  intervalMinutes,
  onIntervalChange,
  onManualSync,
  syncBusy,
  tone = "blue",
}: SyncSettingCardProps) => {
  const activePresetClass =
    tone === "pink"
      ? "bg-pink-50 font-medium text-pink-600 dark:bg-pink-500/10 dark:text-pink-300"
      : "bg-blue-50 font-medium text-blue-600 dark:bg-blue-500/10 dark:text-blue-300";
  const manualSyncHoverClass =
    tone === "pink"
      ? "hover:border-pink-300 hover:text-pink-600 dark:hover:border-pink-500/40"
      : "hover:border-blue-300 hover:text-blue-600 dark:hover:border-blue-500/40";

  return (
    <div className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-gray-800 dark:text-neutral-100">{title}</p>
          <p className="mt-1 text-xs text-gray-500 dark:text-neutral-400">{description}</p>
        </div>
        <Switch
          checked={enabled}
          onChange={onEnabledChange}
          label={`${title}自动同步`}
          tone={tone}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {Object.entries(intervalLabels).map(([minutesKey, label]) => {
          const minutes = Number(minutesKey);
          return (
            <button
              key={minutes}
              type="button"
              disabled={!enabled}
              onClick={() => onIntervalChange(minutes)}
              aria-pressed={intervalMinutes === minutes}
              className={`rounded-full px-3 py-1 text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                intervalMinutes === minutes
                  ? activePresetClass
                  : "text-gray-500 hover:bg-gray-100 dark:text-neutral-400 dark:hover:bg-neutral-800"
              }`}
            >
              {label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={onManualSync}
          disabled={syncBusy}
          className={`ml-auto inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1 text-xs text-gray-600 transition-colors disabled:opacity-60 dark:border-neutral-700 dark:text-neutral-300 ${manualSyncHoverClass}`}
        >
          {syncBusy ? (
            <LoaderCircle className="h-3 w-3 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
          )}
          {syncBusy ? "同步中…" : "立即同步"}
        </button>
      </div>
    </div>
  );
};
