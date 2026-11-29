import { useEffect, useRef, useState, type ReactNode } from 'react'

/**
 * 首页 3D 房间：全屏 iframe 原样加载 3D home 成品（public/room-3d/index.html）。
 *
 * 刻意不做「3D → React 重写」：用户要求成品保持原样，iframe 才能 100% 保留
 * 房间视角、点击飞入、主题切换等交互。加载态直接复用成品自带的 loader
 * （品牌 + 进度环 + 百分比），主站不再叠一层骨架，避免出现两套加载文案。
 *
 * 性能：iframe 滑出视口后用 IntersectionObserver 通知内部暂停 WebGL 渲染循环，
 * 回到视口再恢复。避免离屏仍满负荷渲染拖慢首页滚动（下滑后上滑卡顿）。
 */
export function Room3D({ children }: { children?: ReactNode }) {
    const [loaded, setLoaded] = useState(false)
    const [failed, setFailed] = useState(false)
    const [staticMode, setStaticMode] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    const [attempt, setAttempt] = useState(0)
    const iframeRef = useRef<HTMLIFrameElement | null>(null)
    useEffect(() => {
        const receive = (e: MessageEvent) => {
            if (e.origin !== window.location.origin || e.source !== iframeRef.current?.contentWindow) return
            if (e.data?.type === 'room:ready') setLoaded(true)
            if (e.data?.type === 'room:error') setFailed(true)
        }
        window.addEventListener('message', receive)
        return () => window.removeEventListener('message', receive)
    }, [])

    useEffect(() => {
        if (loaded || failed) return
        // 首次访问要下载 3D 运行时，慢网 / 低端机可能远超 30s；兜底放宽到 60s，
        // 避免把仍在加载的 iframe 误判为失败并整块卸载
        const timer = window.setTimeout(() => setFailed(true), 60000)
        return () => window.clearTimeout(timer)
    }, [loaded, failed])

    // iframe 进入 / 离开视口时通知内部暂停 / 恢复 3D 渲染
    useEffect(() => {
        const el = iframeRef.current
        if (!el || !loaded) return
        const notify = (visible: boolean) => {
            try { el.contentWindow?.postMessage({ type: 'room:visibility', visible }, '*') } catch { /* 跨域兜底 */ }
        }
        // 首帧先同步一次当前可见状态
        const rect = el.getBoundingClientRect()
        notify(rect.bottom > 0 && rect.top < window.innerHeight)
        const io = new IntersectionObserver((entries) => {
            const e = entries[0]
            if (e) notify(e.isIntersecting)
        }, { threshold: 0 })
        io.observe(el)
        return () => io.disconnect()
    }, [loaded])

    return (
        <section
            id="top"
            aria-label="3D 房间"
            className="relative -mt-[88px] h-[100svh] w-full overflow-hidden bg-cream"
        >
            {failed || staticMode ? (
                <div className="absolute inset-0 grid place-items-center px-6">
                    <div className="max-w-sm rounded-2xl border-1.5 border-ink bg-cream p-5 text-center shadow-hard-sm">
                        <p className="text-[13px] font-semibold">晓叶的 AI 工作室 · 静态浏览</p>
                        <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink/50">
                            可以继续阅读个人简介、精选项目与技能，也可以主动加载 3D 房间。
                        </p>
                        <a href="#projects" className="block mt-4">浏览精选项目</a>
                        <button type="button" onClick={() => { setFailed(false); setStaticMode(false); setLoaded(false); setAttempt((a) => a + 1) }} className="btn-ink mt-4 !py-2 !text-[12px]">
                            重新加载
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    <iframe
                        key={attempt}
                        ref={iframeRef}
                        src="/room-3d/index.html"
                        title="3D 房间 · 魏云潇的 AI 工作室"
                        className="h-full w-full border-0 bg-[#F6F0E8]"
                        onError={() => setFailed(true)}
                    />
                    <button onClick={() => setStaticMode(true)} className="absolute bottom-6 right-6 rounded-lg bg-cream px-3 py-2 text-sm">静态浏览</button>
                    {children}
                </>
            )}
        </section>
    )
}
