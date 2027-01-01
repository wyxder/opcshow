/**
 * 把 3D home 的成品页面同步到 public/room-3d（首页 iframe 原样加载）。
 *
 * 约定：
 *   · 源头 `3D home/3d-room-website-main/我的网站/my-site` 只读，绝不修改；
 *   · 同步副本提交进仓库，源目录不存在（CI / 他人 clone）时跳过，直接用现有副本；
 *   · 同步产物是 index.html + site-content.js + app.js + vendor/three.min.js，无构建步骤。
 *     内联脚本会在此处抽成外链文件，以适配静态托管的 script-src 'self'。
 *
 * 注意：本环境 node 的 fs.cpSync 在含中文路径 + 递归目录时会让进程静默退出（127），
 * 因此统一用 copyFileSync + 手写递归，避免构建中断或误删 index.html。
 *
 * 用法：node scripts/sync-room3d.mjs（dev / build 前置自动执行）
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const src = join(root, '3D home', '3d-room-website-main', '我的网站', 'my-site')
const dest = join(root, 'public', 'room-3d')
const indexFile = join(dest, 'index.html')
const linkTag = '<link rel="stylesheet" href="./embed.css">'

function copyDir(from, to) {
    mkdirSync(to, { recursive: true })
    for (const name of readdirSync(from)) {
        const f = join(from, name)
        const t = join(to, name)
        if (statSync(f).isDirectory()) copyDir(f, t)
        else copyFileSync(f, t)
    }
}

/**
 * 成品页定制：注入嵌入样式 + 改写 3D 相机默认构图。
 *
 * - 样式放在 public/room-3d/embed.css，这里补一行引用到成品 <head> 末尾；
 * - 相机 HOME 是成品脚本里的局部常量，CSS 改不到，只能在这里按精确文本替换：
 *   桌面把镜头目标左移，让房子落在画面右中；竖屏目标回到房间中心附近，让房子居中。
 * 不改动 3D home 源目录，每次从源重新同步后这些定制仍然生效。
 */
