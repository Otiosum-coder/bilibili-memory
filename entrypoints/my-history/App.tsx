import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { HashRouter, Routes, Route, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Sidebar } from "../../components/Sidebar";
import ScrollToTopButton from "../../components/ScrollToTopButton";
import toast, { Toaster } from "react-hot-toast";
import { UpdateNoticeModal } from "../../components/UpdateNoticeModal";
import { DataBackupReminderModal } from "../../components/DataBackupReminderModal";
import { FirstRunGuideModal } from "../../components/FirstRunGuideModal";
import Dashboard from "../../pages/Dashboard";
import {
  BACKUP_REMINDER_LAST_DISMISSED_AT,
  FIRST_RUN_GUIDE_COMPLETED,
} from "../../utils/constants";
import { getStorageValue, setStorageValue } from "../../utils/storage";

const History = lazy(() =>
  import("../../pages/History").then((module) => ({ default: module.History })),
);
const About = lazy(() =>
  import("../../pages/About").then((module) => ({ default: module.About })),
);
const Favorites = lazy(() =>
  import("../../pages/Favorites").then((module) => ({ default: module.Favorites })),
);
const Settings = lazy(() => import("../../pages/Settings"));
const WebDavSync = lazy(() => import("../../pages/WebDavSync"));
const Welcome = lazy(() => import("../../pages/Welcome"));
const SubscribedCollections = lazy(() => import("../../pages/SubscribedCollections"));
const Following = lazy(() => import("../../pages/Following"));
const Interactions = lazy(() => import("../../pages/Interactions"));
const Vanished = lazy(() => import("../../pages/Vanished"));

const RouteLoading = () => (
  <div className="min-h-screen bg-gray-50/70 p-6 dark:bg-[#0a0a0a]" aria-busy="true">
    <p role="status" className="py-14 text-center text-sm text-gray-500 dark:text-neutral-400">
      正在加载页面…
    </p>
  </div>
);

const DAY_IN_MS = 24 * 60 * 60 * 1000;
const BACKUP_REMINDER_INTERVAL_MS = 7 * DAY_IN_MS;

const BackupReminderController = () => {
  const hasEvaluatedRef = useRef(false);
  const hasShownThisSessionRef = useRef(false);
  const isBackingUpRef = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isBackingUp, setIsBackingUp] = useState(false);

  useEffect(() => {
    if (hasEvaluatedRef.current || hasShownThisSessionRef.current) return;
    hasEvaluatedRef.current = true;

    let isActive = true;

    const evaluateReminder = async () => {
      try {
        const lastDismissedAt = await getStorageValue<number>(BACKUP_REMINDER_LAST_DISMISSED_AT, 0);

        if (!isActive) return;

        const now = Date.now();
        const reminderDue =
          lastDismissedAt === 0 || now - lastDismissedAt >= BACKUP_REMINDER_INTERVAL_MS;

        if (!reminderDue) return;

        setIsOpen(true);
        hasShownThisSessionRef.current = true;
      } catch (error) {
        console.error("读取数据备份提醒状态失败:", error);
        if (!isActive) return;

        setIsOpen(true);
        hasShownThisSessionRef.current = true;
      }
    };

    void evaluateReminder();

    return () => {
      isActive = false;
    };
  }, []);

  const dismissReminder = useCallback(async () => {
    const dismissedAt = Date.now();
    setIsOpen(false);

    try {
      await setStorageValue(BACKUP_REMINDER_LAST_DISMISSED_AT, dismissedAt);
    } catch (error) {
      console.error("保存数据备份提醒状态失败:", error);
    }
  }, []);

  const handleBackup = useCallback(async () => {
    if (isBackingUpRef.current) return;

    isBackingUpRef.current = true;
    setIsBackingUp(true);

    try {
      const { exportHistoryToJSON } = await import("../../utils/export");
      await exportHistoryToJSON();
      await dismissReminder();
      toast.success("历史记录 JSON 已开始下载");
    } catch (error) {
      console.error("备份历史记录失败:", error);
      toast.error("备份失败，请重试");
    } finally {
      isBackingUpRef.current = false;
      setIsBackingUp(false);
    }
  }, [dismissReminder]);

  return (
    <DataBackupReminderModal
      open={isOpen}
      isBackingUp={isBackingUp}
      onClose={() => void dismissReminder()}
      onBackup={() => void handleBackup()}
    />
  );
};

interface MainLayoutProps {
  children: React.ReactNode;
  preview: boolean;
}

