import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  ArrowUpRight,
  ChevronDown,
  Github,
  Heart,
  History,
  Info,
  ListChecks,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { FIRST_RUN_GUIDE_COMPLETED, UPDATE_HISTORY } from "../utils/constants";
import { setStorageValue } from "../utils/storage";

const SectionTitle: React.FC<{ icon: React.ReactNode; children: React.ReactNode }> = ({
  icon,
  children,
}) => (
  <div className="mb-4 flex items-center gap-2.5">
    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-pink-500/10 text-pink-500 dark:bg-pink-400/10 dark:text-pink-300">
      {icon}
    </span>
    <h2 className="text-lg font-semibold text-gray-900 dark:text-neutral-100">{children}</h2>
  </div>
);

const FEATURES: string[] = [
  "突破 Bilibili 历史记录的数量限制，按时间排序浏览与搜索",
  "本地保存收藏夹与订阅合集，支持按文件夹增量 / 全量同步",
  "记录关注的 UP 主，追踪改名、取关与账号注销，并保留注销前的名字与曾用名链路",
  "永久保存点赞与投币记录（B 站只留最近 20 条），掉出窗口的条目也不会被删除",
  "「消失档案」汇总收藏、订阅合集、关注、互动四处已查不到的内容，保留消失前的完整快照",
  "所有数据都存储在本地 IndexedDB，可导出 JSON、备份到本地目录或 WebDAV",
  "支持 WebDAV 双向同步，合并时逐字段择优，不因单向覆盖丢数据",
];

const STEPS: string[] = [
  "登录 B 站网页版",
  "安装扩展后，点击扩展图标进入主界面",
  "首次点击同步按钮会全量同步你的数据",
  "之后可在设置页配置自动同步间隔",
];

// 本项目自己的版本（0.x）与上游 bilibili-history-wxt 的历史（2.x 等）分开，
// 上游只收在折叠区里，避免把别人的更新记录当成自己的堆在首页。
const PROJECT_RELEASES = UPDATE_HISTORY.filter((r) => r.version.split(".")[0] === "0");
const UPSTREAM_RELEASES = UPDATE_HISTORY.filter((r) => r.version.split(".")[0] !== "0");