const SCENE_PATCHES = [
    [
        'const HOME = { t: new T.Vector3(-3.4, 1.3, 3.4), r: phone ? 48 : 35, th: .78, ph: .6 };',
        'const HOME = { t: new T.Vector3(phone ? 1.2 : -8.8, phone ? 5.4 : 0.0, phone ? 1.2 : 3.4), r: phone ? 52 : 44, th: .78, ph: .6 };',
    ],
    // 距离归一化在 resize 里重算，需要同口径改掉，否则首帧就被打回原值
    [
        '(w < h ? 48 : 35) * Math.max(1, 1.25 - w / 4000)',
        '(w < h ? 52 : 44) * Math.max(1, 1.25 - w / 4000)',
    ],
    // 首屏默认用最小缩放（userR 顶到最远），房子与四周文案、工具按钮互不遮挡
    [
        'const R_MIN = -8, R_MAX = 12;',
        'const R_MIN = -8, R_MAX = 12;\n  userR = R_MAX;',
    ],
    // 点击 3D 物体走 goTo(id)：在相机开始飞行、弹窗内容尚未渲染时就通知父层隐藏
    // SceneHero 文案，做到「点即隐藏」而不是等 openPanel 出来才隐藏。
    [
        'const m = MOD(id); if (!m) return;\n  $("#hero").classList.add("away");',
        'const m = MOD(id); if (!m) return; try{parent.postMessage({type:"room:panel",open:true},"*")}catch(e){}\n  $("#hero").classList.add("away");',
    ],
    // iframe 离开父页面视口时暂停 WebGL 渲染（下滑后上滑卡顿的根因：离屏仍满帧渲染）
    // var 而非 let：源目录缺失时会反复 patch 同一份副本，var 允许重复声明，不会让整段脚本 SyntaxError
    [
        'const clock = new T.Clock(); let frame = 0, blinkAt = 2;',
        'const clock = new T.Clock(); let frame = 0, blinkAt = 2;\n  var sceneVisible = true; try { addEventListener("message", e => { if (e.data && e.data.type === "room:visibility") sceneVisible = e.data.visible !== false; }); } catch (err) {}',
    ],
    [
        'function loop() { requestAnimationFrame(loop); if (document.hidden) return;',
        'function loop() { requestAnimationFrame(loop); if (document.hidden || !sceneVisible) return;',
    ],
    // 内容面板真正打开 / 关闭时也通知父层（兜底：直接 openPanel 的路径同样能隐藏 / 恢复）
    [
        'document.body.classList.add("popen"); openId = id; }',
        'document.body.classList.add("popen"); openId = id; try{parent.postMessage({type:"room:panel",open:true},"*")}catch(e){} }',
    ],
    [
        'function closePanel() { document.body.classList.remove("popen");',
        'function closePanel() { try{parent.postMessage({type:"room:panel",open:false},"*")}catch(e){} document.body.classList.remove("popen");',
    ],
    // 首屏必须能继续下滑：锁定滚动不再碰父页面（原来会把父层 overflow 置 hidden，卡住整页）
    [
        'function lockScroll(locked) { document.documentElement.style.overflow = locked ? "hidden" : ""; document.body.style.overflow = locked ? "hidden" : ""; try { parent.document.documentElement.style.overflow = locked ? "hidden" : ""; parent.document.body.style.overflow = locked ? "hidden" : ""; } catch (e) {} }',
        'function lockScroll() { /* 只保留语义：不再锁父页面，iframe 自身已 overflow:hidden */ }',
    ],
    // 桌面滚轮：鼠标在 3D 房子上直接上下滚动缩放（不需要 Ctrl / ⌘），
    // 缩到边界后不再拦截，滚动交还页面；面板打开时交给面板自己滚。
    [
        'canvas.addEventListener("wheel", e => {\n    if (!(e.ctrlKey || e.metaKey)) return;\n    if (focusId || openId) return; // 聚焦详情 / 面板打开时交给面板自己滚',
        'canvas.addEventListener("wheel", e => {\n    if (focusId || openId) return; // 聚焦详情 / 面板打开时交给面板自己滚',
    ],
    // 迁移旧副本：去掉「必须悬停在物体上才缩放」的限制，鼠标在房子任意位置都能上滑放大
    [
        '\n    if (!hoverId) return; // 鼠标不在房子 / 房间物体上时保持页面滚动',
        '',
    ],
    // 缩放卡顿：降低渲染像素比与阴影贴图，交互更流畅
    [
        'renderer.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 1.5 : 2));',
        'renderer.setPixelRatio(Math.min(devicePixelRatio || 1, phone ? 1.25 : 1.5));',
    ],
    [
        'sun.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);',
        'sun.shadow.mapSize.set(1024, 1024);',
    ],
    // 镜头飞行卡顿：飞行期间场景几乎静止，阴影贴图不必每帧重算（1024² 的 PCFSoft 阴影是移动端
    // 最贵的一趟 pass）。改成手动刷新，由 loop 在飞行结束后恢复，画面细节不变。
    [
        'renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;',
        'renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;',
    ],
    // 记录飞行结束时间：loop 里用它判断「镜头是否已停稳」，停稳后才恢复阴影刷新
    // 标签整层淡出时直接跳过屏幕投影 / 避让计算 / 逐帧写 8 个 tag 的 translate 与 opacity：
    // 这些 DOM 写入原本与相机动画抢同一帧，是「飞行时周围物体一顿一顿」的主要来源。
    [
        '    renderer.render(scene, camera);\n    // tags (screen space, keep away from nav, push apart when overlapping)\n    const W = innerWidth, H = innerHeight',
        '    renderer.shadowMap.needsUpdate = performance.now() > (window.__ROOM_FLIGHT_UNTIL || 0);\n    renderer.render(scene, camera);\n    if ($("#labels").classList.contains("away")) return;\n    // tags (screen space, keep away from nav, push apart when overlapping)\n    const W = innerWidth, H = innerHeight',
    ],
    // 给 public/room-3d/walk.js 暴露场景内部引用（小人移动要操作 av / 障碍物 / 相机方位）
    [
        '  SCENE_API = {',
        '  try { window.__ROOM_WALK_CTX = { T, camera, canvas, av, avHit, hits, items, cam }; } catch (e) {}\n  SCENE_API = {',
    ],
    // 行走时暂停站立动画（身体 / 手臂由 walk.js 接管），并在同一帧推进行走
    [
        '    const u = av.userData; u.body.position.y = Math.sin(t * 2.2) * .03; u.arms.forEach((a, i) => a.rotation.x = Math.sin(t * 2.2 + i * Math.PI) * .08);',
        '    const u = av.userData; if (!(window.__ROOM_WALK && window.__ROOM_WALK.isMoving())) { u.body.position.y = Math.sin(t * 2.2) * .03; u.arms.forEach((a, i) => a.rotation.x = Math.sin(t * 2.2 + i * Math.PI) * .08); }\n    if (window.__ROOM_WALK) window.__ROOM_WALK.tick(dt, t);',
    ],
    // 行走朝向交给 walk.js；静止时朝向按小人当前位置计算而不是出生点
    [
        '    let face = HOME.th; if (focusId && items[focusId]) { const c = items[focusId].view.t; face = Math.atan2(c.x - AVP[0], c.z - AVP[2]); } else face = Math.atan2(camera.position.x - AVP[0], camera.position.z - AVP[2]);\n    let dA = face - av.rotation.y; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); av.rotation.y += dA * Math.min(1, dt * 4);',
        '    if (!(window.__ROOM_WALK && window.__ROOM_WALK.isMoving())) {\n    let face = HOME.th; if (focusId && items[focusId]) { const c = items[focusId].view.t; face = Math.atan2(c.x - av.position.x, c.z - av.position.z); } else face = Math.atan2(camera.position.x - av.position.x, camera.position.z - av.position.z);\n    let dA = face - av.rotation.y; dA = Math.atan2(Math.sin(dA), Math.cos(dA)); av.rotation.y += dA * Math.min(1, dt * 4);\n    }',
    ],
    // 面板打开时进一步降帧（背景被弹窗遮住，省电且弹窗滚动更顺）
    [
        'if (openId && frame % 3) return;  // 面板打开时降帧省电',
        'if (openId && frame % 6) return;  // 面板打开时降到 1/6 帧：背景被弹窗遮住，滚动更顺更省电',
    ],
    // 相机飞行约 650ms 收敛；把面板渲染延后到 780ms，等画面基本停稳再注入大量 DOM，
    // 避免「镜头还在动 + 弹窗内容渲染」叠在一起造成掉帧。
    [
        '    focus(id) { const it = items[id]; focusId = id; if (!it) { goal = Object.assign({}, HOME, { t: HOME.t.clone(), r: HOME.r + 3 }); return 250; } goal = { t: it.view.t.clone(), r: it.view.r, th: it.view.th, ph: it.view.ph }; userTh = userPh = userR = 0; Object.values(items).forEach(x => x.tag.classList.toggle("on", x.m.id === id)); return reduced ? 0 : 650; },',
        '    focus(id) { const it = items[id]; focusId = id; if (!it) { goal = Object.assign({}, HOME, { t: HOME.t.clone(), r: HOME.r + 3 }); return 250; } goal = { t: it.view.t.clone(), r: it.view.r, th: it.view.th, ph: it.view.ph }; userTh = userPh = userR = 0; Object.values(items).forEach(x => x.tag.classList.toggle("on", x.m.id === id)); return reduced ? 0 : 780; },',
    ],
    // 记录飞行结束时间（820ms 覆盖 780ms 飞行 + 少量缓冲）：loop 用它判断镜头是否停稳，
    // 停稳后才恢复阴影刷新，飞行期间省掉最贵的一趟阴影 pass。
    [
        'return reduced ? 0 : 780; },',
        'window.__ROOM_FLIGHT_UNTIL = performance.now() + 820; return reduced ? 0 : 780; },',
    ],
    // 顶栏代理按钮：房子主题 / 光线按钮搬到主站 header，iframe 通过消息响应，
    // 并把弹窗开合与夜间状态回传父层，避免两边状态不同步。
    [
        '  $("#daynight").onclick = () => { document.body.classList.toggle("night"); const on = document.body.classList.contains("night"); $("#daynight").textContent = on ? "☀" : "☾"; SCENE_API && SCENE_API.night(on); saveTheme({ night: on }); };',
        '  $("#daynight").onclick = () => { document.body.classList.toggle("night"); const on = document.body.classList.contains("night"); $("#daynight").textContent = on ? "☀" : "☾"; SCENE_API && SCENE_API.night(on); saveTheme({ night: on }); try{parent.postMessage({type:"room:night",on:on},"*")}catch(e){} };',
    ],
    [
        '  const open = () => { panel.hidden = false; btn.classList.add("on"); paintNight(); };',
        '  const open = () => { panel.hidden = false; btn.classList.add("on"); paintNight(); try{parent.postMessage({type:"room:themePanel",open:true},"*")}catch(e){} };',
    ],
    [
        '  const close = () => { panel.hidden = true; btn.classList.remove("on"); };',
        '  const close = () => { panel.hidden = true; btn.classList.remove("on"); try{parent.postMessage({type:"room:themePanel",open:false},"*")}catch(e){} };',
    ],
    [
        '  paintNight();\n})();',
        '  paintNight();\n  try{parent.postMessage({type:"room:themePanel",open:false},"*")}catch(e){}\n  try{parent.postMessage({type:"room:night",on:document.body.classList.contains("night")},"*")}catch(e){}\n  addEventListener("message", e => { const d = e && e.data; if (!d) return;\n    if (d.type === "room:toggleTheme") { panel.hidden ? open() : close(); }\n    if (d.type === "room:openTheme" && panel.hidden) open();\n    if (d.type === "room:toggleLight") $("#daynight").click();\n  });\n})();',
    ],
    // 移动端标签显隐：主站顶栏的「显示/隐藏标签」通过消息控制，桌面端不参与
    [
        'if (d.type === "room:toggleLight") $("#daynight").click();',
        'if (d.type === "room:toggleLight") $("#daynight").click();\n    if (d.type === "room:tags") { const l = $("#labels"); if (l) l.classList.toggle("hidden-tags", !!d.hidden); }',
    ],
    // 手机端默认收起标签（桌面端保持常显，只是加 class，桌面 CSS 不生效）
    [
        '$("#labels").appendChild(b); it.tag = b; });',
        '$("#labels").appendChild(b); it.tag = b; });\n  if (isPhone()) $("#labels").classList.add("hidden-tags");',
    ],
    // 标签整层收起时同样跳过逐帧投影与样式写入（省掉手机上无意义的 DOM 计算）
    [
        'if ($("#labels").classList.contains("away")) return;',
        'if ($("#labels").classList.contains("away") || $("#labels").classList.contains("hidden-tags")) return;',
    ],
    // 关闭详情回首页：桌面端把缩放恢复到「最小尺寸再稍大一点」，
    // 否则 focus() 清零的 userR 会让房子停在被放大的状态，回不到首屏构图。
    [
        'home() { focusId = null; goal = Object.assign({}, HOME, { t: HOME.t.clone() }); Object.values(items).forEach(x => x.tag.classList.remove("on")); },',
        'home() { focusId = null; goal = Object.assign({}, HOME, { t: HOME.t.clone() }); if (!phone) userR = R_MAX - 3; Object.values(items).forEach(x => x.tag.classList.remove("on")); },',
    ],
    // 气泡定位提前到标签判断之前：移动端默认 hidden-tags，原先会直接 return，
    // 气泡停在屏幕左上角（或看不见），导致「欢迎 / 惊喜」提示在手机上缺失。
    [
        '    renderer.render(scene, camera);\n    if ($("#labels").classList.contains("away") || $("#labels").classList.contains("hidden-tags")) return;',
        '    renderer.render(scene, camera);\n    // bubble above avatar head（先于标签判断：移动端隐藏标签时气泡仍跟随人物）\n    if (bub.classList.contains("show")) { const v = new T.Vector3(av.position.x, 3.0, av.position.z).project(camera); bub.style.left = (v.x * .5 + .5) * innerWidth + "px"; bub.style.top = (-v.y * .5 + .5) * innerHeight + "px"; if (performance.now() > bubT || openId) bub.classList.remove("show"); }\n    if ($("#labels").classList.contains("away") || $("#labels").classList.contains("hidden-tags")) return;',
    ],
    // 移除标签块末尾的旧气泡定位（已提前，避免重复计算）
    [
        '\n    // bubble above avatar head\n    if (bub.classList.contains("show")) { const v = new T.Vector3(av.position.x, 3.0, av.position.z).project(camera); bub.style.left = (v.x * .5 + .5) * W + "px"; bub.style.top = (-v.y * .5 + .5) * H + "px"; if (performance.now() > bubT || openId) bub.classList.remove("show"); }',
        '',
    ],
    // 首屏欢迎语（小人头顶气泡）
    ['"欢迎来到我的小工作室～"', '"欢迎来到我的工作室～"'],
    // 人物先欢迎，再提示「点击房间物体有惊喜」
    [
        '  setTimeout(() => { LOADER.done(); setTimeout(() => say(((SITE.avatar && SITE.avatar.lines) || ["欢迎～"])[0]), 1200); }, 300);',
        '  setTimeout(() => { LOADER.done(); setTimeout(() => {\n' +
        '    say(((SITE.avatar && SITE.avatar.lines) || ["欢迎～"])[0], 3000);\n' +
        '    setTimeout(() => say("点击房间物体有惊喜", 4600), 3200);\n' +
        '  }, 1200); }, 300);',
    ],
    // 迁移旧副本：气泡文案去掉末尾「✨」
    ['点击房间物体有惊喜✨', '点击房间物体有惊喜'],
    // 底座精简：只保留 4 种底座，默认草地；旧的 rock / pedestal / none 偏好回退为草地
    ['  "base": "island",', '  "base": "grass",'],
    [
        '  const BASE_OPTS = [["island", "圆形小岛", "🏝️"], ["grass", "草地", "🌱"], ["cloud", "云朵", "☁️"], ["water", "水上小岛", "🌊"], ["rock", "悬浮岩石", "🪨"], ["pedestal", "白色展台", "🎂"], ["none", "无底座", "⬜"]];',
        '  const BASE_OPTS = [["island", "圆形小岛", "🏝️"], ["grass", "草地", "🌱"], ["cloud", "云朵", "☁️"], ["water", "水上小岛", "🌊"]];',
    ],
    [
        '  paint($("#tpbase"), BASE_OPTS, qs("base") || pref.base || SITE.base || "island", "base");',
        '  const okBase = ["island", "grass", "cloud", "water"];\n  const curBase = qs("base") || pref.base || SITE.base || "grass";\n  paint($("#tpbase"), BASE_OPTS, okBase.includes(curBase) ? curBase : "grass", "base");',
    ],
    [
        'const BASES = ["island", "grass", "cloud", "water", "rock", "pedestal", "none"];',
        'const BASES = ["island", "grass", "cloud", "water"];',
    ],
    [
        '  const { T, at, grp } = K; const kind = BASES.includes(P.base) ? P.base : "island"; const acc = COL().accent;',
        '  const { T, at, grp } = K; const kind = BASES.includes(P.base) ? P.base : "grass"; const acc = COL().accent;',
    ],
    [
        '  { const q = location.search.match(/[?&]base=(\\w+)/); P.base = q ? q[1] : (PREF.base || SITE.base || (room && room.base) || preset.P.base || "island"); }',
        '  { const q = location.search.match(/[?&]base=(\\w+)/); const ok = ["island", "grass", "cloud", "water"]; const pick = v => ok.includes(v) ? v : "grass"; P.base = q ? pick(q[1]) : pick(PREF.base || SITE.base || (room && room.base) || preset.P.base || "grass"); }',
    ],
    // 主站移动端新增放大 / 缩小按钮：复用成品内的 zoomIn / zoomOut 点击逻辑
    [
        '    if (d.type === "room:tags") { const l = $("#labels"); if (l) l.classList.toggle("hidden-tags", !!d.hidden); }\n  });',
        '    if (d.type === "room:tags") { const l = $("#labels"); if (l) l.classList.toggle("hidden-tags", !!d.hidden); }\n    if (d.type === "room:zoom") { const b = d.dir === "out" ? $("#zoomOut") : $("#zoomIn"); if (b) b.click(); }\n  });',
    ],
    // 每天 23:00 自动切夜晚、07:00 自动切回白天；手动切换会覆盖到下一个时段边界，
    // override 存 localStorage，iframe 换主题重载后仍然尊重手动选择。
    [
        '  try{parent.postMessage({type:"room:night",on:document.body.classList.contains("night")},"*")}catch(e){}\n  addEventListener("message", e => { const d = e && e.data; if (!d) return;',
        '  try{parent.postMessage({type:"room:night",on:document.body.classList.contains("night")},"*")}catch(e){}\n' +
        '  (function () {\n' +
        '    var KEY = "site3d-auto-night-until", until = 0; try { until = +localStorage.getItem(KEY) || 0; } catch (e) {}\n' +
        '    function nextBoundary(t) { var d = new Date(t), y = d.getFullYear(), m = d.getMonth(), day = d.getDate(); var seven = new Date(y, m, day, 7, 0, 0, 0).getTime(), twentyThree = new Date(y, m, day, 23, 0, 0, 0).getTime(); if (t < seven) return seven; if (t < twentyThree) return twentyThree; return new Date(y, m, day + 1, 7, 0, 0, 0).getTime(); }\n' +
        '    function wantNight(t) { var h = new Date(t).getHours(); return h >= 23 || h < 7; }\n' +
        '    $("#daynight").addEventListener("click", function () { until = nextBoundary(Date.now()); try { localStorage.setItem(KEY, String(until)); } catch (e) {} });\n' +
        '    function tick() { if (Date.now() < until) return; if (wantNight(Date.now()) !== document.body.classList.contains("night")) $("#daynight").click(); }\n' +
        '    tick(); setInterval(tick, 30000);\n' +
        '  })();\n' +
        '  addEventListener("message", e => { const d = e && e.data; if (!d) return;',
    ],
]

