/*
 * 3D 首屏的小人行走控制（由 sync-room3d.mjs 注入，不修改 3D home 源目录）。
 *
 * 能力：
 *   1. 点击地板 → A* 寻路 + 视线平滑 → 沿路径行走；
 *   2. W/A/S/D 与 ↑/↓/←/→ → 相机相对方向移动，分轴碰撞检测；
 *   3. 移动端虚拟摇杆 → 死区 + 方向归一化；
 *   4. 房间物体详情弹窗打开时 → 人物暂停，避免背景乱走。
 *
 * 依赖成品脚本暴露的 window.__ROOM_WALK_CTX（T / camera / canvas / av / avHit / hits / items / cam）。
 * 每帧由主循环调用 tick(dt, t)，所以不需要自己开 rAF。
 */
; (function () {
    'use strict'

    var C = null
    var wait = setInterval(function () {
        C = window.__ROOM_WALK_CTX
        if (C && C.av && C.T) {
            clearInterval(wait)
            init()
        }
    }, 100)

    var CELL = 0.25
    var RADIUS = 0.3
    var SPEED = 1.9
    var minX = -5, maxX = 5, minZ = -5, maxZ = 5
    var nx = 41, nz = 41
    var blocked = null
    var path = null
    var moving = false
    var phase = 0
    var keys = {}
    var joy = { x: 0, y: 0, active: false }
    var tap = null

    // 点击波纹：三层彩虹环由内向外依次扩散，只播一遍。
    // 环是 walk.js 用 canvas 预渲染好的位图（conic-gradient + mask 放大时每帧重算栅格，
    // 实测会掉 130ms 级长帧）；容器常驻复用，点击只改坐标并重启动画，不新建 DOM、不循环。
    var rippleWrap = null
    var rippleImgs = []
    var ripplePre = []

    function buildRippleImage(k) {
        var S = 160
        var cv = document.createElement('canvas')
        cv.width = S; cv.height = S
        var ctx = cv.getContext('2d')
        if (!ctx) return ''
        var cx = S / 2, cy = S / 2, rad = S / 2 - S * 0.09, steps = 90
        ctx.lineWidth = S * 0.082
        for (var i = 0; i < steps; i++) {
            var a0 = (i / steps) * Math.PI * 2
            var a1 = ((i + 1.25) / steps) * Math.PI * 2
            ctx.beginPath()
            ctx.arc(cx, cy, rad, a0, a1)
            ctx.strokeStyle = 'hsl(' + Math.round((i / steps) * 360 + k * 36) + ',92%,64%)'
            ctx.stroke()
        }
        var url = cv.toDataURL('image/png')
        try { var im = new Image(); im.src = url; ripplePre.push(im) } catch (e) {}
        return url
    }

    // 分帧预生成三张图：一次性画三张会占主线程几十毫秒，拆到空闲帧里做，点击时零成本
    function primeRippleImages() {
        var k = 0
        var step = function () {
            if (k > 2) return
            if (!rippleImgs[k]) rippleImgs[k] = buildRippleImage(k)
            k++
            if (k < 3) idle(step)
        }
        idle(step)
    }

    function idle(fn) {
        if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 1200 })
        else setTimeout(fn, 160)
    }

    function spawnRipple(x, y) {
        var fresh = false
        for (var m = 0; m < 3; m++) {
            if (rippleImgs[m] === undefined) rippleImgs[m] = buildRippleImage(m)
        }
        if (!rippleWrap || !rippleWrap.parentNode) {
            rippleWrap = document.createElement('div')
            rippleWrap.className = 'ripple-fx'
            for (var n = 0; n < 3; n++) {
                var ring = document.createElement('i')
                ring.style.setProperty('--ripple-img', 'url("' + rippleImgs[n] + '")')
                rippleWrap.appendChild(ring)
            }
            document.body.appendChild(rippleWrap)
            fresh = true
        }
        rippleWrap.style.left = x + 'px'
        rippleWrap.style.top = y + 'px'
        if (fresh) return
        // 复用同一容器时手动重启一次动画（播完停在透明帧，不会自动循环）
        var anims = rippleWrap.getAnimations ? rippleWrap.getAnimations({ subtree: true }) : []
        for (var a = 0; a < anims.length; a++) {
            try { anims[a].cancel(); anims[a].play() } catch (e) {}
        }
    }

    function init() {
        buildGrid()
        bindKeyboard()
        bindCanvasClick()
        buildJoystick()
        primeRippleImages()
        window.__ROOM_WALK = { tick: tick, isMoving: function () { return moving } }
    }

    /* ------------------------------ 导航网格 ------------------------------ */

    function buildGrid() {
        nx = Math.round((maxX - minX) / CELL) + 1
        nz = Math.round((maxZ - minZ) / CELL) + 1
        blocked = new Uint8Array(nx * nz)
        var boxes = []
        var T = C.T
        Object.keys(C.items).forEach(function (k) {
            var obj = C.items[k].s.obj
            if (!obj) return
            var bb = new T.Box3().setFromObject(obj)
            if (!isFinite(bb.min.x) || !isFinite(bb.max.x)) return
            // 地毯、贴地薄片不构成障碍
            if (bb.max.y < 0.22) return
            var pad = RADIUS + 0.06
            boxes.push([bb.min.x - pad, bb.min.z - pad, bb.max.x + pad, bb.max.z + pad])
        })
        for (var j = 0; j < nz; j++) {
            for (var i = 0; i < nx; i++) {
                var x = minX + i * CELL, z = minZ + j * CELL
                var bad = x < minX + RADIUS || x > maxX - RADIUS || z < minZ + RADIUS || z > maxZ - RADIUS
                if (!bad) {
                    for (var b = 0; b < boxes.length; b++) {
                        var box = boxes[b]
                        if (x >= box[0] && x <= box[2] && z >= box[1] && z <= box[3]) { bad = true; break }
                    }
                }
                if (bad) blocked[index(i, j)] = 1
            }
        }
    }

    function index(i, j) { return j * nx + i }
    function inside(i, j) { return i >= 0 && j >= 0 && i < nx && j < nz }
    function toCell(x, z) {
        return [Math.round((x - minX) / CELL), Math.round((z - minZ) / CELL)]
    }
    function cellCenter(i, j) { return [minX + i * CELL, minZ + j * CELL] }

    function cellBlocked(i, j) {
        if (!inside(i, j)) return true
        return blocked[index(i, j)] === 1
    }

    function freeAt(x, z) {
        if (x < minX + RADIUS || x > maxX - RADIUS || z < minZ + RADIUS || z > maxZ - RADIUS) return false
        var c = toCell(x, z)
        return !cellBlocked(c[0], c[1])
    }

    function canStand(x, z) {
        if (!freeAt(x, z)) return false
        var r = RADIUS * 0.9
        return freeAt(x + r, z) && freeAt(x - r, z) && freeAt(x, z + r) && freeAt(x, z - r)
    }

    function nearestFree(gi, gj, span) {
        for (var ring = 0; ring <= span; ring++) {
            for (var dj = -ring; dj <= ring; dj++) {
                for (var di = -ring; di <= ring; di++) {
                    if (Math.max(Math.abs(di), Math.abs(dj)) !== ring) continue
                    var i = gi + di, j = gj + dj
                    if (inside(i, j) && !cellBlocked(i, j)) return [i, j]
                }
            }
        }
        return null
    }

    /* A*：8 邻接，斜向要求两侧都可走，避免穿家具角 */
    function findPath(sx, sz, tx, tz) {
        var s = toCell(sx, sz)
        var g = toCell(tx, tz)
        if (!inside(s[0], s[1]) || cellBlocked(s[0], s[1])) return null
        var goal = inside(g[0], g[1]) && !cellBlocked(g[0], g[1]) ? g : nearestFree(g[0], g[1], 6)
        if (!goal) return null
        var total = nx * nz
        var open = [s[0] + s[1] * nx]
        var came = new Int32Array(total).fill(-1)
        var cost = new Float32Array(total).fill(Infinity)
        var start = s[0] + s[1] * nx
        var end = goal[0] + goal[1] * nx
        cost[start] = 0
        var closed = new Uint8Array(total)
        var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]

        while (open.length) {
            var best = 0
            var bestF = Infinity
            for (var oi = 0; oi < open.length; oi++) {
                var node = open[oi]
                var ni = node % nx, nj = (node - ni) / nx
                var h = Math.hypot(goal[0] - ni, goal[1] - nj)
                var f = cost[node] + h
                if (f < bestF) { bestF = f; best = oi }
            }
            var cur = open.splice(best, 1)[0]
            if (cur === end) break
            if (closed[cur]) continue
            closed[cur] = 1
            var ci = cur % nx, cj = (cur - ci) / nx
            for (var d = 0; d < dirs.length; d++) {
                var di = dirs[d][0], dj = dirs[d][1]
                var ti = ci + di, tj = cj + dj
                if (!inside(ti, tj) || cellBlocked(ti, tj)) continue
                if (di && dj && (cellBlocked(ci + di, cj) || cellBlocked(ci, cj + dj))) continue
                var t = ti + tj * nx
                var step = di && dj ? 1.4142 : 1
                if (cost[cur] + step < cost[t]) {
                    cost[t] = cost[cur] + step
                    came[t] = cur
                    if (!closed[t]) open.push(t)
                }
            }
        }
        if (came[end] === -1 && end !== start) return null
        var cells = []
        var walk = end
        while (walk !== -1) {
            var wi = walk % nx
            cells.push(cellCenter(wi, (walk - wi) / nx))
            if (walk === start) break
            walk = came[walk]
        }
        cells.reverse()
        return smooth(cells)
    }

    function lineClear(a, b) {
        var d = Math.hypot(b[0] - a[0], b[1] - a[1])
        var n = Math.max(1, Math.ceil(d / 0.12))
        for (var k = 1; k <= n; k++) {
            var t = k / n
            if (!canStand(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) return false
        }
        return true
    }

    /* 视线剪枝：从当前点尽量直达更远的路径点，走起来更顺 */
    function smooth(pts) {
        if (pts.length < 3) return pts
        var out = [pts[0]]
        var i = 0
        while (i < pts.length - 1) {
            var j = pts.length - 1
            while (j > i + 1 && !lineClear(pts[i], pts[j])) j--
            out.push(pts[j])
            i = j
        }
        return out
    }

    /* ------------------------------ 交互输入 ------------------------------ */

    function bindKeyboard() {
        // WASD 与方向键等价：都映射成相机相对方向，W/↑ 前、S/↓ 后、A/← 左、D/→ 右
        var KEYMAP = { w: 'w', a: 'a', s: 's', d: 'd', arrowup: 'w', arrowleft: 'a', arrowdown: 's', arrowright: 'd' }
        window.addEventListener('keydown', function (e) {
            var tag = (e.target && e.target.tagName || '').toLowerCase()
            if (tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return
            var k = KEYMAP[e.key && e.key.toLowerCase()]
            if (!k) return
            keys[k] = true
            path = null
            e.preventDefault()
        })
        window.addEventListener('keyup', function (e) {
            var k = KEYMAP[e.key && e.key.toLowerCase()]
            if (!k) return
            keys[k] = false
        })
        window.addEventListener('blur', function () { keys = {} })
    }

    function bindCanvasClick() {
        var canvas = C.canvas
        canvas.addEventListener('pointerdown', function (e) {
            if (e.pointerType === 'touch' && joy.active) return
            tap = { x: e.clientX, y: e.clientY, t: performance.now() }
        })
        canvas.addEventListener('pointerup', function (e) {
            if (!tap) return
            var d = Math.hypot(e.clientX - tap.x, e.clientY - tap.y)
            var quick = performance.now() - tap.t < 450
            tap = null
            if (d > 6 || !quick) return
            // 确认是一次点击（非拖拽）后立刻在触点显示波纹：无论命中物体还是地板都有反馈
            spawnRipple(e.clientX, e.clientY)
            var T = C.T
            var ray = new T.Raycaster()
            var pt = new T.Vector2()
            pt.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight * 2 - 1))
            ray.setFromCamera(pt, C.camera)
            if (ray.intersectObjects(C.hits, false).length) return
            var hitPoint = new T.Vector3()
            if (!ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), hitPoint)) return
            walkTo(hitPoint.x, hitPoint.z)
        })
    }

    function walkTo(x, z) {
        var from = C.av.position
        var pts = findPath(from.x, from.z, x, z)
        if (!pts || pts.length < 2) { path = null; return false }
        path = pts.slice(1)
        return true
    }

    function buildJoystick() {
        var el = document.createElement('div')
        el.id = 'joy'
        el.innerHTML = '<div class="joy-ring"><span class="joy-knob"></span></div>'
        document.body.appendChild(el)
        var knob = el.querySelector('.joy-knob')
        var pointerId = null
        var cx = 0, cy = 0
        var R = 54
        var DEAD = 0.16

        function setKnob(dx, dy) {
            knob.style.transform = 'translate(' + dx * R + 'px,' + dy * R + 'px)'
        }
        function update(e) {
            var dx = (e.clientX - cx) / R
            var dy = (e.clientY - cy) / R
            var m = Math.hypot(dx, dy)
            if (m > 1) { dx /= m; dy /= m; m = 1 }
            if (m < DEAD) { joy.x = 0; joy.y = 0; setKnob(0, 0); return }
            joy.x = dx
            joy.y = dy
            setKnob(dx, dy)
        }
        function end() {
            pointerId = null
            joy.active = false
            joy.x = 0
            joy.y = 0
            setKnob(0, 0)
        }
        el.addEventListener('pointerdown', function (e) {
            e.preventDefault()
            e.stopPropagation()
            var r = el.getBoundingClientRect()
            cx = r.left + r.width / 2
            cy = r.top + r.height / 2
            pointerId = e.pointerId
            joy.active = true
            path = null
            try { el.setPointerCapture(pointerId) } catch (err) { }
            update(e)
        })
        el.addEventListener('pointermove', function (e) {
            if (pointerId === null || e.pointerId !== pointerId) return
            e.preventDefault()
            update(e)
        })
        el.addEventListener('pointerup', end)
        el.addEventListener('pointercancel', end)
        el.addEventListener('pointerleave', function (e) { if (pointerId === e.pointerId) end() })
    }

    /* ------------------------------ 每帧推进 ------------------------------ */

    function tick(dt, t) {
        if (!C || !C.av) return
        // 房间物体详情弹窗打开时停住人物：读者看内容时背景人物不再走动
        if (document.body.classList.contains('popen')) {
            keys = {}
            path = null
            moving = false
            relax(dt)
            return
        }
        var th = C.cam.th
        var fwdX = -Math.sin(th), fwdZ = -Math.cos(th)
        var rightX = Math.cos(th), rightZ = -Math.sin(th)
        var dx = 0, dz = 0

        if (joy.active && (Math.abs(joy.x) > 0 || Math.abs(joy.y) > 0)) {
            dx = rightX * joy.x + fwdX * -joy.y
            dz = rightZ * joy.x + fwdZ * -joy.y
        } else {
            var kx = (keys.d ? 1 : 0) - (keys.a ? 1 : 0)
            var kz = (keys.w ? 1 : 0) - (keys.s ? 1 : 0)
            if (kx || kz) {
                dx = rightX * kx + fwdX * kz
                dz = rightZ * kx + fwdZ * kz
            }
        }

        var len = Math.hypot(dx, dz)
        if (len > 0.001) {
            path = null
            dx /= len
            dz /= len
        } else if (path && path.length) {
            var target = path[0]
            var px = target[0] - C.av.position.x
            var pz = target[1] - C.av.position.z
            var pd = Math.hypot(px, pz)
            if (pd < 0.16) {
                path.shift()
                if (!path.length) { moving = false; relax(dt); return }
                target = path[0]
                px = target[0] - C.av.position.x
                pz = target[1] - C.av.position.z
                pd = Math.hypot(px, pz)
            }
            if (pd > 0.001) { dx = px / pd; dz = pz / pd; len = 1 }
        }

        if (len > 0.001) {
            var step = SPEED * dt
            var ox = C.av.position.x, oz = C.av.position.z
            var moved = false
            var nextX = ox + dx * step
            if (canStand(nextX, oz)) { C.av.position.x = nextX; ox = nextX; moved = true }
            var nextZ = oz + dz * step
            if (canStand(ox, nextZ)) { C.av.position.z = nextZ; moved = true }
            if (moved) {
                moving = true
                phase += step * 6.4
                var u = C.av.userData
                var swing = Math.sin(phase)
                if (u) {
                    if (u.legs) { u.legs[0].rotation.x = swing * 0.62; u.legs[1].rotation.x = -swing * 0.62 }
                    if (u.arms) { u.arms[0].rotation.x = -swing * 0.5; u.arms[1].rotation.x = swing * 0.5 }
                    u.body.position.y = Math.abs(swing) * 0.05
                }
                C.av.rotation.y = Math.atan2(dx, dz)
                C.avHit.position.set(C.av.position.x, 1.4, C.av.position.z)
            } else if (!len /* 输入 */) {
                path = null
                moving = false
                relax(dt)
            } else {
                // 键盘推墙：保持朝向，不做位移
                C.av.rotation.y = Math.atan2(dx, dz)
                moving = false
                relax(dt)
            }
            return
        }

        moving = false
        relax(dt)
    }

    /* 停下时把腿收回中立位（手臂与身体由成品 idle 动画接管） */
    function relax(dt) {
        var u = C.av && C.av.userData
        if (!u) return
        var k = Math.min(1, dt * 10)
        if (u.legs) u.legs.forEach(function (l) { l.rotation.x += (0 - l.rotation.x) * k })
    }
})()