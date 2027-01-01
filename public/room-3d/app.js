"use strict";
/* =====================================================================
   0. 读取内容 + 小工具
   ===================================================================== */
const PRISTINE = "<!doctype html>\n" + document.documentElement.outerHTML;
const DRAFT_KEY = "site3d-draft:" + location.pathname;
const EDIT_MODE = !!(window.SITE && window.SITE.demo) || /[?&]edit\b/.test(location.search);  // 模板 / 预览 / 地址加 ?edit：可以导入、放照片、下载成品
let SITE = window.SITE || { demo: true, modules: [] };
try { const d = localStorage.getItem(DRAFT_KEY); if (d && EDIT_MODE) SITE = JSON.parse(d); } catch (e) {}
const $ = s => document.querySelector(s);
{ const q = location.search.match(/[?&]scene=(\w+)/); if (q) SITE.scene = q[1]; }  // 预览其他场景：index.html?scene=kitchen
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const richTitle = s => esc(s).replace(/&lt;mark&gt;/g, "<mark>").replace(/&lt;\/mark&gt;/g, "</mark>").replace(/&lt;br&gt;/g, "<br>");
const isPhone = () => innerWidth <= 760;
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const pad2 = n => String(n).padStart(2, "0");
const pick = a => a[Math.floor(Math.random() * a.length)];
let toastT; function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600); }

const TYPE_DEFAULT = { about: ["关于", "about"], journey: ["经历", "experience"], works: ["作品", "works"], products: ["产品", "projects"], articles: ["文章", "writing"], hobbies: ["爱好", "hobbies"], travel: ["足迹", "travels"], contact: ["联系", "say hi"], chat: ["和我聊聊", "chat"], custom: ["更多", "more"] };
const MODS = (SITE.modules || []).filter(m => m && m.type && TYPE_DEFAULT[m.type]).map((m, i) => Object.assign({ id: m.type + (i ? "" : ""), label: TYPE_DEFAULT[m.type][0], en: TYPE_DEFAULT[m.type][1], data: {} }, m));
MODS.forEach((m, i) => { if (MODS.findIndex(x => x.id === m.id) !== i) m.id = m.id + "-" + i; });
const MOD = id => MODS.find(m => m.id === id);
const firstOf = type => MODS.find(m => m.type === type);

/* theme */
(() => { const t = SITE.theme || {}, r = document.documentElement.style;
  [["accent", "--accent"], ["ink", "--ink"], ["lime", "--lime"], ["sky", "--sky"], ["paper", "--paper"]].forEach(([k, v]) => { if (t[k]) r.setProperty(v, t[k]); });
  document.title = (SITE.name ? SITE.name + " · " : "") + (SITE.brand || "3D Studio");
  const md = document.querySelector('meta[name="description"]'); if (md && SITE.hero && SITE.hero.sub) md.content = SITE.hero.sub;
})();
const COL = () => { const cs = getComputedStyle(document.documentElement); const g = k => cs.getPropertyValue(k).trim(); return { accent: g("--accent"), ink: g("--ink"), lime: g("--lime"), paper: g("--paper"), sky: g("--sky") }; };

/* =====================================================================
   1. 图标 + 小插画（全部是原创矢量，不含任何公司标志）
   ===================================================================== */
const ICON_PATHS = {
  music: "M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm11-2a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
  wand: "M15 4V2m0 8V8m-4-2H9m12 0h-2m-1.5-3.5L16 4m-1.5 4.5L16 10M3 21l12-12",
  mountain: "M3 20l6-10 4 6 3-4 5 8H3zm6-10l2-3",
  pin: "M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11zm0-8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  pen: "M4 20l4-1 11-11-3-3L5 16l-1 4zm10-13l3 3",
  spark: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 17l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z",
  ball: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3.5 9h17M3.5 15h17M12 3c-3 3-3 15 0 18m0-18c3 3 3 15 0 18",
  cup: "M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5V8zm11 2h2a2 2 0 0 1 0 4h-2M8 2v3m3-3v3",
  plane: "M2 13l20-9-6 18-4-7-10-2zm10 2l4-5",
  key: "M7 15a4 4 0 1 1 3.9-5H21v3h-2v3h-3v-3h-5.1A4 4 0 0 1 7 15z",
  compass: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zm3.5-12.5l-2 5-5 2 2-5 5-2z",
  chart: "M4 20V10m6 10V4m6 16v-7m4 7H2",
  flask: "M9 3h6M10 3v6L4 19a1.5 1.5 0 0 0 1.3 2h13.4a1.5 1.5 0 0 0 1.3-2L14 9V3M7 15h10",
  film: "M4 4h16v16H4zM8 4v16m8-16v16M4 8h4m-4 4h4m-4 4h4m8-8h4m-4 4h4m-4 4h4",
  gem: "M6 3h12l3 6-9 12L3 9l3-6zm-3 6h18M9 3l3 18 3-18",
  code: "M8 7l-5 5 5 5m8-10l5 5-5 5m-3-12l-2 14",
  heart: "M12 20s-8-4.6-8-10.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8 2.8C20 15.4 12 20 12 20z",
  camera: "M4 7h3l2-3h6l2 3h3v12H4zm8 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  book: "M4 4h6a2 2 0 0 1 2 2v14a2 2 0 0 0-2-2H4zm16 0h-6a2 2 0 0 0-2 2v14a2 2 0 0 1 2-2h6z",
  chat: "M4 5h16v11H9l-5 4z",
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18",
  mail: "M3 6h18v12H3zm0 0l9 7 9-7",
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z",
  home: "M3 11l9-7 9 7v9H3zm6 9v-6h6v6"
};
const icon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON_PATHS[k] || ICON_PATHS.spark}"/></svg>`;
const PICS = (() => {
  const I = "#1C2342", R = "#E2434F", L = "#D6F04F", P = "#F9C6CC", B = "#AFC3E6", W = "#FFFDF9";
  const s = b => `<svg viewBox="0 0 240 160" xmlns="http://www.w3.org/2000/svg">${b}</svg>`;
  return {
    chat: s(`<rect x="20" y="20" width="130" height="62" rx="18" fill="${W}" stroke="${I}" stroke-width="3"/><path d="M44 82l-8 18 26-18" fill="${W}" stroke="${I}" stroke-width="3"/><rect x="38" y="38" width="90" height="8" rx="4" fill="${B}"/><rect x="38" y="54" width="60" height="8" rx="4" fill="${P}"/><rect x="100" y="86" width="120" height="52" rx="18" fill="${I}"/><circle cx="135" cy="112" r="6" fill="${L}"/><circle cx="160" cy="112" r="6" fill="${L}"/><circle cx="185" cy="112" r="6" fill="${L}"/>`),
    web: s(`<rect x="22" y="18" width="196" height="124" rx="12" fill="${W}" stroke="${I}" stroke-width="3"/><path d="M22 40h196" stroke="${I}" stroke-width="3"/><circle cx="36" cy="29" r="4" fill="${R}"/><circle cx="50" cy="29" r="4" fill="${L}"/><rect x="38" y="54" width="80" height="60" rx="8" fill="${B}"/><rect x="130" y="54" width="72" height="10" rx="5" fill="${I}"/><rect x="130" y="72" width="56" height="8" rx="4" fill="${P}"/><rect x="130" y="88" width="64" height="8" rx="4" fill="${P}"/><rect x="130" y="104" width="40" height="12" rx="6" fill="${R}"/>`),
    slides: s(`<rect x="52" y="14" width="150" height="96" rx="10" fill="${P}" stroke="${I}" stroke-width="3" transform="rotate(6 127 62)"/><rect x="38" y="30" width="150" height="96" rx="10" fill="${W}" stroke="${I}" stroke-width="3"/><rect x="54" y="46" width="70" height="10" rx="5" fill="${I}"/><rect x="60" y="90" width="14" height="22" fill="${B}"/><rect x="80" y="76" width="14" height="36" fill="${R}"/><rect x="100" y="66" width="14" height="46" fill="${L}"/><circle cx="160" cy="88" r="18" fill="${B}"/><path d="M160 70a18 18 0 0 1 18 18h-18z" fill="${I}"/>`),
    voice: s(`<rect x="70" y="10" width="80" height="140" rx="16" fill="${W}" stroke="${I}" stroke-width="3"/><path d="M84 40q20-12 34 6t20 10" stroke="${B}" stroke-width="6" fill="none"/><circle cx="112" cy="94" r="20" fill="${R}"/><rect x="106" y="82" width="12" height="18" rx="6" fill="${W}"/><path d="M160 60q14 20 0 40m14-52q22 32 0 64" stroke="${I}" stroke-width="3" fill="none" stroke-linecap="round"/><rect x="18" y="40" width="44" height="26" rx="12" fill="${L}"/>`),
    data: s(`<rect x="20" y="20" width="200" height="120" rx="14" fill="${W}" stroke="${I}" stroke-width="3"/><path d="M40 112l40-30 30 18 40-44 50 20" stroke="${R}" stroke-width="5" fill="none" stroke-linejoin="round"/><circle cx="150" cy="56" r="7" fill="${L}" stroke="${I}" stroke-width="3"/><path d="M40 120h160" stroke="${I}" stroke-width="2" stroke-dasharray="4 6"/>`),
    code: s(`<rect x="20" y="20" width="200" height="120" rx="14" fill="${I}"/><path d="M60 62l-18 18 18 18M110 62l18 18-18 18" stroke="${L}" stroke-width="6" fill="none" stroke-linecap="round"/><rect x="146" y="58" width="54" height="8" rx="4" fill="${P}"/><rect x="146" y="76" width="40" height="8" rx="4" fill="${B}"/><rect x="146" y="94" width="48" height="8" rx="4" fill="${R}"/>`),
    design: s(`<circle cx="90" cy="80" r="52" fill="${P}"/><rect x="110" y="40" width="80" height="80" rx="10" fill="${B}" stroke="${I}" stroke-width="3"/><path d="M60 136l70-84 14 12-70 84-20 6z" fill="${L}" stroke="${I}" stroke-width="3"/>`),
    school: s(`<path d="M120 26l94 40-94 40-94-40z" fill="${I}"/><path d="M62 84v30c30 22 86 22 116 0V84l-58 24z" fill="${B}" stroke="${I}" stroke-width="3"/><path d="M200 70v40" stroke="${R}" stroke-width="4"/><circle cx="200" cy="116" r="8" fill="${R}"/>`),
    hardware: s(`<rect x="60" y="30" width="120" height="100" rx="14" fill="${I}"/><rect x="84" y="54" width="72" height="52" rx="8" fill="${L}"/>${[0, 1, 2, 3].map(i => `<rect x="${72 + i * 28}" y="16" width="8" height="16" fill="${I}"/><rect x="${72 + i * 28}" y="128" width="8" height="16" fill="${I}"/>`).join("")}<circle cx="120" cy="80" r="10" fill="${R}"/>`),
    team: s(`<circle cx="80" cy="62" r="20" fill="${P}" stroke="${I}" stroke-width="3"/><circle cx="160" cy="62" r="20" fill="${B}" stroke="${I}" stroke-width="3"/><circle cx="120" cy="52" r="24" fill="${L}" stroke="${I}" stroke-width="3"/><path d="M40 136c4-30 76-30 80 0m0 0c4-30 76-30 80 0" stroke="${I}" stroke-width="3" fill="none"/><path d="M84 132c4-36 68-36 72 0" fill="${R}"/>`)
  };
})();
const pic = k => PICS[k] || PICS.design;

/* =====================================================================
   2. 各模块的二级页面（type → 渲染函数，style 选呈现形式）
   ===================================================================== */
