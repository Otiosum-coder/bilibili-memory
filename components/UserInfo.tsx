import { useEffect, useState } from "react";
import { Zap } from "lucide-react";

interface BilibiliAccount {
  mid: number;
  uname: string;
  face: string;
  level: number;
  isVip: boolean;
  isSeniorMember: boolean;
  vipLabel: string;
  vipBgColor: string;
  vipTextColor: string;
}

/**
 * 侧边栏的账号卡片（152px 侧栏内的紧凑版个人资料卡）。
 *
 * 上游实现读取的是云服务的登录态（会请求 bilibilihistory.com）。云同步已随本 fork
 * 移除，这里改为直接读本地 B 站的登录态，不再联系任何第三方服务。
 *
 * 结构：顶部渐变横幅（向下渐隐，融入侧栏背景）+ 居中头像 + 昵称 + 会员/等级并排徽章 + UID。
 * 不使用独立卡片外框，让账号区域像侧栏自身的头部；整块可点击，打开 B 站个人空间。
 * 不展示签名；未登录时显示引导文案。
 */
export const UserInfo = () => {
  const [account, setAccount] = useState<BilibiliAccount | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const load = async () => {
      try {
        const cookies = await browser.cookies.getAll({ domain: "bilibili.com" });
        const sessdata = cookies.find((cookie) => cookie.name === "SESSDATA")?.value;
        if (!sessdata) {
          if (active) setAccount(null);
          return;
        }

        const response = await fetch("https://api.bilibili.com/x/web-interface/nav", {
          headers: { Cookie: `SESSDATA=${sessdata}` },
        });
        const data = await response.json();
        if (!active) return;

        if (data?.code === 0 && data.data?.mid) {
          setAccount({
            mid: data.data.mid,
            uname: data.data.uname ?? "",
            face: data.data.face ?? "",
            level: Number(data.data.level_info?.current_level) || 0,
            isVip: data.data.vipStatus === 1 || data.data.vip?.status === 1,
            isSeniorMember: Number(data.data.is_senior_member) === 1,
            vipLabel: data.data.vip_label?.text || data.data.vip?.label?.text || "大会员",
            vipBgColor: data.data.vip_label?.bg_color || "#fb7299",
            vipTextColor: data.data.vip_label?.text_color || "#ffffff",
          });
        } else {
          setAccount(null);
        }
      } catch {
        if (active) setAccount(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, []);

  return <UserProfileCard account={account} loading={loading} />;
};

const UserProfileCard = ({
  account,
  loading = false,
}: {
  account: BilibiliAccount | null;
  loading?: boolean;
}) => {
  const profileUrl = account?.mid
    ? `https://space.bilibili.com/${account.mid}`
    : "https://www.bilibili.com";
  const label = account ? `打开 ${account.uname} 的 B 站空间` : "打开 B 站";

  return (
    <div className="mb-1 shrink-0">
      <a
        href={profileUrl}
        target="_blank"
        rel="noopener noreferrer"
        title={account?.uname || "未登录 B 站"}
        aria-label={label}
        className="group block outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-pink-300/80 dark:focus-visible:ring-pink-500/50"
      >
        <div
          className="relative h-14 w-full overflow-hidden"
          style={{
            maskImage: "linear-gradient(to bottom, black 30%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, black 30%, transparent 100%)",
          }}
        >
          <div className="absolute inset-0 bg-[linear-gradient(135deg,#f7c6da_0%,#ecd2ef_52%,#d7d8f7_100%)] dark:bg-[linear-gradient(135deg,#47243a_0%,#3a2e51_55%,#282848_100%)]" />
          <svg
            aria-hidden="true"
            viewBox="0 0 152 56"
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full"
          >
            <g fill="rgba(255,255,255,0.34)">
              <ellipse cx="24" cy="30" rx="15" ry="4.5" />
              <ellipse cx="33" cy="25" rx="9" ry="4" />
              <ellipse cx="124" cy="20" rx="17" ry="4.5" />
              <ellipse cx="115" cy="15" rx="9" ry="4" />
            </g>
            <g fill="rgba(255,255,255,0.75)">
              <circle cx="48" cy="11" r="1" />
              <circle cx="140" cy="38" r="0.8" />
              <circle cx="82" cy="32" r="0.7" />
              <circle cx="94" cy="8" r="0.6" />
            </g>
          </svg>
        </div>

        <div className="relative px-2 pb-3 text-center">
          <div className="-mt-8 inline-block">
            <span className="block h-12 w-12 overflow-hidden rounded-full bg-gray-200 shadow-[0_4px_14px_rgba(190,120,150,0.22)] ring-[3px] ring-white transition-transform group-hover:scale-[1.04] dark:bg-neutral-700 dark:ring-neutral-900">
              {loading ? (
                <span className="block h-full w-full animate-pulse bg-gray-200 dark:bg-neutral-700" />
              ) : (
                <img
                  src={account?.face ? account.face.replace(/^http:/, "https:") : "/noface.jpg"}
                  alt="B 站头像"
                  className="h-full w-full object-cover"
                />
              )}
            </span>
          </div>

          {loading ? (
            <div aria-hidden="true" className="flex flex-col items-center">
              <div className="mt-1.5 h-3.5 w-16 animate-pulse rounded bg-gray-200 dark:bg-neutral-700" />
              <div className="mt-2 h-4 w-20 animate-pulse rounded-full bg-gray-100 dark:bg-neutral-800" />
              <div className="mt-1.5 h-2.5 w-14 animate-pulse rounded bg-gray-100 dark:bg-neutral-800" />
            </div>
          ) : account ? (
            <>
              <p
                className="mx-auto mt-1 max-w-full truncate text-sm font-bold leading-5 text-gray-900 transition-colors group-hover:text-pink-600 dark:text-neutral-100 dark:group-hover:text-pink-300"
                title={account.uname}
              >
                {account.uname || `UID ${account.mid}`}
              </p>
              <div className="mt-1 flex flex-nowrap items-center justify-center gap-[3px]">
                {account.isVip ? (
                  <span
                    title={account.vipLabel}
                    className="inline-flex h-[18px] min-w-0 shrink items-center justify-center truncate rounded-full px-1.5 text-[10px] font-semibold leading-none shadow-sm"
                    style={{
                      backgroundColor: account.vipBgColor,
                      color: account.vipTextColor,
                    }}
                  >
                    {account.vipLabel}
                  </span>
                ) : (
                  <span
                    title={
                      account.level > 0
                        ? "正式会员（已通过会员转正答题）"
                        : "注册会员（完成转正答题后成为正式会员）"
                    }
                    className="inline-flex h-[18px] shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-gray-100 px-1.5 text-[10px] font-medium leading-none text-gray-500 ring-1 ring-inset ring-gray-200 dark:bg-neutral-800 dark:text-neutral-300 dark:ring-neutral-700"
                  >
                    {account.level > 0 ? "正式会员" : "注册会员"}
                  </span>
                )}
                {account.isSeniorMember ? (
                  <span
                    title="硬核会员（已通过 LV6 硬核试炼）"
                    className="inline-flex h-[18px] shrink-0 items-center justify-center gap-0.5 whitespace-nowrap rounded-full bg-[#f04b4b] px-1 text-[10px] font-semibold leading-none text-white shadow-sm"
                  >
                    <Zap className="h-2.5 w-2.5 fill-current" strokeWidth={0} aria-hidden="true" />
                    硬核会员
                  </span>
                ) : account.level > 0 ? (
                  <span className="inline-flex h-[18px] shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-[#ff6b4a] px-1.5 text-[10px] font-bold leading-none text-white shadow-sm">
                    LV{account.level}
                  </span>
                ) : null}
              </div>
              <p className="mt-1.5 text-[10px] leading-none tabular-nums text-gray-400 dark:text-neutral-500">
                UID: {account.mid}
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-xs font-medium text-gray-600 dark:text-neutral-300">
                未登录 B 站
              </p>
              <p className="mt-1 text-[10px] leading-none text-gray-400 dark:text-neutral-500">
                点击打开 B 站
              </p>
            </>
          )}
        </div>
      </a>
    </div>
  );
};
