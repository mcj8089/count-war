/**
 * COUNT WAR · 域名锁配置（唯一权威来源）
 * ------------------------------------------------------------------
 * 仅允许 localhost 与 pipygames.com（含本地回环与 www 等价写法）运行。
 * 其他域名：资源照常加载完成 → 等待 3 秒 → 跳转 https://pipygames.com。
 * 线上 SDK（pipysdk）优先执行校验，不可用时由 src/core/sdk.js 兜底。
 */

export const DOMAIN_CONFIG = {
  enabled: true,

  allowedHosts: [
    "localhost",
    "127.0.0.1",
    "::1",
    "pipygames.com",
    "www.pipygames.com"
  ],

  redirectUrl: "https://pipygames.com",
  redirectDelayMs: 3000,

  // 本地双击调试（file://）放行；上线打包前可改 false
  allowFileProtocol: true,
  allowIframe: true,
  debug: false
};

export default DOMAIN_CONFIG;
