import { useId } from "react";
import { ChevronDown } from "lucide-react";
import { SearchInput } from "./SearchInput";

export type ContentSearchType = "all" | "title" | "up" | "bvid" | "avid";

const CONTENT_SEARCH_OPTIONS: Array<{ value: ContentSearchType; label: string }> = [
  { value: "all", label: "综合搜索" },
  { value: "title", label: "视频标题" },
  { value: "up", label: "UP主" },
  { value: "bvid", label: "视频BV号" },
  { value: "avid", label: "视频AV号" },
];

type ContentSearchBarProps = {
  searchType: ContentSearchType;
  onSearchTypeChange: (searchType: ContentSearchType) => void;
  isMenuOpen: boolean;
  onMenuOpenChange: (open: boolean) => void;
  keyword: string;
  onKeywordChange: (keyword: string) => void;
  placeholder: string;
  ariaLabel: string;
  className?: string;
};

export const ContentSearchBar = ({
  searchType,
  onSearchTypeChange,
  isMenuOpen,
  onMenuOpenChange,
  keyword,
  onKeywordChange,
  placeholder,
  ariaLabel,
  className = "",
}: ContentSearchBarProps) => {
  const menuId = useId();
  const selectedOption = CONTENT_SEARCH_OPTIONS.find((option) => option.value === searchType);

  return (
    <div
      className={`group relative flex h-10 min-w-0 items-center rounded-full border border-gray-200 bg-white shadow-sm transition-colors focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100 dark:border-neutral-700 dark:bg-neutral-900 dark:focus-within:border-blue-500 dark:focus-within:ring-blue-500/20 ${className} ${isMenuOpen ? "z-30" : ""}`}
      role="search"
    >
      <SearchInput
        value={keyword}
        onChange={onKeywordChange}
        placeholder={placeholder}
        ariaLabel={ariaLabel}
        type="search"
        iconPosition="right"
        className="flex h-full min-w-0 flex-1 items-center"
        inputClassName="content-search-input h-full min-w-0 flex-1 border-0 bg-transparent px-2.5 pr-10 text-sm text-gray-800 placeholder:text-gray-500 focus:outline-none focus:ring-0 dark:text-neutral-100 dark:placeholder:text-neutral-500"
        clearButtonClassName="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-gray-500 transition-colors hover:text-gray-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 dark:text-neutral-400 dark:hover:text-neutral-100"
        clearIconClassName="h-4 w-4"
        clearLabel="清除搜索内容"
      >
        <div className="relative h-full shrink-0">
          <button
            type="button"
            className="flex h-full items-center gap-1.5 whitespace-nowrap border-r border-gray-200 px-3 text-sm font-medium text-gray-700 transition-colors hover:text-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 dark:border-neutral-700 dark:text-neutral-300 dark:hover:text-blue-400"
            onClick={() => onMenuOpenChange(!isMenuOpen)}
            aria-expanded={isMenuOpen}
            aria-haspopup="menu"
            aria-controls={isMenuOpen ? menuId : undefined}
          >
            <span>{selectedOption?.label ?? "综合搜索"}</span>
            <ChevronDown
              className="h-3.5 w-3.5 text-gray-400 dark:text-neutral-500"
              aria-hidden="true"
            />
          </button>

          {isMenuOpen ? (
            <>
              <button
                type="button"
                aria-label="关闭搜索类型菜单"
                className="fixed inset-0 z-20 cursor-default"
                onClick={() => onMenuOpenChange(false)}
              />
              <div
                id={menuId}
                className="content-search-menu absolute left-0 top-full z-30 mt-2 w-40 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-[0_10px_30px_rgba(15,23,42,0.16)] backdrop-blur-xl dark:border-neutral-700 dark:bg-neutral-900"
                role="menu"
              >
                {CONTENT_SEARCH_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={searchType === option.value}
                    className={`w-full px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500 ${
                      searchType === option.value
                        ? "bg-blue-50 font-medium text-blue-600 dark:bg-blue-500/10 dark:text-blue-400"
                        : "text-gray-700 hover:bg-gray-50 dark:text-neutral-300 dark:hover:bg-neutral-800"
                    }`}
                    onClick={() => {
                      onSearchTypeChange(option.value);
                      onMenuOpenChange(false);
                    }}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </>
          ) : null}
        </div>
      </SearchInput>
    </div>
  );
};
