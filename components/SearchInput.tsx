import type { ReactNode } from "react";
import { Search, X } from "lucide-react";

/** 各列表页统一使用的胶囊搜索框外框 */
export const SEARCH_INPUT_PILL_CLASS =
  "relative flex max-w-full items-center rounded-full border border-gray-200 bg-gray-50 transition-all focus-within:border-pink-400 focus-within:bg-white dark:border-neutral-700 dark:bg-neutral-800 dark:focus-within:bg-neutral-800";

/** 胶囊搜索框内的标准输入样式 */
export const SEARCH_INPUT_FIELD_CLASS =
  "min-w-0 flex-1 bg-transparent py-1.5 pl-2.5 pr-8 text-sm text-gray-700 placeholder-gray-400 focus:outline-none dark:text-neutral-100 dark:placeholder-neutral-500";

const DEFAULT_ICON_CLASS = "ml-3.5 h-4 w-4 shrink-0 text-gray-400 dark:text-neutral-500";

const DEFAULT_CLEAR_BUTTON_CLASS =
  "absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400 hover:text-gray-600 dark:text-neutral-500 dark:hover:text-neutral-300";

const RIGHT_ICON_WRAPPER_CLASS =
  "pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-center text-gray-400 dark:text-neutral-500";

export interface SearchInputProps {
  value: string;
  onChange: (value: string) => void;
  /** 点击清除按钮时触发；不传时仅调用 onChange("") */
  onClear?: () => void;
  placeholder?: string;
  ariaLabel: string;
  /** 搜索框外框样式 */
  className?: string;
  inputClassName?: string;
  iconClassName?: string;
  /** 放大镜在左侧（常规搜索框）还是右侧（带搜索类型前缀的搜索栏） */
  iconPosition?: "left" | "right";
  clearButtonClassName?: string;
  clearIconClassName?: string;
  clearLabel?: string;
  type?: "text" | "search";
  /** 放在输入框之前的附加控件（如搜索类型下拉） */
  children?: ReactNode;
}

/**
 * 统一搜索输入框：放大镜图标、清除按钮与回车/输入行为。
 * 只负责展示，不绑定页面状态；是否重置页码由调用方的 onChange / onClear 处理。
 */
export const SearchInput = ({
  value,
  onChange,
  onClear,
  placeholder,
  ariaLabel,
  className = "",
  inputClassName = "",
  iconClassName = DEFAULT_ICON_CLASS,
  iconPosition = "left",
  clearButtonClassName = DEFAULT_CLEAR_BUTTON_CLASS,
  clearIconClassName = "h-3.5 w-3.5",
  clearLabel = "清空搜索",
  type = "text",
  children,
}: SearchInputProps) => {
  const handleClear = () => {
    if (onClear) {
      onClear();
    } else {
      onChange("");
    }
  };

  return (
    <div className={className}>
      {children}
      {iconPosition === "left" && <Search className={iconClassName} aria-hidden="true" />}
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={inputClassName}
      />
      {iconPosition === "right" && !value && (
        <span className={RIGHT_ICON_WRAPPER_CLASS}>
          <Search className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
      {value ? (
        <button
          type="button"
          onClick={handleClear}
          className={clearButtonClassName}
          aria-label={clearLabel}
        >
          <X className={clearIconClassName} aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
};
