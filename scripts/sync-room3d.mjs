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
    [
        'const clock = new T.Clock(); let frame = 0, blinkAt = 2;',
        'const clock = new T.Clock(); let frame = 0, blinkAt = 2;\n  let sceneVisible = true; try { addEventListener("message", e => { if (e.data && e.data.type === "room:visibility") sceneVisible = e.data.visible !== false; }); } catch (err) {}',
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
    // 滚轮默认交给页面滚动，按住 Ctrl / ⌘ 才缩放房子，避免「往下滑却一直在缩房子」
    [
        'canvas.addEventListener("wheel", e => {\n    if (focusId || openId) return;',
        'canvas.addEventListener("wheel", e => {\n    if (!(e.ctrlKey || e.metaKey)) return;\n    if (focusId || openId) return;',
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
]

function customizeBuiltPage() {
    if (!existsSync(indexFile)) return
    let html = readFileSync(indexFile, 'utf8')
    for (const [from, to] of SCENE_PATCHES) html = html.replace(from, to)
    if (!html.includes(linkTag)) html = html.replace('</head>', `${linkTag}\n</head>`)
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