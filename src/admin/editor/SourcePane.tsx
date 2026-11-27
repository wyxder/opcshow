import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'

/**
 * CodeMirror 6 源码面板（design P3-2）。
 *
 * 所有 @codemirror/* 都在 effect 内动态 import：编辑器内核只在打开抽屉后加载，
 * 且 markdown({ codeLanguages: [] }) 不拖入 language-data。
 */

export type SourcePaneHandle = {
    insertAtCursor: (text: string) => void
    wrapSelection: (before: string, after: string) => void
    getSelection: () => string
    focus: () => void
}

type Props = {
    value: string
    onChange: (value: string) => void
    onFiles?: (files: File[]) => void
    disabled?: boolean
    onFatal?: (error: unknown) => void
}

type CmModules = {
    state: typeof import('@codemirror/state')
    view: typeof import('@codemirror/view')
    commands: typeof import('@codemirror/commands')
    language: typeof import('@codemirror/language')
    markdown: typeof import('@codemirror/lang-markdown')
}

const THEME = {
    '&': {
        height: '100%',
        backgroundColor: 'rgb(var(--c-surface))',
        color: 'rgb(var(--c-ink))',
        fontSize: '13px',
    },
    '.cm-scroller': { fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace", lineHeight: '1.75' },
    '.cm-content': { padding: '14px 0', caretColor: 'rgb(var(--c-ink))' },
    '.cm-line': { padding: '0 14px 0 8px' },
    '.cm-gutters': {
        backgroundColor: 'rgb(var(--c-surface-2))',
        color: 'rgb(var(--c-ink-mute))',
        borderRight: '1px solid rgb(var(--c-ink) / 0.16)',
    },
    '.cm-activeLine': { backgroundColor: 'rgb(var(--c-lime) / 0.12)' },
    '.cm-activeLineGutter': { backgroundColor: 'rgb(var(--c-lime) / 0.22)', color: 'rgb(var(--c-ink))' },
    '.cm-selectionBackground, &.cm-focused .cm-selectionBackground': { backgroundColor: 'rgb(var(--c-lime) / 0.28)' },
    '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'rgb(var(--c-ink))' },
    '&.cm-focused': { outline: 'none' },
}

function filesFromClipboard(event: ClipboardEvent): File[] {
    return Array.from(event.clipboardData?.files ?? [])
}

export const SourcePane = forwardRef<SourcePaneHandle, Props>(function SourcePane(
    { value, onChange, onFiles, disabled, onFatal },
    ref,
) {
    const host = useRef<HTMLDivElement>(null)
    const viewRef = useRef<import('@codemirror/view').EditorView | null>(null)
    const onChangeRef = useRef(onChange)
    const onFilesRef = useRef(onFiles)
    const lastValue = useRef(value)
    const [failed, setFailed] = useState(false)

    onChangeRef.current = onChange
    onFilesRef.current = onFiles

    useImperativeHandle(
        ref,
        () => ({
            insertAtCursor(text: string) {
                const view = viewRef.current
                if (!view) return
                const { from, to } = view.state.selection.main
                view.dispatch({
                    changes: { from, to, insert: text },
                    selection: { anchor: from + text.length },
                })
                view.focus()
            },
            wrapSelection(before: string, after: string) {
                const view = viewRef.current
                if (!view) return
                const { from, to } = view.state.selection.main
                const selected = view.state.sliceDoc(from, to)
                const insert = `${before}${selected}${after}`
                view.dispatch({
                    changes: { from, to, insert },
                    selection: { anchor: from + before.length, head: from + before.length + selected.length },
                })
                view.focus()
            },
            getSelection: () => {
                const view = viewRef.current
                if (!view) return ''
                const { from, to } = view.state.selection.main
                return view.state.sliceDoc(from, to)
            },
            focus: () => viewRef.current?.focus(),
        }),
        [],
    )

    useEffect(() => {
        let alive = true
        let destroyed = false

        void Promise.all([
            import('@codemirror/state'),
            import('@codemirror/view'),
            import('@codemirror/commands'),
            import('@codemirror/language'),
            import('@codemirror/lang-markdown'),
        ])
            .then(([state, view, commands, language, markdown]) => {
                if (!alive || !host.current) return
                const mods: CmModules = { state, view, commands, language, markdown }

                const insertTab = (target: import('@codemirror/view').EditorView) => {
                    target.dispatch(target.state.replaceSelection('  '))
                    return true
                }

                const instance = new mods.view.EditorView({
                    state: mods.state.EditorState.create({
                        doc: lastValue.current,
                        extensions: [
                            mods.state.EditorState.tabSize.of(2),
                            mods.view.lineNumbers(),
                            mods.view.highlightActiveLine(),
                            mods.view.highlightActiveLineGutter(),
                            mods.view.drawSelection(),
                            mods.commands.history(),
                            mods.language.syntaxHighlighting(mods.language.defaultHighlightStyle),
                            mods.markdown.markdown({ codeLanguages: [] }),
                            mods.view.keymap.of([
                                { key: 'Tab', run: insertTab },
                                ...mods.commands.defaultKeymap,
                                ...mods.commands.historyKeymap,
                            ]),
                            mods.view.EditorView.theme(THEME),
                            mods.view.EditorView.updateListener.of((update) => {
                                if (!update.docChanged) return
                                const next = update.state.doc.toString()
                                lastValue.current = next
                                onChangeRef.current(next)
                            }),
                            mods.view.EditorView.domEventHandlers({
                                paste(event) {
                                    const files = filesFromClipboard(event)
                                    if (!files.length) return false
                                    event.preventDefault()
                                    onFilesRef.current?.(files)
                                    return true
                                },
                                dragover(event) {
                                    if (!event.dataTransfer?.types.includes('Files')) return false
                                    event.preventDefault()
                                    return true
                                },
                                drop(event) {
                                    const files = Array.from(event.dataTransfer?.files ?? [])
                                    if (!files.length) return false
                                    event.preventDefault()
                                    onFilesRef.current?.(files)
                                    return true
                                },
                            }),
                            mods.view.EditorView.editable.of(!disabled),
                        ],
                    }),
                    parent: host.current,
                })

                viewRef.current = instance
                if (disabled) instance.contentDOM.setAttribute('aria-disabled', 'true')
            })
            .catch((error) => {
                setFailed(true)
                onFatal?.(error)
            })

        return () => {
            alive = false
            viewRef.current?.destroy()
            viewRef.current = null
        }
    }, [disabled, onFatal])

    /** 父组件程序化改值：只同步 doc，不回调 onChange，避免编辑循环。 */
    useEffect(() => {
        const view = viewRef.current
        if (!view || value === lastValue.current) return
        lastValue.current = value
        view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
    }, [value])

    if (failed) {
        return (
            <div className="flex h-full flex-col">
                <p className="border-b border-ink/15 bg-coral/10 px-3 py-2 text-[11px] text-ink/70">编辑器内核加载失败，已切换为纯文本模式</p>
                <textarea
                    value={value}
                    disabled={disabled}
                    onChange={(e) => onChange(e.target.value)}
                    spellCheck={false}
                    className="h-full w-full resize-none bg-surface p-3 font-mono text-[12px] leading-relaxed text-ink outline-none"
                />
            </div>
        )
    }

    return <div ref={host} className="h-full min-h-0 overflow-hidden" aria-label="Markdown 源码编辑区" />
})