export const About: React.FC = () => {
  const [version, setVersion] = useState<string>("");

  useEffect(() => {
    // 兼容 Chrome/Firefox
    const manifest = browser?.runtime?.getManifest?.();
    if (manifest?.version) {
      setVersion(manifest.version);
    }
  }, []);

  /** 把首次引导的完成标记重置，MainLayout 监听到后会在当前页面重新打开引导 */
  const replayFirstRunGuide = async () => {
    await setStorageValue(FIRST_RUN_GUIDE_COMPLETED, false);
    toast.success("首次引导已重新打开");
  };

  return (
    <div className="ui-app-glass min-h-screen">
      <div className="mx-auto max-w-[920px] px-4 py-10 sm:px-6">
        {/* 品牌 lockup：图标 + 「bilibili memory」艺术字 + 标语，右侧配版本号。
            侧边栏只有 160px 放不下艺术字，所以完整组合放在这里。 */}
        <header className="ui-glass-card relative mb-6 overflow-hidden p-6 sm:p-8">
          <span
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-pink-400/20 blur-3xl"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-indigo-400/20 blur-3xl"
          />
          <div className="relative flex flex-wrap items-center justify-between gap-4">
            <img
              src="/brand/lockup.png"
              alt="哔哩哔哩记忆 · 留住你在 B 站的每一份喜欢"
              className="w-full max-w-[420px]"
            />
            {version ? (
              <span className="rounded-full border border-white/70 bg-white/60 px-3 py-1 text-sm font-medium text-gray-600 backdrop-blur dark:border-white/10 dark:bg-white/10 dark:text-neutral-300">
                v{version}
              </span>
            ) : null}
          </div>
        </header>

        <div className="space-y-5">
          <section className="ui-glass-card p-6">
            <SectionTitle icon={<Info size={18} />}>简介</SectionTitle>
            <div className="space-y-4 text-[15px] leading-7 text-gray-600 dark:text-neutral-300">
              <p>
                B 站的历史记录、收藏夹都有上限，关注的 UP 主也可能改名、注销或删除内容。
                等到某天想回头找的时候，往往已经什么都不剩了。
              </p>
              <p>
                这个扩展把观看历史、收藏夹、订阅合集、关注列表，以及点赞过与
                投币过的视频都保存在本地 IndexedDB 里，并记录关注关系每天的变动——谁被新关注了、
                谁被取关了、谁改了名字、谁注销了账号。目的是让"我到底丢了什么"这个问题有答案。
                B 站的点赞与投币列表只保留最近 20 条，超出之后在 B 站上再也查不到，只能靠本地留存。
              </p>
            </div>
          </section>

          <section className="ui-glass-card p-6">
            <SectionTitle icon={<Sparkles size={18} />}>功能特点</SectionTitle>
            <ul className="grid gap-3 sm:grid-cols-2">
              {FEATURES.map((feature, index) => (
                <li
                  key={index}
                  className="flex gap-3 rounded-xl border border-white/60 bg-white/55 p-3 text-[15px] leading-6 text-gray-600 dark:border-white/10 dark:bg-white/[0.06] dark:text-neutral-300"
                >
                  <Sparkles size={15} className="mt-1 shrink-0 text-pink-500 dark:text-pink-300" />
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
          </section>

          <section className="ui-glass-card p-6">
            <SectionTitle icon={<ListChecks size={18} />}>使用说明</SectionTitle>
            <ol className="space-y-3">
              {STEPS.map((step, index) => (
                <li
                  key={index}
                  className="flex items-start gap-3 text-[15px] leading-6 text-gray-600 dark:text-neutral-300"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-xs font-semibold text-white">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            {/* 首次引导原本放在「数据与存储管理」里，但它既不涉及数据也不涉及存储，
                只是重看一遍介绍，放在关于页更合适。 */}
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void replayFirstRunGuide()}
                className="inline-flex items-center gap-2 rounded-lg bg-pink-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-pink-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-pink-400 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-neutral-900"
              >
                <RotateCcw size={15} />
                重新查看首次引导
              </button>
              <p className="text-xs text-gray-400 dark:text-neutral-500">
                引导会依次指向侧边栏入口、历史记录工具栏与备份功能。
              </p>
            </div>
          </section>

          <section className="ui-glass-card p-6">
            <SectionTitle icon={<ShieldCheck size={18} />}>隐私说明</SectionTitle>
            <p className="text-[15px] leading-7 text-gray-600 dark:text-neutral-300">
              所有数据都存储在本地，不会上传到任何服务器。扩展不收集个人信息或浏览数据。
              使用云同步或 WebDAV 备份时，数据只会发往你自己配置的服务地址。
            </p>
          </section>

          <section className="ui-glass-card p-6">
            <SectionTitle icon={<Heart size={18} />}>开源与致谢</SectionTitle>
            <p className="text-[15px] leading-7 text-gray-600 dark:text-neutral-300">
              本项目基于开源项目 bilibili-history-wxt 二次开发，在原项目基础上增加了关注 UP
              主追踪等能力。原项目采用 MIT 许可证，版权归原作者及贡献者所有，详见仓库根目录的
              LICENSE 文件。
            </p>
            <div className="mt-4 space-y-3">
              <a
                href="https://github.com/Otiosum-coder/bilibili-memory"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-xl border border-white/60 bg-white/55 p-3 transition-colors hover:border-pink-200 hover:bg-white/75 dark:border-white/10 dark:bg-white/[0.06] dark:hover:border-pink-500/30 dark:hover:bg-white/[0.1]"
              >
                <span className="flex shrink-0 items-center gap-2 text-sm font-medium text-gray-700 dark:text-neutral-200">
                  <Github size={16} />
                  项目地址
                </span>
                <span className="truncate text-sm text-pink-600 dark:text-pink-300">
                  https://github.com/Otiosum-coder/bilibili-memory
                </span>
                <ArrowUpRight size={16} className="shrink-0 text-gray-400 dark:text-neutral-500" />
              </a>
              <a
                href="https://github.com/mundane799699/bilibili-history-wxt"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-3 rounded-xl border border-white/60 bg-white/55 p-3 transition-colors hover:border-pink-200 hover:bg-white/75 dark:border-white/10 dark:bg-white/[0.06] dark:hover:border-pink-500/30 dark:hover:bg-white/[0.1]"
              >
                <span className="flex shrink-0 items-center gap-2 text-sm font-medium text-gray-700 dark:text-neutral-200">
                  <Github size={16} />
                  上游项目
                </span>
                <span className="truncate text-sm text-pink-600 dark:text-pink-300">
                  https://github.com/mundane799699/bilibili-history-wxt
                </span>
                <ArrowUpRight size={16} className="shrink-0 text-gray-400 dark:text-neutral-500" />
              </a>
            </div>
            <p className="mt-4 text-sm text-gray-600 dark:text-neutral-300">
              仓库代码同样以 MIT 许可证开源，欢迎查看与改进。
            </p>
          </section>

          <section className="ui-glass-card p-6">
            <SectionTitle icon={<History size={18} />}>更新日志</SectionTitle>
            <div className="space-y-3">
              {PROJECT_RELEASES.map((release, index) => (
                <details
                  key={release.version}
                  open={index === 0}
                  className="group rounded-xl border border-white/60 bg-white/55 dark:border-white/10 dark:bg-white/[0.06]"
                >
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 [&::-webkit-details-marker]:hidden">
                    <span className="flex items-center gap-2">
                      <span className="rounded-full bg-pink-500/10 px-2.5 py-0.5 text-sm font-semibold text-pink-600 dark:bg-pink-400/10 dark:text-pink-300">
                        {release.version}
                      </span>
                      {index === 0 ? (
                        <span className="rounded-full bg-pink-500 px-2 py-0.5 text-[11px] font-medium text-white">
                          最新
                        </span>
                      ) : null}
                    </span>
                    <span className="flex items-center gap-2 text-sm text-gray-500 dark:text-neutral-400">
                      {release.date}
                      <ChevronDown
                        size={16}
                        className="transition-transform group-open:rotate-180"
                      />
                    </span>
                  </summary>
                  <ul className="space-y-1.5 px-4 pb-4">
                    {release.changes.map((change, i) => (
                      <li
                        key={i}
                        className="flex gap-2 text-sm leading-6 text-gray-600 dark:text-neutral-300"
                      >
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-pink-400" />
                        <span>{change}</span>
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>

            {UPSTREAM_RELEASES.length ? (
              <details className="group mt-3 rounded-xl border border-white/60 bg-white/40 dark:border-white/10 dark:bg-white/[0.04]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-2 p-4 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center gap-2 text-sm font-medium text-gray-700 dark:text-neutral-200">
                    <Github size={15} />
                    上游项目历史更新（bilibili-history-wxt）
                  </span>
                  <span className="flex items-center gap-2 text-xs text-gray-500 dark:text-neutral-400">
                    {UPSTREAM_RELEASES.length} 个版本
                    <ChevronDown size={15} className="transition-transform group-open:rotate-180" />
                  </span>
                </summary>
                <div className="space-y-2 px-4 pb-4">
                  {UPSTREAM_RELEASES.map((release) => (
                    <details
                      key={release.version}
                      className="rounded-lg border border-white/50 bg-white/40 px-3 py-2 dark:border-white/10 dark:bg-white/[0.04]"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm [&::-webkit-details-marker]:hidden">
                        <span className="font-medium text-gray-700 dark:text-neutral-200">
                          {release.version}
                        </span>
                        <span className="text-xs text-gray-500 dark:text-neutral-400">
                          {release.date}
                        </span>
                      </summary>
                      <ul className="mt-2 space-y-1.5">
                        {release.changes.map((change, i) => (
                          <li
                            key={i}
                            className="flex gap-2 text-sm leading-6 text-gray-600 dark:text-neutral-300"
                          >
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-gray-300 dark:bg-neutral-600" />
                            <span>{change}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  ))}
                </div>
              </details>
            ) : null}
          </section>

          <footer className="pt-2 text-center text-xs text-gray-400 dark:text-neutral-500">
            哔哩哔哩记忆 · 数据仅存本地
          </footer>
        </div>
      </div>
    </div>
  );
};
