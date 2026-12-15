import type { ReactNode } from "react";

interface FilterListItemProps {
  active: boolean;
  onClick: () => void;
  label: ReactNode;
  count?: ReactNode;
  countSuffix?: string;
  hint?: string;
  /** stacked：标签在上、计数在下（如关注列表）；inline：标签与计数同行 */
  layout?: "inline" | "stacked";
}

/** 侧栏筛选列表项：选中态高亮 + 数量展示，供关注/互动/消失档案侧栏复用。 */
export const FilterListItem = ({
  active,
  onClick,
  label,
  count,
  countSuffix,
  hint,
  layout = "inline",
}: FilterListItemProps) => {
  const activeClass = active
    ? "bg-pink-50 text-pink-600 dark:bg-pink-500/10 dark:text-pink-400"
    : "";

  if (layout === "stacked") {
    return (
      <button
        type="button"
        onClick={onClick}
        title={hint}
        className={`mb-1 w-full rounded-lg p-3 text-left transition-colors ${
          active ? activeClass : "hover:bg-gray-100 dark:hover:bg-neutral-800"
        }`}
      >
        <div className="truncate font-medium">{label}</div>
        {count !== undefined ? (
          <div className="mt-1 text-xs text-gray-400 dark:text-neutral-500">
            {count}
            {countSuffix ? ` ${countSuffix}` : ""}
          </div>
        ) : null}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      title={hint}
      className={`mb-1 flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
        active
          ? activeClass
          : "text-gray-600 hover:bg-gray-100 dark:text-neutral-300 dark:hover:bg-neutral-800"
      }`}
    >
      <span className="truncate">{label}</span>
      {count !== undefined ? (
        <span className="shrink-0 text-xs text-gray-400 dark:text-neutral-500">{count}</span>
      ) : null}
    </button>
  );
};