const MainLayout = ({ children, preview }: MainLayoutProps) => {
  const location = useLocation();
  const navigate = useNavigate();
  const isWelcome = location.pathname === "/welcome";
  const [isUpdateNoticeOpen, setIsUpdateNoticeOpen] = useState(false);
  const [isUpdateNoticeReady, setIsUpdateNoticeReady] = useState(false);
  const [canEvaluateBackupReminder, setCanEvaluateBackupReminder] = useState(false);
  const [isFirstRunGuideOpen, setIsFirstRunGuideOpen] = useState(false);
  const [isFirstRunGuideReady, setIsFirstRunGuideReady] = useState(false);

  const handleUpdateNoticeOpenChange = useCallback((open: boolean) => {
    setIsUpdateNoticeOpen(open);
  }, []);

  const handleUpdateNoticeReady = useCallback(() => {
    setIsUpdateNoticeReady(true);
  }, []);

  useEffect(() => {
    if (isWelcome) {
      setIsFirstRunGuideOpen(false);
      setIsFirstRunGuideReady(false);
      setIsUpdateNoticeOpen(false);
      setIsUpdateNoticeReady(false);
      setCanEvaluateBackupReminder(false);
      return;
    }

    let isActive = true;
    setIsFirstRunGuideReady(false);
    void getStorageValue(FIRST_RUN_GUIDE_COMPLETED, false)
      .then((completed) => {
        if (!isActive) return;
        setIsFirstRunGuideOpen(!completed);
        setIsFirstRunGuideReady(true);
      })
      .catch((error) => {
        console.error("读取首次引导状态失败:", error);
        if (!isActive) return;
        setIsFirstRunGuideOpen(true);
        setIsFirstRunGuideReady(true);
      });

    return () => {
      isActive = false;
    };
  }, [isWelcome]);

  useEffect(() => {
    const handleGuideStorageChange = (
      changes: Record<string, Browser.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName === "local" && changes[FIRST_RUN_GUIDE_COMPLETED]?.newValue === false) {
        setIsFirstRunGuideOpen(true);
        setIsFirstRunGuideReady(true);
      }
    };
    browser.storage.onChanged.addListener(handleGuideStorageChange);
    return () => browser.storage.onChanged.removeListener(handleGuideStorageChange);
  }, []);

  useEffect(() => {
    if (isWelcome || !isFirstRunGuideReady || isFirstRunGuideOpen) {
      setIsUpdateNoticeReady(false);
      setCanEvaluateBackupReminder(false);
      return;
    }

    if (!isUpdateNoticeReady || isUpdateNoticeOpen) {
      setCanEvaluateBackupReminder(false);
      return;
    }

    const timerId = window.setTimeout(() => setCanEvaluateBackupReminder(true), 300);
    return () => window.clearTimeout(timerId);
  }, [
    isFirstRunGuideOpen,
    isFirstRunGuideReady,
    isUpdateNoticeOpen,
    isUpdateNoticeReady,
    isWelcome,
  ]);

  const completeFirstRunGuide = useCallback(() => {
    setIsFirstRunGuideOpen(false);
    void setStorageValue(FIRST_RUN_GUIDE_COMPLETED, true).catch((error) => {
      console.error("保存首次引导状态失败:", error);
    });
  }, []);

  return (
    <div className="ui-app-glass flex h-screen dark:bg-[#0a0a0a] dark:text-neutral-100">
      {!isWelcome && <Sidebar />}
      {/* 主内容区域 */}
      <div
        className={`${!isWelcome ? "ml-[152px]" : ""} w-full transition-all duration-300`}
        data-style-preview={preview && location.pathname !== "/favorites" ? true : undefined}
      >
        {children}
      </div>
      {!isWelcome && isFirstRunGuideReady && !isFirstRunGuideOpen && (
        <UpdateNoticeModal
          onOpenChange={handleUpdateNoticeOpenChange}
          onReady={handleUpdateNoticeReady}
        />
      )}
      {!isWelcome && canEvaluateBackupReminder && <BackupReminderController />}
      {!isWelcome && isFirstRunGuideReady && (
        <FirstRunGuideModal
          open={isFirstRunGuideOpen}
          onComplete={completeFirstRunGuide}
          onNavigate={navigate}
        />
      )}
    </div>
  );
};

const App = () => {
  const [preview, setPreview] = useState(false);
  const [formatNumbers, setFormatNumbers] = useState(false);
  const styleProps = {
    preview,
    onPreviewChange: setPreview,
    formatNumbers: preview && formatNumbers,
    onFormatNumbersChange: setFormatNumbers,
  };

  return (
    <HashRouter>
      <Toaster position="top-center" />
      <MainLayout preview={preview}>
        <div>
          <Suspense fallback={<RouteLoading />}>
            <Routes>
              <Route path="/welcome" element={<Welcome />} />
              {/* 首页 = 总览；历史记录移到 /history */}
              <Route path="/" element={<Dashboard {...styleProps} />} />
              <Route path="/history" element={<History {...styleProps} />} />
              <Route path="/about" element={<About />} />
              <Route path="/settings" element={<Settings {...styleProps} />} />
              <Route path="/webdav-sync" element={<WebDavSync {...styleProps} />} />
              <Route path="/favorites" element={<Favorites />} />
              <Route path="/following" element={<Following />} />
              <Route path="/interactions" element={<Interactions {...styleProps} />} />
              <Route path="/vanished" element={<Vanished />} />
              {/* 旧地址保留：总览改做首页后，/dashboard 重定向到 / */}
              <Route path="/dashboard" element={<Navigate to="/" replace />} />
              <Route path="/collections" element={<SubscribedCollections {...styleProps} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </div>
        <ScrollToTopButton />
      </MainLayout>
    </HashRouter>
  );
};

export default App;
