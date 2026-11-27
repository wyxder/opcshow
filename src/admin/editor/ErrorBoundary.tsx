import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * 编辑器内核兜底（design P3-7）。
 * React 错误边界捕获不到 Promise 拒绝，因此 SourcePane 的 import().catch 也会走 onFatal。
 */
type Props = {
    children: ReactNode
    value: string
    onChange: (value: string) => void
    disabled?: boolean
    onReset?: () => void
}

type State = { failed: boolean; message: string }

export class EditorErrorBoundary extends Component<Props, State> {
    state: State = { failed: false, message: '' }

    static getDerivedStateFromError(error: unknown): State {
        return { failed: true, message: (error as Error)?.message ?? '未知错误' }
    }

    componentDidCatch(error: unknown, info: ErrorInfo) {
        console.error('[editor] 编辑器内核异常', error, info.componentStack)
    }

    private reset = () => {
        this.setState({ failed: false, message: '' })
        this.props.onReset?.()
    }

    render() {
        if (!this.state.failed) return this.props.children

        return (
            <div className="flex h-full min-h-0 flex-col">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ink/15 bg-coral/10 px-3 py-2">
                    <p className="text-[11px] text-ink/70">编辑器内核异常，已切换为纯文本模式</p>
                    <button onClick={this.reset} className="rounded-full border-1.5 border-ink px-2.5 py-1 text-[10.5px] hover:bg-lime/30">
                        重试加载
                    </button>
                </div>
                <textarea
                    value={this.props.value}
                    disabled={this.props.disabled}
                    onChange={(e) => this.props.onChange(e.target.value)}
                    spellCheck={false}
                    className="h-full w-full resize-none bg-surface p-3 font-mono text-[12px] leading-relaxed text-ink outline-none"
                    aria-label="纯文本降级编辑区"
                />
                {this.state.message && <p className="border-t border-ink/15 px-3 py-1 font-mono text-[10px] text-ink/40">{this.state.message}</p>}
            </div>
        )
    }
}