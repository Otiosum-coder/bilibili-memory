export interface StylePreviewProps {
  preview: boolean;
  onPreviewChange: (enabled: boolean) => void;
  formatNumbers: boolean;
  onFormatNumbersChange: (enabled: boolean) => void;
}

const countFormatter = new Intl.NumberFormat("zh-CN");

export const formatPreviewCount = (value: number, enabled: boolean) =>
  enabled && Number.isFinite(value) ? countFormatter.format(value) : value;

export const RailPreviewSwitch = (props: StylePreviewProps) => (
  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 px-4 py-2.5 dark:border-neutral-800">
    <StylePreviewSwitch {...props} />
  </div>
);

export const StylePreviewSwitch = ({
  preview,
  onPreviewChange,
  formatNumbers,
  onFormatNumbersChange,
}: StylePreviewProps) => (
  <>
    <div
      role="group"
      aria-label="页面样式预览"
      title="只在当前标签页预览，刷新后恢复原版"
      className="inline-flex shrink-0 rounded-full border border-slate-200/80 bg-white/70 p-0.5 text-xs dark:border-white/10 dark:bg-black/20"
    >
      {[false, true].map((enabled) => (
        <button
          key={String(enabled)}
          type="button"
          aria-pressed={preview === enabled}
          onClick={() => onPreviewChange(enabled)}
          className={`rounded-full px-3 py-1.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-500 motion-reduce:transition-none ${
            preview === enabled
              ? "bg-pink-100 text-pink-800 dark:bg-pink-400/20 dark:text-pink-200"
              : "text-slate-600 hover:text-pink-700 dark:text-neutral-300 dark:hover:text-pink-300"
          }`}
        >
          {enabled ? "实验版" : "原版"}
        </button>
      ))}
    </div>
    {preview && (
      <label
        className="inline-flex cursor-pointer items-center gap-1.5 text-[13px] text-slate-600 dark:text-neutral-300"
        title="给统计数字加千分位，并区分数值和单位"
      >
        <input
          type="checkbox"
          className="h-3.5 w-3.5 accent-pink-600"
          checked={formatNumbers}
          onChange={(event) => onFormatNumbersChange(event.target.checked)}
        />
        数字排版
      </label>
    )}
  </>
);
