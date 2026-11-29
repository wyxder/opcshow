import { convertAsync } from '@/lib/editor/convert-async'
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import type { Section } from '@/data/articles'
import { STATUS_LABELS, contents, getArticle, toServerStatus, type PublishStatus } from '@/services/content'
import { isVersionConflict } from '@/services/http'
import { STORAGE_KEYS, readSession, removeSession, writeSession } from '@/lib/storage'
import { markdownToSections, type ConvertWarning } from '@/lib/editor/md-to-sections'
import { sectionsToMarkdown } from '@/lib/editor/sections-to-markdown'
import { estimateWords } from '@/lib/editor/normalize'

export type EditorForm = {
    title: string
    category: string
    status: string
    abstract: string
    markdown: string
}

export type Conflict = { currentVersion: number | null }

type DraftRecord = { articleId: string; form: EditorForm; baseVersion?: number | null; savedAt: number }

export const DEFAULT_FORM: EditorForm = {
    title: '',
    category: '工程手记',
    status: '草稿',
    abstract: '',
    markdown: '',
}

const isDraftRecord = (value: unknown): value is DraftRecord =>
    !!value &&
    typeof value === 'object' &&
    typeof (value as DraftRecord).articleId === 'string' &&
    typeof (value as DraftRecord).form === 'object' &&
    typeof (value as DraftRecord).savedAt === 'number'

/**
 * 文章编辑状态机（design P3-6）。
 *
 * 保存事务分两阶段：PUT 元数据 + 正文（不带 status、必带 If-Match）→ POST /status。
 * 409 不自动重试；无 version 直接拒存，避免静默覆盖。
 */