/**
 * 主角形象升级：把原来的几何体卡通小人换成低多边形帅气男生。
 * 与其它定制一样通过本脚本注入，3D home 源目录保持只读；
 * 新形象继续复用 userData = { body, head, arms, eyes, legs }，walk.js 的
 * 行走摆臂 / 眨眼 / idle 动画无需改动。
 */
const AVATAR_UPGRADE = [
    `/* ---------- 小人（形象全部来自 SITE.avatar 配置，不需要真人照片） ---------- */
function buildAvatar(K, cfg) {
  const { T, at, grp } = K; cfg = Object.assign({ skin: "#F6DDD2", hair: "#2A2238", top: "#F9C6CC", bottom: "#2B3563", style: "pants", accessory: "none", shoes: "#FBF8F3" }, cfg || {});
  const root = grp(), body = grp(); root.add(body);
  const legs = [-1, 1].map(sd => { const h = grp(at(K.cyl(.06, .055, .4, cfg.skin, 12), 0, -.2, 0), at(K.rbox(.16, .11, .27, cfg.shoes, .05), 0, -.43, .04)); at(h, sd * .11, .5, 0); body.add(h); return h; });
  if (cfg.style === "pants") { body.add(at(K.cyl(.27, .3, .3, cfg.bottom, 24), 0, .78, 0)); legs.forEach(l => l.add(at(K.cyl(.09, .085, .36, cfg.bottom, 12), 0, -.08, 0))); }
  else body.add(at(K.cyl(.27, .5, .7, cfg.bottom, 32), 0, .8, 0));
  body.add(at(K.cyl(.22, .27, .45, cfg.top, 28), 0, 1.3, 0)); const sh = K.sph(.24, cfg.top, 20); sh.scale.set(1.15, .4, .8); at(sh, 0, 1.5, 0); body.add(sh);
  body.add(at(K.cyl(.07, .07, .16, cfg.skin, 10), 0, 1.6, 0));
  const arms = [-1, 1].map(sd => { const a = grp(at(K.cyl(.08, .095, .5, cfg.top, 12), 0, -.25, 0), at(K.sph(.065, cfg.skin, 12), 0, -.53, 0)); at(a, sd * .33, 1.48, 0); a.rotation.z = sd * .22; body.add(a); return a; });
  const head = grp(); at(head, 0, 2.08, 0); body.add(head);
  head.add(K.sph(.5, cfg.skin, 36));
  const hm = K.M(cfg.hair, {}); const back = new T.Mesh(new T.SphereGeometry(.545, 36, 26, Math.PI / 2 + .95, Math.PI * 2 - 1.9, 0, Math.PI * .8), hm); back.castShadow = true; head.add(back);
  const cap = new T.Mesh(new T.SphereGeometry(.55, 36, 18, 0, Math.PI * 2, 0, .95), hm); cap.castShadow = true; at(cap, 0, .02, .01); head.add(cap);
  const eyeM = K.M("#2A2238"), eyes = [-1, 1].map(sd => { const e = K.sph(.075, eyeM, 14); e.scale.set(.85, 1.25, .6); at(e, sd * .17, -.04, .46); head.add(e); const hl = new T.Mesh(new T.SphereGeometry(.025, 8, 6), new T.MeshBasicMaterial({ color: "#fff" })); at(hl, sd * .17 + .025, -.0, .52); head.add(hl); return e; });
  [-1, 1].forEach(sd => { const b = new T.Mesh(new T.CircleGeometry(.07, 16), new T.MeshBasicMaterial({ color: "#F4A6B0", transparent: true, opacity: .6 })); at(b, sd * .28, -.17, .43); b.rotation.y = sd * .5; head.add(b); });
  const mouth = K.tor(.05, .012, "#C8394A", Math.PI); mouth.rotation.z = Math.PI; at(mouth, 0, -.2, .48); head.add(mouth);
  if (cfg.accessory === "flower") { for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; head.add(at(K.sph(.07, ["#F9C6CC", "#FFFDF9", "#F5A623", "#E2434F"][i % 4], 10), Math.cos(a) * .47, .32 + Math.sin(a * 2) * .02, Math.sin(a) * .47)); } }
  if (cfg.accessory === "cap") { const c = new T.Mesh(new T.SphereGeometry(.57, 32, 14, 0, Math.PI * 2, 0, 1.25), K.M(cfg.capColor || "#E2434F")); at(c, 0, .05, 0); head.add(c); const brim = K.cyl(.32, .32, .04, cfg.capColor || "#E2434F", 24); brim.scale.z = .7; at(brim, 0, .28, .46); brim.rotation.x = .25; head.add(brim); }
  if (cfg.accessory === "glasses") { [-1, 1].forEach(sd => head.add(at(K.tor(.11, .015, "#1C2342"), sd * .17, -.04, .5))); head.add(at(K.box(.12, .02, .02, "#1C2342"), 0, -.02, .52)); }
  if (cfg.accessory === "bow") { const b1 = K.cone(.12, .22, "#E2434F", 12), b2 = K.cone(.12, .22, "#E2434F", 12); b1.rotation.z = Math.PI / 2; b2.rotation.z = -Math.PI / 2; head.add(at(b1, -.42, .38, .06), at(b2, -.2, .38, .06), at(K.sph(.06, "#C8394A"), -.31, .38, .06)); }
  root.userData = { body, head, arms, eyes, legs };
  return root;
}`,
    `/* ---------- 主角：低多边形帅气男生（程序化几何体，无外部模型） ---------- */
function buildAvatar(K, cfg) {
  const { T, at, grp } = K;
  cfg = Object.assign({ skin: "#F6DDD2", hair: "#2A2238", top: "#2B3563", bottom: "#1C2342", shirt: "#F4EEE6", style: "pants", accessory: "none", shoes: "#FBF8F3" }, cfg || {});
  const root = grp(), body = grp(); root.add(body);
  const jacket = cfg.jacket || cfg.top, shirt = cfg.shirt || "#F4EEE6";
  const hairM = K.M(cfg.hair, {}), skinM = K.M(cfg.skin, {});

  /* 腿：一条修身长裤 + 白鞋，髋部为轴 */
  const legs = [-1, 1].map(sd => {
    const leg = grp();
    leg.add(at(K.cyl(.105, .072, 1.02, cfg.bottom, 16), 0, -.51, 0));
    leg.add(at(K.rbox(.18, .095, .31, cfg.shoes, .045), 0, -1.045, .05));
    at(leg, sd * .13, 1.08, 0);
    body.add(leg);
    return leg;
  });

  /* 胯部 / 腰带 */
  body.add(at(K.cyl(.245, .265, .28, cfg.bottom, 24), 0, 1.16, 0));
  body.add(at(K.cyl(.252, .252, .055, "#151A30", 24), 0, 1.31, 0));
  body.add(at(K.box(.075, .05, .02, "#D8C79E"), 0, 1.31, .255));

  /* 白衬衫躯干 + 深色夹克（敞开前襟 / 后背）+ 细领带 */
  body.add(at(K.cyl(.272, .235, .62, shirt, 28), 0, 1.62, 0));
  body.add(at(K.rbox(.58, .62, .06, jacket, .05), 0, 1.62, -.245));
  [-1, 1].forEach(sd => {
    const panel = K.rbox(.16, .62, .07, jacket, .04); at(panel, sd * .215, 1.62, .17); panel.rotation.z = sd * .02; body.add(panel);
  });
  body.add(at(K.rbox(.05, .05, .03, "#1C2342", .01), 0, 1.85, .268));
  body.add(at(K.rbox(.045, .24, .02, "#1C2342", .01), 0, 1.71, .268));

  /* 手臂：肩部为轴，夹克袖 + 衬衫袖口 + 手 */
  const arms = [-1, 1].map(sd => {
    const a = grp();
    a.add(at(K.sph(.09, jacket, 12), 0, 0, 0));
    a.add(at(K.cyl(.088, .07, .56, jacket, 12), 0, -.28, 0));
    a.add(at(K.cyl(.062, .055, .12, shirt, 10), 0, -.56, 0));
    a.add(at(K.sph(.058, skinM, 10), 0, -.66, 0));
    at(a, sd * .3, 1.86, 0);
    a.rotation.z = sd * .1;
    body.add(a);
    return a;
  });

  /* 脖子 */
  body.add(at(K.cyl(.085, .095, .16, cfg.skin, 10), 0, 2.02, 0));

  /* 头：窄长鹅蛋脸 */
  const head = grp(); at(head, 0, 2.34, 0); body.add(head);
  const face = K.sph(.32, skinM, 30); face.scale.set(.8, 1.08, .85); head.add(face);
  [-1, 1].forEach(sd => head.add(at(K.sph(.06, skinM, 10), sd * .262, -.02, 0)));

  /* 短发：后脑 + 顺滑顶盖 + 侧分刘海 + 小侧鬓 */
  const back = new T.Mesh(new T.SphereGeometry(.338, 28, 20, Math.PI / 2 + .8, Math.PI * 2 - 1.6, 0, Math.PI * .68), hairM);
  back.castShadow = true; head.add(back);
  const cap = new T.Mesh(new T.SphereGeometry(.342, 28, 18, 0, Math.PI * 2, 0, 1.15), hairM);
  cap.scale.set(1, .96, 1); at(cap, 0, .02, .005); head.add(cap);
  const fringe = K.sph(.13, hairM, 14); fringe.scale.set(1.55, .42, .85); at(fringe, -.07, .235, .205); fringe.rotation.z = -.12; head.add(fringe);
  const fringe2 = K.sph(.09, hairM, 12); fringe2.scale.set(1.5, .35, .8); at(fringe2, .13, .212, .19); fringe2.rotation.z = .2; head.add(fringe2);
  [[-.13, .155, .245, 1.25, .42, .55, -.18], [0, .16, .252, 1, .36, .5, .05], [.14, .15, .238, .9, .34, .5, .26]].forEach(([x, y, z, sx, sy, sz, rz]) => {
    const w = K.sph(.075, hairM, 10); w.scale.set(sx, sy, sz); at(w, x, y, z); w.rotation.z = rz; head.add(w);
  });
  [-1, 1].forEach(sd => { const side = K.sph(.055, hairM, 10); side.scale.set(.35, .75, .5); at(side, sd * .272, -.01, .01); head.add(side); });

  /* 眉毛 / 眼睛 / 鼻 / 嘴（无眼镜，眼白 + 深色瞳孔更有精神） */
  [-1, 1].forEach(sd => { const b = K.box(.1, .016, .022, cfg.hair); at(b, sd * .104, .095, .30); b.rotation.z = -sd * .07; head.add(b); });
  const eyes = [-1, 1].map(sd => {
    const eye = grp();
    const white = K.sph(.042, "#FFFDF9", 16); white.scale.set(1.1, .62, .34); eye.add(white);
    const iris = K.sph(.024, "#2E2520", 14); iris.scale.set(1, 1.05, .38); at(iris, 0, 0, .014); eye.add(iris);
    const spark = new T.Mesh(new T.SphereGeometry(.007, 6, 6), new T.MeshBasicMaterial({ color: "#FFFFFF" }));
    at(spark, sd * -.005, .006, .03); eye.add(spark);
    eye.rotation.z = sd * .04;
    at(eye, sd * .1, .02, .292);
    head.add(eye);
    return eye;
  });
  const nose = K.sph(.03, "#E7B49B", 10); nose.scale.set(.55, 1.1, .7); at(nose, 0, -.055, .31); head.add(nose);
  const mouth = K.tor(.038, .007, "#A85F66", Math.PI); mouth.rotation.z = Math.PI; at(mouth, 0, -.135, .30); head.add(mouth);

  if (cfg.accessory === "glasses") {
    [-1, 1].forEach(sd => head.add(at(K.tor(.052, .0035, "#1F3A5F"), sd * .096, .018, .296)));
    head.add(at(K.box(.044, .006, .006, "#1F3A5F"), 0, .018, .298));
  }
  if (cfg.accessory === "flower") { for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; head.add(at(K.sph(.05, ["#F9C6CC", "#FFFDF9", "#F5A623", "#E2434F"][i % 4], 10), Math.cos(a) * .3, .3 + Math.sin(a * 2) * .02, Math.sin(a) * .3)); } }
  if (cfg.accessory === "cap") { const c = new T.Mesh(new T.SphereGeometry(.35, 30, 12, 0, Math.PI * 2, 0, 1.05), K.M(cfg.capColor || "#E2434F")); at(c, 0, .04, 0); head.add(c); const brim = K.cyl(.21, .21, .028, cfg.capColor || "#E2434F", 20); brim.scale.z = .72; at(brim, 0, .16, .3); brim.rotation.x = .22; head.add(brim); }
  if (cfg.accessory === "bow") { const b1 = K.cone(.085, .15, "#E2434F", 12), b2 = K.cone(.085, .15, "#E2434F", 12); b1.rotation.z = Math.PI / 2; b2.rotation.z = -Math.PI / 2; head.add(at(b1, -.26, .27, .05), at(b2, -.1, .27, .05), at(K.sph(.042, "#C8394A", 8), -.18, .27, .05)); }
  root.userData = { body, head, arms, eyes, legs };
  return root;
}`,
]