const head = (m, lede) => `<div class="eyebrow">${esc(m.label)} · ${esc(m.en)}</div><h2 class="ptitle">${esc(m.title || m.label)}${SITE.demo === true ? '<span class="demo-tag">✎ 示例内容</span>' : SITE.demo === "preview" ? '<span class="demo-tag">✎ 预览中</span>' : ""}${m.subtitle ? `<span class="en">${esc(m.subtitle)}</span>` : ""}</h2>${(lede || m.lede) ? `<p class="lede">${esc(lede || m.lede)}</p>` : ""}`;
const mdInline = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`(.+?)`/g, "<code>$1</code>");
function mdBlocks(paras) {
  return (paras || []).map(p => { p = String(p);
    if (/^##\s/.test(p)) return `<h2>${mdInline(p.replace(/^##\s*/, ""))}</h2>`;
    const lines = p.split("\n");
    if (lines.every(l => /^\s*(\d+\.|-)\s/.test(l))) { const ol = /^\s*\d/.test(lines[0]); return `<${ol ? "ol" : "ul"}>${lines.map(l => `<li>${mdInline(l.replace(/^\s*(\d+\.|-)\s*/, ""))}</li>`).join("")}</${ol ? "ol" : "ul"}>`; }
    return `<p>${lines.map(mdInline).join("<br>")}</p>`; }).join("");
}
const upSlot = (mid, path) => `<button type="button" class="imgmiss up" data-up="${esc(mid)}|${esc(path)}"><span>📷 点这里放照片</span><small>还没有图片</small></button>`;
const cover = (bg, glyph, dark) => `<div style="position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(circle at 30% 30%,rgba(255,255,255,.35),transparent 60%),${esc(bg || "#AFC3E6")};color:${dark ? "#F6F3EC" : "#1C2342"}"><span style="width:64px;height:64px;opacity:.7">${icon(glyph)}</span></div>`;

const RENDER = {
  about(m) { const d = m.data || {};
    if (m.style === "letter") return head(m) + `<div class="letter"><p class="hand">${esc(d.greet || "你好呀，")}</p>${(d.bio ? [d.bio] : []).concat(d.more || []).map(p => `<p>${esc(p)}</p>`).join("")}${(d.profile || []).length ? `<p>${d.profile.map(([k, v]) => `<b>${esc(k)}</b>：${esc(v)}`).join("　")}</p>` : ""}<p class="sign">— ${esc(SITE.name || "")}</p></div>`;
    const st = (d.stickers || []).slice(0, 4).map((s, i) => `<div class="st s${i + 1}"><b>${esc(s[0])}</b><small>${esc(s[1])}</small></div>`).join("");
    const ph = d.photo ? `<img src="${esc(d.photo)}" alt="${esc(SITE.name)}">` : CAN_UPLOAD && m.style !== "letter" ? `<div style="width:220px;height:220px;align-self:center">${upSlot(m.id, "photo")}</div>` : `<div class="mono">${esc(String(SITE.name || "我").charAt(0))}</div>`;
    return head(m) + `<div class="ab"><div class="abph">${ph}${st}</div><div><p class="lede" style="margin-bottom:14px">${esc(d.bio || "")}</p>
      ${(d.profile || []).length ? `<div class="h3" style="margin-top:6px">小档案</div><table class="prof">${d.profile.map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join("")}</table>` : ""}
      ${(d.toolbox || []).length ? `<div class="h3">工具箱</div><div class="chips">${d.toolbox.map(t => `<i>${esc(t)}</i>`).join("")}</div>` : ""}
      ${(d.badges || []).length ? `<div class="badges">${d.badges.map(b => `<span>${esc(b)}</span>`).join("")}</div>` : ""}</div></div>`;
  },
  journey(m) { const d = m.data || {}, items = d.items || [];
    let body;
    if (m.style === "timeline") body = `<div class="tl">${items.map((it, i) => `<article style="animation-delay:${i * .06}s"><div class="yr">${esc(it.yr || "")}</div><h4>${esc(String(it.org || "").replace(/\n/g, " "))}<small>${esc(it.title || "")}</small></h4>${it.desc ? `<p style="margin:0">${esc(it.desc)}</p>` : ""}${(it.pts || []).length ? `<ul>${it.pts.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}</article>`).join("")}</div>`;
    else if (m.style === "cards") body = `<div class="hb">${items.map(it => `<section style="--hbg:${esc(it.bg || "#fff")}"><div class="yr" style="font-family:var(--f-hand);color:var(--accent);font-size:19px">${esc(it.yr || "")}</div><div class="hbh"><h4>${esc(String(it.org || "").replace(/\n/g, " "))}</h4></div><b>${esc(it.title || "")}</b>${(it.pts || []).length ? `<ul style="margin:0;padding-left:1.2em;font-size:13.5px">${it.pts.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : `<p>${esc(it.desc || "")}</p>`}</section>`).join("")}</div>`;
    else body = `<div class="book"><div class="toc"><div class="tt">Contents · 目录</div>${items.map((it, i) => `<button type="button" data-pg="${i}"><em>${pad2(i + 1)}</em>${esc(String(it.org || "").replace(/\n/g, " "))}</button>`).join("")}</div><div><div class="spread" id="spread"></div><div class="bnav"><button type="button" id="bprev">← 上一章</button><span id="bpno"></span><button type="button" id="bnext">下一章 →</button></div></div></div>`;
    const cases = (d.cases || []).length ? `<div class="h3">项目复盘 · Case studies</div><div class="cases">${d.cases.map(c => `<button type="button" class="case" data-art="${c.article == null ? "" : c.article}"><div class="cv" style="--cbg:${esc(c.bg || "#AFC3E6")}">${esc(c.org || "")}${pic(c.pic)}</div><div class="ci"><h4>${esc(c.t)}</h4><div class="chips">${(c.tags || []).map(t => `<i>${esc(t)}</i>`).join("")}</div>${c.article != null ? `<small>读完整复盘 →</small>` : ""}</div></button>`).join("")}</div>` : "";
    return head(m) + body + cases;
  },
  works(m) { const d = m.data || {};
    const media = (w, i) => {
      if (w.kind === "gallery") return `<div class="gal">${(w.imgs || []).map(g => `<button type="button" style="--ar:${+g[3] || 1}" data-full="${esc(g[1] || g[0])}" data-cap="${esc(g[2] || "")}"><img loading="lazy" src="${esc(g[0])}" alt="${esc(g[2] || "")}"></button>`).join("")}</div>`;
      const vert = w.vertical ? " phone" : "";
      if (w.kind === "video") return `<div class="media${vert}" data-v="${i}">${w.poster ? `<img src="${esc(w.poster)}" alt="">` : CAN_UPLOAD ? upSlot(m.id, `items.${i}.poster`) : cover(w.bg, "film", w.dark)}<button type="button" class="play">▶ 播放${w.dur ? " " + esc(w.dur) : ""}</button></div>`;
      if (w.kind === "image") return `<div class="media${vert}">${w.src ? `<img loading="lazy" src="${esc(w.src)}" alt="${esc(w.t)}" data-full="${esc(w.src)}" style="cursor:zoom-in">` : CAN_UPLOAD ? upSlot(m.id, `items.${i}.src`) : cover(w.bg, w.icon || "camera", w.dark)}</div>`;
      return "";
    };
    const txt = (w, i) => `<div class="wtx"><span class="wno">${pad2(i + 1)} · ${esc(w.type || "")}</span><h4>${esc(w.t)}</h4><p>${esc(w.d || "")}</p>${(w.tags || []).length ? `<div class="wtags">${w.tags.map(t => `<i>${esc(t)}</i>`).join("")}</div>` : ""}${w.note ? `<span class="wnote">${esc(w.note)}</span>` : ""}${w.url ? `<a class="wlink" href="${esc(w.url)}" target="_blank" rel="noopener">打开看看 ↗</a>` : ""}</div>`;
    return head(m) + `<div class="hb" style="gap:18px">${(d.items || []).map((w, i) => {
      const cls = w.shape === "feature" ? " full feat" : (w.shape === "wide" || w.kind === "gallery") ? " full" : "";
      return `<article class="wk${cls}${w.dark ? " dark" : ""}" style="--wbg:${esc(w.bg || "#EDF1F8")};animation-delay:${i * .07}s">${w.shape === "feature" ? txt(w, i) + media(w, i) : media(w, i) + txt(w, i)}</article>`; }).join("")}</div>`;
  },
  products(m) { const d = m.data || {}, items = d.items || [], live = items.filter(x => x.url).length;
    if (m.style === "grid") return head(m) + `<div class="hb">${items.map(p => `<section style="--hbg:${esc(p.bg || "#fff")};color:${esc(p.fg || "inherit")}"><div class="hbh"><span class="ic">${icon(p.ic)}</span><h4>${esc(p.t)}</h4></div><p>${esc(p.desc || "")}</p>${p.url ? `<a class="go" href="${esc(p.url)}" target="_blank" rel="noopener" style="text-decoration:none">打开 ↗</a>` : `<span class="go" style="opacity:.7">打磨中</span>`}</section>`).join("")}</div>`;
    return head(m) + `<div class="pj"><div class="pjstack" id="pjstack"></div><div class="pji" id="pji"></div></div><div class="h3">全部 · 已上线 ${live} · 打磨中 ${items.length - live}</div><div class="strip" id="strip">${items.map((p, i) => `<button type="button" data-i="${i}" style="--pbg:${esc(p.bg)};--pfg:${esc(p.fg)}"><b>${pad2(i + 1)}</b>${esc(p.t)}</button>`).join("")}</div>`;
  },
  articles(m) { const d = m.data || {};
    return head(m) + `<div class="arts">${(d.items || []).map((a, i) => `<button type="button" class="art" data-art="${i}"><span class="no">${pad2(i + 1)}</span><div><div class="meta">${[a.date, a.readTime, (a.tags || []).join(" / ")].filter(Boolean).map(esc).join(" · ")}</div><h4>${esc(a.title)}</h4><p>${esc(a.summary || "")}</p></div><span class="go">阅读 →</span></button>`).join("")}</div>`;
  },
  hobbies(m) { const d = m.data || {};
    return head(m) + `<div class="hb">${(d.items || []).map((h, i) => `<section class="${h.wide ? "wide" : ""}${h.dark ? " dark" : ""}" style="--hbg:${esc(h.c || "#fff")}" data-h="${i}"><div class="hbh"><span class="ic">${icon(h.i)}</span><h4>${esc(h.t)}<small>${esc(h.en || "")}</small></h4></div><p>${esc(h.d || "")}</p><div class="wg" data-w="${esc(h.widget || "none")}"></div>${h.go && MOD(h.go) ? `<button type="button" class="go" data-go="${esc(h.go)}">去看看 ${esc(MOD(h.go).label)} →</button>` : ""}</section>`).join("")}</div>`;
  },
  travel(m) { const d = m.data || {}, cs = d.cities || [], ph = cs.filter(c => c.photo);
    if (m.style === "album") return head(m) + `<div class="hb"><section class="w2" style="--hbg:#FCE4EC"><div class="hbh"><span class="ic">${icon("camera")}</span><h4>旅途相册<small>album</small></h4></div><div class="album">${(ph.length ? ph : cs).map((c, i) => `<button type="button" data-city="${cs.indexOf(c)}" style="--r:${(i % 2 ? 2 : -2)}deg">${c.photo ? `<img loading="lazy" src="${esc(c.photo)}" alt="${esc(c.name)}">` : `<div style="width:110px;height:110px;display:grid;place-items:center;font-family:var(--f-display);font-size:36px;background:linear-gradient(135deg,#F9C6CC,#AFC3E6);color:#fff">${esc(c.name.charAt(0))}</div>`}<span>${esc(c.name)}</span></button>`).join("")}</div></section><section class="w1" style="--hbg:#F6EFD9"><div id="pc"></div></section></div>`;
    return head(m) + `<div class="hb"><section class="w2 dark"><div class="hbh" style="justify-content:space-between;flex-wrap:wrap"><h4>足迹地图<small>map</small></h4><div class="pills"><span><b>${cs.length}</b>座城市</span><span><b>${ph.length}</b>张照片</span></div></div><div class="tvmap" id="tvmap"></div><p style="font-size:12px;opacity:.6">● 去过　◎ 有照片　点城市看明信片</p></section><section class="w1" style="--hbg:#F6EFD9"><div class="hbh"><span class="ic">${icon("mail")}</span><h4>明信片<small>postcard</small></h4></div><div id="pc"></div></section>
      ${ph.length ? `<section class="wide" style="--hbg:#FCE4EC"><div class="hbh"><span class="ic">${icon("camera")}</span><h4>旅途相册<small>album</small></h4></div><div class="album">${ph.map((c, i) => `<button type="button" data-city="${cs.indexOf(c)}" style="--r:${(i % 2 ? 2 : -2)}deg"><img loading="lazy" src="${esc(c.photo)}" alt="${esc(c.name)}"><span>${esc(c.name)}</span></button>`).join("")}</div></section>` : ""}
      <section class="wide" style="--hbg:#E2E9F6"><div class="hbh"><span class="ic">${icon("pin")}</span><h4>城市索引<small>index</small></h4></div><div class="stamps">${cs.map((c, i) => `<span role="button" tabindex="0" data-city="${i}" style="--r:${((i * 37) % 9) - 4}deg;--sc:${["#E2434F", "#1C2342", "#5B7BB8", "#7E9A76"][i % 4]};cursor:pointer">${c.photo ? "📷 " : ""}${esc(c.name)}</span>`).join("")}</div></section></div>`;
  },
  contact(m) { const d = m.data || {};
    const socs = `<div class="socs">${(d.social || []).map(a => `<${a.u ? `a href="${esc(a.u)}" target="_blank" rel="noopener"` : "div"} class="soc" style="--bg:${esc(a.bg || "#1C2342")};--fg:${esc(a.fg || "#fff")}"><span class="ic">${esc(a.icon || a.t.charAt(0))}</span><div><h4>${esc(a.t)}</h4><div class="hd">${esc(a.h || "")}</div><p>${esc(a.d || "")}</p></div><span class="go">${a.u ? "↗" : a.soon ? "即将开通" : ""}</span></${a.u ? "a" : "div"}>`).join("")}</div>`;
    const mail = d.email ? `<div class="mail">${icon("mail").replace("<svg", '<svg width="22" height="22"')}<b>${esc(d.email)}</b><button type="button" id="copymail">复制邮箱</button></div>` : "";
    if (m.style === "cards") return head(m) + mail + `<div style="height:16px"></div>` + socs;
    return head(m) + `<div class="ct"><div><div class="paper" id="paper"></div>${mail}</div>${socs}</div>`;
  },
  chat(m) { const d = m.data || {}, ph = (firstOf("about") || {}).data || {};
    return `<div class="chat"><div class="chead"><div class="av">${ph.photo ? `<img src="${esc(ph.photo)}" alt="" onerror="this.replaceWith(document.createTextNode('${esc(String(SITE.name || "我").charAt(0))}'))">` : esc(String(SITE.name || "我").charAt(0))}</div><div><b>${esc(m.title || (SITE.name || "") + " 的 AI 分身")}</b><small id="cst">演示模式 · 按网站资料回答</small></div></div><div class="clog" id="clog"></div><div class="sugg" id="sugg"></div><form class="cin" id="cin"><input id="cq" placeholder="问我点什么吧…" maxlength="300" autocomplete="off"><button type="submit">发送</button></form><div class="cnote">AI 分身的回答可能有出入，重要的事请直接联系本人。</div></div>`;
  },
  custom(m) { const d = m.data || {};
    return head(m) + `<div class="cus">${(d.blocks || []).map(b => `${b.h ? `<div class="h3">${esc(b.h)}</div>` : ""}${mdBlocks(b.p)}${(b.cards || []).length ? `<div class="hb">${b.cards.map(c => `<section style="--hbg:${esc(c.c || "#fff")}"><div class="hbh">${c.i ? `<span class="ic">${icon(c.i)}</span>` : ""}<h4>${esc(c.t)}</h4></div><p>${esc(c.d || "")}</p>${c.url ? `<a class="go" href="${esc(c.url)}" target="_blank" rel="noopener" style="text-decoration:none">打开 ↗</a>` : ""}</section>`).join("")}</div>` : ""}${b.img ? `<img src="${esc(b.img)}" alt="" style="max-width:100%;border-radius:16px">` : ""}`).join("")}</div>`;
  }
};

/* ---------- 交互初始化 ---------- */
const INIT = {
  journey(m, root) {
    root.querySelectorAll(".case").forEach(b => b.addEventListener("click", () => { const a = b.dataset.art; if (a !== "") openArticle(+a, m.id); }));
    const sp = root.querySelector("#spread"); if (!sp) return;
    const items = (m.data || {}).items || []; let cur = 0;
    const tints = ["#F4EEE6", "#E2E9F6", "#FBE0E2", "#EEF8C9", "#E9DDF5", "#FFE3CF"];
    const draw = (dir) => { const it = items[cur] || {};
      sp.innerHTML = `<div class="pg l" style="--pgc:${tints[cur % tints.length]}"><span class="no">Chapter ${pad2(cur + 1)}</span><div class="big">${esc(it.org || "")}</div><div class="yr">${esc(it.yr || "")}</div><div class="pic">${pic(it.pic)}</div></div><div class="pg"><span class="no">做了什么 · What I did</span><h4>${esc(it.title || "")}</h4>${it.desc ? `<p style="margin:0;color:#4a5170">${esc(it.desc)}</p>` : ""}<ul>${(it.pts || []).map(p => `<li>${esc(p)}</li>`).join("")}</ul><div class="notes">${String(it.note || "").split(/\s*·\s*/).filter(Boolean).slice(0, 3).map(n => `<span>${esc(n)}</span>`).join("")}</div></div>${dir ? `<div class="flip${dir < 0 ? " back" : ""}"></div>` : ""}`;
      root.querySelectorAll(".toc button").forEach((b, i) => b.classList.toggle("on", i === cur));
      root.querySelector("#bprev").disabled = cur === 0; root.querySelector("#bnext").disabled = cur === items.length - 1;
      root.querySelector("#bpno").textContent = `${cur + 1} / ${items.length}`; };
    const to = i => { if (i < 0 || i >= items.length || i === cur) return; const dir = i > cur ? 1 : -1; cur = i; draw(dir); };
    root.querySelector("#bprev").onclick = () => to(cur - 1); root.querySelector("#bnext").onclick = () => to(cur + 1);
    root.querySelectorAll(".toc button").forEach(b => b.onclick = () => to(+b.dataset.pg));
    draw(0); PANEL_KEYS = e => { if (e.key === "ArrowRight") to(cur + 1); if (e.key === "ArrowLeft") to(cur - 1); };
  },
  works(m, root) { const items = (m.data || {}).items || [];
    root.querySelectorAll(".media[data-v]").forEach(box => box.querySelector(".play").addEventListener("click", () => {
      const w = items[+box.dataset.v]; if (!w.src) { toast("视频还没放进来：把视频放进文件夹，再在 src 里写路径"); return; }
      box.querySelectorAll("img,div").forEach(x => x.remove());
      const v = document.createElement("video"); v.src = w.src; v.controls = true; v.playsInline = true; v.preload = "none"; if (w.poster) v.poster = w.poster;
      box.prepend(v); box.classList.add("playing"); v.play().catch(() => {});
      v.addEventListener("ended", () => { openPanel(m.id, true); }); }));
    root.querySelectorAll("[data-full]").forEach(b => b.addEventListener("click", () => lightbox(b.dataset.full, b.dataset.cap || "")));
  },
  products(m, root) { const items = (m.data || {}).items || []; if (!root.querySelector("#pjstack")) return; let cur = 0;
    const draw = () => { const p = items[cur] || {}; const card = (q, cls) => `<div class="pjc ${cls}" style="--pbg:${esc(q.bg || "#1C2342")};--pfg:${esc(q.fg || "#fff")};--dot:${q.url ? "#2BB673" : "#F5A623"}"><div class="top"><span>${esc(String(q.type || "").split("·")[0])}</span><em>${q.url ? "LIVE" : "WIP"}</em></div><div class="num"><b>${pad2(items.indexOf(q) + 1)}</b>${icon(q.ic)}</div><h5>${esc(q.t)}</h5><small>${q.url ? esc(q.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")) : "正在打磨中"}</small></div>`;
      root.querySelector("#pjstack").innerHTML = [items[(cur + 2) % items.length], items[(cur + 1) % items.length]].filter((q, i) => items.length > i + 1).map((q, i) => card(q, i ? "b1" : "b2")).join("") + card(p, "");
      root.querySelector("#pji").innerHTML = `<h4>${esc(p.t)}</h4><div class="ptags" style="--pbg:${esc(p.bg)};--pfg:${esc(p.fg)}">${String(p.type || "").split(/\s*·\s*/).filter(Boolean).map(t => `<i>${esc(t)}</i>`).join("")}<i class="${p.url ? "" : "wip"}">${p.url ? "已上线，可以直接体验" : "打磨中"}</i></div><p>${esc(p.desc || "")}</p>${p.url ? `<a class="btn main" href="${esc(p.url)}" target="_blank" rel="noopener">打开项目 ↗</a>` : (firstOf("chat") ? `<button class="btn ghost" type="button" style="box-shadow:inset 0 0 0 1.5px var(--ink)" data-go="${firstOf("chat").id}">想先了解？问问我的 AI 分身 →</button>` : "")}<div class="pjnav"><button type="button" id="pjp">←</button><button type="button" id="pjn">→</button></div>`;
      root.querySelector("#pjp").onclick = () => { cur = (cur - 1 + items.length) % items.length; draw(); };
      root.querySelector("#pjn").onclick = () => { cur = (cur + 1) % items.length; draw(); };
      root.querySelectorAll("#strip button").forEach((b, i) => b.classList.toggle("on", i === cur)); };
    root.querySelectorAll("#strip button").forEach(b => b.onclick = () => { cur = +b.dataset.i; draw(); });
    PANEL_KEYS = e => { if (e.key === "ArrowRight") { cur = (cur + 1) % items.length; draw(); } if (e.key === "ArrowLeft") { cur = (cur - 1 + items.length) % items.length; draw(); } };
    draw();
  },
  articles(m, root) { root.querySelectorAll(".art").forEach(b => b.addEventListener("click", () => openArticle(+b.dataset.art, m.id))); },
  hobbies(m, root) { const items = (m.data || {}).items || [];
    root.querySelectorAll(".wg").forEach((el, i) => { const h = items[i], f = WIDGETS[el.dataset.w]; if (f) f(el, h, root); }); },
  travel(m, root) { const cs = (m.data || {}).cities || []; if (!cs.length) return;
    const show = i => { const c = cs[i]; if (!c) return; const pc = root.querySelector("#pc"); const h = [...c.name].reduce((a, ch) => a + ch.charCodeAt(0), 0);
      pc.innerHTML = `<div class="pc" style="--c1:${["#F9C6CC", "#AFC3E6", "#D6F04F", "#FFE3CF"][h % 4]};--c2:${["#AFC3E6", "#E9DDF5", "#7E9A76", "#E2434F"][h % 4]}"><div class="ph">${c.photo ? `<img src="${esc(c.photo)}" alt="${esc(c.name)}" data-full="${esc(c.photo)}">` : esc(c.name.charAt(0))}</div><h5>${esc(c.name)}</h5>${c.memory ? `<span class="mm">${esc(c.memory.title)} · ${esc(c.memory.date || "")}</span><p>${esc(c.memory.story || "")}</p>` : `<p>${esc(c.note || "这里的故事，正在整理。")}</p>`}</div>`;
      const im = pc.querySelector("img[data-full]"); if (im) im.onclick = () => lightbox(im.dataset.full, c.name);
      root.querySelectorAll(".tvmap .city").forEach(g => g.classList.toggle("sel", +g.dataset.city === i));
      root.querySelectorAll(".tvmap .city circle.ring").forEach(r => r.setAttribute("r", +r.parentNode.dataset.city === i ? 11 : 0)); };
    const map = root.querySelector("#tvmap");
    if (map) { const W = 760, H = 475, P = 60; const lats = cs.map(c => +c.lat), lngs = cs.map(c => +c.lng);
      let [a0, a1, o0, o1] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
      if (a1 - a0 < 4) { a0 -= 2; a1 += 2; } if (o1 - o0 < 6) { o0 -= 3; o1 += 3; }
      const sx = (W - 2 * P) / (o1 - o0), sy = (H - 2 * P) / (a1 - a0), s = Math.min(sx, sy * 1.15);
      const cx = (o0 + o1) / 2, cy = (a0 + a1) / 2, pr = c => [W / 2 + (c.lng - cx) * s, H / 2 - (c.lat - cy) * s / 1.15];
      const home = cs.find(c => c.name === (m.data || {}).home) || cs[0], hp = pr(home);
      let g = ""; for (let x = 20; x < W; x += 26) for (let y = 20; y < H; y += 26) g += `<circle cx="${x}" cy="${y}" r="1.3" fill="#AFC3E6" opacity=".22"/>`;
      const arcs = cs.filter(c => c !== home).map(c => { const p = pr(c), mx = (hp[0] + p[0]) / 2, my = (hp[1] + p[1]) / 2 - Math.hypot(p[0] - hp[0], p[1] - hp[1]) * .25; return `<path d="M${hp[0]} ${hp[1]}Q${mx} ${my} ${p[0]} ${p[1]}" stroke="${COL().lime}" stroke-width="1.4" fill="none" stroke-dasharray="4 5" opacity=".55"/>`; }).join("");
      const dots = cs.map((c, i) => { const [x, y] = pr(c); return `<g class="city" data-city="${i}"><circle class="ring" cx="${x}" cy="${y}" r="0" fill="none" stroke="${COL().lime}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="${c === home ? 9 : 7}" fill="${c === home ? COL().lime : "#F9C6CC"}" stroke="${c.photo ? "#fff" : "none"}" stroke-width="2.5"/><text x="${x + 11}" y="${y + 6}" font-size="18" fill="#E9EEF8" font-family="system-ui">${esc(c.name)}</text><circle cx="${x}" cy="${y}" r="16" fill="transparent"/></g>`; }).join("");
      map.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${g}${arcs}${dots}</svg>`;
    }
    root.querySelectorAll("[data-city]").forEach(el => { el.addEventListener("click", () => show(+el.dataset.city)); el.addEventListener("keydown", e => { if (e.key === "Enter") show(+el.dataset.city); }); });
    show(Math.max(0, cs.findIndex(c => c.memory || c.photo)));
  },
  contact(m, root) { const d = m.data || {};
    const cp = root.querySelector("#copymail"); if (cp) cp.onclick = () => { (navigator.clipboard ? navigator.clipboard.writeText(d.email) : Promise.reject()).then(() => toast("邮箱已复制 ✓"), () => toast(d.email)); };
    const p = root.querySelector("#paper"); if (!p) return; const txt = d.greeting || "你好！"; let i = 0;
    const tick = () => { if (!p.isConnected) return; p.textContent = txt.slice(0, ++i); if (i < txt.length) setTimeout(tick, reduced ? 0 : 40); }; tick();
  },
  chat(m, root) { chatInit(m, root); }
};
let PANEL_KEYS = null;

/* ---------- 爱好卡片里的小互动 ---------- */
const WIDGETS = {
  piano(el) {
    const whites = [60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83, 84], kmap = "asdfghjkl;'".split("");
    const blacks = { 61: "w", 63: "e", 66: "t", 68: "y", 70: "u", 73: "o", 75: "p", 78: "", 80: "", 82: "" };
    let h = `<div class="piano">`; whites.forEach((n, i) => h += `<button type="button" class="w" data-n="${n}">${kmap[i] ? kmap[i].toUpperCase() : ""}</button>`);
    Object.entries(blacks).forEach(([n, k]) => { const wi = whites.indexOf(+n - 1); h += `<button type="button" class="b" data-n="${n}" style="left:calc(${(wi + 1) / whites.length * 100}% - 2.6%)">${k.toUpperCase()}</button>`; });
    el.innerHTML = h + `</div><div class="prow"><button type="button" class="btn main" id="autoplay">▶ 弹一段巴赫《C 大调前奏曲》</button><small class="kbd-only">电脑键盘 A–K 是白键，W E T Y U 是黑键</small><small class="touch-only">直接点琴键就能弹</small></div>`;
    const keys = {}; el.querySelectorAll("[data-n]").forEach(b => { keys[b.dataset.n] = b; b.addEventListener("pointerdown", () => hit(+b.dataset.n)); });
    const hit = n => { playNote(n); const k = keys[n]; if (k) { k.classList.add("on"); setTimeout(() => k.classList.remove("on"), 180); } };
    const kb = {}; whites.forEach((n, i) => { if (kmap[i]) kb[kmap[i]] = n; }); Object.entries(blacks).forEach(([n, k]) => { if (k) kb[k] = +n; });
    PANEL_KEYS = e => { if (e.repeat || e.metaKey || e.ctrlKey || /input|textarea/i.test(e.target.tagName)) return; const n = kb[e.key.toLowerCase()]; if (n) hit(n); };
    const btn = el.querySelector("#autoplay"); let timers = [];
    btn.onclick = () => { if (timers.length) { stop(); return; } const seq = BACH(); btn.textContent = "■ 停下";
      seq.forEach(([t, n]) => timers.push(setTimeout(() => { if (!el.isConnected) return stop(); hit(n); }, t * 1000)));
      timers.push(setTimeout(stop, (seq[seq.length - 1][0] + 1.5) * 1000)); };
    const stop = () => { timers.forEach(clearTimeout); timers = []; btn.textContent = "▶ 弹一段巴赫《C 大调前奏曲》"; };
  },
  gacha(el, h) {
    const S = h.styles || ["像素风", "水彩", "赛博霓虹", "复古海报"], O = h.subjects || ["一只猫", "一座山", "海边小屋", "深夜书桌", "一轮月亮"], A = h.moods || ["温柔的", "闪闪发光的", "安静的", "热烈的"];
    el.innerHTML = `<div class="gacha"><div class="art2" id="art2"></div><div><div class="words" id="gw"></div><button type="button" class="go" id="gbtn" style="margin-top:8px">🎲 抽一张创作灵感</button></div></div>`;
    const draw = () => { const s = pick(S), o = pick(O), a = pick(A); el.querySelector("#gw").innerHTML = `画一张 <b>${esc(s)}</b> 的 <b>${esc(a)}</b><b>${esc(o)}</b>`;
      const art = el.querySelector("#art2"); art.classList.add("gen"); art.innerHTML = gachaArt(S.indexOf(s), O.indexOf(o), A.indexOf(a)); setTimeout(() => art.classList.remove("gen"), 60); };
    el.querySelector("#gbtn").onclick = draw; draw();
  },
  typewriter(el, h) {
    const art = h.go && MOD(h.go) && MOD(h.go).type === "articles" ? ((MOD(h.go).data || {}).items || []).map(a => a.title) : [];
    const lines = (h.lines && h.lines.length ? h.lines : art.length ? art : [h.d || "写点什么吧"]);
    el.innerHTML = `<div class="tw"><span id="twt"></span><span class="caret"></span></div>`; const t = el.querySelector("#twt"); let li = 0, ci = 0, del = false;
    const step = () => { if (!el.isConnected) return; const s = lines[li % lines.length];
      if (!del) { t.textContent = s.slice(0, ++ci); if (ci >= s.length) { del = true; return setTimeout(step, 1600); } }
      else { t.textContent = s.slice(0, --ci); if (ci <= 0) { del = false; li++; } }
      setTimeout(step, del ? 25 : 80); }; step();
  },
  radar(el, h) { const pts = h.points || [];
    el.innerHTML = `<div class="radwrap"><div class="radar"><div class="sweep"></div>${pts.map((p, i) => { const a = i / pts.length * Math.PI * 2 - .6, r = 30 + (i % 2) * 14; return `<button type="button" data-i="${i}" aria-label="${esc(p[0])}" style="left:${50 + Math.cos(a) * r}%;top:${50 + Math.sin(a) * r}%"></button>`; }).join("")}</div><div class="radtxt" id="radtxt"><b>好奇心雷达</b>把鼠标放到点上看看</div></div>`;
    el.querySelectorAll(".radar button").forEach(b => { const f = () => { const p = pts[+b.dataset.i]; el.querySelector("#radtxt").innerHTML = `<b>${esc(p[0])}</b>${esc(p[1])}`; }; b.addEventListener("mouseenter", f); b.addEventListener("click", f); });
  },
  stamps(el, h) { const tv = firstOf("travel"); const names = h.words || (tv ? ((tv.data || {}).cities || []).map(c => c.name) : []);
    el.innerHTML = `<div class="stamps">${names.slice(0, 7).map((n, i) => `<span style="--r:${((i * 41) % 9) - 4}deg;--sc:${["#E2434F", "#1C2342", "#5B7BB8"][i % 3]}">${esc(n)}</span>`).join("")}${names.length > 7 ? `<span style="--r:3deg;--sc:#636C8C">+${names.length - 7}</span>` : ""}</div>`;
  },
  hike(el) {
    el.innerHTML = `<div class="hike"><svg viewBox="0 0 300 130"><path d="M0 130L70 60l30 24 60-70 70 80 30-20 40 56z" fill="#7E9A76" opacity=".55"/><path d="M110 50l50-36 20 23" fill="#fff" opacity=".7"/><path id="trail" d="M20 122C60 116 70 96 96 92S130 70 140 58 152 30 160 16" stroke="#1C2342" stroke-width="2" stroke-dasharray="3 5" fill="none"/><g id="flag" opacity="0"><path d="M160 16v-14" stroke="#1C2342" stroke-width="2"/><path d="M160 2l14 5-14 5z" fill="#E2434F"/></g><circle id="walker" cx="20" cy="122" r="6" fill="#E2434F" stroke="#fff" stroke-width="2"/></svg></div><button type="button" class="go" id="hgo">出发 ↗</button>`;
    const path = el.querySelector("#trail"), w = el.querySelector("#walker"), L = path.getTotalLength();
    el.querySelector("#hgo").onclick = () => { el.querySelector("#flag").setAttribute("opacity", 0); const t0 = performance.now();
      const f = now => { const k = Math.min(1, (now - t0) / 2600), p = path.getPointAtLength(L * (1 - Math.pow(1 - k, 2))); w.setAttribute("cx", p.x); w.setAttribute("cy", p.y); if (k < 1) requestAnimationFrame(f); else { el.querySelector("#flag").setAttribute("opacity", 1); toast("登顶！🎉"); } }; requestAnimationFrame(f); };
  }
};
function gachaArt(si, oi, ai) {
  const PAL = [["#FCE4EC", "#F9C6CC", "#E2434F", "#1C2342"], ["#FFF4D6", "#FFD36E", "#E2434F", "#2B3563"], ["#E9EEF8", "#AFC3E6", "#5B7BB8", "#1C2342"], ["#FFE3CF", "#E2434F", "#D6F04F", "#1C2342"]][Math.max(0, ai) % 4];
  const subj = [ // cat, mountain, house, desk, moon
    `<circle cx="75" cy="90" r="34" fill="${PAL[2]}"/><path d="M47 68l6-24 16 16M103 68l-6-24-16 16" fill="${PAL[2]}"/><circle cx="64" cy="88" r="4" fill="${PAL[3]}"/><circle cx="86" cy="88" r="4" fill="${PAL[3]}"/>`,
    `<path d="M0 150L55 60l30 40 25-30 40 80z" fill="${PAL[2]}"/><path d="M55 60l14 22-14-6-10 8z" fill="#fff"/>`,
    `<rect x="40" y="76" width="70" height="50" fill="${PAL[2]}"/><path d="M32 80l43-36 43 36z" fill="${PAL[3]}"/><rect x="66" y="98" width="18" height="28" fill="${PAL[0]}"/><path d="M0 130q37-10 75 0t75 0v20H0z" fill="${PAL[1]}"/>`,
    `<rect x="20" y="96" width="110" height="8" fill="${PAL[3]}"/><rect x="40" y="62" width="50" height="34" rx="4" fill="${PAL[2]}"/><circle cx="110" cy="60" r="10" fill="#FFE9A8"/><path d="M110 70v26" stroke="${PAL[3]}" stroke-width="4"/>`,
    `<circle cx="80" cy="66" r="30" fill="#FFE9A8"/><circle cx="94" cy="58" r="28" fill="${PAL[1]}"/>`][Math.max(0, oi) % 5];
  const style = Math.max(0, si) % 4; const bg = style === 2 ? "#1B1440" : PAL[0];
  const defs = style === 1 ? `<filter id="wc"><feTurbulence baseFrequency=".04" numOctaves="3"/><feDisplacementMap in="SourceGraphic" scale="9"/></filter>` : style === 2 ? `<filter id="wc"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` : "";
  const deco = style === 3 ? Array.from({ length: 12 }, (_, i) => `<path d="M75 75L${75 + Math.cos(i / 6 * Math.PI) * 140} ${75 + Math.sin(i / 6 * Math.PI) * 140}" stroke="${PAL[1]}" stroke-width="10" opacity=".5"/>`).join("") : style === 2 ? Array.from({ length: 14 }, (_, i) => `<circle cx="${(i * 47) % 150}" cy="${(i * 29) % 70}" r="1.4" fill="#fff"/>`).join("") : "";
  const sub = style === 2 ? subj.replace(/fill="[^"]+"/g, 'fill="none" stroke="#7CF7FF" stroke-width="3"') : subj;
  return `<svg viewBox="0 0 150 150" width="100%" height="100%" ${style === 0 ? 'shape-rendering="crispEdges"' : ""}><defs>${defs}</defs><rect width="150" height="150" fill="${bg}"/>${deco}<g ${defs ? 'filter="url(#wc)"' : ""} ${style === 0 ? 'transform="translate(75 75) scale(1) translate(-75 -75)"' : ""}>${sub}</g>${style === 0 ? Array.from({ length: 15 }, (_, i) => `<path d="M${i * 10} 0v150M0 ${i * 10}h150" stroke="${bg}" stroke-width="1.6" opacity=".55"/>`).join("") : ""}</svg>`;
}
const BACH = () => { const bars = [[60, 64, 67, 72, 76], [60, 62, 69, 74, 77], [59, 62, 67, 74, 77], [60, 64, 67, 72, 76], [60, 64, 69, 76, 81], [60, 62, 66, 69, 74], [59, 62, 67, 74, 79], [59, 60, 64, 67, 72], [57, 60, 64, 67, 72], [50, 57, 62, 66, 72], [55, 59, 62, 67, 71]];
  const out = []; let t = 0; const d = .17; bars.forEach((c, bi) => { for (let r = 0; r < 2; r++) [0, 1, 2, 3, 4, 2, 3, 4].forEach(k => { out.push([t, c[k]]); t += d * (bi === bars.length - 1 ? 1.25 : 1); }); });
  [48, 55, 60, 64, 67, 72].forEach((n, i) => out.push([t + i * .08, n])); return out; };

/* ---------- 声音（钢琴） ---------- */
let AC = null, BUS = null;
function audio() { try { if (!AC) { AC = new (window.AudioContext || window.webkitAudioContext)(); const comp = AC.createDynamicsCompressor(), dl = AC.createDelay(), fb = AC.createGain(), wet = AC.createGain(); dl.delayTime.value = .19; fb.gain.value = .28; wet.gain.value = .22; BUS = AC.createGain(); BUS.gain.value = .9; BUS.connect(comp); BUS.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(comp); comp.connect(AC.destination); } if (AC.state === "suspended") AC.resume(); } catch (e) {} return AC; }
function playNote(m, vol = .2) { const a = audio(); if (!a) return; const t = a.currentTime, f = 440 * Math.pow(2, (m - 69) / 12), dur = 1.2 + Math.max(0, 72 - m) * .06;
  const g = a.createGain(), lp = a.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(Math.min(9000, f * 9), t); lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.5), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0008, t + dur); g.connect(lp); lp.connect(BUS);
  [[f, "triangle", 1], [f * 1.003, "sine", .7], [f * 2, "sine", .18]].forEach(([fr, ty, v]) => { const o = a.createOscillator(), og = a.createGain(); o.type = ty; o.frequency.value = fr; og.gain.value = v; o.connect(og); og.connect(g); o.start(t); o.stop(t + dur + .05); }); }

/* =====================================================================
   3. AI 分身（演示模式：关键词问答；配置 endpoint 后接真 AI）
   ===================================================================== */
const CHAT = { turns: [], live: false, busy: false };
function chatInit(m, root) { const d = m.data || {}, log = root.querySelector("#clog");
  const add = (who, text, go) => { const b = document.createElement("div"); b.className = "msg " + who; b.textContent = text; if (go && MOD(go)) { const g = document.createElement("button"); g.type = "button"; g.className = "gobtn"; g.textContent = "去看看 " + MOD(go).label + " →"; g.onclick = () => goTo(go); b.appendChild(document.createElement("br")); b.appendChild(g); } log.appendChild(b); log.scrollTop = log.scrollHeight; return b; };
  if (!CHAT.turns.length) add("ai", d.hello || "你好！"); else CHAT.turns.forEach(t => add(t.role === "user" ? "me" : "ai", t.content.replace(/\[\[go:[\w-]+\]\]/g, "")));
  const sg = root.querySelector("#sugg"); sg.innerHTML = (d.suggestions || []).map(s => `<button type="button">${esc(s)}</button>`).join(""); sg.querySelectorAll("button").forEach(b => b.onclick = () => ask(b.textContent));
  const st = root.querySelector("#cst");
  if (d.endpoint && !CHAT.probed) { CHAT.probed = true; fetch(d.endpoint).then(r => r.ok ? r.json() : null).then(j => { if (j && j.ok) { CHAT.live = true; if (st.isConnected) { st.textContent = "在线 · AI 实时回答"; st.classList.add("live"); } } }).catch(() => {}); }
  if (CHAT.live) { st.textContent = "在线 · AI 实时回答"; st.classList.add("live"); }
  root.querySelector("#cin").onsubmit = e => { e.preventDefault(); const q = root.querySelector("#cq").value.trim(); if (q) { root.querySelector("#cq").value = ""; ask(q); } };
  const mock = q => { const lq = q.toLowerCase(); let best = null, bs = 0; (d.qa || []).forEach(x => { const s = (x.k || []).filter(k => lq.includes(String(k).toLowerCase())).length; if (s > bs) { bs = s; best = x; } }); return best ? [best.a, best.go] : [d.fallback || "这个问题网站上还没写，欢迎直接联系我本人～", firstOf("contact") && firstOf("contact").id]; };
  async function ask(q) { if (CHAT.busy) return; CHAT.busy = true; add("me", q); CHAT.turns.push({ role: "user", content: q });
    const box = add("ai", "…");
    if (CHAT.live) { try {
        const r = await fetch(d.endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: CHAT.turns.slice(-12), sections: MODS.filter(x => x.type !== "chat").map(x => ({ id: x.id, label: x.label })) }) });
        if (!r.ok || !r.body) throw 0; const rd = r.body.getReader(), dec = new TextDecoder(); let buf = "", out = "";
        for (;;) { const { value, done } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); const ls = buf.split("\n"); buf = ls.pop();
          for (const l of ls) { const s = l.replace(/^data:\s*/, "").trim(); if (!s || s === "[DONE]") continue; try { const j = JSON.parse(s); out += (j.choices && j.choices[0].delta && j.choices[0].delta.content) || ""; box.textContent = out.replace(/\[\[go:[\w-]*\]?\]?/g, ""); log.scrollTop = log.scrollHeight; } catch (e) {} } }
        const go = (out.match(/\[\[go:([\w-]+)\]\]/) || [])[1]; box.remove(); add("ai", out.replace(/\[\[go:[\w-]+\]\]/g, "").trim() || "（没有回答）", go); CHAT.turns.push({ role: "assistant", content: out });
      } catch (e) { box.remove(); const [a, go] = mock(q); add("ai", a, go); CHAT.turns.push({ role: "assistant", content: a }); } }
    else { const [a, go] = mock(q); await new Promise(r => setTimeout(r, 450)); box.remove(); const b = add("ai", "", go), txt = b.firstChild && b.firstChild.nodeType === 3 ? b.firstChild : b.insertBefore(document.createTextNode(""), b.firstChild);
      const t0 = performance.now(); for (;;) { const n = Math.min(a.length, Math.ceil((performance.now() - t0) / 22)); txt.textContent = a.slice(0, n); if (n >= a.length) break; await new Promise(r => setTimeout(r, 30)); } CHAT.turns.push({ role: "assistant", content: a }); log.scrollTop = log.scrollHeight; }
    CHAT.busy = false; }
}

/* =====================================================================
   4. 面板 / 导航 / 文章阅读 / 大图
   ===================================================================== */
const panel = $("#panel"), pbody = $("#pbody"); let openId = null;
function openPanel(id, keepScroll) { const m = MOD(id); if (!m) return; PANEL_KEYS = null;
  const st = keepScroll ? pbody.scrollTop : 0; pbody.innerHTML = RENDER[m.type](m); pbody.scrollTop = st;
  pbody.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => goTo(b.dataset.go)));
  (INIT[m.type] || (() => {}))(m, pbody);
  panel.classList.add("open"); panel.setAttribute("aria-hidden", "false"); document.body.classList.add("popen"); openId = id; try{parent.postMessage({type:"room:panel",open:true},"*")}catch(e){} }
function closePanel() { try{parent.postMessage({type:"room:panel",open:false},"*")}catch(e){} document.body.classList.remove("popen"); panel.classList.remove("open"); panel.setAttribute("aria-hidden", "true"); openId = null; PANEL_KEYS = null; pbody.querySelectorAll("video").forEach(v => v.pause()); }
function openArticle(i, fromId) { const am = firstOf("articles"); const a = am && ((am.data || {}).items || [])[i]; if (!a) { toast("这篇文章还没写进来"); return; }
  pbody.innerHTML = `<div class="reader"><button type="button" class="back">← 返回${esc((MOD(fromId) || am).label)}</button><div class="eyebrow">${[a.date, a.readTime].filter(Boolean).map(esc).join(" · ")}</div><h2 class="ptitle" style="font-size:32px">${esc(a.title)}</h2>${mdBlocks(a.content)}</div>`;
  pbody.querySelector(".back").onclick = () => openPanel(fromId); pbody.scrollTop = 0; }
function lightbox(src, cap) { const lb = $("#lightbox"); lb.querySelector("img").src = src; lb.querySelector("p").textContent = cap || ""; lb.classList.add("on"); }
$("#lightbox").onclick = () => $("#lightbox").classList.remove("on");
// 图片 / 封面还没放进文件夹时，显示占位而不是破图
// 预览模式（模板 / 导入预览）下，占位格可以点：直接从电脑选照片，自动压缩后存进内容
const CAN_UPLOAD = EDIT_MODE;
document.addEventListener("error", e => { const im = e.target; if (!im || im.tagName !== "IMG" || !im.closest("#pbody") || im.dataset.miss) return; im.dataset.miss = 1;
  const src = im.getAttribute("src") || "", d = document.createElement(CAN_UPLOAD ? "button" : "div"); d.className = "imgmiss" + (CAN_UPLOAD ? " up" : "");
  d.innerHTML = CAN_UPLOAD ? `<span>📷 点这里放照片</span><small>${esc(src)}</small>` : `<span>🖼 图片待补充</span><small>${esc(src)}</small>`;
  if (CAN_UPLOAD) { d.type = "button"; d.addEventListener("click", ev => { ev.stopPropagation(); pickImage(src); }); }
  im.replaceWith(d); }, true);
function shrinkImage(file, max = 1400) { return new Promise((res, rej) => { const url = URL.createObjectURL(file), img = new Image();
  img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); let out = c.toDataURL("image/webp", .82); if (!out.startsWith("data:image/webp")) out = c.toDataURL("image/jpeg", .85); res({ url: out, ratio: c.width / c.height }); };
  img.onerror = () => rej(new Error("这张图片打不开")); img.src = url; }); }
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("[data-up]"); if (!b) return; e.stopPropagation(); const [mid, path] = b.dataset.up.split("|"), m = MOD(mid); if (!m) return;
  pickImage(null, url => { const keys = path.split("."); let o = m.data; keys.slice(0, -1).forEach(k => { o = o[k]; }); o[keys[keys.length - 1]] = url; }); }, true);
function pickImage(src, setter) { const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*";
  inp.onchange = async () => { const f = inp.files && inp.files[0]; if (!f) return; let r; try { r = await shrinkImage(f); } catch (e) { toast(e.message); return; }
    let n = 0; const walk = o => { if (Array.isArray(o)) { if (o[0] === src) { o[0] = r.url; n++; if (typeof o[1] === "string" && (o[1] === src || /^media\//.test(o[1]))) o[1] = r.url; if (typeof o[3] === "number") o[3] = +r.ratio.toFixed(2); }
        o.forEach((v, i) => { if (v === src) { o[i] = r.url; n++; } else if (v && typeof v === "object") walk(v); }); }
      else if (o && typeof o === "object") Object.keys(o).forEach(k => { if (o[k] === src) { o[k] = r.url; n++; } else if (o[k] && typeof o[k] === "object") walk(o[k]); }); };
    if (setter) { setter(r.url); n = 1; } else walk(SITE); if (!n) return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(Object.assign({}, SITE, { demo: "preview" }))); toast("照片放好了 ✓ 点左上角「下载成品网页」时会一起带上"); }
    catch (e) { toast("照片太多，浏览器存不下了：剩下的照片请放进 media 文件夹"); }
    if (openId) openPanel(openId, true); };
  inp.click(); }
/* 主题记忆：切换房间 / 底座 / 光线后，刷新仍保留 */
function themePref() { try { return JSON.parse(localStorage.getItem("site3d-theme") || "{}") || {}; } catch (e) { return {}; } }
function saveTheme(o) { try { localStorage.setItem("site3d-theme", JSON.stringify(Object.assign(themePref(), o))); } catch (e) {} }
let SCENE_API = null; // 3D 部分准备好后挂上来
function goTo(id) {
  document.querySelectorAll(".nav button").forEach(b => b.classList.toggle("on", b.dataset.go === id));
  if (id === "home") { closePanel(); $("#hero").classList.remove("away"); $("#hint").classList.remove("away"); $("#labels").classList.remove("away"); SCENE_API && SCENE_API.home(); return; }
  const m = MOD(id); if (!m) return; try{parent.postMessage({type:"room:panel",open:true},"*")}catch(e){}
  $("#hero").classList.add("away"); $("#hint").classList.add("away"); $("#labels").classList.add("away");
  const delay = SCENE_API ? SCENE_API.focus(id) : 0;
  clearTimeout(goTo.t); goTo.t = setTimeout(() => openPanel(id), delay);
}
$("#pclose").onclick = () => goTo("home");
addEventListener("keydown", e => { if (e.key === "Escape") { if ($("#lightbox").classList.contains("on")) $("#lightbox").classList.remove("on"); else if ($("#editor").classList.contains("on")) $("#editor").classList.remove("on"); else if (openId) goTo("home"); return; } if (openId && PANEL_KEYS) PANEL_KEYS(e); });

/* hero / nav / brand */
(() => { const h = SITE.hero || {};
  $("#brand").textContent = SITE.brand || SITE.name || "STUDIO"; $("#lbrand").textContent = SITE.brand || SITE.name || "STUDIO";
  document.querySelectorAll(".logo span, #loader .lbrand span").forEach(s => { s.textContent = SITE.brandTag == null ? "studio" : SITE.brandTag; s.hidden = SITE.brandTag === ""; });
  $("#hi").textContent = h.hi || ""; $("#h1").innerHTML = richTitle(h.title || ""); $("#sub").textContent = h.sub || "";
  $("#herobtns").innerHTML = [h.primary && `<button type="button" class="btn main" data-go="${esc(h.primary.go)}">${esc(h.primary.text)}</button>`, h.secondary && `<button type="button" class="btn ghost" data-go="${esc(h.secondary.go)}">${esc(h.secondary.text)}</button>`].filter(Boolean).join("");
  $("#herobtns").querySelectorAll("[data-go]").forEach(b => b.onclick = () => goTo(b.dataset.go));
  $("#nav").innerHTML = MODS.filter(m => m.nav !== false && m.type !== "chat").map(m => `<button type="button" data-go="${esc(m.id)}">${esc(m.label)}<small>${esc(m.en)}</small></button>`).join("");
  $("#nav").querySelectorAll("button").forEach(b => b.onclick = () => goTo(b.dataset.go));
  $("#logo").onclick = () => goTo("home");
  const chat = firstOf("chat"); if (chat) { const f = $("#chatfab"); f.hidden = false; f.querySelector("span").textContent = chat.label || "和我聊聊"; f.onclick = () => goTo(chat.id); }
  $("#flatgrid").innerHTML = MODS.map(m => `<button type="button" data-go="${esc(m.id)}"><span>${{ about: "🙋", journey: "📖", works: "🎬", products: "🚀", articles: "✍️", hobbies: "🎹", travel: "🗺️", contact: "💌", chat: "💬", custom: "✨" }[m.type]}</span>${esc(m.label)}<small>${esc(m.en)}</small></button>`).join("");
  $("#flatgrid").querySelectorAll("button").forEach(b => b.onclick = () => goTo(b.dataset.go));
  $("#daynight").onclick = () => { document.body.classList.toggle("night"); const on = document.body.classList.contains("night"); $("#daynight").textContent = on ? "☀" : "☾"; SCENE_API && SCENE_API.night(on); saveTheme({ night: on }); try{parent.postMessage({type:"room:night",on:on},"*")}catch(e){} };
})();

/* 主题切换面板：房间 / 底座 / 光线 */
(() => {
  const panel = $("#themepanel"), btn = $("#themes");
  if (!panel || !btn) return;
  const SCENE_OPTS = [["studio", "工作台", "🛠️"], ["kitchen", "厨房", "🍳"], ["bar", "酒吧", "🍸"], ["cabinet", "陈列柜", "🗄️"], ["cafe", "咖啡馆", "☕"]];
  const BASE_OPTS = [["island", "圆形小岛", "🏝️"], ["grass", "草地", "🌱"], ["cloud", "云朵", "☁️"], ["water", "水上小岛", "🌊"]];
  const pref = themePref();
  const qs = s => (location.search.match(new RegExp("[?&]" + s + "=(\\w+)")) || [])[1];
  const paint = (wrap, opts, cur, key) => {
    wrap.innerHTML = opts.map(([v, label, icon]) => `<button type="button" class="tp-opt${v === cur ? " on" : ""}" data-v="${v}"><em>${icon}</em>${label}</button>`).join("");
    wrap.querySelectorAll(".tp-opt").forEach(b => b.onclick = () => {
      saveTheme({ [key]: b.dataset.v });
      try { history.replaceState(null, "", location.pathname); } catch (e) {}
      location.reload();
    });
  };
  paint($("#tpscene"), SCENE_OPTS, qs("scene") || pref.scene || SITE.scene || "studio", "scene");
  const okBase = ["island", "grass", "cloud", "water"];
  const curBase = qs("base") || pref.base || SITE.base || "grass";
  paint($("#tpbase"), BASE_OPTS, okBase.includes(curBase) ? curBase : "grass", "base");
  const nightWrap = $("#tpnight");
  const paintNight = () => {
    const on = document.body.classList.contains("night");
    nightWrap.innerHTML = `<button type="button" class="tp-opt${on ? "" : " on"}" data-v="0"><em>☀️</em>白天</button><button type="button" class="tp-opt${on ? " on" : ""}" data-v="1"><em>🌙</em>夜晚</button>`;
    nightWrap.querySelectorAll(".tp-opt").forEach(b => b.onclick = () => {
      const want = b.dataset.v === "1";
      if (want !== document.body.classList.contains("night")) $("#daynight").click();
      paintNight();
    });
  };
  const open = () => { panel.hidden = false; btn.classList.add("on"); paintNight(); try{parent.postMessage({type:"room:themePanel",open:true},"*")}catch(e){} };
  const close = () => { panel.hidden = true; btn.classList.remove("on"); try{parent.postMessage({type:"room:themePanel",open:false},"*")}catch(e){} };
  btn.onclick = e => { e.stopPropagation(); panel.hidden ? open() : close(); };
  $("#tpclose").onclick = close;
  addEventListener("click", e => { if (!panel.hidden && !panel.contains(e.target) && !btn.contains(e.target)) close(); });
  addEventListener("keydown", e => { if (e.key === "Escape" && !panel.hidden) close(); });
  paintNight();
  try{parent.postMessage({type:"room:themePanel",open:false},"*")}catch(e){}
  try{parent.postMessage({type:"room:night",on:document.body.classList.contains("night")},"*")}catch(e){}
  (function () {
    var KEY = "site3d-auto-night-until", until = 0; try { until = +localStorage.getItem(KEY) || 0; } catch (e) {}
    function nextBoundary(t) { var d = new Date(t), y = d.getFullYear(), m = d.getMonth(), day = d.getDate(); var seven = new Date(y, m, day, 7, 0, 0, 0).getTime(), twentyThree = new Date(y, m, day, 23, 0, 0, 0).getTime(); if (t < seven) return seven; if (t < twentyThree) return twentyThree; return new Date(y, m, day + 1, 7, 0, 0, 0).getTime(); }
    function wantNight(t) { var h = new Date(t).getHours(); return h >= 23 || h < 7; }
    $("#daynight").addEventListener("click", function () { until = nextBoundary(Date.now()); try { localStorage.setItem(KEY, String(until)); } catch (e) {} });
    function tick() { if (Date.now() < until) return; if (wantNight(Date.now()) !== document.body.classList.contains("night")) $("#daynight").click(); }
    tick(); setInterval(tick, 30000);
  })();
  addEventListener("message", e => { const d = e && e.data; if (!d) return;
    if (d.type === "room:toggleTheme") { panel.hidden ? open() : close(); }
    if (d.type === "room:openTheme" && panel.hidden) open();
    if (d.type === "room:toggleLight") $("#daynight").click();
    if (d.type === "room:tags") { const l = $("#labels"); if (l) l.classList.toggle("hidden-tags", !!d.hidden); }
    if (d.type === "room:zoom") { const b = d.dir === "out" ? $("#zoomOut") : $("#zoomIn"); if (b) b.click(); }
  });
})();

/* =====================================================================
   5. 导入内容 / 下载成品（给不会改代码的人用）
   ===================================================================== */
(() => {
  const ed = $("#editor"), ta = $("#edtxt"), err = $("#ederr");
  let hasDraft = false; try { hasDraft = !!localStorage.getItem(DRAFT_KEY); } catch (e) {}
  if (EDIT_MODE) { const f = $("#editfab"); f.hidden = false; f.textContent = hasDraft || !(window.SITE && window.SITE.demo === true) ? "✎ 编辑中 · 下载成品网页 / 继续修改" : "✎ 这是示例内容 · 导入我的内容"; f.onclick = () => { ta.value = JSON.stringify(SITE, null, 2); ed.classList.add("on"); if (SITE.demo === true) { ta.focus(); ta.select(); } }; }
  const parse = () => { err.textContent = ""; let s = ta.value.trim().replace(/^```(json|js)?/i, "").replace(/```$/, "").trim().replace(/^window\.SITE\s*=\s*/, "").replace(/;\s*$/, "");
    s = s.replace(/\/\/[^\n"]*$/gm, "").replace(/,\s*([}\]])/g, "$1");
    try { const o = JSON.parse(s); if (!o || !Array.isArray(o.modules)) throw new Error("缺少 modules 数组"); return o; } catch (e) { err.textContent = "格式不对：" + e.message.slice(0, 80); return null; } };
  $("#edpreview").onclick = () => { const o = parse(); if (!o) return; o.demo = "preview"; try { localStorage.setItem(DRAFT_KEY, JSON.stringify(o)); location.reload(); } catch (e) { err.textContent = "浏览器不允许本地保存，请直接下载成品"; } };
  $("#edpaste").onclick = async () => { err.textContent = "";
    try { const t = await navigator.clipboard.readText(); if (!t || !t.includes("{")) throw new Error("剪贴板里没有内容"); ta.value = t; $("#edpreview").click(); }
    catch (e) { ta.value = ""; ta.focus(); err.textContent = "浏览器不让直接读剪贴板：请在框里按 Ctrl+V（Mac 按 ⌘V）粘贴，再点「预览」"; } };
  $("#eddownload").onclick = async () => { const o = parse(); if (!o) return; delete o.demo;
    const json = JSON.stringify(o, null, 2).replace(/</g, "\\u003c");
    let html = PRISTINE.replace(/<script id="site-content"[^>]*><\/script>/, () => `<script id="site-content">\nwindow.SITE = ${json};\n<\/script>`);
    try { const src = await (await fetch("./app.js")).text(); html = html.replace(/<script src="\.\/app\.js"><\/script>/, () => `<script>\n${src}\n<\/script>`); } catch (e) {}
    html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${esc((o.name ? o.name + " · " : "") + (o.brand || ""))}</title>`);
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = "index.html"; a.click(); toast("已下载 index.html，和图片视频放在同一个文件夹就能用"); };
  $("#edcurrent").onclick = () => { ta.value = JSON.stringify(SITE, null, 2); };
  $("#edreset").onclick = () => { try { localStorage.removeItem(DRAFT_KEY); } catch (e) {} location.reload(); };
  $("#edclose").onclick = () => ed.classList.remove("on");
})();

/* =====================================================================
   6. 加载动画 + 字体
   ===================================================================== */
const LOADER = (() => { const ring = $("#ring"), N = 24, cols = ["#FFFDF9", "#F9C6CC", "#E2434F", "#D6F04F", "#AFC3E6", "#F4EEE6"]; const beads = [];
  for (let i = 0; i < N; i++) { const b = document.createElement("i"), a = i / N * Math.PI * 2 - Math.PI / 2; b.style.left = 50 + Math.cos(a) * 42 + "%"; b.style.top = 50 + Math.sin(a) * 42 + "%"; b.style.background = cols[i % cols.length]; ring.appendChild(b); beads.push(b); }
  let p = 0, target = .12; const iv = setInterval(() => { p += (target - p) * .15; $("#pct").textContent = Math.round(p * 100); beads.forEach((b, i) => b.classList.toggle("on", i / N < p)); }, 60);
  return { to(v, txt) { target = Math.max(target, v); if (txt) $("#ltxt").textContent = txt; }, done() { target = 1; setTimeout(() => { clearInterval(iv); $("#pct").textContent = 100; beads.forEach(b => b.classList.add("on")); $("#loader").classList.add("done"); }, 500); } };
})();
(() => { // 字体：先走国内可访问的镜像，失败再走国际
  const fam = "family=Gloock&family=Caveat:wght@500;700&family=Instrument+Sans:wght@400;500;600;700&family=Noto+Serif+SC:wght@700;900&family=ZCOOL+KuaiLe&display=swap";
  const add = (hosts) => { if (!hosts.length) return; const l = document.createElement("link"); l.rel = "stylesheet"; l.href = hosts[0] + "/css2?" + fam; l.onerror = () => { l.remove(); add(hosts.slice(1)); }; document.head.appendChild(l); };
  add(["https://fonts.googleapis.cn", "https://fonts.googleapis.com"]);
})();


/* ---------- 自定义房间（不写代码也能搭新场景）：SITE.room ----------
   SITE.scene = "custom"（空房间）或任意内置场景；SITE.room = {
     name, loading, colors: { floor, floor2, wall, wall2, trim, rug, rug2, floorTiles, window, windowZ, lights, night },
     hide: ["piano"],                       // 去掉内置场景里的某些物件（按槽位 key）
     props: [ { key, kind, for:[模块类型], x, z, y, rot, wall:"back"|"left", w, h, color, color2, text, art, items:[…] } ]
   }  —— 有 key 的物件可以点、可以挂模块；没有 key 的只是装饰。 */
const PROP_KINDS = {
  // —— 贴墙的平面物件（用 wall + x/z + y 定位）——
  frame: { flat: true, b(K, p, C) { const w = p.w || 1.8, h = p.h || 2.2, art = p.art || "abstract";
    return K.board(w, h, p.color2 || "#1C2342", (x, W, H) => { x.fillStyle = p.color || "#E3ECFA"; x.fillRect(0, 0, W, H);
      if (art === "portrait") { x.fillStyle = "#F6DDD2"; x.beginPath(); x.arc(W / 2, H * .42, W * .26, 0, 7); x.fill(); x.fillStyle = C.hair; x.beginPath(); x.arc(W / 2, H * .37, W * .28, Math.PI, 0); x.fill(); x.fillStyle = C.accent; x.beginPath(); x.ellipse(W / 2, H, W * .45, H * .3, 0, 0, 7); x.fill(); x.fillStyle = "#1C2342"; [-1, 1].forEach(s => { x.beginPath(); x.arc(W / 2 + s * W * .1, H * .44, W * .025, 0, 7); x.fill(); }); }
      else if (art === "landscape") { x.fillStyle = "#AFC3E6"; x.fillRect(0, 0, W, H * .6); x.fillStyle = "#7E9A76"; x.beginPath(); x.moveTo(0, H * .7); x.lineTo(W * .35, H * .35); x.lineTo(W * .6, H * .6); x.lineTo(W * .8, H * .45); x.lineTo(W, H * .65); x.lineTo(W, H); x.lineTo(0, H); x.fill(); x.fillStyle = "#FFD84D"; x.beginPath(); x.arc(W * .75, H * .2, W * .08, 0, 7); x.fill(); }
      else if (art === "text") { K.text(x, String(p.text || "hello").slice(0, 10), W / 2, H / 2, Math.min(W / 5, 90), C.accent); }
      else { [[.3, .35, .22, C.accent], [.65, .55, .28, "#FFD84D"], [.45, .75, .16, "#1C2342"]].forEach(([a, b, r, c]) => { x.fillStyle = c; x.beginPath(); x.arc(W * a, H * b, W * r, 0, 7); x.fill(); }); } }); } },
  board: { flat: true, b(K, p, C) { const w = p.w || 2.4, h = p.h || 1.9, st = p.style || "chalk", bg = { chalk: "#2F3B38", cork: "#D9B48A", paper: "#FFFDF9" }[st] || p.color;
    return K.board(w, h, p.color2 || "#C9B49A", (x, W, H) => { x.fillStyle = bg; x.fillRect(0, 0, W, H); const fg = st === "chalk" ? "#FFFDF9" : "#1C2342";
      if (p.text) K.text(x, String(p.text).slice(0, 12), W / 2, H * .16, Math.min(56, W / 7), fg);
      for (let i = 0; i < 5; i++) { x.fillStyle = st === "chalk" ? "rgba(255,255,255,.7)" : "rgba(28,35,66,.55)"; x.fillRect(W * .14, H * (.34 + i * .12), W * (.35 + ((i * 37) % 30) / 100), 4); }
      if (st === "cork") { ["#FFF4A8", "#F9C6CC", "#AFC3E6"].forEach((c, i) => { x.fillStyle = c; x.save(); x.translate(W * (.62 + i * .1), H * (.4 + (i % 2) * .25)); x.rotate((i - 1) * .12); x.fillRect(-40, -40, 80, 80); x.restore(); }); } }); } },
  neon: { flat: true, b(K, p, C) { const w = p.w || 3.4, h = p.h || 1.2; return K.grp(K.rbox(w + .2, h + .2, .08, "#1C1828", .05), K.at(K.neon(String(p.text || SITE.brand || SITE.name || "hello"), p.color || "#FF5FA2", w, h), 0, 0, .05)); } },
  wallshelf: { flat: true, b(K, p, C) { const w = p.w || 2.6, g = K.grp(K.at(K.rbox(w, .1, .7, p.color2 || "#C9B49A", .02), 0, 0, .35)); addItems(K, g, p.items || ["books", "jar", "plant"], w, .05, .35, C); return g; } },
  wallphone: { flat: true, b(K, p) { const g = K.grp(K.rbox(.75, 1.1, .3, p.color || "#E2434F", .08), K.at(K.rbox(.22, .9, .25, "#C8394A", .08), -.05, .05, .2)); return g; } },
  clock: { flat: true, b(K, p) { const g = K.grp(K.rot(K.cyl(.55, .55, .1, p.color || "#FFFDF9", 32), Math.PI / 2, 0, 0), K.rot(K.tor(.55, .05, "#1C2342"), 0, 0, 0)); const hand = (l, a) => { const m = K.box(.05, l, .03, "#1C2342"); m.geometry.translate(0, l / 2, 0); m.position.z = .08; m.rotation.z = a; return m; }; g.add(hand(.35, -.6), hand(.25, 1.9)); return g; } },
  // —— 放在地上的物件（用 x、z 定位；wall:"back"/"left" 会自动贴墙）——
  easel: { b(K, p, C) { const WD = p.color2 || "#C9A57E"; const cv = K.tex(320, 260, (x, w, h) => { x.fillStyle = "#FFFDF9"; x.fillRect(0, 0, w, h); x.fillStyle = "#E3ECFA"; x.fillRect(0, 0, w, h * .6); x.fillStyle = C.accent; x.beginPath(); x.moveTo(0, h * .7); x.quadraticCurveTo(w * .4, h * .4, w, h * .62); x.lineTo(w, h); x.lineTo(0, h); x.fill(); x.fillStyle = "#FFD84D"; x.beginPath(); x.arc(w * .72, h * .28, 34, 0, 7); x.fill(); });
    const g = K.grp(K.rot(K.at(K.cyl(.05, .05, 4.2, WD, 8), -.75, 2.0, 0), 0, 0, -.12), K.rot(K.at(K.cyl(.05, .05, 4.2, WD, 8), .75, 2.0, 0), 0, 0, .12), K.rot(K.at(K.cyl(.05, .05, 3.8, WD, 8), 0, 1.8, -.7), -.35, 0, 0), K.at(K.rbox(1.9, .1, .3, WD, .03), 0, 1.75, .1), K.rot(K.at(K.rbox(2.1, 1.7, .1, "#FFFDF9", .03), 0, 2.7, .12), -.12, 0, 0), K.rot(K.at(K.plane(1.9, 1.5, cv), 0, 2.7, .18), -.12, 0, 0)); return g; } },
  bookshelf: { b(K, p, C) { const w = p.w || 2.6, h = p.h || 3.7, WD = p.color || "#C9A57E", g = K.grp(K.at(K.box(w, h, .1, p.color2 || "#B98F5F"), 0, h / 2, -.45), K.at(K.rbox(.12, h + .1, 1.0, WD, .03), -w / 2, h / 2, 0), K.at(K.rbox(.12, h + .1, 1.0, WD, .03), w / 2, h / 2, 0));
    const n = Math.max(2, Math.round(h / 1.2)); for (let i = 0; i <= n; i++) { const y = .1 + i * (h - .2) / n; g.add(K.at(K.box(w, .1, .95, WD), 0, y, 0)); if (i < n) g.add(K.at(K.books(Math.round(w * 4), C.books, Math.min(.95, (h - .2) / n - .2), i * 3), 0, y + .05, 0)); } return g; } },
  desk: { b(K, p, C) { const w = p.w || 4, d = p.d || 1.9, g = K.grp(K.at(K.rbox(w, .2, d, p.color || "#F4EEE6", .05), 0, 2.2, 0)); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => g.add(K.at(K.cyl(.07, .07, 2.1, p.color2 || "#C9B49A", 8), a * (w / 2 - .2), 1.05, b * (d / 2 - .2)))); addItems(K, g, p.items || [], w, 2.3, 0, C); return g; } },
  table: { b(K, p, C) { const r = p.w ? p.w / 2 : .9, g = K.table(r, 1.4, p.color || "#FFFDF9", p.color2 || "#2B2B33"); addItems(K, g, p.items || ["mug"], r * 1.4, 1.45, 0, C); return g; } },
  counter: { b(K, p, C) { const w = p.w || 5, g = K.grp(K.at(K.rbox(w, 2.1, 1.6, p.color || "#A9C1A1", .05), 0, 1.05, 0), K.at(K.rbox(w + .2, .14, 1.8, p.color2 || "#F4F1EA", .04), 0, 2.17, 0)); addItems(K, g, p.items || [], w, 2.24, 0, C); return g; } },
  cart: { b(K, p, C) { const g = K.grp(); [0.1, .8, 1.6].forEach(y => g.add(K.at(K.rbox(1.3, .1, 1.0, p.color || C.accent, .03), 0, y, 0))); [[-.55, -.4], [.55, -.4], [-.55, .4], [.55, .4]].forEach(([x, z]) => g.add(K.at(K.cyl(.035, .035, 1.6, "#C8CCD8", 6), x, .85, z)));
    const pal = K.cyl(.55, .55, .05, "#E8D0A9", 24); pal.scale.z = .75; g.add(K.at(pal, 0, 1.68, 0)); ["#E2434F", "#FFD84D", C.accent, "#7E9A76", "#FFFDF9"].forEach((c, i) => { g.add(K.at(K.sph(.09, c, 10), -.3 + i * .15, 1.73, -.15 + (i % 2) * .2)); g.add(K.at(K.cyl(.1, .1, .3, c, 10), -.45 + i * .22, .98, 0)); }); return g; } },
  plant: { b(K, p) { return K.plant(p.color || "#FFFDF9", p.color2 || "#7E9A76", p.size || 1.4); } },
  lamp: { lamp: true, b(K, p) { return K.lamp(p.color || "#D6F04F"); } },
  piano: { b(K, p) { const keys = K.tex(512, 64, (x, w, h) => { x.fillStyle = "#FFFDF9"; x.fillRect(0, 0, w, h); x.fillStyle = "#1C2342"; for (let i = 0; i < 22; i++) { x.fillRect(i * w / 22, 0, 1.5, h); if ([0, 1, 3, 4, 5].includes(i % 7)) x.fillRect(i * w / 22 + w / 22 * .65, 0, w / 22 * .7, h * .6); } });
    const kp = K.plane(2.7, .55, keys); kp.rotation.x = -Math.PI / 2; kp.position.set(0, 1.62, .78); const c = p.color || "#1C2342";
    return K.grp(K.at(K.rbox(3.0, 2.7, 1.1, c, .06), 0, 1.35, 0), K.at(K.rbox(2.9, .14, .75, c, .03), 0, 1.52, .55), kp, K.at(K.rbox(3.1, .1, 1.25, "#2B3563", .03), 0, 2.75, 0)); } },
  globe: { b(K, p) { return K.grp(K.at(K.cyl(.35, .45, .12, "#C9A57E", 20), 0, .06, 0), K.at(K.cyl(.04, .04, .4, "#C9A06A", 8), 0, .3, 0), K.at(K.sph(.62, p.color || "#AFC3E6", 28), 0, 1.15, 0)); } },
  record: { b(K, p, C) { return K.grp(K.at(K.rbox(1.8, 1.7, 1.4, p.color || C.accent, .05), 0, .85, 0), K.at(K.rbox(1.4, .25, 1.1, "#F4EEE6", .05), 0, 1.82, 0), K.at(K.cyl(.45, .45, .03, "#1C1828", 28), -.1, 1.96, 0), K.at(K.cyl(.12, .12, .04, "#D6F04F", 14), -.1, 1.98, 0)); } },
  gift: { b(K, p, C) { return K.grp(K.at(K.rbox(.9, .9, .9, p.color || "#F9C6CC", .05), -.3, .45, 0), K.at(K.box(.92, .14, .92, C.accent), -.3, .45, 0), K.at(K.rbox(.6, .6, .6, p.color2 || "#AFC3E6", .05), .5, .3, .1), K.at(K.sph(.14, C.accent), -.3, .98, 0)); } },
  camera: { b(K, p) { const g = K.grp(K.at(K.rbox(1.3, .85, .6, p.color || "#2B2B33", .1), 0, .43, 0), K.at(K.rbox(1.3, .3, .62, "#C8CCD8", .05), 0, .7, 0), K.rot(K.at(K.cyl(.32, .36, .45, "#1C2342", 24), 0, .43, .45), Math.PI / 2, 0, 0)); return g; } },
  stack: { b(K, p, C) { const g = K.grp(); (p.colors || ["#1C2342", C.accent, "#FFD84D", "#F9C6CC", "#FFFDF9"]).forEach((c, i) => { const b = K.rbox(1.1, .12, .8, c, .02); K.at(b, (i % 2) * .08, .06 + i * .13, 0); b.rotation.y = (i - 2) * .08; g.add(b); }); return g; } },
  sofa: { b(K, p, C) { const c = p.color || C.accent; return K.grp(K.at(K.rbox(2.2, .7, 2.0, c, .2), 0, .75, 0), K.at(K.rbox(2.2, 1.4, .5, c, .2), 0, 1.6, -.8), K.at(K.rbox(.4, 1.0, 2.0, p.color2 || c, .15), -1.0, 1.1, 0), K.at(K.rbox(.4, 1.0, 2.0, p.color2 || c, .15), 1.0, 1.1, 0)); } },
  chair: { b(K, p) { return K.chair(p.color || "#AFC3E6", p.color2 || "#8C6A55"); } },
  stool: { b(K, p, C) { return K.stool(p.color || C.accent, p.color2 || "#2B2B33", 1.6); } },
  postbox: { b(K, p) { const g = K.grp(K.at(K.cyl(.45, .45, 2.0, p.color || "#E2434F", 24), 0, 1.0, 0), K.at(K.sph(.45, p.color || "#E2434F", 24), 0, 2.0, 0), K.at(K.rbox(.5, .08, .1, "#1C1828", .02), 0, 1.6, .43)); g.children[1].scale.y = .6; return g; } },
  speaker: { b(K, p) { const c = p.color || "#2B2B33"; return K.grp(K.at(K.rbox(1.1, 2.4, 1.0, c, .06), 0, 1.2, 0), K.rot(K.at(K.cyl(.36, .36, .06, "#55596B", 24), 0, .8, .5), Math.PI / 2, 0, 0), K.rot(K.at(K.cyl(.2, .2, .06, "#55596B", 20), 0, 1.75, .5), Math.PI / 2, 0, 0)); } },
  guitar: { b(K, p, C) { const c = p.color || "#E2434F"; const body = K.sph(.55, c, 20); body.scale.set(1, 1.25, .35); const lo = K.sph(.42, c, 18); lo.scale.set(1, 1, .35); return K.grp(K.at(body, 0, .95, 0), K.at(lo, 0, 1.65, 0), K.at(K.box(.14, 1.6, .08, "#5A3A2E"), 0, 2.6, 0), K.at(K.box(.22, .35, .1, "#1C1828"), 0, 3.5, 0), K.rot(K.at(K.cyl(.03, .03, 1.2, "#2B2B33", 6), 0, .5, -.4), .3, 0, 0)); } },
  mic: { b(K, p) { return K.grp(K.at(K.cyl(.4, .45, .06, "#2B2B33", 20), 0, .03, 0), K.at(K.cyl(.03, .03, 3, "#2B2B33", 8), 0, 1.5, 0), K.at(K.sph(.2, p.color || "#C8CCD8", 14), 0, 3.1, .05)); } },
  // —— 更多物件：家、户外、店铺、娱乐 ——
  window: { flat: true, b(K, p) { const w = p.w || 2.6, h = p.h || 2.2, sky = K.tex(256, 220, (x, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, p.color || "#8EC5FF"); g.addColorStop(1, p.color2 || "#E8F4FF"); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = "#fff"; [[60, 60], [170, 45]].forEach(([a, b]) => { for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(a + i * 15 - 22, b + (i % 2) * 6, 18, 0, 7); x.fill(); } }); });
    const fr = "#FFFDF9"; return K.grp(K.plane(w, h, sky, true), K.at(K.box(w + .3, .14, .16, fr), 0, h / 2 + .07, 0), K.at(K.box(w + .3, .14, .16, fr), 0, -h / 2 - .07, 0), K.at(K.box(.14, h, .16, fr), -w / 2 - .07, 0, 0), K.at(K.box(.14, h, .16, fr), w / 2 + .07, 0, 0), K.at(K.box(.08, h, .1, fr), 0, 0, .02), K.at(K.rbox(w + .5, .1, .5, fr, .03), 0, -h / 2 - .12, .2)); } },
  bed: { b(K, p, C) { const c = p.color || "#AFC3E6"; return K.grp(K.at(K.rbox(3.0, .6, 4.4, p.color2 || "#C9A57E", .06), 0, .4, 0), K.at(K.rbox(2.9, .45, 4.2, "#FFFDF9", .15), 0, .9, 0), K.at(K.rbox(2.95, .2, 2.9, c, .08), 0, 1.15, .65), K.at(K.rbox(1.1, .3, .7, "#FFFDF9", .14), -.65, 1.25, -1.6), K.at(K.rbox(1.1, .3, .7, "#FFFDF9", .14), .65, 1.25, -1.6), K.at(K.rbox(3.1, 1.6, .2, p.color2 || "#C9A57E", .06), 0, 1.3, -2.2)); } },
  tree: { b(K, p) { const c = p.color || "#7FB35E", g = K.grp(K.at(K.cyl(.22, .32, 2.6, p.color2 || "#8C6A55", 10), 0, 1.3, 0)); [[0, 3.2, 0, 1.3], [-.6, 2.7, .3, .9], [.6, 2.8, -.2, 1.0], [.1, 3.9, .1, .8]].forEach(([x, y, z, r], i) => g.add(K.at(K.sph(r, i % 2 ? c : "#97C276", 14), x, y, z))); return g; } },
  fireplace: { b(K, p) { const c = p.color || "#C8B6A6"; const glow = K.tex(128, 96, (x, W, H) => { const g = x.createRadialGradient(W / 2, H, 6, W / 2, H, W / 1.6); g.addColorStop(0, "#FFE29A"); g.addColorStop(.5, "#F5A623"); g.addColorStop(1, "#3A2420"); x.fillStyle = g; x.fillRect(0, 0, W, H); });
    const o = K.grp(K.at(K.rbox(3.0, 2.6, .9, c, .05), 0, 1.3, 0), K.at(K.box(1.8, 1.4, .1, "#2B1E1A"), 0, .9, .42), K.at(K.plane(1.6, 1.2, glow, true), 0, .85, .48), K.at(K.rbox(3.4, .18, 1.1, "#FFFDF9", .04), 0, 2.65, .05)); o.userData.glow = true; return o; } , lamp: true },
  aquarium: { b(K, p) { const gm = K.M(null, { color: p.color || "#8FD3F0", transparent: true, opacity: .55 }); const g = K.grp(K.at(K.rbox(2.6, 1.6, 1.2, p.color2 || "#2B3563", .05), 0, .8, 0), K.at(K.box(2.4, 1.4, 1.0, gm), 0, 2.3, 0), K.at(K.box(2.3, .12, .9, "#E9D9B8"), 0, 1.68, 0));
    [["#F5A623", -.5, 2.3], ["#E2434F", .4, 2.6], ["#FFD84D", .1, 2.0]].forEach(([c, x, y]) => { const f = K.cone(.12, .35, c, 8); f.rotation.z = Math.PI / 2; g.add(K.at(f, x, y, .1)); }); [-.8, .7].forEach(x => { const w = K.cone(.12, .8, "#7FB35E", 6); g.add(K.at(w, x, 2.1, -.2)); }); return g; } },
  tv: { b(K, p, C) { const scr = K.tex(320, 180, (x, W, H) => { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, C.accent); g.addColorStop(1, "#1C2342"); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = "#fff"; x.beginPath(); x.moveTo(W * .44, H * .32); x.lineTo(W * .6, H * .5); x.lineTo(W * .44, H * .68); x.fill(); });
    return K.grp(K.at(K.rbox(3.2, .9, 1.0, p.color2 || "#C9A57E", .05), 0, .45, 0), K.at(K.rbox(2.8, 1.65, .12, "#1C1828", .04), 0, 1.95, 0), K.at(K.plane(2.6, 1.46, scr, true), 0, 1.95, .07), K.at(K.cyl(.06, .06, .3, "#1C1828", 8), 0, 1.05, 0)); } },
  arcade: { b(K, p, C) { const c = p.color || C.accent; const scr = K.tex(160, 140, (x, W, H) => { x.fillStyle = "#1B1440"; x.fillRect(0, 0, W, H); x.fillStyle = "#D6F04F"; for (let i = 0; i < 5; i++) x.fillRect(20 + i * 26, 30 + (i % 2) * 20, 14, 14); x.fillStyle = "#FF5FA2"; x.fillRect(70, 100, 20, 14); });
    const g = K.grp(K.at(K.rbox(1.4, 3.6, 1.2, c, .06), 0, 1.8, 0), K.at(K.rbox(1.45, .6, .7, "#1C2342", .05), 0, 1.6, .55), K.rot(K.at(K.plane(1.1, .95, scr, true), 0, 2.55, .62), -.15, 0, 0), K.at(K.rbox(1.3, .4, .08, "#FFD84D", .03), 0, 3.4, .61)); [-.25, .1, .35].forEach((x, i) => g.add(K.at(K.sph(.07, ["#E2434F", "#D6F04F", "#AFC3E6"][i], 8), x, 1.95, .8))); return g; } },
  tent: { b(K, p) { const c = p.color || "#F5A623"; const t = K.cone(2.0, 2.6, c, 4); t.rotation.y = Math.PI / 4; const door = new K.T.Mesh(new K.T.CircleGeometry(.75, 3), new K.T.MeshBasicMaterial({ color: "#3A2A24" })); door.rotation.z = Math.PI / 2; return K.grp(K.at(t, 0, 1.3, 0), K.at(door, 0, .55, 1.43)); } },
  campfire: { lamp: true, b(K, p) { const g = K.grp(); for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, s = K.sph(.22, "#A9A39A", 8); s.scale.y = .6; g.add(K.at(s, Math.cos(a) * .75, .1, Math.sin(a) * .75)); }
    [0, Math.PI / 2].forEach(r => { const l = K.cyl(.1, .1, 1.3, "#8C6A55", 8); l.rotation.set(Math.PI / 2, r, 0); l.rotation.z = Math.PI / 2; l.rotation.y = r; g.add(K.at(l, 0, .18, 0)); });
    const fm = new K.T.MeshBasicMaterial({ color: "#FFB547" }), fm2 = new K.T.MeshBasicMaterial({ color: "#FF6A3D" }); g.add(K.at(new K.T.Mesh(new K.T.ConeGeometry(.35, 1.0, 8), fm2), 0, .7, 0), K.at(new K.T.Mesh(new K.T.ConeGeometry(.22, .7, 8), fm), .1, .6, .1)); const b = new K.T.Mesh(new K.T.SphereGeometry(.05, 6, 4), fm); b.visible = false; g.add(b); g.userData.bulb = b; return g; } },
  bench: { b(K, p) { const c = p.color || "#C9A57E", l = p.color2 || "#2B2B33"; return K.grp(K.at(K.rbox(2.6, .14, .7, c, .03), 0, .95, 0), K.at(K.rbox(2.6, .6, .12, c, .03), 0, 1.45, -.32), K.at(K.box(.1, .95, .6, l), -1.1, .47, 0), K.at(K.box(.1, .95, .6, l), 1.1, .47, 0)); } },
  umbrella: { b(K, p, C) { const g = K.grp(K.at(K.cyl(.05, .05, 3.2, "#FFFDF9", 8), 0, 1.6, 0)); const a = K.cone(1.7, .7, p.color || C.accent, 8), b2 = K.cone(1.0, .45, p.color2 || "#FFFDF9", 8); g.add(K.at(a, 0, 3.3, 0), K.at(b2, 0, 3.55, 0)); const ch = K.grp(K.rot(K.at(K.rbox(.9, .08, 1.8, "#FFD84D", .03), 0, .45, 0), -.15, 0, 0), K.rot(K.at(K.rbox(.9, .9, .08, "#FFD84D", .03), 0, .9, -.85), -.5, 0, 0)); g.add(K.at(ch, 1.2, 0, .6)); return g; } },
  surfboard: { b(K, p, C) { const s = K.sph(.5, p.color || C.accent, 16); s.scale.set(.9, 3.6, .14); const st = K.box(.06, 3.4, .03, "#FFFDF9"); return K.grp(K.rot(K.at(s, 0, 1.75, 0), -.2, 0, 0), K.rot(K.at(st, 0, 1.75, .08), -.2, 0, 0)); } },
  flowerbed: { b(K, p) { const w = p.w || 2.4, g = K.grp(K.at(K.rbox(w, .6, 1.0, p.color2 || "#C9A57E", .05), 0, .3, 0), K.at(K.box(w - .2, .1, .8, "#7A5A44"), 0, .6, 0)); for (let i = 0; i < Math.round(w * 3); i++) { const x = -w / 2 + .25 + i * (w - .5) / Math.max(1, Math.round(w * 3) - 1), z = (i % 2) * .3 - .15; g.add(K.at(K.cyl(.02, .02, .5, "#7FB35E", 5), x, .85, z), K.at(K.sph(.13, ["#F9C6CC", "#FFD84D", "#E2434F", "#FFFDF9", p.color || "#AFC3E6"][i % 5], 8), x, 1.12, z)); } return g; } },
  fridge: { b(K, p) { const c = p.color || "#CFE3E6"; return K.grp(K.at(K.rbox(1.9, 4.6, 1.9, c, .12), 0, 2.3, 0), K.at(K.box(1.8, .04, .02, "#9FBFC4"), 0, 3.2, .96), K.at(K.rbox(.08, .9, .1, "#FFFDF9", .03), -.75, 3.9, 1.0), K.at(K.rbox(.08, .9, .1, "#FFFDF9", .03), -.75, 2.4, 1.0), K.at(K.rbox(.22, .22, .08, "#E2434F", .04), .3, 2.7, .98), K.at(K.rbox(.22, .22, .08, "#D6F04F", .04), -.2, 2.9, .98)); } },
  stove: { b(K, p, C) { const g = K.grp(K.at(K.rbox(2.0, 2.1, 1.6, p.color || "#FFFDF9", .05), 0, 1.05, 0), K.at(K.box(1.9, .05, 1.5, "#2B2B33"), 0, 2.12, 0), K.at(K.cyl(.45, .42, .55, p.color2 || C.accent, 24), -.3, 2.42, 0), K.at(K.cyl(.47, .47, .05, "#1C2342", 24), -.3, 2.72, 0), K.at(K.box(1.4, .7, .06, "#2B2B33"), 0, .9, .8)); return g; } },
  pendant: { lamp: true, b(K, p, C) { const h = p.drop || 3.2; const g = K.grp(K.at(K.cyl(.015, .015, h, "#2B2B33", 6), 0, 8 - h / 2, 0), K.at(K.cone(.55, .45, p.color || C.lime, 20), 0, 8 - h - .1, 0)); const b = new K.T.Mesh(new K.T.SphereGeometry(.13, 10, 8), new K.T.MeshBasicMaterial({ color: "#FFF1C4" })); K.at(b, 0, 8 - h - .35, 0); g.add(b); g.userData.bulb = b; g.userData.lampY = 8 - h - .6; return g; } },
  rug: { b(K, p) { const r = (p.w || 3) / 2; return K.grp(K.at(K.cyl(r, r, .04, p.color || "#F9C6CC", 40), 0, .03, 0), K.at(K.cyl(r * .72, r * .72, .045, p.color2 || "#FFFDF9", 40), 0, .035, 0)); } },
  crate: { b(K, p, C) { const g = K.grp(K.at(K.rbox(1.4, 1.0, 1.0, p.color || "#C9A57E", .04), 0, .5, 0)); addItems(K, g, p.items || [], 1.4, 1.0, 0, C); return g; } }
};
/* 放在桌面 / 柜面上的小东西 */
function addItems(K, g, items, w, y, z, C) { const n = items.length; items.forEach((it, i) => { const x = n > 1 ? -w / 2 + .5 + i * (w - 1) / (n - 1) : 0; let o;
  switch (it) {
    case "mug": o = K.mug(C.accent); break;
    case "laptop": { const lid = K.grp(K.rbox(1.4, .9, .05, "#C8CCD8", .03), K.at(K.plane(1.25, .75, K.tex(160, 100, (c, W, H) => { c.fillStyle = "#1C2342"; c.fillRect(0, 0, W, H); c.fillStyle = C.accent; c.fillRect(12, 14, 70, 10); c.fillStyle = "#D6F04F"; c.fillRect(12, 34, 110, 8); }), true), 0, 0, .036)); K.at(lid, 0, .47, -.42); lid.rotation.x = -.18; o = K.grp(K.rbox(1.4, .06, .9, "#C8CCD8", .03), lid); break; }
    case "books": o = K.books(6, C.books, .8, i); break;
    case "sketchbooks": o = PROP_KINDS.stack.b(K, {}, C); o.scale.setScalar(.8); break;
    case "jar": { o = K.grp(K.at(K.cyl(.2, .18, .45, "#FFFDF9", 14), 0, .22, 0)); ["#E2434F", "#FFD84D", C.accent].forEach((c, k) => { const s = K.cyl(.03, .03, .8, c, 6); K.at(s, (k - 1) * .07, .55, 0); s.rotation.z = (k - 1) * .15; o.add(s); }); break; }
    case "plant": o = K.plant("#FFFDF9", "#7E9A76", .6); break;
    case "letter": o = K.grp(K.at(K.rbox(.6, .05, .42, "#FFFDF9", .01), 0, .03, 0), K.at(K.cyl(.08, .08, .02, "#E2434F", 12), 0, .07, 0)); break;
    case "candle": { o = K.grp(K.at(K.cyl(.09, .09, .3, "#FFFDF9", 10), 0, .15, 0)); const f = new K.T.Mesh(new K.T.SphereGeometry(.06, 8, 6), new K.T.MeshBasicMaterial({ color: "#FFD36E" })); f.scale.y = 1.6; K.at(f, 0, .38, 0); o.add(f); break; }
    case "fruit": o = K.grp(K.at(K.sph(.17, "#F5A623"), -.12, .17, 0), K.at(K.sph(.16, "#E2434F"), .16, .16, .08), K.at(K.sph(.15, "#D6F04F"), 0, .18, -.16)); break;
    case "pot": o = K.grp(K.at(K.cyl(.45, .42, .55, C.accent, 24), 0, .28, 0), K.at(K.cyl(.47, .47, .05, "#1C2342", 24), 0, .58, 0)); break;
    case "cake": o = K.grp(K.at(K.cyl(.3, .3, .3, "#F9C6CC", 20), 0, .15, 0), K.at(K.sph(.06, "#E2434F"), 0, .36, 0)); break;
    case "camera": o = PROP_KINDS.camera.b(K, {}, C); o.scale.setScalar(.6); break;
    case "globe": o = PROP_KINDS.globe.b(K, {}, C); o.scale.setScalar(.6); break;
    case "record": o = K.grp(K.at(K.rbox(1.0, .25, .8, "#F4EEE6", .04), 0, .12, 0), K.at(K.cyl(.32, .32, .03, "#1C1828", 24), 0, .27, 0)); break;
    default: return;
  } K.at(o, x, y, z); g.add(o); }); }
