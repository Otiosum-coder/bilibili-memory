import type { ReactNode } from "react";

/** 标题行里的数量胶囊：列表页统一使用同一种中性色样式。 */
export const CountBadge = ({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) => (
  <span
    className={`whitespace-nowrap rounded-full border border-gray-100 bg-gray-50 px-2 py-1 text-sm font-normal text-gray-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-400 ${className}`}
  >
    {children}
  </span>
);