/**
 * 在上一步「低多边形男生」基础上继续做卡通化：
 * 瓜子脸（程序化收窄下颌）、更明显的男生碎发/发峰、蓝色连帽外套与白球鞋。
 * 拆成小段替换，方便后续单独调脸型 / 发型 / 衣服而不用重写整段 avatar。
 */
const CARTOON_AVATAR = [
    [
        `  "avatar": {
    "skin": "#F6DDD2",
    "hair": "#2A2238",
    "top": "#2B3563",
    "bottom": "#1C2342",
    "style": "pants",
    "accessory": "glasses",`,
        `  "avatar": {
    "skin": "#F7D9C4",
    "hair": "#2A2238",
    "top": "#4F8DFF",
    "bottom": "#2E4A8F",
    "style": "pants",
    "accessory": "none",`,
    ],
    [
        `  cfg = Object.assign({ skin: "#F6DDD2", hair: "#2A2238", top: "#2B3563", bottom: "#1C2342", shirt: "#F4EEE6", style: "pants", accessory: "none", shoes: "#FBF8F3" }, cfg || {});`,
        `  cfg = Object.assign({ skin: "#F7D9C4", hair: "#2A2238", top: "#4F8DFF", bottom: "#2E4A8F", shirt: "#F7FBFF", jacket: "#4F8DFF", style: "pants", accessory: "none", shoes: "#FFFFFF" }, cfg || {});`,
    ],
    [
        `  const jacket = cfg.jacket || cfg.top, shirt = cfg.shirt || "#F4EEE6";`,
        `  const jacket = cfg.jacket || cfg.top || "#4F8DFF", shirt = cfg.shirt || "#F7FBFF";`,
    ],
    [
        `  /* 白衬衫躯干 + 深色夹克（敞开前襟 / 后背）+ 细领带 */
  body.add(at(K.cyl(.272, .235, .62, shirt, 28), 0, 1.62, 0));
  body.add(at(K.rbox(.58, .62, .06, jacket, .05), 0, 1.62, -.245));
  [-1, 1].forEach(sd => {
    const panel = K.rbox(.16, .62, .07, jacket, .04); at(panel, sd * .215, 1.62, .17); panel.rotation.z = sd * .02; body.add(panel);
  });
  body.add(at(K.rbox(.05, .05, .03, "#1C2342", .01), 0, 1.85, .268));
  body.add(at(K.rbox(.045, .24, .02, "#1C2342", .01), 0, 1.71, .268));`,
        `  /* 蓝色卡通连帽卫衣：圆润上身 + 浅蓝帽兜 + 白色抽绳 + 前袋 */
  body.add(at(K.cyl(.255, .225, .62, jacket, 28), 0, 1.62, 0));
  const shoulders = K.sph(.27, jacket, 22); shoulders.scale.set(1.15, .55, .85); at(shoulders, 0, 1.86, 0); body.add(shoulders);
  const hood = K.sph(.24, "#8EC5FF", 18); hood.scale.set(1.15, .5, .72); at(hood, 0, 1.88, -.1); body.add(hood);
  body.add(at(K.rbox(.3, .16, .045, "#8EC5FF", .04), 0, 1.43, .27));
  [-1, 1].forEach(sd => body.add(at(K.cyl(.012, .012, .22, "#FFFFFF", 6), sd * .07, 1.72, .268)));
  body.add(at(K.rbox(.08, .025, .02, "#2F6BDB", .012), 0, 1.56, .268));`,
    ],
    [
        `  /* 头：窄长鹅蛋脸 */
  const head = grp(); at(head, 0, 2.34, 0); body.add(head);
  const face = K.sph(.32, skinM, 30); face.scale.set(.8, 1.08, .85); head.add(face);
  [-1, 1].forEach(sd => head.add(at(K.sph(.06, skinM, 10), sd * .262, -.02, 0)));`,
        `  /* 头：平滑瓜子脸（窄额头 + 收下颌 + 尖下巴），用平滑球面变形避免硬折面 */
  const head = grp(); at(head, 0, 2.34, 0); head.scale.setScalar(.92); body.add(head);
  const faceGeo = new T.SphereGeometry(.32, 32, 26);
  {
    const pos = faceGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const lower = Math.max(0, Math.min(1, (.02 - y) / .36));
      const taper = 1 - .55 * Math.pow(lower, 1.1);
      const forehead = y > .1 ? .93 : 1;
      pos.setX(i, x * taper * forehead);
      pos.setZ(i, z * (.65 + .35 * taper) * forehead);
    }
    faceGeo.computeVertexNormals();
  }
  const face = new T.Mesh(faceGeo, skinM); face.castShadow = true; face.receiveShadow = true; face.scale.set(.9, 1.08, .93); head.add(face);
  [-1, 1].forEach(sd => head.add(at(K.sph(.045, skinM, 10), sd * .30, -.02, .02)));`,
    ],
    [
        `  /* 短发：后脑 + 顺滑顶盖 + 侧分刘海 + 小侧鬓 */
  const back = new T.Mesh(new T.SphereGeometry(.338, 28, 20, Math.PI / 2 + .8, Math.PI * 2 - 1.6, 0, Math.PI * .68), hairM);
  back.castShadow = true; head.add(back);
  const cap = new T.Mesh(new T.SphereGeometry(.342, 28, 18, 0, Math.PI * 2, 0, 1.15), hairM);
  cap.scale.set(1, .96, 1); at(cap, 0, .02, .005); head.add(cap);
  const fringe = K.sph(.13, hairM, 14); fringe.scale.set(1.55, .42, .85); at(fringe, -.07, .235, .205); fringe.rotation.z = -.12; head.add(fringe);
  const fringe2 = K.sph(.09, hairM, 12); fringe2.scale.set(1.5, .35, .8); at(fringe2, .13, .212, .19); fringe2.rotation.z = .2; head.add(fringe2);
  [[-.13, .155, .245, 1.25, .42, .55, -.18], [0, .16, .252, 1, .36, .5, .05], [.14, .15, .238, .9, .34, .5, .26]].forEach(([x, y, z, sx, sy, sz, rz]) => {
    const w = K.sph(.075, hairM, 10); w.scale.set(sx, sy, sz); at(w, x, y, z); w.rotation.z = rz; head.add(w);
  });
  [-1, 1].forEach(sd => { const side = K.sph(.055, hairM, 10); side.scale.set(.35, .75, .5); at(side, sd * .272, -.01, .01); head.add(side); });`,
        `  /* 男生短发：短后脑 + 干净顶盖 + 侧分刘海 + 贴耳鬓角 */
  const back = new T.Mesh(new T.SphereGeometry(.34, 28, 20, Math.PI / 2 + .8, Math.PI * 2 - 1.6, 0, 1.05), hairM);
  back.castShadow = true; head.add(back);
  const nape = K.sph(.18, hairM, 12); nape.scale.set(.7, .5, .34); at(nape, 0, -.1, -.22); head.add(nape);
  const cap = new T.Mesh(new T.SphereGeometry(.34, 32, 20, 0, Math.PI * 2, 0, .98), hairM);
  cap.scale.set(1, .92, 1); at(cap, 0, .035, 0); head.add(cap);
  const fringe = K.sph(.14, hairM, 16);
  fringe.scale.set(1.5, .36, .4); at(fringe, -.03, .205, .31); fringe.rotation.z = -.28; head.add(fringe);
  const fringe2 = K.sph(.09, hairM, 12);
  fringe2.scale.set(.9, .3, .32); at(fringe2, .13, .19, .30); fringe2.rotation.z = .3; head.add(fringe2);
  [-1, 1].forEach(sd => { const fade = K.sph(.06, hairM, 8); fade.scale.set(.3, .55, .42); at(fade, sd * .295, .07, .045); head.add(fade); });`,
    ],
    [
        `  root.userData = { body, head, arms, eyes, legs };`,
        `  root.userData = { body, head, arms, eyes, legs, bubbleY: 3.05 };`,
    ],
]

