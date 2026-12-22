import { useId, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";

export type SearchScope = "current" | "all";

const SCOPE_OPTIONS: Array<{ value: SearchScope; label: string }> = [
  { value: "current", label: "当前内容" },
  { value: "all", label: "全部内容" },
];

export const SEARCH_SCOPE_LABEL: Record<SearchScope, string> = {
  current: "当前内容",
  all: "全部内容",
};

interface ScopedSearchBarProps {
  scope: SearchScope;
  onScopeChange: (scope: SearchScope) => void;
  keyword: string;
  onKeywordChange: (keyword: string) => void;
  onClear?: () => void;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
}

/**
 * 顶部搜索栏：左侧选择搜索范围（当前内容 / 全部内容），右侧输入关键词。
 *
 * 视觉沿用此前内容搜索栏的分体胶囊样式，但只保留范围切换，不再提供字段分类。
 */
export const ScopedSearchBar = ({
  scope,
  onScopeChange,
  keyword,
  onKeywordChange,
  onClear,
  placeholder = "搜索...",
  ariaLabel,
  className = "",
}: ScopedSearchBarProps) => {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const selectedLabel = SEARCH_SCOPE_LABEL[scope];

  const handleClear = () => {
    if (onClear) onClear();
    else onKeywordChange("");
  };

  return (
    <div
      role="search"
      className={`group relative flex h-10 min-w-0 items-center rounded-full border border-gray-200 bg-white shadow-sm transition-colors focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 dark:border-neutral-700 dark:bg-neutral-900 dark:focus-within:border-blue-500 dark:focus-within:ring-blue-500/20 ${className} ${
        open ? "z-30" : ""
      }`}
    >
      <div className="relative h-full shrink-0">
        <button
          type="button"
          className="flex h-full items-center gap-1.5 whitespace-nowrap border-r border-gray-200 px-3 text-sm font-medium text-gray-700 transition-colors hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:text-blue-400"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-controls={open ? menuId : undefined}
        >
          <span>{selectedLabel}</span>
          <ChevronDown
            className="h-3.5 w-3.5 text-gray-400 dark:text-neutral-500"
            aria-hidden="true"
          />
        </button>

        {open ? (
          <>
            <button
              type="button"
              aria-label="关闭搜索范围菜单"
              className="fixed inset-0 z-20 cursor-default"
              onClick={() => setOpen(false)}
            />
            <div
              id={menuId}
              className="content-search-menu absolute left-0 top-full z-30 mt-2 w-36 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-[0_10px_30px_rgba(15,23,42,0.16)] backdrop-blur-xl dark:border-neutral-700 dark:bg-neutral-900"
              role="menu"
            >
              {SCOPE_OPTIONS.map((option) => {
                const active = option.value === scope;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={active}
                    className={`w-full px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                      active
                        ? "bg-blue-50 font-medium text-blue-600 dark:bg-blue-500/10 dark:text-blue-400"
                        : "text-gray-700 hover:bg-gray-50 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    }`}
                    onClick={() => {
                      onScopeChange(option.value);
                      setOpen(false);
                    }}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </>
        ) : null}
      </div>

      <input
        type="text"
        value={keyword}
        onChange={(event) => onKeywordChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="h-full min-w-0 flex-1 border-0 bg-transparent px-2.5 pr-10 text-sm text-gray-800 placeholder:text-gray-500 focus:outline-none focus:ring-0 dark:text-neutral-100 dark:placeholder:text-neutral-500"
      />

      {keyword ? (
        <button
          type="button"
          onClick={handleClear}
          aria-label="清空搜索"
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-gray-500 transition-colors hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 dark:text-neutral-400 dark:hover:text-neutral-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : (
        <span className="pointer-events-none absolute inset-y-0 right-0 flex w-10 items-center justify-center text-gray-400 dark:text-neutral-500">
          <Search className="h-4 w-4" aria-hidden="true" />
        </span>
      )}
    </div>
  );
};
