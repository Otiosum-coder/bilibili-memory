interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** 读屏标签；开关旁边已有可视文字说明时传该文字 */
  label: string;
  disabled?: boolean;
  tone?: "blue" | "pink" | "emerald";
}

/** 统一开关：隐藏的 checkbox + 圆角滑块，保留原生键盘与读屏语义。 */
export const Switch = ({
  checked,
  onChange,
  label,
  disabled = false,
  tone = "blue",
}: SwitchProps) => {
  return (
    <label
      className={`relative mt-0.5 inline-flex shrink-0 cursor-pointer items-center ${
        disabled ? "cursor-not-allowed opacity-50" : ""
      }`}
    >
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        className="peer sr-only"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        disabled={disabled}
      />
      <div
        className={`h-6 w-11 rounded-full bg-gray-200 after:absolute after:left-[2px] after:top-[2px] after:h-5 after:w-5 after:rounded-full after:border after:border-gray-300 after:bg-white after:transition-all after:content-[''] peer-checked:after:translate-x-full peer-checked:after:border-white dark:bg-neutral-700 dark:after:border-neutral-600 ${
          tone === "pink"
            ? "peer-checked:bg-pink-500"
            : tone === "emerald"
              ? "peer-checked:bg-emerald-600"
              : "peer-checked:bg-blue-600"
        }`}
      ></div>
    </label>
  );
};