/**
 * 睡觉的小猫：趴在主角左前方，可拖动位置。点击会在猫头顶冒不同提示并播放 WebAudio 合成的「喵~」，
 * 点击后同时有呼吸、耳朵、尾巴和 Zzz 的反馈动画。
 */
const CAT_ADDON = [
    [
        `/* ---------- 把所有东西组装起来 ---------- */`,
        `/* ---------- 睡觉的小猫（程序化低多边形，无外部模型） ---------- */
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

/* ---------- 把所有东西组装起来 ---------- */`,
    ],
    [
        `  // avatar
  const av = buildAvatar(K, SITE.avatar); const AVP = (room && room.avatarAt) || preset.avatarAt || [1.8, 0, 1.3]; at3(av, ...AVP); root.add(av);`,
        `  // avatar
  const av = buildAvatar(K, SITE.avatar); const AVP = (room && room.avatarAt) || preset.avatarAt || [1.8, 0, 1.3];
  av.scale.set(.9, 1.12, .9);
  at3(av, ...AVP); root.add(av);
  // 睡觉的小猫：趴在主角左前方，点击会切换提示并播放喵叫
  const cat = buildSleepingCat(K, SITE.cat);
  at3(cat, AVP[0] - 1.2, 0, AVP[2] + .7);
  cat.rotation.y = -.62;
  root.add(cat);`,
    ],
    [
        `  const avHit = new T.Mesh(new T.BoxGeometry(1.2, 2.8, 1.2), hitMat); avHit.position.set(AVP[0], 1.4, AVP[2]); avHit.userData.id = "__me"; scene.add(avHit); hits.push(avHit);`,
        `  const avHit = new T.Mesh(new T.BoxGeometry(1.1, 3.1, 1.1), hitMat); avHit.position.set(AVP[0], 1.55, AVP[2]); avHit.userData.id = "__me"; scene.add(avHit); hits.push(avHit);
  const catHit = new T.Mesh(new T.BoxGeometry(1.5, .9, 1.3), hitMat); catHit.position.set(AVP[0] - 1.2, .38, AVP[2] + .7); catHit.userData.id = "__cat"; scene.add(catHit); hits.push(catHit);`,
    ],
    [
        `    if (h) { if (h.object.userData.id === "__me") say(pick((SITE.avatar && SITE.avatar.lines) || ["你好呀～"])); else goTo(h.object.userData.id); } });`,
        `    if (h) { const id = h.object.userData.id; if (id === "__me") say(pick((SITE.avatar && SITE.avatar.lines) || ["你好呀～"])); else if (id === "__cat") petCat(); else goTo(id); } });`,
    ],
    [
        `  const bub = $("#mebub"); let bubT = 0;
  function say(t, ms = 3200) { bub.textContent = t; bub.classList.add("show"); bubT = performance.now() + ms; }`,
        `  const bub = $("#mebub"); let bubT = 0, bubTarget = av;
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
  }`,
    ],
    [
        `    // avatar idle
    const u = av.userData; if (!(window.__ROOM_WALK && window.__ROOM_WALK.isMoving())) { u.body.position.y = Math.sin(t * 2.2) * .03; u.arms.forEach((a, i) => a.rotation.x = Math.sin(t * 2.2 + i * Math.PI) * .08); }`,
        `    // avatar idle
    const u = av.userData; if (!(window.__ROOM_WALK && window.__ROOM_WALK.isMoving())) { u.body.position.y = Math.sin(t * 2.2) * .03; u.arms.forEach((a, i) => a.rotation.x = Math.sin(t * 2.2 + i * Math.PI) * .08); }
    // 小猫：呼吸 / 耳朵 / 尾巴 / Zzz 漂浮
    const c = cat.userData;
    c.happy = Math.max(0, c.happy - dt * .9);
    c.body.scale.y = 1 + Math.sin(t * 1.8) * .055 + c.happy * .04;
    c.head.rotation.z = Math.sin(t * .8) * .03 + c.happy * .07;
    c.head.position.y = .1 + Math.sin(t * 1.8) * .012;
    const twitch = Math.pow(Math.max(0, Math.sin(t * 1.6 + .8)), 18);
    c.tail.rotation.y = Math.sin(t * (1.1 + c.happy * 5)) * .2;
    c.ears.forEach((e, i) => { e.rotation.z = (i ? .32 : -.32) + (i ? .2 : -.2) * twitch + c.happy * (i ? .14 : -.14); });
    c.zzz.children.forEach((z, i) => {
      z.position.y = .84 + i * .22 + Math.sin(t * .9 + i * .8) * .025;
      z.material.opacity = Math.max(0, .55 + Math.sin(t * .8 - i * .7) * .35);
    });`,
    ],
    [
        `    if (bub.classList.contains("show")) { const v = new T.Vector3(av.position.x, 3.0, av.position.z).project(camera); bub.style.left = (v.x * .5 + .5) * innerWidth + "px"; bub.style.top = (-v.y * .5 + .5) * innerHeight + "px"; if (performance.now() > bubT || openId) bub.classList.remove("show"); }`,
        `    if (bub.classList.contains("show")) { const bp = bubTarget.position, by = (bubTarget.userData && bubTarget.userData.bubbleY) || 3.0; const v = new T.Vector3(bp.x, bp.y + by, bp.z).project(camera); bub.style.left = (v.x * .5 + .5) * innerWidth + "px"; bub.style.top = (-v.y * .5 + .5) * innerHeight + "px"; if (performance.now() > bubT || openId) bub.classList.remove("show"); }`,
    ],
    [
        `  try { window.__ROOM_WALK_CTX = { T, camera, canvas, av, avHit, hits, items, cam }; } catch (e) {}`,
        `  try { window.__ROOM_WALK_CTX = { T, camera, canvas, av, avHit, hits, items, cam, cat, catHit }; } catch (e) {}`,
    ],
]

