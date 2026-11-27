import type { Section } from '@/data/articles'
import { BlockView } from '@/components/content/BlockView'

/**
 * 预览 = 前台（design D9）：直接复用 BlockView，不引入第三套渲染。
 * 不做虚拟化、不做滚动同步（D14）。
 */
export function PreviewPane({ sections, disabled }: { sections: Section[]; disabled?: boolean }) {
    const empty = sections.length === 0

    return (
        <div
            tabIndex={0}
            aria-label="Markdown 预览区"
            aria-readonly={disabled ? true : undefined}
            className="h-full overflow-y-auto bg-paper px-4 py-4 outline-none sm:px-6"
        >
            {empty ? (
                <p className="mt-10 text-center font-mono text-[11px] tracking-wide text-ink/40">在左侧输入 Markdown，这里实时预览</p>
            ) : (
                <div className="prose-read">
                    {sections.map((section) => (
                        <section key={section.id}>
                            {section.title && <h2>{section.title}</h2>}
                            {section.lead && <p className="-mt-2 mb-5 font-hand text-[20px] text-coral">{section.lead}</p>}
                            {section.subs.map((sub) => (
                                <div key={sub.id}>
                                    {sub.title && <h3>{sub.title}</h3>}
                                    {sub.blocks.map((block, i) => (
                                        <BlockView key={i} block={block} />
                                    ))}
                                </div>
                            ))}
                        </section>
                    ))}
                </div>
            )}
        </div>
    )
}