function buildProps(K, S, slot, room, C, state) {
  (room.props || []).forEach(p => { const def = PROP_KINDS[p.kind]; if (!def) { console.warn("未知物件 kind:", p.kind); return; }
    const o = def.b(K, p, C); if (p.size && p.kind !== "plant") o.scale.setScalar(p.size);
    if (def.flat) { const y = p.y == null ? 4.6 : p.y; if (p.wall === "left") { K.at(o, -5.92, y, p.z || 0); o.rotation.y = Math.PI / 2; } else K.at(o, p.x || 0, y, -5.92);
      const onWall = (p.wall === "left" ? "l" : "b"); if (state && !String(state.walls).includes(onWall)) { // 没有墙：给挂件配两根立柱，变成立牌
        const bb = new K.T.Box3().setFromObject(o), sz = bb.getSize(new K.T.Vector3()), half = Math.max(sz.x, sz.z) / 2 - .15, legs = K.grp(); [-1, 1].forEach(s => legs.add(K.at(K.cyl(.06, .06, bb.min.y, "#8C6A55", 8), p.wall === "left" ? 0 : s * half, bb.min.y / 2, p.wall === "left" ? s * half : 0)));
        K.at(legs, p.wall === "left" ? -5.92 : (p.x || 0), 0, p.wall === "left" ? (p.z || 0) : -5.92); S.add(legs); } }
    else { let x = p.x || 0, z = p.z || 0, r = p.rot || 0; if (p.wall === "back" && p.z == null) z = -5.3; if (p.wall === "left") { if (p.x == null) x = -5.3; if (p.rot == null) r = Math.PI / 2; } K.at(o, x, p.y || 0, z); o.rotation.y = r; }
    if (def.lamp) { if (o.userData.bulb) S.lampBulbs.push(o.userData.bulb); S.lampAt.push([o.position.x, o.userData.lampY || (p.kind === "campfire" ? 1.4 : p.kind === "fireplace" ? 1.6 : 3.4), o.position.z + (p.kind === "fireplace" ? 1.2 : 0)]); }
    S.add(o); if (p.key) slot(String(p.key), o, p.for || []); });
}