/**
 * 小猫交互增强：可拖动到房间任意位置；拖动后仍保持面朝用户，
 * 点击（未移动）继续切换提示与喵叫。
 */
const CAT_DRAG = [
    [
        `  let down = null;`,
        `  let down = null, catDrag = null;
  const floorPlane = new T.Plane(new T.Vector3(0, 1, 0), 0), floorPoint = new T.Vector3();`,
    ],
    [
        `    if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y, tch = e.pointerType === "touch", sx = tch ? .011 : .005, sy = tch ? .006 : .003, lim = tch ? .9 : .6; if (Math.hypot(dx, dy) > 6) down.drag = true; if (down.drag) { document.body.classList.add("dragging"); userTh = Math.max(-lim, Math.min(lim, down.th - dx * sx)); userPh = Math.max(-.25, Math.min(tch ? .42 : .3, down.ph + dy * sy)); } return; }`,
        `    if (catDrag && catDrag.pointerId === e.pointerId) {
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
    if (down) { const dx = e.clientX - down.x, dy = e.clientY - down.y, tch = e.pointerType === "touch", sx = tch ? .011 : .005, sy = tch ? .006 : .003, lim = tch ? .9 : .6; if (Math.hypot(dx, dy) > 6) down.drag = true; if (down.drag) { document.body.classList.add("dragging"); userTh = Math.max(-lim, Math.min(lim, down.th - dx * sx)); userPh = Math.max(-.25, Math.min(tch ? .42 : .3, down.ph + dy * sy)); } return; }`,
    ],
    [
        `  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch") { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), r: userR }; down = null; document.body.classList.remove("dragging"); return; } }
    down = { x: e.clientX, y: e.clientY, th: userTh, ph: userPh };
  });`,
        `  canvas.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch") { touches.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (touches.size === 2) { const [a, b] = [...touches.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), r: userR }; down = null; catDrag = null; document.body.classList.remove("dragging"); return; } }
    ptr.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1)); ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(hits)[0];
    if (hit && hit.object.userData.id === "__cat" && ray.ray.intersectPlane(floorPlane, floorPoint)) {
      catDrag = { pointerId: e.pointerId, dx: cat.position.x - floorPoint.x, dz: cat.position.z - floorPoint.z, moved: false };
      down = null; document.body.classList.add("dragging"); return;
    }
    down = { x: e.clientX, y: e.clientY, th: userTh, ph: userPh };
  });`,
    ],
    [
        `  addEventListener("pointercancel", e => { endTouch(e); down = null; document.body.classList.remove("dragging"); });`,
        `  addEventListener("pointercancel", e => { endTouch(e); down = null; catDrag = null; document.body.classList.remove("dragging"); });`,
    ],
    [
        `  addEventListener("pointerup", e => { const wasDrag = down && down.drag; down = null; document.body.classList.remove("dragging"); if (wasDrag || e.target !== canvas) return;
    ptr.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1)); ray.setFromCamera(ptr, camera); const h = ray.intersectObjects(hits)[0];
    if (h) { const id = h.object.userData.id; if (id === "__me") say(pick((SITE.avatar && SITE.avatar.lines) || ["你好呀～"])); else if (id === "__cat") petCat(); else goTo(id); } });`,
        `  addEventListener("pointerup", e => {
    if (catDrag && catDrag.pointerId === e.pointerId) {
      const moved = catDrag.moved; catDrag = null; document.body.classList.remove("dragging");
      if (moved) { cat.userData.happy = 1; say("呼噜… 这里更舒服", 2600, cat); } else petCat();
      return;
    }
    const wasDrag = down && down.drag; down = null; document.body.classList.remove("dragging"); if (wasDrag || e.target !== canvas) return;
    ptr.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1)); ray.setFromCamera(ptr, camera); const h = ray.intersectObjects(hits)[0];
    if (h) { const id = h.object.userData.id; if (id === "__me") say(pick((SITE.avatar && SITE.avatar.lines) || ["你好呀～"])); else if (id === "__cat") petCat(); else goTo(id); } });`,
    ],
    [
        `    c.head.rotation.z = Math.sin(t * .8) * .03 + c.happy * .07;`,
        `    c.head.rotation.z = Math.sin(t * .8) * .03 + c.happy * .07;
    cat.rotation.y = Math.atan2(-(camera.position.z - cat.position.z), camera.position.x - cat.position.x);`,
    ],
]

