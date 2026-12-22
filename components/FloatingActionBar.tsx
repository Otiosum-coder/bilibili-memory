import type { ReactNode } from "react";

/** 管理模式下吸附在底部的操作条：长列表里无需回到顶部找批量操作。 */
export const FloatingActionBar = ({ children }: { children: ReactNode }) => (
  <div className="pointer-events-none fixed inset-x-0 bottom-6 z-30 flex justify-center px-6">
    <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-2.5 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
      {children}
    </div>
  </div>
);
