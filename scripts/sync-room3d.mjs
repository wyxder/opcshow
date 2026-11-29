/**
 * 把 3D home 的成品页面同步到 public/room-3d（首页 iframe 原样加载）。
 *
 * 约定：
 *   · 源头 `3D home/3d-room-website-main/我的网站/my-site` 只读，绝不修改；
 *   · 同步副本提交进仓库，源目录不存在（CI / 他人 clone）时跳过，直接用现有副本；
 *   · 成品是单文件 index.html + vendor/three.min.js，无构建步骤。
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
    // 桌面滚轮：鼠标悬停在房间物体上时直接上下滚动缩放房子（不需要 Ctrl / ⌘），
    // 缩到边界后不再拦截，滚动交还页面；鼠标不在房子上时保持正常页面滚动。
    [
        'canvas.addEventListener("wheel", e => {\n    if (focusId || openId) return; // 聚焦详情 / 面板打开时交给面板自己滚',
        'canvas.addEventListener("wheel", e => {\n    if (focusId || openId) return; // 聚焦详情 / 面板打开时交给面板自己滚\n    if (!hoverId) return; // 鼠标不在房子 / 房间物体上时保持页面滚动',
    ],
    // 迁移旧副本：之前要求按住 Ctrl / ⌘ 才缩放，这里去掉限制并补上悬停判断
    [
        'canvas.addEventListener("wheel", e => {\n    if (!(e.ctrlKey || e.metaKey)) return;\n    if (focusId || openId) return; // 聚焦详情 / 面板打开时交给面板自己滚',
        'canvas.addEventListener("wheel", e => {\n    if (focusId || openId) return; // 聚焦详情 / 面板打开时交给面板自己滚\n    if (!hoverId) return; // 鼠标不在房子 / 房间物体上时保持页面滚动',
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
    // 每天 20:00 自动切夜晚、06:00 自动切回白天；手动切换会覆盖到下一个时段边界，
    // override 存 localStorage，iframe 换主题重载后仍然尊重手动选择。
    [
        '  try{parent.postMessage({type:"room:night",on:document.body.classList.contains("night")},"*")}catch(e){}\n  addEventListener("message", e => { const d = e && e.data; if (!d) return;',
        '  try{parent.postMessage({type:"room:night",on:document.body.classList.contains("night")},"*")}catch(e){}\n' +
        '  (function () {\n' +
        '    var KEY = "site3d-auto-night-until", until = 0; try { until = +localStorage.getItem(KEY) || 0; } catch (e) {}\n' +
        '    function nextBoundary(t) { var d = new Date(t), y = d.getFullYear(), m = d.getMonth(), day = d.getDate(); var six = new Date(y, m, day, 6, 0, 0, 0).getTime(), twenty = new Date(y, m, day, 20, 0, 0, 0).getTime(); if (t < six) return six; if (t < twenty) return twenty; return new Date(y, m, day + 1, 6, 0, 0, 0).getTime(); }\n' +
        '    function wantNight(t) { var h = new Date(t).getHours(); return h >= 20 || h < 6; }\n' +
        '    $("#daynight").addEventListener("click", function () { until = nextBoundary(Date.now()); try { localStorage.setItem(KEY, String(until)); } catch (e) {} });\n' +
        '    function tick() { if (Date.now() < until) return; if (wantNight(Date.now()) !== document.body.classList.contains("night")) $("#daynight").click(); }\n' +
        '    tick(); setInterval(tick, 30000);\n' +
        '  })();\n' +
        '  addEventListener("message", e => { const d = e && e.data; if (!d) return;',
    ],
]

function customizeBuiltPage() {
    if (!existsSync(indexFile)) return
    let html = readFileSync(indexFile, 'utf8')
    // Rehydrate our generated scripts before applying the existing idempotent patches.
    html = html.replace(/<script([^>]*) src="\.\/room-inline-(\d+)\.js"><\/script>/g, (tag, attrs, n) => {
        const file = join(dest, `room-inline-${n}.js`)
        return existsSync(file) ? `<script${attrs}>${readFileSync(file, 'utf8')}</script>` : tag
    })

    // 幂等还原：源目录缺失时会对 public/room-3d 现有副本反复 patch，
    // 若不清掉上一次注入，sceneVisible 会重复声明 → 整段 3D 脚本 SyntaxError，
    // 首屏 loader 永远停在 0%（部署环境「正在布置房间…」卡死的成因）。
    html = html.replace(/if \(document\.hidden \|\| !sceneVisible\) return;/, 'if (document.hidden) return;')
    html = html.replace(/\n[ \t]*(?:let|var) sceneVisible = true;[^\n]*/g, '')

    for (const [from, to] of SCENE_PATCHES) html = html.replace(from, to)

    // 断言：可见性守卫只允许一处声明。宁可构建失败，也不把坏页面发出去。
    const decls = html.match(/(?:let|var) sceneVisible\b/g) ?? []
    if (decls.length > 1) {
        throw new Error(`[sync-room3d] sceneVisible 重复声明 ${decls.length} 次，已中止（避免 3D 首屏卡 0%）`)
    }

    const scriptTag = '<script src="./walk.js" defer></script>'
    if (!html.includes(linkTag)) html = html.replace('</head>', `${linkTag}\n${scriptTag}\n</head>`)
    else if (!html.includes(scriptTag)) html = html.replace('</head>', `${scriptTag}\n</head>`)
    html = html.replaceAll(' parent.postMessage({type:"room:ready"}, location.origin);', '')
    html = html.replaceAll('e => { if (e.data && e.data.type', 'e => { if (e.origin !== location.origin || e.source !== parent) return; if (e.data && e.data.type').replaceAll('e => { const d = e && e.data;', 'e => { if (e.origin !== location.origin || e.source !== parent) return; const d = e && e.data;')
    html = html.replaceAll('LOADER.done();', 'LOADER.done(); parent.postMessage({type:"room:ready"}, location.origin);')
    html = html.replaceAll('e => { const d = e && e.data;', 'e => { if (e.origin !== location.origin || e.source !== parent) return; const d = e && e.data;')
    let scriptIndex = 0
    html = html.replaceAll('add(["https://fonts.googleapis.cn", "https://fonts.googleapis.com"]);', '/* 使用系统字体，避免依赖外部字体服务。 */')
    html = html.replace(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g, (_tag, attrs, code) => {
        const name = `room-inline-${scriptIndex++}.js`
        writeFileSync(join(dest, name), code)
        return `<script${attrs} src="./${name}"></script>`
    })
    writeFileSync(indexFile, html)
}

if (process.env.ROOM3D_USE_COPY === '1' || !existsSync(join(src, 'index.html'))) {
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
