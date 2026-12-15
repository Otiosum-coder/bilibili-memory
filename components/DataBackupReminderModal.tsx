import { DatabaseBackup } from "lucide-react";
import { DEFAULT_MODAL_PANEL_CLASS, Modal } from "./Modal";

interface DataBackupReminderModalProps {
  open: boolean;
  isBackingUp: boolean;
  onClose: () => void;
  onBackup: () => void;
}

export const DataBackupReminderModal = ({
  open,
  isBackingUp,
  onClose,
  onBackup,
}: DataBackupReminderModalProps) => {
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="data-backup-reminder-title"
      closeLabel="关闭数据备份提醒"
      panelClassName={`${DEFAULT_MODAL_PANEL_CLASS} max-h-[90vh] overflow-y-auto`}
    >
      <div className="flex items-start gap-3 pr-10">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400">
          <DatabaseBackup className="h-5 w-5" />
        </div>
        <div>
          <h2
            id="data-backup-reminder-title"
            className="text-xl font-bold text-gray-900 dark:text-neutral-100"
          >
            请及时备份你的数据
          </h2>
          <p className="mt-1 text-sm text-gray-500 dark:text-neutral-400">
            为重要数据保留一份浏览器之外的副本
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-3 text-sm leading-relaxed text-gray-600 dark:text-neutral-300">
        <p>
          历史记录保存在当前浏览器的本地存储中。清理浏览器数据、卸载或重装扩展、浏览器异常、设备故障等情况，都可能导致数据永久丢失。
        </p>
        <p>
          扩展作者无法访问或恢复未备份的本地数据，请定期导出 JSON 文件，或配置 WebDAV 自动备份。
        </p>
      </div>

      <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm leading-relaxed text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
        建议：重要数据至少保留一份浏览器之外的备份。
      </div>

      <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-4 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-100 focus:outline-none focus:ring-2 focus:ring-amber-500 dark:text-neutral-300 dark:hover:bg-neutral-800"
        >
          我已了解
        </button>
        <button
          type="button"
          onClick={onBackup}
          disabled={isBackingUp}
          aria-busy={isBackingUp}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 dark:focus:ring-offset-neutral-900"
        >
          <DatabaseBackup className="h-4 w-4" />
          {isBackingUp ? "备份中..." : "立即备份"}
        </button>
      </div>
    </Modal>
  );
};