/**
 * 把成品页的两段内联脚本抽成外链文件。
 *
 * 生产静态托管统一开启 `script-src 'self'`（fx2 FE-15），而 3D home 成品把
 * 内容（window.SITE）和整个程序都放在内联 <script> 里；一旦托管平台不读取
 * `_headers` / 没重新加载 nginx 配置，内联脚本会被 CSP 全部拦截，首屏永远停在
 * 「正在布置房间…」0%。抽成 ./site-content.js / ./app.js 后，严格 CSP 下也能执行，
 * 不再依赖任何单页放行配置。
 */
function patchDownloadHandler(code) {
    const start = code.indexOf('$("#eddownload").onclick')
    const end = code.indexOf('$("#edcurrent")', start)
    if (start < 0 || end < 0) return code
    const handler = [
        '$("#eddownload").onclick = async () => { const o = parse(); if (!o) return; delete o.demo;',
        '    const json = JSON.stringify(o, null, 2).replace(/</g, "\\\\u003c");',
        '    let html = PRISTINE.replace(/<script id="site-content"[^>]*><\\/script>/, () => `<script id="site-content">\\nwindow.SITE = ${json};\\n<\\/script>`);',
        '    try { const src = await (await fetch("./app.js")).text(); html = html.replace(/<script src="\\.\\/app\\.js"><\\/script>/, () => `<script>\\n${src}\\n<\\/script>`); } catch (e) {}',
        '    html = html.replace(/<title>[\\s\\S]*?<\\/title>/, `<title>${esc((o.name ? o.name + " · " : "") + (o.brand || ""))}</title>`);',
        '    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = "index.html"; a.click(); toast("已下载 index.html，和图片视频放在同一个文件夹就能用"); };',
        '  ',
    ].join('\n')
    return code.slice(0, start) + handler + code.slice(end)
}

