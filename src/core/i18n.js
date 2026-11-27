/**
 * COUNT WAR · 多语言
 * 默认英文；URL ?lang=zh 切中文。同一页面只渲染单一语言，游戏内无切换按钮。
 * 所有界面文案均从 config/locales.js 取，禁止中英混排。
 * t(key, vars) 支持 {token} 占位符插值。
 */
import { LOCALES, DEFAULT_LANG } from "../../config/locales.js";

class I18n {
  constructor() {
    const q = new URLSearchParams(location.search).get("lang");
    this.lang = q && LOCALES[q] ? q : DEFAULT_LANG;
    document.documentElement.lang = this.lang === "zh" ? "zh-CN" : "en";
  }

  t(key, vars) {
    const table = LOCALES[this.lang] || LOCALES.en;
    let s = table[key] ?? LOCALES.en[key] ?? key;
    if (vars && typeof s === "string") {
      s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
    }
    return s;
  }

  levelName(i) { return this.t("level_name_" + i); }
  zoneName(key) { return this.t("zone_" + key); }

  /** 数字门标签：图片里没有文字，数值全部由这里生成 */
  gateLabel(op) {
    if (!op) return "";
    const key = op.type === "add" ? "gate_plus"
      : op.type === "sub" ? "gate_minus"
      : op.type === "mul" ? "gate_mul" : "gate_div";
    return this.t(key, { n: op.v });
  }

  get isZh() { return this.lang === "zh"; }
}

export const i18n = new I18n();
export const t = (k, v) => i18n.t(k, v);
export default i18n;