/* =====================================================================
   7. 3D 场景（three.js r147）：通用房间 + 场景预设 + 小人 + 气泡标签
   ===================================================================== */
const THREE_SRC = ["vendor/three.min.js", "https://registry.npmmirror.com/three/0.147.0/files/build/three.min.js", "https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js", "https://unpkg.com/three@0.147.0/build/three.min.js"];
function loadScript(src, ms) { return new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; const t = setTimeout(() => { s.remove(); rej(new Error("timeout")); }, ms); s.onload = () => { clearTimeout(t); res(); }; s.onerror = () => { clearTimeout(t); s.remove(); rej(new Error("fail")); }; document.head.appendChild(s); }); }
async function loadThree() { if (window.THREE) return window.THREE; for (const src of THREE_SRC) { try { await loadScript(src, 6000); if (window.THREE) return window.THREE; } catch (e) {} } return null; }
function webglOK() { try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); } catch (e) { return false; } }

/* ---------- 搭积木的工具箱 ---------- */
function makeKit(T) {
  const grad = new T.DataTexture(new Uint8Array([140, 140, 140, 255, 200, 200, 200, 255, 245, 245, 245, 255]), 3, 1, T.RGBAFormat);
  grad.minFilter = grad.magFilter = T.NearestFilter; grad.generateMipmaps = false; grad.needsUpdate = true;
  const cache = new Map();
  const M = (c, o) => { if (c && c.isMaterial) return c; const key = o ? null : c; if (key && cache.has(key)) return cache.get(key); const m = new T.MeshToonMaterial(Object.assign({ color: c, gradientMap: grad }, o || {})); if (key) cache.set(key, m); return m; };
  const mesh = (g, c, o) => { const x = new T.Mesh(g, M(c, o)); x.castShadow = true; x.receiveShadow = true; return x; };
  const at = (o, x = 0, y = 0, z = 0) => { o.position.set(x, y, z); return o; };
  const rot = (o, x = 0, y = 0, z = 0) => { o.rotation.set(x, y, z); return o; };
  const grp = (...k) => { const g = new T.Group(); k.forEach(c => c && g.add(c)); return g; };
  const rrect = (w, h, r) => { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
  const geoCache = new Map();
  const rboxGeo = (w, h, d, r) => { r = Math.min(r, w / 2 - .001, h / 2 - .001, d / 2 - .001); const key = [w, h, d, r].map(v => v.toFixed(3)).join(); if (geoCache.has(key)) return geoCache.get(key);
    const g = new T.ExtrudeGeometry(rrect(w - 2 * r, h - 2 * r, Math.max(.001, r * .2)), { depth: Math.max(.001, d - 2 * r), bevelEnabled: true, bevelSize: r, bevelThickness: r, bevelSegments: 3, curveSegments: 4 }); g.translate(0, 0, -(d - 2 * r) / 2); g.computeVertexNormals(); geoCache.set(key, g); return g; };
  const K = {
    T, M, mesh, at, rot, grp,
    box: (w, h, d, c) => mesh(new T.BoxGeometry(w, h, d), c),
    rbox: (w, h, d, c, r = .06) => mesh(rboxGeo(w, h, d, r), c),
    cyl: (rt, rb, h, c, s = 24) => mesh(new T.CylinderGeometry(rt, rb, h, s), c),
    sph: (r, c, s = 20) => mesh(new T.SphereGeometry(r, s, Math.round(s * .7)), c),
    cone: (r, h, c, s = 20) => mesh(new T.ConeGeometry(r, h, s), c),
    tor: (R, r, c, a = Math.PI * 2) => mesh(new T.TorusGeometry(R, r, 10, 32, a), c),
    tex(w, h, draw) { const cv = document.createElement("canvas"); cv.width = w; cv.height = h; draw(cv.getContext("2d"), w, h); const t = new T.CanvasTexture(cv); t.anisotropy = 4; return t; },
    plane(w, h, map, basic) { const m = basic ? new T.MeshBasicMaterial({ map, transparent: true }) : M(null, { map, color: "#ffffff", transparent: true }); m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; /* 贴面往前顶，防闪烁 */ const x = new T.Mesh(new T.PlaneGeometry(w, h), m); x.receiveShadow = !basic; return x; },
    /* 挂在墙上的板子（软木板、黑板、菜单、地图……）：draw(ctx,w,h) 画内容 */
    board(w, h, frame, draw, face = "z") { const g = grp(K.rbox(w + .2, h + .2, .12, frame, .05)); const p = K.plane(w, h, K.tex(Math.round(w * 160), Math.round(h * 160), draw)); at(p, 0, 0, .07); g.add(p); if (face === "x") g.rotation.y = Math.PI / 2; return g; },
    books(n, cols, h = .9, seed = 1) { const g = grp(); let x = 0; for (let i = 0; i < n; i++) { const bw = .12 + ((i * 7 + seed) % 5) * .025, bh = h * (.78 + ((i * 13 + seed) % 6) * .045); g.add(at(K.rbox(bw, bh, h * .62, cols[(i + seed) % cols.length], .015), x + bw / 2, bh / 2, 0)); x += bw + .015; } g.children.forEach(c => c.position.x -= x / 2); return g; },
    plant(pot = "#E9C9A8", leaf = "#7E9A76", s = 1) { const g = grp(at(K.cyl(.32 * s, .24 * s, .5 * s, pot), 0, .25 * s, 0)); for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, l = K.sph(.22 * s, i % 2 ? leaf : "#97B08D", 10); l.scale.set(.7, 1.5, .4); at(l, Math.cos(a) * .16 * s, .78 * s + (i % 3) * .1 * s, Math.sin(a) * .16 * s); l.rotation.set(Math.sin(a) * .5, -a, Math.cos(a) * .5); g.add(l); } return g; },
    bottle(c, h = .9, w = .14) { return grp(at(K.cyl(w, w, h * .62, c, 14), 0, h * .31, 0), at(K.cyl(w * .4, w, h * .14, c, 14), 0, h * .69, 0), at(K.cyl(w * .38, w * .38, h * .24, c, 12), 0, h * .88, 0), at(K.cyl(w * .42, w * .42, .05, "#2B2B33", 12), 0, h * 1.01, 0)); },
    mug(c = "#FFFDF9") { const g = grp(at(K.cyl(.2, .18, .38, c, 18), 0, .19, 0)); const hd = K.tor(.11, .03, c); at(hd, .22, .2, 0); hd.rotation.y = 0; g.add(hd); return g; },
    stool(seat = "#E2434F", leg = "#2B2B33", h = 1.6) { const g = grp(at(K.cyl(.42, .42, .14, seat), 0, h, 0)); [0, 1, 2].forEach(i => { const a = i / 3 * Math.PI * 2, l = K.cyl(.035, .035, h, leg, 8); at(l, Math.cos(a) * .26, h / 2, Math.sin(a) * .26); l.rotation.set(Math.sin(a) * -.12, 0, Math.cos(a) * .12); g.add(l); }); g.add(at(K.tor(.27, .025, leg), 0, h * .4, 0)).children.slice(-1)[0].rotation.x = Math.PI / 2; return g; },
    chair(c = "#F4EEE6", leg = "#8C6A55") { const g = grp(at(K.rbox(1.2, .14, 1.1, c, .05), 0, 1.15, 0), at(K.rbox(1.2, 1.2, .14, c, .05), 0, 1.8, -.5)); [[-.5, -.45], [.5, -.45], [-.5, .45], [.5, .45]].forEach(([x, z]) => g.add(at(K.cyl(.05, .05, 1.15, leg, 8), x, .57, z))); return g; },
    table(r = 1, h = 1.5, top = "#F4EEE6", leg = "#2B2B33") { return grp(at(K.cyl(r, r, .1, top, 32), 0, h, 0), at(K.cyl(.07, .07, h, leg, 10), 0, h / 2, 0), at(K.cyl(.45, .5, .06, leg, 20), 0, .03, 0)); },
    lamp(c = "#E2434F") { const g = grp(at(K.cyl(.32, .36, .08, "#2B2B33"), 0, .04, 0), at(K.cyl(.03, .03, 3.6, "#2B2B33", 8), 0, 1.8, 0)); const sh = K.cone(.5, .55, c, 24); at(sh, 0, 3.7, 0); g.add(sh); const b = new T.Mesh(new T.SphereGeometry(.14, 12, 8), new T.MeshBasicMaterial({ color: "#FFF1C4" })); at(b, 0, 3.45, 0); g.add(b); g.userData.bulb = b; return g; },
    neon(text, color = "#FF5FA2", w = 3.2, h = 1.1) { const t = K.tex(640, 220, (x, W, H) => { x.clearRect(0, 0, W, H); const fam = "'Caveat','ZCOOL KuaiLe','PingFang SC','Noto Sans SC','Microsoft YaHei',cursive"; x.font = `bold 100px ${fam}`; const fit = Math.min(170, 100 * (W * .82) / Math.max(1, x.measureText(text).width), H * .78); x.font = `bold ${Math.round(fit)}px ${fam}`; x.textAlign = "center"; x.textBaseline = "middle"; x.shadowColor = color; x.shadowBlur = 28; x.fillStyle = "#fff"; for (let i = 0; i < 3; i++) x.fillText(text, W / 2, H / 2); x.shadowBlur = 0; x.strokeStyle = color; x.lineWidth = 3; x.strokeText(text, W / 2, H / 2); }); return K.plane(w, h, t, true); },
    text(ctx, s, x, y, size, color, font = "'Caveat','ZCOOL KuaiLe',cursive", align = "center") { ctx.font = `${size}px ${font}`; ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(s, x, y); }
  };
  return K;
}
const roundTop = (K, o) => { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };

/* ---------- 通用房间：圆形小岛 + 地板 + 两面墙 + 窗户 + 串灯 ---------- */

/* ---------- 房间下面的底座：SITE.base（或地址加 ?base=grass 预览）----------
   island 圆形小岛（默认） · grass 草地方块 · cloud 云朵 · water 水上小岛 · rock 悬浮岩石 · pedestal 白色展台 · none 无底座 */
const BASES = ["island", "grass", "cloud", "water"];
function buildBase(K, P, root, state) {
  const { T, at, grp } = K; const kind = BASES.includes(P.base) ? P.base : "grass"; const acc = COL().accent;
  const bob = (o, amp, sp, ph) => { const y0 = o.position.y; state.anim.push(t => { o.position.y = y0 + Math.sin(t * sp + ph) * amp; }); };
  if (kind === "island") {
    root.add(at(K.cyl(10.8, 10.8, .9, P.island, 72), 0, -.85, 0), at(K.cyl(10.2, 9.6, 1.6, P.island2, 72), 0, -2.0, 0));
    const rim = K.tor(10.8, .12, "#FFFDF9"); rim.rotation.x = Math.PI / 2; rim.position.y = -.4; root.add(rim);
  } else if (kind === "grass") {
    root.add(at(K.rbox(13.4, .5, 13.4, "#9CCB7A", .12), 0, -.55, 0), at(K.box(13.0, 1.6, 13.0, "#B98B62"), 0, -1.6, 0), at(K.box(12.4, 1.4, 12.4, "#9A7350"), 0, -3.0, 0), at(K.box(11.2, 1.0, 11.2, "#86624A"), 0, -4.1, 0));
    const tuft = (x, z) => { const g = grp(); for (let i = 0; i < 3; i++) { const c = K.cone(.09, .45, i % 2 ? "#7FB35E" : "#9CCB7A", 6); at(c, (i - 1) * .1, .2, (i % 2) * .08); c.rotation.z = (i - 1) * .25; g.add(c); } at(g, x, -.3, z); root.add(g); };
    [[6.4, 2], [6.4, -3.5], [3, 6.4], [-4, 6.4], [6.5, 5.5], [-6.2, 6.3], [6.3, -6.2]].forEach(([x, z]) => tuft(x, z));
    [["#F9C6CC", 6.4, 4.2], ["#FFFDF9", 1.2, 6.45], ["#FFD84D", -2.4, 6.4], ["#F9C6CC", 6.45, -1]].forEach(([c, x, z]) => root.add(at(K.cyl(.02, .02, .4, "#7FB35E", 5), x, -.1, z), at(K.sph(.11, c, 8), x, .12, z)));
    [[6.2, -4.8], [-5.4, 6.4]].forEach(([x, z]) => { const r = K.sph(.28, "#C9C3B8", 8); r.scale.y = .6; at(r, x, -.25, z); root.add(r); });
  } else if (kind === "cloud") {
    const pts = []; for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2; pts.push([Math.cos(a) * 8.4, -1.9 - (i % 3) * .3, Math.sin(a) * 8.4, 2.3 + (i % 4) * .35]); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 + .3; pts.push([Math.cos(a) * 5, -2.3, Math.sin(a) * 5, 2.8]); } pts.push([0, -2.6, 0, 4]);
    const cm = K.M("#FFFFFF"); pts.forEach(([x, y, z, r]) => { const s = K.sph(r, cm, 18); s.scale.y = .62; at(s, x, y, z); root.add(s); });
    [[-11, 3, 6, 1], [10, 6, -9, .8], [12, 1, 4, .6]].forEach(([x, y, z, sc], i) => { const g = grp(K.sph(1.1, cm, 14), at(K.sph(.8, cm, 14), .9, -.1, .2), at(K.sph(.7, cm, 14), -.9, -.15, -.1)); g.scale.set(sc, sc * .7, sc); at(g, x, y, z); root.add(g); bob(g, .25, .8, i * 2); });
  } else if (kind === "water") {
    root.add(at(K.cyl(9.2, 9.2, .7, "#E9DFCF", 64), 0, -.6, 0), at(K.cyl(8.8, 8.2, 1.4, "#CFC2AE", 64), 0, -1.6, 0));
    const wm = K.M(null, { color: "#7EC8E3", transparent: true, opacity: .85 }); const w = K.cyl(12.6, 12.6, .5, wm, 72); at(w, 0, -1.0, 0); w.castShadow = false; root.add(w);
    root.add(at(K.cyl(12.4, 11.6, 1.6, "#5BAFCF", 72), 0, -2.05, 0));
    for (let i = 0; i < 3; i++) { const r = new T.Mesh(new T.RingGeometry(9.4, 9.55, 64), new T.MeshBasicMaterial({ color: "#FFFFFF", transparent: true, opacity: .6 })); r.rotation.x = -Math.PI / 2; r.position.y = -.73; root.add(r); state.anim.push(t => { const k = (t * .25 + i / 3) % 1; r.scale.setScalar(1 + k * .3); r.material.opacity = .6 * (1 - k); }); }
    [[10.6, 2.5, "#7FB35E"], [-3, 11, "#97B08D"], [7.5, 8.6, "#7FB35E"]].forEach(([x, z, c], i) => { const p = K.cyl(.6, .6, .06, c, 18); at(p, x, -.72, z); root.add(p); if (i === 0) root.add(at(K.sph(.16, "#F9C6CC", 10), x + .1, -.55, z)); });
    [[11.2, -4], [-9.6, 7.6]].forEach(([x, z]) => { const r = K.sph(.6, "#B8B2A6", 8); r.scale.y = .55; at(r, x, -.7, z); root.add(r); });
  } else if (kind === "rock") {
    root.add(at(K.cyl(9.8, 9.4, .7, "#B4AEC4", 9), 0, -.65, 0));
    const rm = K.M("#9E98B3"), rm2 = K.M("#857F9C"); const body = new T.Mesh(new T.ConeGeometry(9.4, 9, 9, 3), rm); body.rotation.x = Math.PI; at(body, 0, -5.5, 0); body.castShadow = true; root.add(body);
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, d = new T.Mesh(new T.DodecahedronGeometry(1.2 + (i % 3) * .4), i % 2 ? rm : rm2); at(d, Math.cos(a) * 7.4, -2.2 - (i % 3) * .8, Math.sin(a) * 7.4); d.rotation.set(i, i * 2, 0); root.add(d); }
    [[7.8, 4.6], [-6.8, 6.8], [8.4, -5.8]].forEach(([x, z], i) => { const g = grp(); [0, .5, -.4].forEach((o, k) => { const c = K.cone(.22 + k * .04, 1.1 - k * .2, k ? "#AFC3E6" : acc, 6); at(c, o, .4, (k - 1) * .25); c.rotation.z = o * .6; g.add(c); }); at(g, x, -.4, z); root.add(g); });
    [[-12, 2, 5, 1], [11, 4, -8, .7], [10, -2, 9, .5]].forEach(([x, y, z, sc], i) => { const d = new T.Mesh(new T.DodecahedronGeometry(sc), rm); at(d, x, y, z); root.add(d); bob(d, .3, .7, i * 1.7); });
  } else if (kind === "pedestal") {
    root.add(at(K.cyl(10.2, 10.2, .5, "#FFFDF9", 72), 0, -.55, 0), at(K.cyl(9.9, 9.9, .35, acc, 72), 0, -.98, 0), at(K.cyl(10.2, 10.6, 1.0, "#FFFDF9", 72), 0, -1.65, 0), at(K.cyl(10.8, 10.8, .25, "#EDE6DA", 72), 0, -2.28, 0));
  } else {
    const sh = K.plane(20, 20, K.tex(256, 256, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2); g.addColorStop(0, "rgba(28,35,66,.28)"); g.addColorStop(1, "rgba(28,35,66,0)"); x.fillStyle = g; x.fillRect(0, 0, w, h); }), true);
    sh.rotation.x = -Math.PI / 2; sh.position.y = -.6; root.add(sh);
  }
}
function buildRoom(K, P, root, state) {
  const { T } = K;
  buildBase(K, P, root, state);
  // floor
  const fs = P.floorStyle || (P.floorTiles ? "tiles" : "planks");
  const ft = K.tex(512, 512, (x, w, h) => { if (fs === "plain") { x.fillStyle = P.floor; x.fillRect(0, 0, w, h); for (let i = 0; i < 700; i++) { x.fillStyle = i % 2 ? P.floor2 : "rgba(0,0,0,.05)"; x.globalAlpha = .5; x.fillRect((i * 97) % w, (i * 61) % h, 3 + i % 4, 3 + i % 3); } x.globalAlpha = 1; return; }
    if (fs === "tiles") { const n = 8; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? P.floor : P.floor2; x.fillRect(i * w / n, j * h / n, w / n, h / n); } return; }
    x.fillStyle = P.floor; x.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? P.floor2 : P.floor; x.globalAlpha = .55; x.fillRect(0, i * 64, w, 64); x.globalAlpha = 1; x.fillStyle = "rgba(60,40,30,.16)"; x.fillRect(0, i * 64, w, 2); const off = (i * 173) % w; x.fillRect(off, i * 64, 2, 64); } });
  const floor = K.box(12, .3, 12, K.M(null, { map: ft, color: "#ffffff" })); at3(floor, 0, -.15, 0); floor.castShadow = false; root.add(floor);
  // walls
  const wt = K.tex(256, 512, (x, w, h) => { x.fillStyle = P.wall; x.fillRect(0, 0, w, h); if (P.wall2) { x.fillStyle = P.wall2; x.fillRect(0, h * .72, w, h * .28); x.fillStyle = "rgba(255,255,255,.5)"; x.fillRect(0, h * .72, w, 4); } if (P.wallStripes) { x.fillStyle = P.wallStripes; for (let i = 0; i < w; i += 32) x.fillRect(i, 0, 10, h * .72); } });
  const wm = K.M(null, { map: wt, color: "#ffffff" });
  const W = P.walls === false || P.walls === "none" ? "" : P.walls === "back" ? "b" : P.walls === "left" ? "l" : "bl"; state.walls = W;
  const back = K.box(12.3, 8, .3, wm); at3(back, -.15, 4, -6.15); const left = K.box(.3, 8, 12, wm); at3(left, -6.15, 4, 0);
  if (W.includes("b")) root.add(back); if (W.includes("l")) root.add(left);
  if (W.includes("b")) root.add(at3(K.box(12.6, .25, .5, P.trim), -.15, 8.1, -6.1), at3(K.box(12, .3, .06, P.trim), 0, .15, -5.98));
  if (W.includes("l")) root.add(at3(K.box(.5, .25, 12.3, P.trim), -6.1, 8.1, 0), at3(K.box(.06, .3, 12, P.trim), -5.98, .15, 0));
  // rug
  if (P.rug) { const rt = K.tex(512, 512, (x, w, h) => { x.clearRect(0, 0, w, h); for (let i = 6; i > 0; i--) { x.fillStyle = i % 2 ? P.rug : P.rug2; x.beginPath(); x.arc(w / 2, h / 2, i * 40, 0, 7); x.fill(); } x.fillStyle = P.rug2; x.beginPath(); x.arc(w / 2, h / 2, 22, 0, 7); x.fill(); });
    const rug = K.plane(5.2, 5.2, rt); rug.rotation.x = -Math.PI / 2; at3(rug, P.rugAt ? P.rugAt[0] : 1.2, .02, P.rugAt ? P.rugAt[1] : .8); root.add(rug); }
  // window on the left wall
  if (P.window !== false && W.includes("l")) { const wz = P.windowZ == null ? -1.6 : P.windowZ, wy = P.windowY || 4.8;
    const day = K.tex(256, 256, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#8EC5FF"); g.addColorStop(1, "#E8F4FF"); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "#fff"; [[60, 70], [170, 50], [120, 130]].forEach(([cx, cy]) => { for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(cx + i * 16 - 24, cy + (i % 2) * 6, 20, 0, 7); x.fill(); } }); x.fillStyle = "#B9D2A8"; x.fillRect(0, h * .82, w, h * .18); });
    const night = K.tex(256, 256, (x, w, h) => { x.fillStyle = "#1B2148"; x.fillRect(0, 0, w, h); x.fillStyle = "#FFF6C9"; x.beginPath(); x.arc(185, 60, 24, 0, 7); x.fill(); x.fillStyle = "#1B2148"; x.beginPath(); x.arc(198, 52, 22, 0, 7); x.fill(); for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${.3 + (i % 5) * .12})`; x.fillRect((i * 67) % w, (i * 41) % (h * .7), 2, 2); } for (let i = 0; i < 9; i++) { const bw = 24 + (i % 3) * 8, bh = 40 + (i * 29) % 70; x.fillStyle = "#2B3563"; x.fillRect(i * 30, h - bh, bw, bh); x.fillStyle = "#FFD36E"; for (let j = 0; j < 6; j++) if ((i + j) % 3 === 0) x.fillRect(i * 30 + 6 + (j % 2) * 10, h - bh + 8 + Math.floor(j / 2) * 12, 4, 5); } });
    const glass = K.plane(2.6, 2.3, day, true); glass.rotation.y = Math.PI / 2; at3(glass, -5.96, wy, wz);
    const fr = K.M("#FFFDF9"); const wg = K.grp(glass, at3(K.box(.16, .14, 2.9, fr), -5.9, wy + 1.22, wz), at3(K.box(.16, .14, 2.9, fr), -5.9, wy - 1.22, wz), at3(K.box(.16, 2.6, .14, fr), -5.9, wy, wz + 1.38), at3(K.box(.16, 2.6, .14, fr), -5.9, wy, wz - 1.38), at3(K.box(.1, 2.3, .07, fr), -5.9, wy, wz), at3(K.box(.1, .07, 2.6, fr), -5.9, wy, wz), at3(K.rbox(.55, .1, 3.1, fr, .03), -5.75, wy - 1.32, wz));
    root.add(wg); state.windows.push({ m: glass.material, day, night }); }
  // string lights
  if (P.lights) { const bm = []; const strand = (a, b, n) => { for (let i = 0; i <= n; i++) { const t = i / n, p = a.clone().lerp(b, t); p.y -= Math.sin(t * Math.PI * 3) ** 2 * .35; const m = new T.MeshBasicMaterial({ color: "#FFF4D6" }); const s = new T.Mesh(new T.SphereGeometry(.07, 8, 6), m); s.position.copy(p); root.add(s); bm.push(m); } };
    if (W.includes("b")) strand(new T.Vector3(-5.9, 7.6, -5.9), new T.Vector3(6, 7.6, -5.9), 22); if (W.includes("l")) strand(new T.Vector3(-5.9, 7.6, -5.9), new T.Vector3(-5.9, 7.6, 6), 22); state.bulbs.push(...bm); }
}
function at3(o, x, y, z) { o.position.set(x, y, z); return o; }

/* ---------- 场景预设：每个场景 = 配色 + 物件；每个物件是一个“槽位”，可以挂一个模块 ---------- */
const SCENES = {
  studio: { name: "工作台", loading: "正在收拾桌面…", P: { floor: "#E8D6BF", floor2: "#DCC6AA", wall: "#ECE7F1", wall2: "#E2DCEB", trim: "#FFFDF9", island: "#F2E3C6", island2: "#D9C7A6", rug: "#F9C6CC", rug2: "#FFFDF9", lights: true },
    build(K, S, slot) { const { at, grp } = K; const DY = 2.42;
      // desk + chair
      S.add(at(K.rbox(6.6, .22, 2.4, "#F4EEE6", .06), -.6, 2.3, -4.75)); [[-3.7, -5.75], [2.5, -5.75], [-3.7, -3.75], [2.5, -3.75]].forEach(([x, z]) => S.add(at(K.cyl(.07, .07, 2.2, "#C9B49A", 8), x, 1.1, z)));
      const ch = K.chair("#AFC3E6"); ch.rotation.y = Math.PI; at(ch, -.8, 0, -2.6); S.add(ch);
      // laptop → works
      const scr = K.tex(320, 200, (x, w, h) => { const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, "#1C2342"); g.addColorStop(1, "#5B3A6E"); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "#D6F04F"; x.fillRect(24, 30, 120, 14); x.fillStyle = "#F9C6CC"; x.fillRect(24, 58, 200, 10); x.fillRect(24, 78, 160, 10); x.fillStyle = "#E2434F"; x.fillRect(24, 130, 90, 34); });
      const lid = grp(K.rbox(1.6, 1.05, .06, "#C8CCD8", .03), at(K.plane(1.45, .9, scr, true), 0, 0, .035)); at(lid, 0, .55, -.48); lid.rotation.x = -.18;
      const laptop = grp(K.rbox(1.6, .07, 1.05, "#C8CCD8", .03), lid); at(laptop, -1.9, DY + .04, -4.9); laptop.rotation.y = .28; S.add(laptop); slot("laptop", laptop, ["works", "products"]);
      // notebook → articles
      const nb = grp(at(K.rbox(1.0, .08, 1.3, "#E2434F", .02), 0, .04, 0), at(K.rbox(.95, .06, 1.25, "#FFFDF9", .02), .02, .11, 0), at(K.cyl(.025, .025, 1.1, "#1C2342", 6), .3, .17, 0)); nb.children[2].rotation.x = Math.PI / 2; at(nb, -3.5, DY, -4.4); nb.rotation.y = .2; S.add(nb); slot("notebook", nb, ["articles"]);
      // books → journey
      const bk = grp(K.books(9, ["#E2434F", "#1C2342", "#D6F04F", "#AFC3E6", "#F9C6CC", "#F4EEE6"], 1.0), at(K.rbox(.9, .16, .7, "#AFC3E6", .02), .1, .08, .8)); at(bk, 1.6, DY, -5.3); S.add(bk); slot("books", bk, ["journey", "articles"]);
      // phone + mug → contact
      const ph = grp(at(K.rbox(.5, .06, .95, "#1C2342", .05), 0, .03, 0), at(K.mug("#D6F04F"), .7, 0, -.2)); at(ph, .2, DY, -4.0); ph.rotation.y = -.3; S.add(ph); slot("phone", ph, ["contact", "chat"]);
      // cork board → about
      const cork = K.board(4.0, 2.4, "#C9A57E", (x, w, h) => { x.fillStyle = "#D9B48A"; x.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(120,80,40,${.08 + (i % 4) * .03})`; x.fillRect((i * 97) % w, (i * 53) % h, 3, 3); }
        const pol = (px, py, r, c) => { x.save(); x.translate(px, py); x.rotate(r); x.fillStyle = "#fff"; x.fillRect(-70, -80, 140, 160); x.fillStyle = c; x.fillRect(-58, -68, 116, 110); x.restore(); };
        pol(140, 190, -.12, "#AFC3E6"); pol(330, 170, .08, "#F9C6CC"); x.fillStyle = "#D6F04F"; x.save(); x.translate(500, 150); x.rotate(-.05); x.fillRect(-70, -60, 140, 120); K.text(x, "hello!", 0, 0, 44, "#1C2342"); x.restore();
        x.fillStyle = "#FFF4A8"; x.save(); x.translate(470, 300); x.rotate(.06); x.fillRect(-60, -50, 120, 100); K.text(x, "ship it", 0, 0, 36, "#E2434F"); x.restore(); [[140, 115], [330, 95], [500, 95]].forEach(([a, b]) => { x.fillStyle = "#E2434F"; x.beginPath(); x.arc(a, b, 9, 0, 7); x.fill(); }); });
      at(cork, -.6, 5.5, -5.92); S.add(cork); slot("cork", cork, ["about"]);
      // piano → hobbies
      const keys = K.tex(512, 64, (x, w, h) => { x.fillStyle = "#FFFDF9"; x.fillRect(0, 0, w, h); x.fillStyle = "#1C2342"; for (let i = 0; i < 22; i++) { x.fillRect(i * w / 22, 0, 1.5, h); if ([0, 1, 3, 4, 5].includes(i % 7)) x.fillRect(i * w / 22 + w / 22 * .65, 0, w / 22 * .7, h * .6); } });
      const kp = K.plane(2.7, .55, keys); kp.rotation.set(-Math.PI / 2, 0, Math.PI / 2); kp.position.set(.78, 1.62, 0);
      const piano = grp(at(K.rbox(1.1, 2.7, 3.0, "#1C2342", .06), 0, 1.35, 0), at(K.rbox(.75, .14, 2.9, "#1C2342", .03), .55, 1.52, 0), kp, at(K.rbox(1.25, .1, 3.1, "#2B3563", .03), 0, 2.75, 0), at(K.cyl(.12, .14, .6, "#E2434F", 12), 0, 3.1, -.9));
      at(piano, -5.4, 0, -1.6); S.add(piano); const bench = K.rbox(.8, .16, 1.6, "#2B3563", .05); at(bench, -3.9, 1.0, -1.6); S.add(bench, at(K.box(.7, 1.0, .1, "#2B3563"), -3.9, .5, -2.2), at(K.box(.7, 1.0, .1, "#2B3563"), -3.9, .5, -1.0)); slot("piano", piano, ["hobbies"]);
      // map board → travel
      const mp = K.board(2.8, 1.9, "#FFFDF9", (x, w, h) => { x.fillStyle = "#1C2342"; x.fillRect(0, 0, w, h); x.fillStyle = "#AFC3E6"; for (let i = 0; i < 26; i++) for (let j = 0; j < 18; j++) if (Math.sin(i * .5) + Math.cos(j * .6 + i * .2) > .3) { x.beginPath(); x.arc(14 + i * 17, 14 + j * 16.5, 3, 0, 7); x.fill(); } x.strokeStyle = "#D6F04F"; x.setLineDash([8, 8]); x.lineWidth = 3; x.beginPath(); x.moveTo(320, 110); x.quadraticCurveTo(200, 60, 120, 180); x.moveTo(320, 110); x.quadraticCurveTo(380, 220, 260, 260); x.stroke(); [[320, 110], [120, 180], [260, 260]].forEach(([a, b]) => { x.fillStyle = "#E2434F"; x.beginPath(); x.arc(a, b, 10, 0, 7); x.fill(); }); }, "x");
      at(mp, -5.92, 5.0, 2.6); S.add(mp); slot("map", mp, ["travel"]);
      // display cabinet → products
      const cab = grp(at(K.rbox(1.7, 2.1, 1.3, "#F4EEE6", .06), 0, 1.05, 0), at(K.cyl(.22, .15, .5, "#D6F04F", 16), -.4, 2.35, 0), at(K.rbox(.5, .5, .5, "#E2434F", .05), .35, 2.35, .1), at(K.sph(.17, "#AFC3E6"), .35, 2.78, .1));
      at(cab, 5.0, 0, -5.1); S.add(cab); slot("cabinet", cab, ["products", "works"]);
      // decor
      const lp = K.lamp("#D6F04F"); at(lp, 3.6, 0, -5.4); S.add(lp); S.lampBulbs.push(lp.userData.bulb); S.lampAt.push([3.6, 3.4, -5.4]);
      S.add(at(K.plant("#E9C9A8", "#7E9A76", 1.6), 5.2, 0, -2.4), at(K.plant("#AFC3E6", "#97B08D", .8), -3.0, DY, -5.5));
    } },

  kitchen: { name: "厨房", loading: "正在烧水、摆盘子…", P: { floor: "#F4EEE6", floor2: "#CFE0CC", floorTiles: true, wall: "#FBF3E4", wall2: "#E9D8BC", trim: "#FFFDF9", island: "#F2E3C6", island2: "#D9C7A6", rug: "#F9C6CC", rug2: "#FFFDF9", rugAt: [1.6, 1.4], window: false, lights: false },
    build(K, S, slot) { const { at, grp } = K; const CT = 2.27, SAGE = "#A9C1A1";
      // backsplash tiles
      const bs = K.plane(9.2, 2.2, K.tex(512, 128, (x, w, h) => { x.fillStyle = "#FFFDF9"; x.fillRect(0, 0, w, h); x.strokeStyle = "#D8E3EE"; x.lineWidth = 3; for (let i = 0; i <= w; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, h); x.stroke(); } for (let j = 0; j <= h; j += 32) { x.beginPath(); x.moveTo(0, j); x.lineTo(w, j); x.stroke(); } }));
      at(bs, -1.6, 3.4, -5.98); S.add(bs);
      // counter run
      S.add(at(K.rbox(8.4, 2.1, 2.0, SAGE, .05), -1.6, 1.05, -4.95), at(K.rbox(8.7, .16, 2.25, "#F4F1EA", .04), -1.6, 2.18, -4.9));
      for (let i = 0; i < 4; i++) S.add(at(K.rbox(.6, .07, .07, "#C9B49A", .02), -4.9 + i * 2.2 + (i === 0 ? 9 : 0), 1.7, -3.92));
      // upper cabinets
      S.add(at(K.rbox(4.6, 1.5, 1.0, SAGE, .05), -3.4, 5.9, -5.45), at(K.rbox(.07, .5, .07, "#C9B49A", .02), -3.4, 5.6, -4.93));
      // oven → products
      const glow = K.tex(128, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2); g.addColorStop(0, "#FFE29A"); g.addColorStop(1, "#E2434F"); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "#C9893F"; x.beginPath(); x.ellipse(w / 2, h * .62, 30, 12, 0, 0, 7); x.fill(); });
      const oven = grp(K.rbox(1.9, 1.45, .12, "#2B2B33", .04), at(K.plane(1.4, .7, glow, true), 0, .06, .07), at(K.rbox(1.3, .07, .1, "#C8CCD8", .03), 0, .6, .12));
      at(oven, -4.4, 1.0, -3.9); S.add(oven); slot("oven", oven, ["products"]);
      // stove + pot → works
      const pot = grp(at(K.rbox(1.7, .06, 1.3, "#2B2B33", .02), 0, .03, 0), at(K.cyl(.48, .44, .6, "#E2434F", 28), -.15, .36, 0), at(K.cyl(.5, .5, .06, "#C8394A", 28), -.15, .69, 0), at(K.sph(.08, "#1C2342"), -.15, .76, 0), at(K.rbox(.7, .06, .12, "#2B2B33", .02), .55, .44, 0));
      at(pot, -1.4, CT, -4.95); S.add(pot); slot("pot", pot, ["works", "products"]); S.steamAt.push([-1.55, CT + 1.0, -4.95]);
      // cutting board with veggies (decor)
      S.add(at(K.rbox(1.2, .07, .8, "#E6C79A", .02), 1.3, CT + .04, -4.7), at(K.sph(.18, "#E2434F"), 1.1, CT + .22, -4.7), at(K.sph(.16, "#F5A623"), 1.45, CT + .2, -4.6), at(K.plant("#FFFDF9", "#7E9A76", .7), 2.2, CT, -5.3));
      // spice rack → hobbies
      const jars = ["#E2434F", "#F5A623", "#7E9A76", "#D6F04F", "#AFC3E6", "#F9C6CC"];
      const rack = grp(at(K.rbox(3.0, .1, .7, "#C9B49A", .02), 0, 0, 0), at(K.rbox(3.0, .1, .7, "#C9B49A", .02), 0, .9, 0));
      jars.forEach((c, i) => { const r = Math.floor(i / 3), cIdx = i % 3; rack.add(at(K.cyl(.2, .2, .5, "#FFFDF9", 14), -1 + cIdx * 1, .3 + r * .9, 0), at(K.cyl(.21, .21, .14, c, 14), -1 + cIdx * 1, .62 + r * .9, 0)); });
      at(rack, 1.6, 4.4, -5.6); S.add(rack); slot("spices", rack, ["hobbies"]);
      // fridge → about
      const fr = grp(at(K.rbox(1.9, 4.6, 1.9, "#CFE3E6", .12), 0, 2.3, 0), at(K.box(1.8, .04, .02, "#9FBFC4"), 0, 3.2, .96), at(K.rbox(.08, .9, .1, "#FFFDF9", .03), -.75, 3.9, 1.0), at(K.rbox(.08, .9, .1, "#FFFDF9", .03), -.75, 2.4, 1.0));
      const pol = K.plane(.7, .85, K.tex(140, 170, (x, w, h) => { x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.fillStyle = "#F9C6CC"; x.fillRect(10, 10, w - 20, h - 50); x.fillStyle = "#E2434F"; x.beginPath(); x.arc(w / 2, 60, 22, 0, 7); x.fill(); K.text(x, "me", w / 2, h - 22, 26, "#1C2342"); }));
      pol.rotation.z = .08; at(pol, .2, 3.9, .97); fr.add(pol); [["#E2434F", -.4, 2.6], ["#D6F04F", .4, 2.9], ["#AFC3E6", .1, 2.4]].forEach(([c, x, y]) => fr.add(at(K.rbox(.22, .22, .08, c, .04), x, y, .98)));
      at(fr, 4.8, 0, -4.9); S.add(fr); slot("fridge", fr, ["about"]);
      // recipe chalkboard → journey
      const cb = K.board(2.4, 1.9, "#C9B49A", (x, w, h) => { x.fillStyle = "#2F3B38"; x.fillRect(0, 0, w, h); K.text(x, "Recipe", w / 2, 50, 54, "#FFFDF9"); x.strokeStyle = "rgba(255,255,255,.75)"; x.lineWidth = 4; for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(70, 110 + i * 46); x.lineTo(70 + 140 + (i * 37) % 120, 110 + i * 46); x.stroke(); K.text(x, "✓", 44, 110 + i * 46, 30, "#D6F04F"); } }, "x");
      at(cb, -5.92, 4.6, -.4); S.add(cb); slot("chalkboard", cb, ["journey"]);
      // cookbook shelf → articles
      const sh = grp(at(K.rbox(.8, .1, 2.6, "#C9B49A", .02), 0, 0, 0), K.rot(at(K.books(8, ["#E2434F", "#1C2342", "#D6F04F", "#AFC3E6", "#F9C6CC"], .9, 3), 0, .05, 0), 0, Math.PI / 2, 0));
      at(sh, -5.6, 3.4, 2.6); S.add(sh); slot("cookbooks", sh, ["articles", "journey"]);
      // wall phone → contact
      const tel = grp(K.rbox(.3, 1.1, .75, "#E2434F", .08), at(K.rbox(.25, .9, .22, "#C8394A", .08), .2, .05, .18), at(K.cyl(.12, .12, .05, "#FFFDF9", 16), .16, -.25, -.12)); tel.children[2].rotation.z = Math.PI / 2;
      at(tel, -5.85, 3.3, -3.6); S.add(tel); slot("phone", tel, ["contact", "chat"]);
      // dining table with fruit bowl & postcards → travel
      const tb = grp(K.table(1.2, 1.55, "#FFFDF9", "#C9B49A"), at(K.sph(.42, "#AFC3E6", 20), 0, 1.6, 0), at(K.sph(.17, "#F5A623"), -.12, 1.85, 0), at(K.sph(.16, "#E2434F"), .16, 1.84, .08), at(K.sph(.15, "#D6F04F"), 0, 1.86, -.16), at(K.rbox(.5, .03, .35, "#F9C6CC", .01), .7, 1.63, .3), at(K.rbox(.5, .03, .35, "#FFE3CF", .01), .55, 1.66, .5));
      tb.children[1].scale.y = .45; at(tb, -2.0, 0, .9); S.add(tb); slot("table", tb, ["travel"]);
      const c1 = K.chair("#F9C6CC", "#C9B49A"); at(c1, -2.0, 0, 2.5); c1.rotation.y = Math.PI; S.add(c1);
      // pendant lamp
      S.add(at(K.cyl(.015, .015, 3.6, "#2B2B33", 6), -2.0, 6.2, .9)); const sh2 = K.cone(.6, .5, "#D6F04F", 24); at(sh2, -2.0, 4.3, .9); S.add(sh2); S.lampAt.push([-2.0, 4.0, .9]);
    } },

  bar: { name: "酒吧", loading: "正在擦杯子、开霓虹灯…", P: { floor: "#7A5544", floor2: "#6B4A3A", wall: "#3B3150", wall2: "#2C2540", trim: "#B88A5A", island: "#E6D3B3", island2: "#C2A57E", rug: "#E2434F", rug2: "#2C2540", rugAt: [1.8, 1.4], window: false, lights: true, night: true },
    build(K, S, slot) { const { at, grp } = K; const CT = 2.7;
      // back shelves with bottles → works
      const sh = grp(at(K.box(6.4, 3.0, .08, K.M(null, { color: "#9FB5C9", transparent: true, opacity: .55 })), 0, 1.4, -.25));
      [0, 1.35].forEach(y => sh.add(at(K.rbox(6.6, .1, .7, "#B88A5A", .02), 0, y, 0)));
      const bc = ["#7E9A76", "#E2434F", "#F5A623", "#AFC3E6", "#D6F04F", "#F9C6CC", "#5B3A6E", "#FFFDF9"];
      for (let r = 0; r < 2; r++) for (let i = 0; i < 9; i++) sh.add(at(K.bottle(bc[(i + r * 3) % bc.length], .8 + ((i * 7 + r) % 4) * .12, .12), -2.9 + i * .72, .05 + r * 1.35, 0));
      at(sh, -1.4, 3.8, -5.6); S.add(sh); slot("bottles", sh, ["works", "products"]);
      // counter (decor)
      S.add(at(K.rbox(7.6, 2.6, 1.4, "#5A3A2E", .06), -1.5, 1.3, -3.5), at(K.rbox(7.9, .14, 1.7, "#C9A06A", .04), -1.5, 2.63, -3.5), at(K.box(7.6, .12, .04, "#D6F04F"), -1.5, .4, -2.79));
      for (let i = 0; i < 3; i++) { const st = K.stool("#E2434F", "#1C1828", 1.8); at(st, -4 + i * 2.1, 0, -2.0); S.add(st); }
      // cocktails → products
      const glass = K.M(null, { color: "#E9F4FF", transparent: true, opacity: .5 });
      const ck = grp(at(K.cone(.32, .45, glass, 20), 0, .62, 0), at(K.cone(.27, .36, "#F9C6CC", 20), 0, .64, 0), at(K.cyl(.025, .025, .4, glass, 6), 0, .2, 0), at(K.cyl(.18, .18, .03, glass, 16), 0, .015, 0), at(K.cyl(.2, .18, .8, glass, 16), .7, .4, .05), at(K.cyl(.18, .16, .6, "#F5A623", 16), .7, .3, .05), at(K.sph(.08, "#D6F04F"), .78, .85, .05));
      ck.children[0].rotation.x = Math.PI; ck.children[1].rotation.x = Math.PI; at(ck, -1.4, CT, -3.5); S.add(ck); slot("cocktails", ck, ["products", "works"]);
      // rotary phone → contact
      const tel = grp(at(K.rbox(.7, .3, .6, "#D6F04F", .1), 0, .15, 0), at(K.rbox(.8, .14, .22, "#C3DB3E", .07), 0, .38, 0), at(K.cyl(.18, .18, .03, "#FFFDF9", 18), 0, .31, .18)); tel.children[2].rotation.x = Math.PI / 2 - .4;
      at(tel, 1.3, CT, -3.4); tel.rotation.y = -.4; S.add(tel); slot("phone", tel, ["contact", "chat"]);
      // neon sign → about
      const ne = grp(K.rbox(3.6, 1.4, .08, "#1C1828", .05), at(K.neon(SITE.brand || SITE.name || "hello", "#FF5FA2", 3.4, 1.2), 0, 0, .05));
      at(ne, 3.4, 5.9, -5.9); S.add(ne); slot("neon", ne, ["about"]);
      const dart = grp(K.cyl(.6, .6, .08, "#1C1828", 32), at(K.cyl(.45, .45, .09, "#E2434F", 32), 0, 0, 0), at(K.cyl(.28, .28, .1, "#FFFDF9", 32), 0, 0, 0), at(K.cyl(.1, .1, .11, "#D6F04F", 16), 0, 0, 0)); dart.rotation.x = Math.PI / 2; at(dart, 4.6, 3.6, -5.92); S.add(dart);
      // menu board → journey
      const mb = K.board(2.2, 2.7, "#B88A5A", (x, w, h) => { x.fillStyle = "#24302C"; x.fillRect(0, 0, w, h); K.text(x, "MENU", w / 2, 56, 60, "#FFFDF9"); for (let i = 0; i < 6; i++) { K.text(x, "• ", 40, 130 + i * 44, 30, "#D6F04F"); x.fillStyle = "rgba(255,255,255,.7)"; x.fillRect(66, 128 + i * 44, 120 + (i * 41) % 110, 4); x.fillRect(w - 70, 128 + i * 44, 34, 4); } }, "x");
      at(mb, -5.92, 4.8, -2.0); S.add(mb); slot("menu", mb, ["journey"]);
      // jukebox → hobbies
      const jb = grp(at(K.rbox(1.2, 2.2, 1.6, "#E2434F", .1), 0, 1.1, 0), at(K.cyl(.8, .8, 1.2, "#F5A623", 24), 0, 2.2, 0), at(K.rbox(.2, 1.0, 1.1, "#FFFDF9", .05), .55, 1.25, 0), at(K.rbox(.2, .5, 1.1, "#5B3A6E", .05), .55, .5, 0));
      jb.children[1].rotation.x = Math.PI / 2; jb.children[1].scale.set(1, 1, 1); at(jb, -5.2, 0, 1.4); S.add(jb); slot("jukebox", jb, ["hobbies"]);
      // poster → travel
      const po = K.board(2.0, 2.6, "#FFFDF9", (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#F5A623"); g.addColorStop(1, "#E2434F"); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "#FFF4D6"; x.beginPath(); x.arc(w / 2, h * .42, 70, 0, 7); x.fill(); x.fillStyle = "#1C1828"; x.beginPath(); x.moveTo(0, h * .75); x.lineTo(w * .3, h * .5); x.lineTo(w * .55, h * .68); x.lineTo(w * .8, h * .45); x.lineTo(w, h * .62); x.lineTo(w, h); x.lineTo(0, h); x.fill(); K.text(x, "TRAVEL", w / 2, h * .1, 48, "#1C1828"); }, "x");
      at(po, -5.92, 4.9, 3.6); S.add(po); slot("poster", po, ["travel"]);
      // little table with book & candle → articles
      const tb = grp(K.table(.85, 1.4, "#C9A06A", "#1C1828"), at(K.rbox(.7, .1, .5, "#AFC3E6", .02), -.15, 1.5, 0), at(K.cyl(.09, .09, .3, "#FFFDF9", 10), .35, 1.6, .1));
      const fl = new K.T.Mesh(new K.T.SphereGeometry(.06, 8, 6), new K.T.MeshBasicMaterial({ color: "#FFD36E" })); fl.scale.y = 1.6; at(fl, .35, 1.82, .1); tb.add(fl);
      at(tb, -2.0, 0, 2.6); S.add(tb); slot("table", tb, ["articles"]); S.lampAt.push([-2.0, 2.4, 2.6]);
      const c1 = K.chair("#5B3A6E", "#1C1828"); at(c1, -2.0, 0, 4.0); c1.rotation.y = Math.PI; S.add(c1);
    } },

  cabinet: { name: "陈列柜", loading: "正在把小物件摆上柜子…", P: { floor: "#EAD9C3", floor2: "#E0CBB0", wall: "#F6EDE2", wall2: "#EADBC8", trim: "#FFFDF9", island: "#F2E3C6", island2: "#D9C7A6", rug: "#AFC3E6", rug2: "#FFFDF9", rugAt: [1.6, 2.0], windowZ: 2.2, lights: false },
    build(K, S, slot) { const { at, grp } = K; const WD = "#C99C72", IN = "#F3E2CF";
      // the big cabinet (3 × 3 cells)
      const cab = grp(at(K.box(10.4, 7.0, .12, IN), 0, 3.5, -5.92), at(K.rbox(.25, 7.2, 1.7, WD, .05), -5.2, 3.6, -5.2), at(K.rbox(.25, 7.2, 1.7, WD, .05), 5.2, 3.6, -5.2), at(K.rbox(10.7, .3, 1.8, WD, .05), 0, 7.2, -5.2), at(K.rbox(10.4, .35, 1.7, WD, .05), 0, .17, -5.2));
      [-1.73, 1.73].forEach(x => cab.add(at(K.box(.14, 6.85, 1.6, WD), x, 3.6, -5.2))); [2.5, 4.9].forEach(y => cab.add(at(K.box(10.2, .14, 1.6, WD), 0, y, -5.2)));
      S.add(cab);
      const CX = [-3.47, 0, 3.47], RY = [.35, 2.57, 4.97], Z = -5.1;
      const put = (key, obj, ci, ri, sug) => { at(obj, CX[ci], RY[ri], Z); S.add(obj); slot(key, obj, sug); };
      // top row
      const frame = grp(at(K.rbox(1.5, 1.8, .12, "#1C2342", .04), 0, .95, 0), at(K.plane(1.25, 1.55, K.tex(200, 248, (x, w, h) => { x.fillStyle = "#F9C6CC"; x.fillRect(0, 0, w, h); x.fillStyle = "#E2434F"; x.beginPath(); x.arc(w / 2, h * .42, 44, 0, 7); x.fill(); x.fillStyle = "#1C2342"; x.beginPath(); x.ellipse(w / 2, h, 70, 60, 0, 0, 7); x.fill(); })), 0, .95, .07)); frame.rotation.x = -.08;
      put("frame", frame, 0, 2, ["about"]);
      const globe = grp(at(K.cyl(.35, .45, .12, WD, 20), 0, .06, 0), at(K.cyl(.04, .04, .4, "#C9A06A", 8), 0, .3, 0), at(K.sph(.62, "#AFC3E6", 28), 0, 1.15, 0), at(K.tor(.7, .03, "#C9A06A", Math.PI * 1.2), 0, 1.15, 0));
      globe.children[3].rotation.set(0, Math.PI / 2, .4); put("globe", globe, 1, 2, ["travel"]); S.spin.push(globe.children[2]);
      const env = grp(at(K.rbox(1.6, .08, 1.0, "#FFFDF9", .02), 0, .04, 0), at(K.rbox(1.6, .08, 1.0, "#FFE3CF", .02), .1, .13, .05), at(K.rbox(1.6, 1.1, .08, "#F9C6CC", .02), 0, .6, -.35), at(K.cyl(.14, .14, .03, "#E2434F", 16), .1, .19, .05));
      put("letters", env, 2, 2, ["contact", "chat"]);
      // middle row
      put("books", K.books(11, ["#E2434F", "#1C2342", "#D6F04F", "#AFC3E6", "#F9C6CC", "#F4EEE6", "#7E9A76"], 1.6, 2), 0, 1, ["journey", "articles"]);
      const cam = grp(at(K.rbox(1.3, .85, .6, "#2B2B33", .1), 0, .5, 0), at(K.rbox(1.3, .3, .62, "#C8CCD8", .05), 0, .78, 0), at(K.cyl(.32, .36, .45, "#1C2342", 24), 0, .48, .45), at(K.cyl(.22, .22, .02, "#AFC3E6", 20), 0, .48, .69), at(K.rbox(.3, .14, .3, "#E2434F", .04), .4, 1.0, 0));
      cam.children[2].rotation.x = Math.PI / 2; cam.children[3].rotation.x = Math.PI / 2; put("camera", cam, 1, 1, ["works"]);
      const nb = grp(at(K.rbox(1.2, .1, 1.0, "#1C2342", .02), 0, .05, 0), at(K.rbox(1.15, .08, .95, "#FFFDF9", .02), 0, .14, 0), at(K.rbox(1.2, .1, 1.0, "#D6F04F", .02), .05, .24, 0), at(K.cyl(.035, .035, 1.2, "#E2434F", 8), .2, .32, .1)); nb.children[3].rotation.set(Math.PI / 2, 0, .5);
      put("notebook", nb, 2, 1, ["articles", "journey"]);
      // bottom row
      const rec = grp(at(K.rbox(1.6, .4, 1.3, "#E2434F", .06), 0, .2, 0), at(K.cyl(.55, .55, .04, "#1C1828", 32), -.1, .43, 0), at(K.cyl(.16, .16, .05, "#D6F04F", 16), -.1, .45, 0), at(K.cyl(.03, .03, .7, "#C8CCD8", 6), .55, .5, -.2)); rec.children[3].rotation.set(Math.PI / 2, 0, .6);
      put("record", rec, 0, 0, ["hobbies"]); S.spin.push(rec.children[1]);
      const gifts = grp(at(K.rbox(.9, .9, .9, "#F9C6CC", .05), -.3, .45, 0), at(K.box(.92, .14, .92, "#E2434F"), -.3, .45, 0), at(K.rbox(.6, .6, .6, "#AFC3E6", .05), .5, .3, .1), at(K.box(.62, .1, .62, "#D6F04F"), .5, .35, .1), at(K.sph(.14, "#E2434F"), -.3, .98, 0));
      put("gifts", gifts, 1, 0, ["products", "works"]);
      const pl = K.plant("#FFFDF9", "#7E9A76", 1.3); put("plant", pl, 2, 0, ["custom"]);
      // room decor
      const ac = grp(at(K.rbox(2.2, .7, 2.0, "#E2434F", .2), 0, .75, 0), at(K.rbox(2.2, 1.4, .5, "#E2434F", .2), 0, 1.6, -.8), at(K.rbox(.4, 1.0, 2.0, "#C8394A", .15), -1.0, 1.1, 0), at(K.rbox(.4, 1.0, 2.0, "#C8394A", .15), 1.0, 1.1, 0));
      ac.rotation.y = 2.3; at(ac, -3.4, 0, 3.6); S.add(ac);
      const lp = K.lamp("#D6F04F"); at(lp, -5.2, 0, 5.2); S.add(lp); S.lampBulbs.push(lp.userData.bulb); S.lampAt.push([-5.2, 3.4, 5.2]);
    } },

  cafe: { name: "咖啡馆", loading: "正在磨豆子、烤蛋糕…", P: { floor: "#D9B48A", floor2: "#CBA27A", wall: "#FBEFE3", wall2: "#9DB89A", trim: "#FFFDF9", island: "#F2E3C6", island2: "#D9C7A6", rug: "#F4EEE6", rug2: "#E2434F", rugAt: [1.6, 1.8], window: false, lights: true },
    build(K, S, slot) { const { at, grp } = K; const CT = 2.3;
      // counter
      S.add(at(K.rbox(7.2, 2.2, 1.6, "#9DB89A", .05), -1.0, 1.1, -4.9), at(K.rbox(7.4, .14, 1.8, "#FFFDF9", .04), -1.0, 2.23, -4.9));
      // espresso machine → works
      const em = grp(at(K.rbox(1.6, 1.2, 1.0, "#C8CCD8", .1), 0, .6, 0), at(K.rbox(1.7, .16, 1.05, "#E2434F", .05), 0, 1.28, 0), at(K.cyl(.12, .12, .3, "#2B2B33", 12), -.35, .25, .5), at(K.cyl(.12, .12, .3, "#2B2B33", 12), .35, .25, .5), at(K.mug("#FFFDF9"), -.35, -.05, .62), at(K.cyl(.14, .14, .04, "#5A3A2E", 12), -.35, .33, .62));
      em.children[4].scale.setScalar(.7); at(em, -3.2, CT, -5.1); S.add(em); slot("espresso", em, ["works", "products"]); S.steamAt.push([-3.55, CT + .9, -4.5]);
      // pastry case → products
      const gm = K.M(null, { color: "#E9F4FF", transparent: true, opacity: .35 });
      const pc = grp(at(K.box(2.2, 1.1, 1.2, gm), 0, .55, 0), at(K.box(2.1, .05, 1.1, "#FFFDF9"), 0, .03, 0), at(K.cyl(.3, .3, .3, "#F9C6CC", 20), -.6, .2, 0), at(K.cyl(.26, .26, .26, "#FFE3CF", 20), .1, .18, .1), at(K.cyl(.24, .24, .3, "#5A3A2E", 20), .7, .2, -.1), at(K.sph(.06, "#E2434F"), -.6, .4, 0));
      at(pc, .5, CT, -4.8); S.add(pc); slot("pastry", pc, ["products", "works"]);
      // menu board → journey
      const mb = K.board(4.4, 1.8, "#C9B49A", (x, w, h) => { x.fillStyle = "#2F3B38"; x.fillRect(0, 0, w, h); K.text(x, "MENU", w / 2, 48, 54, "#FFFDF9"); for (let c = 0; c < 2; c++) for (let i = 0; i < 4; i++) { x.fillStyle = "rgba(255,255,255,.7)"; x.fillRect(60 + c * 350, 100 + i * 42, 160 + (i * 31) % 80, 4); K.text(x, "¥", 330 + c * 350, 100 + i * 42, 28, "#D6F04F"); } });
      at(mb, -1.0, 5.4, -5.92); S.add(mb); slot("menu", mb, ["journey"]);
      // A-frame sign → about
      const af = K.tex(200, 280, (x, w, h) => { x.fillStyle = "#2F3B38"; x.fillRect(0, 0, w, h); K.text(x, "hello,", w / 2, 70, 48, "#FFFDF9"); K.text(x, "I'm", w / 2, 130, 42, "#D6F04F"); K.text(x, String(SITE.name || "me").slice(0, 6), w / 2, 196, 48, "#F9C6CC"); });
      const sg = grp(at(K.rbox(1.3, 1.9, .08, "#C9A06A", .03), 0, .95, .28), at(K.plane(1.1, 1.65, af), 0, .97, .33)); sg.children[0].rotation.x = -.28; sg.children[1].rotation.x = -.28; sg.add(K.rot(at(K.rbox(1.3, 1.9, .08, "#C9A06A", .03), 0, .95, -.28), .28, 0, 0));
      sg.rotation.y = .5; at(sg, 3.7, 0, -2.3); S.add(sg); slot("sign", sg, ["about"]);
      // window seat with postcards → travel
      const wz = -1.0, wy = 4.6, fr = "#FFFDF9";
      const view = K.tex(256, 200, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "#8EC5FF"); g.addColorStop(1, "#FDE7D2"); x.fillStyle = g; x.fillRect(0, 0, w, h); x.fillStyle = "#9DB89A"; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(i * 50, h, 50 + (i % 2) * 18, 0, 7); x.fill(); } });
      const win = grp(K.rot(at(K.plane(3.4, 2.4, view, true), -5.96, wy, wz), 0, Math.PI / 2, 0), at(K.box(.16, .16, 3.7, fr), -5.9, wy + 1.27, wz), at(K.box(.16, .16, 3.7, fr), -5.9, wy - 1.27, wz), at(K.box(.16, 2.7, .16, fr), -5.9, wy, wz + 1.78), at(K.box(.16, 2.7, .16, fr), -5.9, wy, wz - 1.78), at(K.box(.12, 2.4, .08, fr), -5.9, wy, wz), at(K.rbox(.7, .12, 3.9, "#C9A06A", .03), -5.6, wy - 1.36, wz));
      [["#F9C6CC", -.6], ["#FFE3CF", 0], ["#AFC3E6", .7]].forEach(([c, dz], i) => win.add(K.rot(at(K.rbox(.04, .5, .7, c, .01), -5.5, wy - 1.05, wz + dz), 0, 0, .2 - i * .15)));
      const seat = grp(at(K.rbox(1.6, 1.4, 3.6, "#C9A06A", .06), -5.2, .7, wz), at(K.rbox(1.4, .3, 3.4, "#F9C6CC", .12), -5.2, 1.55, wz));
      S.add(seat); S.add(win); slot("window", win, ["travel"]);
      // bookcase → articles
      const bc = grp(at(K.box(.1, 4.6, 2.4, "#B98F5F"), -.5, 2.3, 0), at(K.rbox(1.1, 4.7, .14, "#C9A06A", .04), 0, 2.35, -1.2), at(K.rbox(1.1, 4.7, .14, "#C9A06A", .04), 0, 2.35, 1.2), at(K.rbox(1.15, .14, 2.5, "#C9A06A", .04), 0, 4.7, 0)); [.1, 1.6, 3.1].forEach((y, i) => { bc.add(at(K.box(1.0, .1, 2.3, "#C9A06A"), 0, y, 0)); bc.add(K.rot(at(K.books(9, ["#E2434F", "#1C2342", "#D6F04F", "#AFC3E6", "#F9C6CC", "#9DB89A"], 1.1, i * 3), -.05, y + .05, 0), 0, Math.PI / 2, 0)); });
      at(bc, -5.4, 0, 3.6); S.add(bc); slot("bookcase", bc, ["articles", "journey"]);
      // sideboard + record player → hobbies
      const rp = grp(at(K.rbox(1.8, 1.7, 1.4, "#E2434F", .05), 0, .85, 0), at(K.rbox(1.4, .25, 1.1, "#F4EEE6", .05), 0, 1.82, 0), at(K.cyl(.45, .45, .03, "#1C1828", 28), -.1, 1.96, 0), at(K.cyl(.12, .12, .04, "#D6F04F", 14), -.1, 1.98, 0));
      at(rp, 4.8, 0, -4.9); S.add(rp); slot("record", rp, ["hobbies"]); S.spin.push(rp.children[2]);
      // postbox → contact
      const pb = grp(at(K.cyl(.45, .45, 2.0, "#E2434F", 24), 0, 1.0, 0), at(K.sph(.45, "#E2434F", 24), 0, 2.0, 0), at(K.rbox(.5, .08, .1, "#1C1828", .02), 0, 1.6, .43), at(K.cyl(.5, .5, .12, "#1C1828", 24), 0, .06, 0));
      pb.children[1].scale.y = .6; at(pb, 5.1, 0, .3); S.add(pb); slot("postbox", pb, ["contact", "chat"]);
      // tables
      [[-.4, -1.7], [-1.8, 2.6]].forEach(([x, z], i) => { const t = K.table(.9, 1.5, "#FFFDF9", "#2B2B33"); at(t, x, 0, z); S.add(t, at(K.mug(i ? "#D6F04F" : "#AFC3E6"), x + .2, 1.55, z)); const c = K.chair(i ? "#F9C6CC" : "#9DB89A", "#2B2B33"); at(c, x - 1.1, 0, z + .4); c.rotation.y = Math.PI / 2; S.add(c); });
      S.add(at(K.plant("#FFFDF9", "#7E9A76", 1.5), -3.6, 0, -2.6));
      S.lampAt.push([-.4, 4.2, -1.7]); S.add(at(K.cyl(.015, .015, 3.4, "#2B2B33", 6), -.4, 6.3, -1.7)); const shd = K.cone(.55, .45, "#D6F04F", 20); at(shd, -.4, 4.5, -1.7); S.add(shd);
    } }
};