export function useArticleEditor(articleId: string | null, options: { onSaved?: () => void } = {}) {
    const [loading, setLoading] = useState(true)
    const [loadError, setLoadError] = useState('')
    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')
    const [message, setMessage] = useState('')
    const [conflict, setConflict] = useState<Conflict | null>(null)
    const [form, setForm] = useState<EditorForm>(DEFAULT_FORM)
    const [version, setVersion] = useState<number | null>(null)
    const [baselineStatus, setBaselineStatus] = useState<string>('草稿')
    const [importWarnings, setImportWarnings] = useState<ConvertWarning[]>([])
    const [draftAvailable, setDraftAvailable] = useState<DraftRecord | null>(null)
    const [loadedSections, setLoadedSections] = useState<Section[]>([])
    const [savedForm, setSavedForm] = useState('')
    const draftKey = `${STORAGE_KEYS.adminEditorDraft}:${articleId}`
    const onSavedRef = useRef(options.onSaved)
    onSavedRef.current = options.onSaved

    const deferredMarkdown = useDeferredValue(form.markdown)
    const [conversion, setConversion] = useState(() => markdownToSections(''))
    useEffect(() => {
        let active = true
        void convertAsync(deferredMarkdown, loadedSections).then((value) => { if (active) setConversion(value) }).catch((error) => { if (active) setError(error.message) })
        return () => { active = false }
    }, [deferredMarkdown, loadedSections])
    const warnings = useMemo(() => [...importWarnings, ...conversion.warnings], [importWarnings, conversion.warnings])

    const reload = useCallback(async () => {
        if (!articleId) return
        setLoading(true)
        setLoadError('')
        setConflict(null)
        setError('')
        try {
            const article = await getArticle(articleId)
            const serialized = sectionsToMarkdown(article.sections)
            const next: EditorForm = {
                title: article.title,
                category: article.category || '工程手记',
                status: STATUS_LABELS[article.status as PublishStatus] ?? '草稿',
                abstract: article.abstract ?? '',
                markdown: serialized.markdown,
            }
            setForm(next)
            setSavedForm(JSON.stringify(next))
            setVersion(article.version)
            setBaselineStatus(next.status)
            setLoadedSections(article.sections)
            setImportWarnings(serialized.warnings)
            setMessage('')
        } catch (err) {
            setLoadError((err as Error).message)
        } finally {
            setLoading(false)
        }
    }, [articleId])

    useEffect(() => {
        void reload()
    }, [reload])

    useEffect(() => {
        if (!articleId) return
        const stored = readSession<DraftRecord | null>(draftKey, null, isDraftRecord)
        setDraftAvailable(stored && stored.articleId === articleId ? stored : null)
    }, [articleId])

    const setField = useCallback(<K extends keyof EditorForm>(key: K, value: EditorForm[K]) => {
        setForm((prev) => ({ ...prev, [key]: value }))
    }, [])

    useEffect(() => {
        if (!articleId || loading) return
        const payload: DraftRecord = { articleId, form, baseVersion: version, savedAt: Date.now() }
        writeSession(draftKey, payload)
    }, [articleId, form, loading])

    const persist = useCallback(
        async (forceVersion?: number) => {
            if (!articleId) return
            if (!form.title.trim()) {
                setError('标题不能为空')
                return
            }
            if (!form.category.trim()) {
                setError('请选择分类')
                return
            }

            let latest
            try { latest = await convertAsync(form.markdown, loadedSections) } catch (error) { setError((error as Error).message); return false }
            if (latest.warnings.some((w) => w.level === 'error')) {
                setError('正文存在无法保存的格式，请先修正转换提示中的错误')
                return
            }

            const useVersion = forceVersion ?? version
            if (typeof useVersion !== 'number') {
                setError('缺少版本号，已拒绝保存以避免覆盖服务端内容')
                return
            }

            setSaving(true)
            setError('')
            setMessage('')
            try {
                const response = (await contents.upsert(
                    'articles',
                    articleId,
                    {
                        title: form.title.trim(),
                        category: form.category,
                        abstract: form.abstract,
                        sections: latest.sections,
                        words: estimateWords(latest.sections),
                    },
                    useVersion,
                )) as { version?: number } | undefined

                const nextVersion = typeof response?.version === 'number' ? response.version : useVersion + 1
                setVersion(nextVersion)
                setLoadedSections(latest.sections)

                let note = '已保存'
                if (form.status !== baselineStatus) {
                    try {
                        const statusResult = await contents.setStatus('articles', articleId, toServerStatus(form.status), nextVersion) as { version: number }
                        setVersion(statusResult.version)
                        setBaselineStatus(form.status)
                        note = '已保存并更新状态'
                    } catch (err) {
                        setError(`正文已保存，状态变更失败：${(err as Error).message}，请重试`)
                        return false
                    }
                }

                removeSession(draftKey)
                setDraftAvailable(null)
                setMessage(note)
                setConflict(null)
                onSavedRef.current?.()
                setSavedForm(JSON.stringify(form))
                return true
            } catch (err) {
                if (isVersionConflict(err)) {
                    const current = (err as { details?: { currentVersion?: unknown } }).details?.currentVersion
                    setConflict({ currentVersion: typeof current === 'number' ? current : null })
                    setError('内容已被其他人修改，请选择重新载入或强制覆盖')
                } else {
                    setError(`保存失败：${(err as Error).message}`)
                }
            } finally {
                setSaving(false)
            }
        },
        [articleId, form, version, baselineStatus, loadedSections],
    )

    const save = useCallback(() => persist(), [persist])
    const forceSave = useCallback(() => {
        if (!conflict || typeof conflict.currentVersion !== 'number') return
        void persist(conflict.currentVersion)
    }, [conflict, persist])
    const dismissConflict = useCallback(() => setConflict(null), [])

    const restoreDraft = useCallback(() => {
        if (!draftAvailable) return
        if (draftAvailable.baseVersion != null && draftAvailable.baseVersion !== version) { setConflict({ currentVersion: version }); setError('草稿基于旧版本，请对比当前服务端内容后再保存') }
        setForm(draftAvailable.form)
        setDraftAvailable(null)
        setMessage('已恢复未保存草稿')
    }, [draftAvailable, version])

    const discardDraft = useCallback(() => {
        removeSession(draftKey)
        setDraftAvailable(null)
    }, [])

    return {
        loading,
        savedForm,
        loadError,
        saving,
        error,
        message,
        conflict,
        form,
        setField,
        version,
        baselineStatus,
        sections: conversion.sections,
        warnings,
        draftAvailable,
        restoreDraft,
        discardDraft,
        save,
        forceSave,
        dismissConflict,
        reload,
    }
}
