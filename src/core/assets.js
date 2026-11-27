/**
 * 资源加载器
 * - 普通模式：按相对路径加载 assets/
 * - 单文件网页版：构建时把资源转成 base64 注入 window.__ASSETS__，此处自动识别
 */
export const IMAGE_LIST = {
  ally: "assets/images/ally.png",
  enemy: "assets/images/enemy.png",
  emblem: "assets/images/emblem.png",
  keyart: "assets/images/keyart.jpg"
};

export const AUDIO_LIST = {
  ui_click: "assets/audio/ui_click.wav",
  gate_good: "assets/audio/gate_good.wav",
  gate_bad: "assets/audio/gate_bad.wav",
  pickup: "assets/audio/pickup.wav",
  hit: "assets/audio/hit.wav",
  unit_die: "assets/audio/unit_die.wav",
  whoosh: "assets/audio/whoosh.wav",
  victory: "assets/audio/victory.wav",
  defeat: "assets/audio/defeat.wav",
  levelup: "assets/audio/levelup.wav",
  count: "assets/audio/count.wav",
  bgm_loop: "assets/audio/bgm_loop.wav"
};

export class Assets {
  constructor() {
    this.images = {};
    this.inline = (typeof window !== "undefined" && window.__ASSETS__) || null;
  }

  url(path) {
    if (this.inline && this.inline[path]) return this.inline[path];
    return new URL(path, document.baseURI).href;
  }

  audioUrls() {
    const out = {};
    for (const k in AUDIO_LIST) out[k] = this.url(AUDIO_LIST[k]);
    return out;
  }

  async load(onProgress) {
    const keys = Object.keys(IMAGE_LIST);
    let done = 0;
    await Promise.all(
      keys.map(
        (key) =>
          new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
              this.images[key] = img;
              done += 1;
              if (onProgress) onProgress(done / keys.length);
              resolve();
            };
            img.onerror = () => {
              console.warn("[Assets] 图片加载失败:", key);
              done += 1;
              if (onProgress) onProgress(done / keys.length);
              resolve();
            };
            img.src = this.url(IMAGE_LIST[key]);
          })
      )
    );
    return this.images;
  }
}