/* ---------- 主角：蓝色卫衣 + 瓜子脸 + 整齐侧分短发的清爽男生（右手挥手 / 左手插兜） ---------- */
function buildAvatar(K, cfg) {
  const { T, at, grp } = K;
  cfg = Object.assign({ skin: "#F0C9AC", hair: "#2E2622", bottom: "#3A4A6B", style: "pants", accessory: "none", shoes: "#F2F2EF" }, cfg || {});
  const root = grp(), body = grp(); root.add(body);
  const C = {
    skin: cfg.skin, hair: cfg.hair, hairHi: "#3E342E", brow: "#2B211C",
    blue: "#3B6FE0", blueDark: "#2B57BF", blueLight: "#6E9BFF", inner: "#F7FBFF",
    jeans: cfg.bottom, cuff: "#5A6E93", shoes: cfg.shoes, black: "#23262E", accent: "#3B6FE0", watch: "#9AA3B2",
  };
  const skinM = K.M(C.skin, {}), hairM = K.M(C.hair, {});

  /* 腿：深蓝牛仔裤 + 卷边 + 白黑蓝运动鞋 */
  const legs = [-1, 1].map(sd => {
    const leg = grp();
    leg.add(at(K.cyl(.1, .08, 1.02, C.jeans, 16), 0, -.51, 0));
    leg.add(at(K.cyl(.107, .107, .065, C.cuff, 16), 0, -1.03, 0));
    leg.add(at(K.rbox(.19, .1, .33, C.shoes, .045), 0, -1.1, .06));
    leg.add(at(K.rbox(.195, .035, .335, C.black, .017), 0, -1.14, .06));
    leg.add(at(K.box(.196, .022, .07, C.accent), 0, -1.1, .13));
    leg.add(at(K.rbox(.17, .075, .09, C.black, .035), 0, -1.08, .21));
    at(leg, sd * .12, 1.16, 0);
    body.add(leg);
    return leg;
  });
  body.add(at(K.cyl(.24, .25, .16, C.jeans, 24), 0, 1.25, 0));
  body.add(at(K.cyl(.243, .243, .04, C.black, 24), 0, 1.345, 0));
  body.add(at(K.box(.05, .03, .015, C.watch), 0, 1.345, .246));

  /* 上衣：一件利落的蓝色连帽卫衣（单色、无叠穿），下摆与领口深蓝罗纹 */
  body.add(at(K.cyl(.255, .257, .055, C.blueDark, 28), 0, 1.37, 0));
  body.add(at(K.cyl(.243, .256, .58, C.blue, 28), 0, 1.66, 0));
  /* 白色内搭领口：小小的 V 形，从卫衣领口露出一截 */
  const neckline = K.cone(.075, .1, C.inner, 12); neckline.rotation.x = Math.PI; at(neckline, 0, 1.86, .235); body.add(neckline);
  /* 胸前「Xiaoye」白色小字 + 浅蓝下划线 */
  const logo = K.plane(.155, .077, K.tex(256, 128, (x, w, h) => {
    x.clearRect(0, 0, w, h);
    x.font = "italic 800 58px 'Times New Roman', Georgia, serif";
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillStyle = "#F7FBFF";
    x.fillText("Xiaoye", w / 2, h / 2 - 8);
    x.fillStyle = "#A9C6FF";
    x.fillRect(w / 2 - 66, h / 2 + 32, 132, 7);
  }), true);
  at(logo, 0, 1.64, .262); logo.castShadow = false; body.add(logo);
  /* 白色抽绳 + 绳结 */
  [-1, 1].forEach(sd => {
    body.add(at(K.cyl(.009, .009, .19, C.inner, 6), sd * .055, 1.79, .255));
    body.add(at(K.sph(.015, C.inner, 8), sd * .055, 1.69, .255));
  });
  /* 蓝色帽兜堆在脖子后面 + 领口翻边 */
  const hood = K.sph(.27, C.blue, 20); hood.scale.set(1.08, .5, .8); at(hood, 0, 2.05, -.1); body.add(hood);
  const hoodShade = K.sph(.16, C.blueDark, 14); hoodShade.scale.set(1.2, .4, .8); at(hoodShade, 0, 1.99, -.04); body.add(hoodShade);
  const collar = K.tor(.17, .045, C.blue, Math.PI); collar.rotation.x = Math.PI / 2; collar.rotation.z = Math.PI; at(collar, 0, 1.99, .03); body.add(collar);
  /* 肩线 */
  const shoulders = K.sph(.285, C.blue, 22); shoulders.scale.set(1.2, .5, .85); at(shoulders, 0, 1.9, 0); body.add(shoulders);

  /* 手臂：外层是肩关节（idle / walk.js 只动 rotation.x），内层 pose 固定姿态 */
  const arms = [-1, 1].map(sd => {
    const a = grp(), pose = grp();
    pose.add(at(K.sph(.1, C.blue, 14), 0, -.02, 0));
    pose.add(at(K.cyl(.094, .082, .44, C.blue, 14), 0, -.26, 0));
    pose.add(at(K.cyl(.084, .082, .05, C.blueDark, 14), 0, -.49, 0));
    pose.add(at(K.cyl(.08, .076, .035, C.blueDark, 14), 0, -.535, 0));
    if (sd < 0) {
      /* 右手举起挥手：五指张开 */
      const palm = K.sph(.068, skinM, 12); palm.scale.set(1.05, .85, .5); at(palm, 0, -.62, .01); pose.add(palm);
      [-.038, -.013, .013, .038].forEach((fx, i) => {
        const finger = K.cyl(.011, .009, .07, C.skin, 6); at(finger, fx, -.695, .01); finger.rotation.z = (i - 1.5) * .16; pose.add(finger);
      });
      const thumb = K.cyl(.012, .01, .055, C.skin, 6); at(thumb, -.055, -.615, .02); thumb.rotation.z = -.75; pose.add(thumb);
      pose.rotation.z = -2.45;
      pose.rotation.x = -.12;
    } else {
      /* 左手插兜：袖口略上提，露出左腕上的黑色手表 */
      pose.children[pose.children.length - 1].position.y = -.52;
      pose.add(at(K.sph(.062, skinM, 12), 0, -.6, .01));
      pose.add(at(K.cyl(.07, .07, .04, C.black, 14), 0, -.56, 0));
      const dial = K.sph(.032, C.watch, 10); dial.scale.set(.5, .9, .9); at(dial, .07, -.56, 0); pose.add(dial);
      pose.rotation.z = -.12;
      pose.rotation.x = -.42;
    }
    a.add(pose);
    at(a, sd * .33, 1.88, 0);
    body.add(a);
    return a;
  });

  body.add(at(K.cyl(.08, .095, .16, C.skin, 10), 0, 2.02, 0));

  /* 头：瓜子脸 —— 颧骨保留宽度、下颌快速收窄、下巴略尖，脸型偏窄长 */
  const head = grp(); at(head, 0, 2.34, 0); head.scale.setScalar(.84); body.add(head);
  const faceGeo = new T.SphereGeometry(.32, 36, 30);
  {
    const pos = faceGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const lower = Math.max(0, Math.min(1, (.04 - y) / .38));
      // 0.9 次幂：先缓后急，脸颊处保持宽度，下颌迅速收成尖下巴
      const taper = 1 - .56 * Math.pow(lower, .92);
      pos.setX(i, x * taper);
      pos.setZ(i, z * (.68 + .32 * taper));
      if (y < -.1) pos.setY(i, y - .04 * Math.pow((-.1 - y) / .22, 1.15));
    }
    faceGeo.computeVertexNormals();
  }
  const face = new T.Mesh(faceGeo, skinM); face.castShadow = true; face.receiveShadow = true; face.scale.set(.92, 1.08, .9); head.add(face);
  [-1, 1].forEach(sd => head.add(at(K.sph(.042, skinM, 10), sd * .285, -.01, .015)));

  /* 头发：整齐的侧分短发 —— 服帖发盖 + 统一方向的顶发片 + 顺滑斜刘海 + 干净短鬓角，没有乱翘尖刺 */
  const back = new T.Mesh(new T.SphereGeometry(.332, 28, 20, Math.PI / 2 + .72, Math.PI * 2 - 1.44, 0, 1.05), hairM);
  back.castShadow = true; head.add(back);
  const cap = new T.Mesh(new T.SphereGeometry(.33, 32, 20, 0, Math.PI * 2, 0, .94), hairM);
  cap.scale.set(1.0, .82, 1.0); at(cap, 0, .1, -.005); head.add(cap);
  /* 顶部发片：一片压一片、全部朝同一方向（发流向后） */
  [[-.19, .265, .1, .95, .42, .9, -.14], [-.06, .29, .08, 1.0, .44, .95, -.12], [.08, .285, .07, .95, .42, .9, -.1], [.2, .26, .04, .8, .38, .8, -.08]].forEach(([x, y, z, sx, sy, sz, rz]) => {
    const layer = K.sph(.14, hairM, 14); layer.scale.set(sx, sy, sz); at(layer, x, y, z); layer.rotation.z = rz; head.add(layer);
  });
  const shine = K.sph(.12, K.M(C.hairHi, {}), 12); shine.scale.set(.85, .16, .9); at(shine, .0, .32, .1); shine.rotation.z = -.16; head.add(shine);
  /* 侧分斜刘海：从右侧分缝整齐梳向左侧，末端停在眉毛上方，不遮眼 */
  [[.12, .235, .285, .58, .9, .38, .42], [.03, .245, .295, .58, .95, .38, .34], [-.06, .24, .295, .56, .9, .36, .28], [-.15, .225, .28, .54, .86, .34, .24]].forEach(([x, y, z, sx, sy, sz, rz]) => {
    const fr = K.sph(.08, hairM, 12); fr.scale.set(sx, sy, sz); at(fr, x, y, z); fr.rotation.z = rz; head.add(fr);
  });
  /* 分缝：右侧一条细窄的深色线，强调侧分 */
  const part = K.box(.012, .14, .02, "#1F1815"); at(part, .145, .27, .29); part.rotation.z = .1; head.add(part);
  /* 鬓角：短而整齐，贴住耳前 */
  [-1, 1].forEach(sd => { const side = K.sph(.055, hairM, 10); side.scale.set(.42, 1.05, .55); at(side, sd * .285, -.01, .05); side.rotation.z = sd * .04; head.add(side); });
  const nape = K.sph(.14, hairM, 12); nape.scale.set(1.02, .5, .5); at(nape, 0, -.075, -.2); head.add(nape);

  /* 五官：眉尾微扬、棕色眼睛（双眼神光）、小鼻、浅笑露上牙 */
  [-1, 1].forEach(sd => { const b = K.box(.095, .02, .02, C.brow); at(b, sd * .1, .12, .288); b.rotation.z = sd * .09; head.add(b); });
  const eyes = [-1, 1].map(sd => {
    const eye = grp();
    const white = K.sph(.044, "#FFFDF9", 16); white.scale.set(1.15, .75, .35); eye.add(white);
    const iris = K.sph(.028, "#5C3A24", 14); iris.scale.set(1, 1.12, .4); at(iris, 0, -.002, .014); eye.add(iris);
    const pupil = K.sph(.014, "#241710", 10); pupil.scale.set(1, 1.15, .4); at(pupil, 0, -.004, .026); eye.add(pupil);
    const lash = K.tor(.046, .006, "#2B211C", Math.PI); lash.scale.set(1.12, .72, 1); at(lash, 0, .004, .012); eye.add(lash);
    const spark = new T.Mesh(new T.SphereGeometry(.0085, 6, 6), new T.MeshBasicMaterial({ color: "#FFFFFF" }));
    at(spark, sd * -.008, .012, .038); eye.add(spark);
    const spark2 = new T.Mesh(new T.SphereGeometry(.004, 6, 6), new T.MeshBasicMaterial({ color: "#FFFFFF" }));
    at(spark2, sd * .011, -.013, .038); eye.add(spark2);
    at(eye, sd * .1, .03, .278);
    head.add(eye);
    return eye;
  });
  const nose = K.sph(.017, "#E4B393", 10); nose.scale.set(.8, .75, .8); at(nose, 0, -.035, .29); head.add(nose);
  const mouth = K.sph(.044, "#8A3A36", 12); mouth.scale.set(1.2, .7, .45); at(mouth, 0, -.135, .276); head.add(mouth);
  head.add(at(K.box(.06, .016, .02, "#FFFFFF"), 0, -.111, .292));
  const tongue = K.sph(.019, "#D9706B", 8); tongue.scale.set(1.2, .5, .5); at(tongue, 0, -.153, .286); head.add(tongue);
  [-1, 1].forEach(sd => {
    const blush = new T.Mesh(new T.CircleGeometry(.04, 16), new T.MeshBasicMaterial({ color: "#F2A08A", transparent: true, opacity: .38 }));
    at(blush, sd * .19, -.05, .235); blush.rotation.y = sd * .62; head.add(blush);
  });

  if (cfg.accessory === "glasses") {
    [-1, 1].forEach(sd => head.add(at(K.tor(.056, .004, "#1F3A5F"), sd * .1, .03, .292)));
    head.add(at(K.box(.05, .006, .006, "#1F3A5F"), 0, .03, .296));
  }
  if (cfg.accessory === "cap") { const c = new T.Mesh(new T.SphereGeometry(.36, 30, 12, 0, Math.PI * 2, 0, 1.05), K.M(cfg.capColor || "#3B6FE0")); at(c, 0, .1, 0); head.add(c); const brim = K.cyl(.21, .21, .028, cfg.capColor || "#3B6FE0", 20); brim.scale.z = .72; at(brim, 0, .22, .3); brim.rotation.x = .22; head.add(brim); }
  root.userData = { body, head, arms, eyes, legs, bubbleY: 2.97 };
  return root;
}

