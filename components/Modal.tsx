import { useEffect, useRef, type ReactNode, type RefObject } from "react";
import { X } from "lucide-react";

export const DEFAULT_MODAL_PANEL_CLASS =
  "relative w-full rounded-2xl border border-transparent bg-white p-6 shadow-xl outline-none dark:border-neutral-800 dark:bg-neutral-900";

export type ModalSize = "sm" | "md" | "lg" | "xl" | "2xl" | "3xl" | "4xl" | "5xl";

const SIZE_CLASS: Record<ModalSize, string> = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
};

export type ModalZIndex = 50 | 55 | 60 | 70 | 80 | 100 | 120;

const Z_INDEX_CLASS: Record<ModalZIndex, string> = {
  50: "z-50",
  55: "z-[55]",
  60: "z-[60]",
  70: "z-[70]",
  80: "z-[80]",
  100: "z-[100]",
  120: "z-[120]",
};

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  children: ReactNode;
  role?: "dialog" | "alertdialog";
  ariaLabel?: string;
  labelledBy?: string;
  describedBy?: string;
  /** 自定义 Escape 行为（例如确认步骤先退回上一步）；不传时按关闭处理。 */
  onEscape?: () => void;
  size?: ModalSize;
  zIndex?: ModalZIndex;
  /** 完整替换默认遮罩样式；需要非标准遮罩/内边距时使用。 */
  overlayClassName?: string;
  /** 完整替换默认面板样式；不传时使用统一的面板圆角、边框与内边距。 */
  panelClassName?: string;
  closeLabel?: string;
  closeDisabled?: boolean;
  hideCloseButton?: boolean;
  closeOnBackdrop?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
}

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/**
 * 统一弹窗外壳：遮罩点击、Esc 关闭、焦点陷阱、关闭后焦点恢复与标准关闭按钮。
 * 面板内容与业务状态由调用方保留。
 */
export const Modal = ({
  open,
  onClose,
  children,
  role = "dialog",
  ariaLabel,
  labelledBy,
  describedBy,
  onEscape,
  size = "lg",
  zIndex = 50,
  overlayClassName,
  panelClassName,
  closeLabel = "关闭",
  closeDisabled = false,
  hideCloseButton = false,
  closeOnBackdrop = true,
  initialFocusRef,
}: ModalProps) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousActiveElementRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closeDisabledRef = useRef(closeDisabled);
  const onEscapeRef = useRef(onEscape);

  useEffect(() => {
    onCloseRef.current = onClose;
    closeDisabledRef.current = closeDisabled;
    onEscapeRef.current = onEscape;
  }, [onClose, closeDisabled, onEscape]);

  useEffect(() => {
    if (!open) return;

    previousActiveElementRef.current = document.activeElement as HTMLElement | null;
    const frameId = window.requestAnimationFrame(() => {
      (initialFocusRef?.current ?? dialogRef.current)?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (closeDisabledRef.current) {
          return;
        }
        if (onEscapeRef.current) {
          onEscapeRef.current();
        } else {
          onCloseRef.current();
        }
        return;
      }

      if (event.key !== "Tab" || !dialogRef.current) return;

      const focusableElements = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      );

      if (focusableElements.length === 0) {
        event.preventDefault();
        dialogRef.current.focus();
        return;
      }

      const firstElement = focusableElements[0];
      const lastElement = focusableElements[focusableElements.length - 1];
      const activeElement = document.activeElement;

      if (activeElement === dialogRef.current || !dialogRef.current.contains(activeElement)) {
        event.preventDefault();
        (event.shiftKey ? lastElement : firstElement).focus();
        return;
      }

      if (event.shiftKey && activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frameId);
      document.removeEventListener("keydown", handleKeyDown);
      previousActiveElementRef.current?.focus();
    };
  }, [initialFocusRef, open]);

  if (!open) return null;

  return (
    <div
      className={
        overlayClassName ??
        `fixed inset-0 ${Z_INDEX_CLASS[zIndex]} flex items-center justify-center bg-black/60 px-4 backdrop-blur-sm animate-in fade-in duration-200`
      }
      onMouseDown={(event) => {
        if (closeOnBackdrop && !closeDisabledRef.current && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        role={role}
        aria-modal="true"
        aria-label={ariaLabel}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        tabIndex={-1}
        className={`${panelClassName ?? DEFAULT_MODAL_PANEL_CLASS} ${SIZE_CLASS[size]}`}
      >
        {!hideCloseButton && (
          <button
            type="button"
            onClick={onClose}
            disabled={closeDisabled}
            className="absolute right-4 top-4 inline-flex h-8 w-8 items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-30 dark:text-neutral-500 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
            aria-label={closeLabel}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
        {children}
      </div>
    </div>
  );
};