function externalizeInlineScripts(html) {
    const siteRe = /<script id="site-content">([\s\S]*?)<\/script>/
    const site = html.match(siteRe)
    if (site) {
        writeFileSync(join(dest, 'site-content.js'), site[1].trimStart())
        html = html.replace(siteRe, '<script id="site-content" src="./site-content.js"></script>')
    }

    const appRe = /<script>\s*"use strict";([\s\S]*?)<\/script>/
    const app = html.match(appRe)
    if (app) {
        writeFileSync(join(dest, 'app.js'), patchDownloadHandler(`"use strict";${app[1]}`))
        html = html.replace(appRe, '<script src="./app.js"></script>')
    } else if (existsSync(join(dest, 'app.js'))) {
        // 源目录缺失时会对现有副本重复执行：给旧版 app.js 补上下载成品的外链内联逻辑
        const code = readFileSync(join(dest, 'app.js'), 'utf8')
        if (code.includes('$("#eddownload").onclick = () =>')) writeFileSync(join(dest, 'app.js'), patchDownloadHandler(code))
    }

    if (!html.includes('src="./site-content.js"') || !html.includes('src="./app.js"')) {
        throw new Error('[sync-room3d] 内联脚本外链化失败，已中止')
    }
    return html
}

/**
 * 主角形象：严格参照「人物.png」的 3D 形象，整段函数源码放在 scripts/room3d-avatar.js，
 * 这里按注释头整体替换 buildAvatar（不依赖几十行精确文本，源目录缺失时对现有副本重复替换也幂等）。
 * 上面的 AVATAR_UPGRADE / CARTOON_AVATAR 仍需先执行：后续补丁（猫、行走、气泡）以它们的输出为锚点。
 */
const AVATAR_SOURCE = readFileSync(join(root, 'scripts', 'room3d-avatar.js'), 'utf8').trimEnd()
// 锚点用「函数后的下一个分节注释」而不是「睡觉的小猫」：本步执行时小猫尚未注入
const AVATAR_RE = /\/\* ---------- 主角：[^\n]*\*\/\nfunction buildAvatar\(K, cfg\) \{[\s\S]*?\n\}\n+(?=\/\* ---------- )/

function customizeBuiltPage() {
    if (!existsSync(indexFile)) return
    let html = readFileSync(indexFile, 'utf8')
    // 源目录缺失时（CI / 他人 clone）读到的就是已经外链化的副本，程序在 app.js 里，
    // 不能再对 HTML 执行只在源码副本上生效的逐段 patch，否则会找不到 buildAvatar 锚点。
    const externalPage = html.includes('src="./app.js"')

    if (!externalPage) {
        // 幂等还原：源目录缺失时会对 public/room-3d 现有副本反复 patch，
        // 若不清掉上一次注入，sceneVisible 会重复声明 → 整段 3D 脚本 SyntaxError，
        // 首屏 loader 永远停在 0%（部署环境「正在布置房间…」卡死的成因）。
        html = html.replace(/if \(document\.hidden \|\| !sceneVisible\) return;/, 'if (document.hidden) return;')
        html = html.replace(/\n[ \t]*(?:let|var) sceneVisible = true;[^\n]*/g, '')

        for (const [from, to] of [...SCENE_PATCHES, AVATAR_UPGRADE, ...CARTOON_AVATAR]) html = html.replace(from, to)
        // 参照「人物.png」的形象：整段替换 buildAvatar；找不到锚点直接报错，宁可不发也不发旧形象
        if (!AVATAR_RE.test(html)) throw new Error('[sync-room3d] 未找到 buildAvatar 锚点，已中止')
        html = html.replace(AVATAR_RE, `${AVATAR_SOURCE}\n\n`)
        // 猫的整段函数只注入一次；其余交互补丁每次尝试替换（已存在时 from 不再命中，天然幂等）
        if (!html.includes('function buildSleepingCat(')) html = html.replace(CAT_ADDON[0][0], CAT_ADDON[0][1])
        for (const [from, to] of CAT_ADDON.slice(1)) html = html.replace(from, to)
        for (const [from, to] of CAT_DRAG) html = html.replace(from, to)

        // 断言：可见性守卫只允许一处声明。宁可构建失败，也不把坏页面发出去。
        const decls = html.match(/(?:let|var) sceneVisible\b/g) ?? []
        if (decls.length > 1) {
            throw new Error(`[sync-room3d] sceneVisible 重复声明 ${decls.length} 次，已中止（避免 3D 首屏卡 0%）`)
        }
    }

    const scriptTag = '<script src="./walk.js" defer></script>'
    if (!html.includes(linkTag)) html = html.replace('</head>', `${linkTag}\n${scriptTag}\n</head>`)
    else if (!html.includes(scriptTag)) html = html.replace('</head>', `${scriptTag}\n</head>`)
    // Desktop-only pull cord. Separate assets survive every source sync.
    for (const tag of ['<link rel="stylesheet" href="./pull-light.css">', '<script src="./pull-light.js" defer></script>']) {
        if (!html.includes(tag)) html = html.replace('</head>', `${tag}\n</head>`)
    }
    html = externalizeInlineScripts(html)
    writeFileSync(indexFile, html)
}

if (!existsSync(join(src, 'index.html'))) {
    customizeBuiltPage()
    console.log('[sync-room3d] 源目录不存在，使用 public/room-3d 现有副本')
    process.exit(0)
}

mkdirSync(dest, { recursive: true })
copyFileSync(join(src, 'index.html'), join(dest, 'index.html'))
for (const name of ['vendor', 'media']) {
    const from = join(src, name)
    if (existsSync(from)) copyDir(from, join(dest, name))
}

customizeBuiltPage()
console.log('[sync-room3d] 已同步 3D 成品到 public/room-3d')