/* ---------- 睡觉的小猫（程序化低多边形，无外部模型） ---------- */
function buildSleepingCat(K, cfg) {
  const { T, at, grp } = K;
  cfg = Object.assign({ fur: "#F3B36B", light: "#FFE7C7", stripe: "#D98C45", pink: "#F2A4A8" }, cfg || {});
  const furM = K.M(cfg.fur, {}), lightM = K.M(cfg.light, {}), stripeM = K.M(cfg.stripe, {}), pinkM = K.M(cfg.pink, {});
  const root = grp(), body = grp(); at(body, 0, .3, 0); root.add(body);
  const torso = K.sph(.44, furM, 22); torso.scale.set(1.26, .66, .94); body.add(torso);
  const haunch = K.sph(.33, furM, 18); haunch.scale.set(1, .92, .95); at(haunch, -.3, -.02, .06); body.add(haunch);
  [-.16, .02, .18].forEach(x => { const s = K.sph(.16, stripeM, 10); s.scale.set(.2, .68, .85); at(s, x, .18, 0); body.add(s); });
  const head = grp(); at(head, .58, .1, .27); body.add(head);
  const face = K.sph(.24, furM, 20); face.scale.set(1.02, .9, .92); head.add(face);
  const muzzle = K.sph(.12, lightM, 14); muzzle.scale.set(1.15, .55, .95); at(muzzle, .04, -.1, .16); head.add(muzzle);
  head.add(at(K.sph(.032, pinkM, 10), .07, -.07, .255));
  const ears = [-1, 1].map(sd => {
    const ear = grp();
    ear.add(at(K.cone(.085, .16, furM, 5), 0, .08, 0));
    ear.add(at(K.cone(.05, .1, pinkM, 5), 0, .075, .026));
    at(ear, .05 + sd * .145, .2, 0);
    ear.rotation.z = sd * .32;
    head.add(ear);
    return ear;
  });
  [-1, 1].forEach(sd => {
    const eye = K.tor(.038, .007, "#4B3A33", Math.PI);
    eye.scale.set(1, .75, 1);
    at(eye, .06 + sd * .09, .005, .235);
    head.add(eye);
  });
  const paw1 = K.sph(.11, lightM, 12); paw1.scale.set(1.25, .45, .85); at(paw1, .72, -.18, .27); body.add(paw1);
  const paw2 = K.sph(.1, lightM, 12); paw2.scale.set(1.1, .42, .8); at(paw2, .58, -.18, .38); body.add(paw2);
  const tail = grp();
  const tailMesh = K.tor(.32, .06, furM, Math.PI * 1.25);
  tailMesh.rotation.x = Math.PI / 2;
  tail.add(tailMesh);
  tail.rotation.y = -.35;
  at(tail, -.22, .03, .28);
  root.add(tail);
  const zzz = grp();
  [0, 1, 2].forEach(i => {
    const tex = K.tex(96, 96, (x, w, h) => {
      x.clearRect(0, 0, w, h);
      x.font = "bold 68px Arial";
      x.fillStyle = "#8FA6D8";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText("Z", w / 2, h / 2);
    });
    const p = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    const size = .24 - i * .03;
    p.scale.set(size, size, 1);
    p.material.opacity = .8 - i * .18;
    p.position.set(.6 + i * .18, .86 + i * .22, .15);
    zzz.add(p);
  });
  root.add(zzz);
  root.userData = { body, head, tail, ears, zzz, happy: 0, bubbleY: 1.0 };
  return root;
}

