import { BookOpen, ExternalLink, Info } from "lucide-react";

const CODE = "rounded bg-pink-500/10 px-1.5 py-0.5 text-pink-600 dark:bg-pink-400/10 dark:text-pink-300";

export const WebdavTutorial = () => {
  return (
    <div className="ui-app-glass min-h-screen">
      <div className="mx-auto max-w-[820px] px-4 py-10 sm:px-6">
        <header className="ui-glass-card mb-6 p-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-pink-500/10 text-pink-500 dark:bg-pink-400/10 dark:text-pink-300">
              <BookOpen size={18} />
            </span>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-neutral-100">
              WebDAV 配置教程
            </h1>
          </div>
          <p className="mt-3 text-sm leading-6 text-gray-600 dark:text-neutral-300">
            以坚果云为示例，参考教程：
            <a
              href="https://help.jianguoyun.com/?p=2064"
              target="_blank"
              rel="noopener noreferrer"
              className="ml-1 inline-flex items-center gap-1 text-pink-600 hover:text-pink-700 dark:text-pink-300 dark:hover:text-pink-200"
            >
              help.jianguoyun.com/?p=2064
              <ExternalLink size={12} />
            </a>
          </p>
        </header>

        <section className="ui-glass-card p-6">
          <ol className="space-y-4 text-[15px] leading-7 text-gray-600 dark:text-neutral-300">
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-xs font-semibold text-white">
                1
              </span>
              <span>
                <b className="text-gray-800 dark:text-neutral-100">服务器地址</b>：填 WebDAV 根地址，坚果云是
                <code className={`mx-1 ${CODE}`}>https://dav.jianguoyun.com/dav/</code>
                。不要填具体文件或目录地址。
              </span>
            </li>
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-xs font-semibold text-white">
                2
              </span>
              <span>
                <b className="text-gray-800 dark:text-neutral-100">用户名</b>：填坚果云账号邮箱；
                <b className="text-gray-800 dark:text-neutral-100">密码</b>：填「应用密码」，不是登录密码。
              </span>
            </li>
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-xs font-semibold text-white">
                3
              </span>
              <span>
                <b className="text-gray-800 dark:text-neutral-100">远程路径</b>：填一个单独目录，例如
                <code className={`mx-1 ${CODE}`}>/bilibili-memory/</code>
                。目录不存在时会自动创建。
              </span>
            </li>
            <li className="flex gap-3">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-pink-500 text-xs font-semibold text-white">
                4
              </span>
              <span>
                先点「保存配置」，再点「测试连接」。连接成功后，才能使用「备份到 WebDAV」和「从 WebDAV 恢复」。
              </span>
            </li>
          </ol>
        </section>

        <div className="ui-glass-card mt-5 p-6">
          <p className="mb-3 flex items-center gap-2 font-medium text-gray-800 dark:text-neutral-100">
            <Info size={16} className="text-pink-500 dark:text-pink-300" />以坚果云为例，填写后大概是：
          </p>
          <dl className="grid grid-cols-[5.5rem_1fr] gap-y-2 text-sm leading-6">
            <dt className="text-gray-500 dark:text-neutral-400">服务器地址</dt>
            <dd className="break-all text-gray-700 dark:text-neutral-200">https://dav.jianguoyun.com/dav/</dd>
            <dt className="text-gray-500 dark:text-neutral-400">用户名</dt>
            <dd className="text-gray-700 dark:text-neutral-200">你的坚果云账号</dd>
            <dt className="text-gray-500 dark:text-neutral-400">密码</dt>
            <dd className="text-gray-700 dark:text-neutral-200">应用密码（不是登录密码）</dd>
            <dt className="text-gray-500 dark:text-neutral-400">远程路径</dt>
            <dd className="text-gray-700 dark:text-neutral-200">/bilibili-memory/</dd>
          </dl>
        </div>

        <p className="mt-4 px-1 text-sm text-gray-500 dark:text-neutral-400">
          提示：修改任一配置后都要重新「保存配置」，否则自动同步仍会使用旧地址。
        </p>
      </div>
    </div>
  );
};
