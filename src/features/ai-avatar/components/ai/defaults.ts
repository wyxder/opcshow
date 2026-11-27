import type { AvatarModel } from './types'

// 默认 AI 形象配置为 Hiyori Live2D。固定在模块层，避免每次渲染生成新对象 / 时间戳 id。
export const DEFAULT_AI_AVATAR: AvatarModel = {
    id: 'l2d-hiyori',
    name: 'Hiyori (Live2D)',
    type: 'live2d',
    url: '/sentio/characters/free/Hiyori/Hiyori.png',
    style: 'cartoon',
    modelName: 'Hiyori',
    modelPath: '/sentio/characters/free/Hiyori/Hiyori.model3.json',
    createdAt: 0,
    isCloned: false,
}