/* ---------- 把所有东西组装起来 ---------- */
async function boot3D() {
  if (!webglOK()) return false;
  LOADER.to(.2, "正在请 3D 引擎…");
  const T = await loadThree(); if (!T) return false;
  const room = SITE.room && typeof SITE.room === "object" ? SITE.room : null;
  const CUSTOM = { name: "小房间", loading: "正在布置房间…", P: Object.assign({}, SCENES.studio.P, { lights: false }), build() {} };
  const PREF = themePref();
  if (!/[?&]scene=/.test(location.search) && PREF.scene && SCENES[PREF.scene] && SITE.scene !== "custom") SITE.scene = PREF.scene;
  let preset = SCENES[SITE.scene];
  if (!preset) { preset = (SITE.scene === "custom" || room) ? CUSTOM : SCENES.studio; if (SITE.scene && SITE.scene !== "custom" && !room) { console.warn("没有这个场景：" + SITE.scene); setTimeout(() => toast("没有找到场景「" + SITE.scene + "」，先用工作台代替"), 2500); } }
  const P = Object.assign({}, preset.P, (room && room.colors) || {});
  { const q = location.search.match(/[?&]base=(\w+)/); const ok = ["island", "grass", "cloud", "water"]; const pick = v => ok.includes(v) ? v : "grass"; P.base = q ? pick(q[1]) : pick(PREF.base || SITE.base || (room && room.base) || preset.P.base || "grass"); }
  LOADER.to(.45, (room && room.loading) || preset.loading);
  const canvas = $("#gl"), phone = isPhone();
  let renderer; try { renderer = new T.WebGLRenderer({ canvas, antialias: !phone, alpha: true, powerPreference: "high-performance" }); } catch (e) { return false; }
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 1.25 : 1.5)); renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, .4, 200);
  const hemi = new T.HemisphereLight("#FFFFFF", "#B8A898", .5); scene.add(hemi);
  const sun = new T.DirectionalLight("#FFF6EA", .62); sun.position.set(8, 16, 10); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 50 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; scene.add(sun);
  const K = makeKit(T), root = new T.Group(); scene.add(root);
  const state = { windows: [], bulbs: [], anim: [] };
  buildRoom(K, P, root, state);
  // build scene props + collect slots
  const S = { add: (...o) => o.forEach(x => root.add(x)), lampBulbs: [], lampAt: [], steamAt: [], spin: [] }, slots = [];
  const addSlot = (key, obj, suggest) => slots.push({ key, obj, suggest: suggest || [] });
  preset.build(K, S, addSlot);
  if (room) { (room.hide || []).forEach(k => { const i = slots.findIndex(x => x.key === k); if (i >= 0) { slots[i].obj.parent && slots[i].obj.parent.remove(slots[i].obj); slots.splice(i, 1); } });
    const C = COL(); C.hair = (SITE.avatar && SITE.avatar.hair) || "#2A2238"; C.books = [C.ink, C.accent, C.lime, "#AFC3E6", "#F9C6CC", "#F4EEE6"];
    buildProps(K, S, addSlot, room, C, state); }
  root.traverse(o => { if (o.isMesh && o.material && o.material.transparent) o.castShadow = false; });
  const lamps = S.lampAt.map(p => { const l = new T.PointLight("#FFC983", 0, 9, 1.6); l.position.set(...p); scene.add(l); return l; });
  // steam puffs
  const steamTex = K.tex(64, 64, (x, w, h) => { const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, w, h); });
  const steam = []; S.steamAt.forEach(p => { for (let i = 0; i < 5; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: .6 })); s.userData = { p, k: i / 5 }; s.scale.setScalar(.4); root.add(s); steam.push(s); } });
  // dust
  const dGeo = new T.BufferGeometry(), dN = 120, dPos = new Float32Array(dN * 3); for (let i = 0; i < dN; i++) { dPos[i * 3] = (Math.random() - .5) * 12; dPos[i * 3 + 1] = Math.random() * 7.5; dPos[i * 3 + 2] = (Math.random() - .5) * 12; }
  dGeo.setAttribute("position", new T.BufferAttribute(dPos, 3)); const dust = new T.Points(dGeo, new T.PointsMaterial({ color: "#FFFFFF", size: .06, transparent: true, opacity: .55, depthWrite: false, map: steamTex })); root.add(dust);
  // avatar
  const av = buildAvatar(K, SITE.avatar); const AVP = (room && room.avatarAt) || preset.avatarAt || [1.8, 0, 1.3];
  av.scale.set(.9, 1.12, .9);
  at3(av, ...AVP); root.add(av);
  // 睡觉的小猫：趴在主角左前方，点击会切换提示并播放喵叫
  const cat = buildSleepingCat(K, SITE.cat);
  at3(cat, AVP[0] - 1.2, 0, AVP[2] + .7);
  cat.rotation.y = -.62;
  root.add(cat);
  LOADER.to(.75, "快好了…");

  // assign modules → slots
  const used = new Set(), items = {};
  const placeable = MODS.filter(m => m.object !== false && !(m.type === "chat" && m.object == null));
  placeable.filter(m => typeof m.object === "string").forEach(m => { const s = slots.find(x => x.key === m.object && !used.has(x.key)); if (s) { used.add(s.key); items[m.id] = { m, s }; } });
  placeable.filter(m => !items[m.id]).forEach(m => { const s = slots.find(x => !used.has(x.key) && x.suggest.includes(m.type)); if (s) { used.add(s.key); items[m.id] = { m, s }; } });
  placeable.filter(m => !items[m.id]).forEach(m => { const s = slots.find(x => !used.has(x.key)); if (s) { used.add(s.key); items[m.id] = { m, s }; } });
  const HOME = { t: new T.Vector3(phone ? 1.2 : -8.8, phone ? 5.4 : 0.0, phone ? 1.2 : 3.4), r: phone ? 52 : 44, th: .78, ph: .6 };
  const hits = [], hitMat = new T.MeshBasicMaterial({ visible: false });
  Object.values(items).forEach(it => { const bb = new T.Box3().setFromObject(it.s.obj), c = bb.getCenter(new T.Vector3()), sz = bb.getSize(new T.Vector3());
    it.anchor = new T.Vector3(c.x, bb.max.y + .35, c.z); it.base = it.s.obj.position.clone(); it.h = 0;
    const hb = new T.Mesh(new T.BoxGeometry(sz.x + .4, sz.y + .4, sz.z + .4), hitMat); hb.position.copy(c); hb.userData.id = it.m.id; scene.add(hb); hits.push(hb);
    const th = c.x < -4.6 ? 1.2 : c.z < -4.2 ? .42 : .78; it.view = { t: c.clone(), r: Math.min(15, Math.max(8, Math.max(sz.x, sz.y, sz.z) * 2.2 + 6)) * (phone ? 1.35 : 1), th, ph: .32 };
    const b = document.createElement("button"); b.type = "button"; b.className = "tag"; b.innerHTML = `<span class="txt">${esc(it.m.label)}<small>${esc(it.m.en)}</small></span>`; b.setAttribute("aria-label", it.m.label);
    b.addEventListener("click", () => goTo(it.m.id)); b.addEventListener("mouseenter", () => { hoverTag = it.m.id; }); b.addEventListener("mouseleave", () => { hoverTag = null; });
    $("#labels").appendChild(b); it.tag = b; });
  if (isPhone()) $("#labels").classList.add("hidden-tags");
  const avHit = new T.Mesh(new T.BoxGeometry(1.1, 3.1, 1.1), hitMat); avHit.position.set(AVP[0], 1.55, AVP[2]); avHit.userData.id = "__me"; scene.add(avHit); hits.push(avHit);
  const catHit = new T.Mesh(new T.BoxGeometry(1.5, .9, 1.3), hitMat); catHit.position.set(AVP[0] - 1.2, .38, AVP[2] + .7); catHit.userData.id = "__cat"; scene.add(catHit); hits.push(catHit);

  // camera rig
  const cam = { t: HOME.t.clone(), r: HOME.r + 8, th: HOME.th - .5, ph: HOME.ph + .1 }; let goal = Object.assign({}, HOME, { t: HOME.t.clone() });
  let userTh = 0, userPh = 0, userR = 0, mx = 0, my = 0, hoverId = null, hoverTag = null, focusId = null;
  const ray = new T.Raycaster(), ptr = new T.Vector2();
  function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 42 : 30; camera.updateProjectionMatrix(); HOME.r = (w < h ? 52 : 44) * Math.max(1, 1.25 - w / 4000); if (!focusId) goal.r = HOME.r; }
  addEventListener("resize", resize); resize();
  // pointer
  let down = null, catDrag = null;
  const floorPlane = new T.Plane(new T.Vector3(0, 1, 0), 0), floorPoint = new T.Vector3();
  canvas.addEventListener("pointermove", e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1;
    if (touches.has(e.pointerId)) { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pinch && touches.size >= 2) { const [a, b] = [...touches.values()]; userR = Math.max(-18, Math.min(14, pinch.r - (Math.hypot(a.x - b.x, a.y - b.y) - pinch.d) * .06)); return; } }
    if (catDrag && catDrag.pointerId === e.pointerId) {
      ptr.set(mx, -my); ray.setFromCamera(ptr, camera);
      if (ray.ray.intersectPlane(floorPlane, floorPoint)) {
        const nx = Math.max(-5.2, Math.min(5.2, floorPoint.x + catDrag.dx));
        const nz = Math.max(-5.2, Math.min(5.2, floorPoint.z + catDrag.dz));
        if (Math.hypot(nx - cat.position.x, nz - cat.position.z) > .02) catDrag.moved = true;
        cat.position.x = nx; cat.position.z = nz;
        catHit.position.x = nx; catHit.position.z = nz;
      }
      return;
    }
    if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y, tch = e.pointerType === "touch", sx = tch ? .011 : .005, sy = tch ? .006 : .003, lim = tch ? .9 : .6; if (Math.hypot(dx, dy) > 6) down.drag = true; if (down.drag) { document.body.classList.add("dragging"); userTh = Math.max(-lim, Math.min(lim, down.th - dx * sx)); userPh = Math.max(-.25, Math.min(tch ? .42 : .3, down.ph + dy * sy)); } return; }
    ptr.set(mx, -my); ray.setFromCamera(ptr, camera); const h = ray.intersectObjects(hits)[0]; hoverId = h ? h.object.userData.id : null; document.body.classList.toggle("hovering", !!hoverId); });
  // 手机：两根手指捏合 = 拉近 / 拉远
  const touches = new Map(); let pinch = null;
  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch") { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), r: userR }; down = null; catDrag = null; document.body.classList.remove("dragging"); return; } }
    ptr.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1)); ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(hits)[0];
    if (hit && hit.object.userData.id === "__cat" && ray.ray.intersectPlane(floorPlane, floorPoint)) {
      catDrag = { pointerId: e.pointerId, dx: cat.position.x - floorPoint.x, dz: cat.position.z - floorPoint.z, moved: false };
      down = null; document.body.classList.add("dragging"); return;
    }
    down = { x: e.clientX, y: e.clientY, th: userTh, ph: userPh };
  });
  const endTouch = e => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; };
  addEventListener("pointerup", endTouch);
  addEventListener("pointercancel", e => { endTouch(e); down = null; catDrag = null; document.body.classList.remove("dragging"); });
  addEventListener("pointerup", e => {
    if (catDrag && catDrag.pointerId === e.pointerId) {
      const moved = catDrag.moved; catDrag = null; document.body.classList.remove("dragging");
      if (moved) { cat.userData.happy = 1; say("呼噜… 这里更舒服", 2600, cat); } else petCat();
      return;
    }
    const wasDrag = down && down.drag; down = null; document.body.classList.remove("dragging"); if (wasDrag || e.target !== canvas) return;
    ptr.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1)); ray.setFromCamera(ptr, camera); const h = ray.intersectObjects(hits)[0];
    if (h) { const id = h.object.userData.id; if (id === "__me") say(pick((SITE.avatar && SITE.avatar.lines) || ["你好呀～"])); else if (id === "__cat") petCat(); else goTo(id); } });
  // 桌面：滚轮先用来缩放房子，缩到最小后才把滚动还给页面（避免一进来页面就跟着滑走）
  // 用 passive:false 才能 preventDefault 阻断滚动链（iframe 内 overflow:hidden，滚动会冒泡到父页面）
  const R_MIN = -8, R_MAX = 12;
  userR = R_MAX;
  function lockScroll() { /* 只保留语义：不再锁父页面，iframe 自身已 overflow:hidden */ }
  canvas.addEventListener("wheel", e => {
    if (focusId || openId) return; // 聚焦详情 / 面板打开时交给面板自己滚
    const down = e.deltaY > 0, atLimit = down ? userR >= R_MAX : userR <= R_MIN;
    if (!atLimit) { e.preventDefault(); userR = Math.max(R_MIN, Math.min(R_MAX, userR + e.deltaY * .012)); lockScroll(true); }
    else lockScroll(false);
  }, { passive: false });
  // 滚轮离开画布 / 页面滚动到底部后恢复父页面滚动，避免锁死
  canvas.addEventListener("pointerleave", () => lockScroll(false));
  addEventListener("blur", () => lockScroll(false));
  // 放大 / 缩小按钮（桌面端）：直接改 userR，和滚轮共用同一套边界
  const zIn = $("#zoomIn"), zOut = $("#zoomOut");
  if (zIn && zOut) {
    const step = () => phone ? 3 : 2;
    zIn.onclick = () => { userR = Math.max(R_MIN, userR - step()); lockScroll(userR < R_MAX); };
    zOut.onclick = () => { userR = Math.min(R_MAX, userR + step()); lockScroll(userR < R_MAX); };
  }
  // avatar speech bubble
  const bub = $("#mebub"); let bubT = 0, bubTarget = av;
  function say(t, ms = 3200, target = av) { bubTarget = target || av; bub.textContent = t; bub.classList.add("show"); bubT = performance.now() + ms; }
  const CAT_LINES = ["喵~ 呼噜… 梦里有一条小鱼干", "喵~ 被摸醒了一点点", "翻个身，把肚皮留给你", "尾巴卷住你的手：再陪我一会儿"];
  let catLine = 0;
  function petCat() { const line = CAT_LINES[catLine++ % CAT_LINES.length]; say(line, 3000, cat); cat.userData.happy = 1; meow(); }
  let CAT_AC = null;
  function meow() {
    try {
      const AC = CAT_AC || (CAT_AC = new (window.AudioContext || window.webkitAudioContext)());
      if (AC.state === "suspended") AC.resume();
      const t0 = AC.currentTime + .01;
      const out = AC.createGain();
      out.gain.setValueAtTime(.0001, t0);
      out.gain.exponentialRampToValueAtTime(.24, t0 + .05);
      out.gain.exponentialRampToValueAtTime(.13, t0 + .22);
      out.gain.exponentialRampToValueAtTime(.0001, t0 + .62);
      out.connect(AC.destination);
      const osc = AC.createOscillator();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(640, t0);
      osc.frequency.exponentialRampToValueAtTime(980, t0 + .12);
      osc.frequency.exponentialRampToValueAtTime(720, t0 + .32);
      osc.frequency.exponentialRampToValueAtTime(430, t0 + .58);
      const formant = AC.createBiquadFilter();
      formant.type = "bandpass";
      formant.frequency.setValueAtTime(1350, t0);
      formant.frequency.exponentialRampToValueAtTime(900, t0 + .55);
      formant.Q.value = 1.6;
      const body = AC.createGain(); body.gain.value = .55;
      osc.connect(formant); formant.connect(body); body.connect(out);
      const osc2 = AC.createOscillator();
      osc2.type = "sine";
      osc2.frequency.setValueAtTime(1280, t0);
      osc2.frequency.exponentialRampToValueAtTime(1960, t0 + .12);
      osc2.frequency.exponentialRampToValueAtTime(860, t0 + .58);
      const g2 = AC.createGain(); g2.gain.value = .08;
      osc2.connect(g2); g2.connect(out);
      const lfo = AC.createOscillator(); lfo.frequency.value = 18;
      const lg = AC.createGain(); lg.gain.value = 14;
      lfo.connect(lg); lg.connect(osc.frequency);
      [osc, osc2, lfo].forEach(o => { o.start(t0); o.stop(t0 + .65); });
    } catch (e) {}
  }
  // night mode
  let night = PREF.night == null ? !!P.night : !!PREF.night, nk = night ? 1 : 0;
  function setNight(on) { night = on; state.windows.forEach(w => { w.m.map = on ? w.night : w.day; w.m.needsUpdate = true; }); }
  if (night) { document.body.classList.add("night"); $("#daynight").textContent = "☀"; setNight(true); }

  try { window.__ROOM_WALK_CTX = { T, camera, canvas, av, avHit, hits, items, cam, cat, catHit }; } catch (e) {}
  SCENE_API = {
    focus(id) { const it = items[id]; focusId = id; if (!it) { goal = Object.assign({}, HOME, { t: HOME.t.clone(), r: HOME.r + 3 }); return 250; } goal = { t: it.view.t.clone(), r: it.view.r, th: it.view.th, ph: it.view.ph }; userTh = userPh = userR = 0; Object.values(items).forEach(x => x.tag.classList.toggle("on", x.m.id === id)); window.__ROOM_FLIGHT_UNTIL = performance.now() + 820; return reduced ? 0 : 780; },
    home() { focusId = null; goal = Object.assign({}, HOME, { t: HOME.t.clone() }); if (!phone) userR = R_MAX - 3; Object.values(items).forEach(x => x.tag.classList.remove("on")); },
    night: setNight
  };
  setNight(night);

  // loop
  const clock = new T.Clock(); let frame = 0, blinkAt = 2;
  var sceneVisible = true; try { addEventListener("message", e => { if (e.data && e.data.type === "room:visibility") sceneVisible = e.data.visible !== false; }); } catch (err) {}
  const tagPos = [];
  function loop() { requestAnimationFrame(loop); if (document.hidden || !sceneVisible) return; const dt = Math.min(clock.getDelta(), .05), t = clock.elapsedTime; frame++;
    if (openId && frame % 6) return;  // 面板打开时降到 1/6 帧：背景被弹窗遮住，滚动更顺更省电
    const k = 1 - Math.exp(-dt * ((down && down.drag) || pinch ? 9 : 3.2)), par = (hoverTag || down || focusId) ? 0 : .4; // 手指拖动 / 捏合时镜头跟得更紧
    cam.t.lerp(goal.t, k); cam.r += (goal.r + (focusId ? 0 : userR) - cam.r) * k;
    cam.th += (goal.th + (focusId ? 0 : userTh) + mx * .12 * par - cam.th) * k; cam.ph += (goal.ph + (focusId ? 0 : userPh) - my * .06 * par - cam.ph) * k;
    camera.position.set(cam.t.x + cam.r * Math.cos(cam.ph) * Math.sin(cam.th), cam.t.y + cam.r * Math.sin(cam.ph), cam.t.z + cam.r * Math.cos(cam.ph) * Math.cos(cam.th)); camera.lookAt(cam.t);
    // night lerp
    nk += ((night ? 1 : 0) - nk) * k; hemi.intensity = .5 - nk * .3; sun.intensity = .62 - nk * .5; lamps.forEach(l => l.intensity = nk * 1.6);
    state.bulbs.forEach((m, i) => m.color.setHSL(.12, .9, .82 + nk * .1 * Math.sin(t * 2 + i)));
    S.lampBulbs.forEach(b => b.material.color.set(nk > .5 ? "#FFE29A" : "#FFF6E0"));
    // hover lift
    Object.values(items).forEach(it => { const on = hoverId === it.m.id || hoverTag === it.m.id || focusId === it.m.id; it.h += ((on ? 1 : 0) - it.h) * Math.min(1, dt * 10); it.s.obj.position.y = it.base.y + it.h * .14; });
    S.spin.forEach(o => o.rotation.y += dt * .6);
    steam.forEach(s => { const q = (t * .35 + s.userData.k) % 1, p = s.userData.p; s.position.set(p[0] + Math.sin(q * 6 + s.userData.k * 9) * .12, p[1] + q * 1.4, p[2]); s.material.opacity = .5 * Math.sin(q * Math.PI); s.scale.setScalar(.3 + q * .5); });
    dust.rotation.y = t * .01; state.anim.forEach(f => f(t));
    // avatar idle
    const u = av.userData; if (!(window.__ROOM_WALK && window.__ROOM_WALK.isMoving())) { u.body.position.y = Math.sin(t * 2.2) * .03; u.arms.forEach((a, i) => a.rotation.x = Math.sin(t * 2.2 + i * Math.PI) * .08); }
    // 小猫：呼吸 / 耳朵 / 尾巴 / Zzz 漂浮
    const c = cat.userData;
    c.happy = Math.max(0, c.happy - dt * .9);
    c.body.scale.y = 1 + Math.sin(t * 1.8) * .055 + c.happy * .04;
    c.head.rotation.z = Math.sin(t * .8) * .03 + c.happy * .07;
    cat.rotation.y = Math.atan2(-(camera.position.z - cat.position.z), camera.position.x - cat.position.x);
    c.head.position.y = .1 + Math.sin(t * 1.8) * .012;
    const twitch = Math.pow(Math.max(0, Math.sin(t * 1.6 + .8)), 18);
    c.tail.rotation.y = Math.sin(t * (1.1 + c.happy * 5)) * .2;
    c.ears.forEach((e, i) => { e.rotation.z = (i ? .32 : -.32) + (i ? .2 : -.2) * twitch + c.happy * (i ? .14 : -.14); });
    c.zzz.children.forEach((z, i) => {
      z.position.y = .84 + i * .22 + Math.sin(t * .9 + i * .8) * .025;
      z.material.opacity = Math.max(0, .55 + Math.sin(t * .8 - i * .7) * .35);
    });
    if (window.__ROOM_WALK) window.__ROOM_WALK.tick(dt, t);
    if (!(window.__ROOM_WALK && window.__ROOM_WALK.isMoving())) {
    let face = HOME.th; if (focusId && items[focusId]) { const c = items[focusId].view.t; face = Math.atan2(c.x - av.position.x, c.z - av.position.z); } else face = Math.atan2(camera.position.x - av.position.x, camera.position.z - av.position.z);
    let dA = face - av.rotation.y; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); av.rotation.y += dA * Math.min(1, dt * 4);
    }
    if (t > blinkAt) { u.eyes.forEach(e => e.scale.y = .15); if (t > blinkAt + .12) { u.eyes.forEach(e => e.scale.y = 1.25); blinkAt = t + 2 + Math.random() * 3; } }
    renderer.shadowMap.needsUpdate = performance.now() > (window.__ROOM_FLIGHT_UNTIL || 0);
    renderer.render(scene, camera);
    // bubble above avatar head（先于标签判断：移动端隐藏标签时气泡仍跟随人物）
    if (bub.classList.contains("show")) { const bp = bubTarget.position, by = (bubTarget.userData && bubTarget.userData.bubbleY) || 3.0; const v = new T.Vector3(bp.x, bp.y + by, bp.z).project(camera); bub.style.left = (v.x * .5 + .5) * innerWidth + "px"; bub.style.top = (-v.y * .5 + .5) * innerHeight + "px"; if (performance.now() > bubT || openId) bub.classList.remove("show"); }
    if ($("#labels").classList.contains("away") || $("#labels").classList.contains("hidden-tags")) return;
    // tags (screen space, keep away from nav, push apart when overlapping)
    const W = innerWidth, H = innerHeight, top = isPhone() ? 70 : 96, bottom = isPhone() ? H - 80 : H - 20; tagPos.length = 0;
    Object.values(items).forEach(it => { const v = it.anchor.clone(); v.y += it.h * .14; v.project(camera); const vis = v.z < 1; let x = (v.x * .5 + .5) * W, y = (-v.y * .5 + .5) * H; x = Math.max(70, Math.min(W - 70, x)); y = Math.max(top, Math.min(bottom, y)); tagPos.push({ it, x, y, vis }); });
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < tagPos.length; i++) for (let j = i + 1; j < tagPos.length; j++) { const a = tagPos[i], b = tagPos[j]; const gap = W < 760 ? 58 : 76; if (Math.abs(a.y - b.y) < 36 && Math.abs(a.x - b.x) < gap) { const push = (gap - Math.abs(a.x - b.x)) / 2 + .5, s = a.x <= b.x ? -1 : 1; a.x += s * push; b.x -= s * push; } }
    tagPos.forEach(p => { p.it.tag.style.translate = `${p.x}px ${p.y}px`; p.it.tag.style.opacity = p.vis ? "" : "0"; p.it.tag.classList.toggle("on", hoverId === p.it.m.id || focusId === p.it.m.id); });
  }
  LOADER.to(.95); loop();
  setTimeout(() => { LOADER.done(); setTimeout(() => {
    say(((SITE.avatar && SITE.avatar.lines) || ["欢迎～"])[0], 3000);
    setTimeout(() => say("点击房间物体有惊喜", 4600), 3200);
  }, 1200); }, 300);
  return true;
}

/* =====================================================================
   8. 启动
   ===================================================================== */
(async () => {
  let ok = false; try { ok = await boot3D(); } catch (e) { console.error(e); ok = false; }
  if (!ok) { document.body.classList.add("flat"); $("#hint").textContent = "点一点上面的卡片"; LOADER.done(); }
  if (/[?&]open=([\w-]+)/.test(location.search)) goTo(RegExp.$1);
})();

