import type { ReactNode } from "react";

interface FilterBarProps {
  as?: "div" | "section";
  className?: string;
  dataTour?: string;
  children: ReactNode;
}

/** 列表页顶部筛选/工具条卡片：统一圆角、边框、内边距与响应式方向。 */
export const FilterBar = ({
  as: Tag = "div",
  className = "",
  dataTour,
  children,
}: FilterBarProps) => (
  <Tag
    data-tour={dataTour}
    className={`ui-filter-bar mb-6 flex flex-col justify-between gap-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm dark:border-neutral-800 dark:bg-neutral-900 ${className}`}
  >
    {children}
  </Tag>
);
