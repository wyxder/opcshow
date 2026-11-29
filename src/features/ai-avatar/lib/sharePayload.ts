import type { AvatarModel, CharacterStyle, VoiceModel } from '../components/ai/types'

const publicUrl = (value: unknown) => {
    const url = typeof value === 'string' ? value.trim() : ''
    return /^(https?:\/\/|\/(?!\/))/i.test(url) ? url : ''
}

const pickVoice = (voice: VoiceModel | null | undefined) => {
    if (!voice || voice.isCloned || voice.base64Audio) return null
    return {
        id: String(voice.id ?? '').slice(0, 200),
        name: String(voice.name ?? '').slice(0, 80),
        audioUrl: publicUrl(voice.audioUrl),
        duration: Number(voice.duration) || 0,
        createdAt: Number(voice.createdAt) || 0,
        isCloned: false,
    }
}

const pickAvatar = (avatar: AvatarModel | null | undefined) => {
    if (!avatar || avatar.isCloned || (avatar as { originalUrl?: string }).originalUrl) return null
    return {
        id: String(avatar.id ?? '').slice(0, 160),
        name: String(avatar.name ?? '').slice(0, 80),
        type: avatar.type,
        url: publicUrl(avatar.url),
        style: avatar.style,
        modelName: avatar.modelName ? String(avatar.modelName).slice(0, 100) : undefined,
        modelPath: publicUrl(avatar.modelPath),
        createdAt: Number(avatar.createdAt) || 0,
        isCloned: false,
    }
}

const pickCustomAvatar = (avatar: any) => {
    if (!avatar || avatar.originalUrl) return null
    const url = publicUrl(avatar.url)
    if (!url) return null
    const styleUrls: Record<string, string> = {}
    for (const [style, value] of Object.entries(avatar.styleUrls ?? {})) {
        const safe = publicUrl(value)
        if (safe) styleUrls[style] = safe
    }
    return {
        id: String(avatar.id ?? '').slice(0, 160),
        name: String(avatar.name ?? '').slice(0, 80),
        type: avatar.type,
        url,
        style: avatar.style,
        styleUrls: Object.keys(styleUrls).length ? styleUrls : undefined,
        isCloned: false,
    }
}

/**
 * 分享白名单：只保留公开资料、公开图片 URL 与预设形象。
 * base64Audio / originalUrl / data: / blob: 一律不进入 URL。
 */
export function sanitizeShareConfig(input: any) {
    const profile = input?.profile ?? {}
    return {
        version: 2,
        voiceModel: pickVoice(input?.voiceModel),
        avatarModel: pickAvatar(input?.avatarModel),
        customAvatar: pickCustomAvatar(input?.customAvatar),
        characterStyle: input?.characterStyle as CharacterStyle,
        background: publicUrl(input?.background) || 'library',
        profile: {
            name: String(profile.name ?? '访客').slice(0, 40),
            avatar: publicUrl(profile.avatar),
            bio: String(profile.bio ?? '').slice(0, 240),
        },
        skills: Array.isArray(input?.skills)
            ? input.skills.slice(0, 8).map((s: any) => ({
                name: String(s?.name ?? '').slice(0, 80),
                level: Math.max(0, Math.min(100, Number(s?.level) || 0)),
                color: String(s?.color ?? '').slice(0, 80),
            }))
            : [],
        template: ['minimal', 'cyber', 'artistic', 'cartoon', 'retro'].includes(input?.template) ? input.template : 'minimal',
    }
}