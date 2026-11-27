/**
 * COUNT WAR · 图片资产加载
 * 运行期资产由 tools/gen_art.py 从 assets/raw/ 生成到 assets/images/。
 * 这里只做一件事：并发加载 + Promise 缓存 + 缺失时返回 null（不抛错），
 * 保证 file:// 打包版个别图缺失时游戏仍能跑。
 */

const NAMES = [
  "soldier_back", "zombie", "golem",
  "gate_plus", "gate_minus",
  "obstacle_barricade", "obstacle_rock", "rail_post",
  "btn_start", "hud_count_panel",
  "icon_soldier", "icon_coin", "icon_star", "icon_question",
  "bg_bridge", "bg_water"
];

const EXT = { bg_bridge: "jpg", bg_water: "jpg" };

const cache = new Map();

export function src(name) {
  return "assets/images/" + name + "." + (EXT[name] || "png");
}

export function load(name) {
  if (cache.has(name)) return cache.get(name);
  const p = new Promise(resolve => {
    const img = new Image();
    img.onload = () => { p.__img = img; resolve(img); };
    img.onerror = () => { p.__img = null; resolve(null); };
    img.src = src(name);
  });
  cache.set(name, p);
  return p;
}

/** 全部预热；返回 {ok, missing[]}，UI 用它决定开屏进度 */
export async function preload(onProgress) {
  const total = NAMES.length;
  let done = 0;
  const results = await Promise.all(NAMES.map(n => load(n).then(img => {
    done++;
    if (onProgress) onProgress(done / total, n);
    return { n, img };
  })));
  const missing = results.filter(r => !r.img).map(r => r.n);
  if (missing.length) console.warn("[Count War] 缺失素材：", missing.join(", "));
  return { ok: missing.length === 0, missing };
}

/** 同步取已加载图（未加载完返回 null，调用方跳过绘制即可） */
export function get(name) {
  const p = cache.get(name);
  return p && p.__img ? p.__img : null;
}

export const ASSET_NAMES = NAMES;
