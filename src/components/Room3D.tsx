import { useEffect, useState, type ReactNode } from 'react'
import { setHomeView } from '@/lib/homeView'

/**
 * 首页 3D 房间：全屏 iframe 原样加载 3D home 成品（public/room-3d/index.html）。
 *
 * 刻意不做「3D → React 重写」：用户要求成品保持原样，iframe 才能 100% 保留
 * 房间视角、点击飞入、主题切换等交互。加载态直接复用成品自带的 loader
 * （品牌 + 进度环 + 百分比），主站不再叠一层骨架，避免出现两套加载文案。
 * 本组件只负责一屏容器与加载失败兜底，不向 iframe 注入任何脚本。
 */
export function Room3D({ children }: { children?: ReactNode }) {
    const [loaded, setLoaded] = useState(false)
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        if (loaded || failed) return
        // 首次访问要下载 3D 运行时，慢网可能远超 10s，兜底放宽到 30s，
        // 避免把正在加载的 iframe 误判为失败并卸载
        const timer = window.setTimeout(() => setFailed(true), 30000)
        return () => window.clearTimeout(timer)
    }, [loaded, failed])

    return (
        <section
            id="top"
            aria-label="3D 房间"
            className="relative -mt-[88px] h-[100svh] w-full overflow-hidden bg-cream"
        >
            {failed ? (
                <div className="absolute inset-0 grid place-items-center px-6">
                    <div className="max-w-sm rounded-2xl border-1.5 border-ink bg-cream p-5 text-center shadow-hard-sm">
                        <p className="text-[13px] font-semibold">3D 房间没有加载成功</p>
                        <p className="mt-1.5 text-[11.5px] leading-relaxed text-ink/50">
                            可能是网络或浏览器 WebGL 限制。可以先用文字版浏览首页。
                        </p>
                        <button type="button" onClick={() => setHomeView('text')} className="btn-ink mt-4 !py-2 !text-[12px]">
                            切换到文字版
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    <iframe
                        src="/room-3d/index.html"
                        title="3D 房间 · 魏云潇的 AI 工作室"
                        className="h-full w-full border-0 bg-[#F6F0E8]"
                        onLoad={() => setLoaded(true)}
                        onError={() => setFailed(true)}
                    />
                    {children}
                </>
            )}
        </section>
    )
}