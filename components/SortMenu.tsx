import { useId, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SortMenuOption<T extends string> {
  value: T;
  label: string;
  hint?: string;
}

interface SortMenuProps<T extends string> {
  value: T;
  options: Array<SortMenuOption<T>>;
  onChange: (value: T) => void;
  ariaLabel: string;
  leadingIcon?: ReactNode;
  showCheck?: boolean;
  menuWidthClass?: string;
}

/** 列表/卡片页统一的排序下拉：触发器 + 遮罩关闭 + 选项菜单。 */
export const SortMenu = <T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  leadingIcon,
  showCheck = false,
  menuWidthClass = "w-44",
}: SortMenuProps<T>) => {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const selected = options.find((option) => option.value === value);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={ariaLabel}
        className={`flex items-center gap-1.5 rounded-full border bg-gray-50 py-1.5 pl-2.5 pr-2.5 text-sm transition-colors focus:outline-none dark:bg-neutral-800 ${
          open
            ? "border-pink-400 text-pink-600 dark:border-pink-500/50 dark:text-pink-400"
            : "border-gray-200 text-gray-700 hover:border-pink-300 dark:border-neutral-700 dark:text-neutral-100 dark:hover:border-pink-500/50"
        }`}
      >
        {leadingIcon}
        <span className="whitespace-nowrap">{selected?.label ?? "排序"}</span>
        <ChevronDown
          className={`h-3.5 w-3.5 text-gray-400 transition-transform dark:text-neutral-500 ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <>
          <button
            type="button"
            aria-label="关闭排序菜单"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div
            id={menuId}
            role="menu"
            aria-label={ariaLabel}
            className={`absolute right-0 top-full z-20 mt-2 ${menuWidthClass} overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-900`}
          >
            {options.map((option) => {
              const active = option.value === value;
              return (
                <button
                  key={option.value}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  title={option.hint}
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 px-4 py-2 text-left text-sm transition-colors ${
                    active
                      ? "bg-pink-50 font-medium text-pink-600 dark:bg-pink-500/10 dark:text-pink-400"
                      : "text-gray-600 hover:bg-gray-50 dark:text-neutral-300 dark:hover:bg-neutral-800"
                  }`}
                >
                  <span>{option.label}</span>
                  {showCheck && active ? <Check className="h-4 w-4" aria-hidden="true" /> : null}
                </button>
              );
            })}
          </div>
        </>
      ) : null}
    </div>
  );
};
