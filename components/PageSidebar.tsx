import type { ReactNode } from "react";
import { Info } from "lucide-react";

/** 列表页左侧导航栏外壳（收藏夹/关注/互动/消失档案共用）。 */
export const SidebarShell = ({ children }: { children: ReactNode }) => (
  <aside className="ui-glass-rail flex w-64 shrink-0 flex-col border-r border-gray-200 bg-white dark:border-neutral-800 dark:bg-neutral-900">
    {children}
  </aside>
);

/** 左侧导航栏标题行：图标 + 标题 + 右侧操作区。 */
export const SidebarHeader = ({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
}) => (
  <div className="flex items-center justify-between gap-3 border-b border-gray-200 p-4 dark:border-neutral-800">
    <h2 className="flex min-w-0 items-center gap-2 text-lg font-bold text-gray-900 dark:text-neutral-100">
      {icon}
      <span className="truncate">{title}</span>
    </h2>
    {children ? <div className="flex shrink-0 items-center gap-1">{children}</div> : null}
  </div>
);

/** 左侧导航栏底部说明区。 */
export const SidebarFooter = ({ children }: { children: ReactNode }) => (
  <div className="border-t border-gray-200 p-3 text-xs leading-relaxed text-gray-400 dark:border-neutral-800 dark:text-neutral-500">
    {children}
  </div>
);

/** 左栏标题旁的方形图标按钮（刷新 / 同步）。 */
export const SidebarIconButton = ({
  label,
  title,
  onClick,
  disabled = false,
  children,
}: {
  label: string;
  title?: string;
  onClick: () => void;
  disabled?: boolean;
  children: ReactNode;
}) => (
  <button
    type="button"
    title={title ?? label}
    aria-label={label}
    onClick={onClick}
    disabled={disabled}
    className="shrink-0 rounded-md p-2 text-gray-500 transition-colors hover:bg-gray-100 hover:text-pink-500 disabled:opacity-50 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-pink-400"
  >
    {children}
  </button>
);

/** 左栏标题旁的信息按钮：点击展开说明弹层，避免占用顶部区域。 */
export const SidebarInfoPopover = ({ label, children }: { label: string; children: ReactNode }) => (
  <details className="group relative">
    <summary
      aria-label={label}
      title={label}
      className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-gray-100 hover:text-pink-500 dark:text-neutral-400 dark:hover:bg-neutral-800 dark:hover:text-pink-400 [&::-webkit-details-marker]:hidden"
    >
      <Info className="h-4 w-4" aria-hidden="true" />
    </summary>
    <div className="absolute left-0 top-full z-30 mt-2 w-72 max-w-[calc(100vw-3rem)] rounded-xl border border-gray-200 bg-white p-4 text-xs font-normal leading-relaxed text-gray-600 shadow-xl dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
      {children}
    </div>
  </details>
);
