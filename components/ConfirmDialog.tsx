import type { ReactNode } from "react";
import { AlertTriangle, LoaderCircle } from "lucide-react";
import { Modal, type ModalSize, type ModalZIndex } from "./Modal";

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  description?: ReactNode;
  /** 标题与说明下方的补充内容（列表、输入框、提示等）。 */
  children?: ReactNode;
  /** 标题左侧图标；不传则不显示图标区块。 */
  icon?: ReactNode;
  confirmLabel: ReactNode;
  pendingLabel?: ReactNode;
  cancelLabel?: string;
  isPending?: boolean;
  confirmDisabled?: boolean;
  confirmIcon?: ReactNode;
  labelledBy: string;
  describedBy?: string;
  size?: ModalSize;
  zIndex?: ModalZIndex;
  overlayClassName?: string;
  panelClassName?: string;
}

const CANCEL_CLASS =
  "rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800";

const CONFIRM_CLASS =
  "inline-flex min-w-24 items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-red-500 dark:hover:bg-red-600";

/** 统一二次确认弹窗：危险图标、标题、说明、取消/确认按钮与加载态。 */
export const ConfirmDialog = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  children,
  icon,
  confirmLabel,
  pendingLabel,
  cancelLabel = "取消",
  isPending = false,
  confirmDisabled = false,
  confirmIcon,
  labelledBy,
  describedBy,
  size = "md",
  zIndex = 50,
  overlayClassName,
  panelClassName,
}: ConfirmDialogProps) => {
  return (
    <Modal
      open={open}
      onClose={onClose}
      role="alertdialog"
      labelledBy={labelledBy}
      describedBy={describedBy}
      size={size}
      zIndex={zIndex}
      overlayClassName={overlayClassName}
      panelClassName={
        panelClassName ??
        "relative w-full rounded-2xl bg-white p-6 shadow-xl outline-none dark:bg-neutral-900"
      }
      closeDisabled={isPending}
      hideCloseButton
    >
      <div className={icon ? "flex items-start gap-3" : undefined}>
        {icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400">
            {icon}
          </div>
        )}
        <div className={icon ? "min-w-0" : undefined}>
          <h2 id={labelledBy} className="text-lg font-bold text-gray-900 dark:text-neutral-100">
            {title}
          </h2>
          {description ? (
            <p
              id={describedBy}
              className="mt-2 text-sm leading-relaxed text-gray-600 dark:text-neutral-400"
            >
              {description}
            </p>
          ) : null}
        </div>
      </div>

      {children}

      <div className="mt-6 flex justify-end gap-3">
        <button type="button" onClick={onClose} disabled={isPending} className={CANCEL_CLASS}>
          {cancelLabel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isPending || confirmDisabled}
          aria-busy={isPending || undefined}
          className={CONFIRM_CLASS}
        >
          {isPending ? (
            <LoaderCircle className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            confirmIcon
          )}
          {isPending ? (pendingLabel ?? confirmLabel) : confirmLabel}
        </button>
      </div>
    </Modal>
  );
};

export const ConfirmWarningIcon = () => <AlertTriangle className="h-5 w-5" aria-hidden="true" />;
