import { readdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import type { Plugin } from 'vite'

const moduleId = 'virtual:certificates'
const resolvedId = '\0' + moduleId
const imagePattern = /\.(png|jpe?g|webp|avif|gif)$/i

/** Discover public assets without bundling copies of the full-size originals. */
export function certificatesPlugin(): Plugin {
  let root = ''
  let publicDir = ''
  let folder = ''
  let base = '/'
  return {
    name: 'certificate-gallery',
    configResolved(config) {
      root = config.root
      publicDir = config.publicDir
      folder = path.join(publicDir, 'images', '证书')
      base = config.base
    },
    resolveId(id) { if (id === moduleId) return resolvedId },
    async load(id) {
      if (id !== resolvedId) return
      const files = await readdir(folder, { withFileTypes: true }).catch((error) => {
        if (error.code === 'ENOENT') return []
        throw error
      })
      const catalog = JSON.parse(await readFile(path.join(root, 'src/data/media.generated.json'), 'utf8'))
      const priority = (name: string) => /国赛/.test(name) ? 0 : /省赛/.test(name) ? 1 : /飞书/.test(name) ? 2 : 3
      const names = files.filter((file) => file.isFile() && imagePattern.test(file.name)).map((file) => file.name)
        .sort((a, b) => priority(a) - priority(b) || a.localeCompare(b, 'zh-CN', { numeric: true }))
      const entries = await Promise.all(names.map(async (name, index) => {
        const url = '/images/证书/' + name
        const sourceStat = await stat(path.join(folder, name))
        const original = base + ['images', '证书', name].map(encodeURIComponent).join('/') + '?v=' + sourceStat.mtimeMs.toString(36)
        const media = catalog[url]
        const derivative = media && await stat(path.join(publicDir, media.src)).catch(() => null)
        // A replaced original must not keep showing an old generated preview.
        const useDerivative = !!(derivative && derivative.mtimeMs >= sourceStat.mtimeMs)
        const preview = useDerivative ? base + media!.src.slice(1) : original
        // 派生缩略图的响应式候选（480/960），交给浏览器按卡片尺寸选最小可用图，减少卡片带宽与解码开销
        const previewSrcSet = useDerivative && media!.srcSet
          ? media!.srcSet.split(',').map((part: string) => base + part.trim().replace(/^\//, '')).join(', ')
          : ''
        const previewSizes = useDerivative ? '(max-width: 640px) 76vw, 300px' : ''
        const stem = name.replace(imagePattern, '')
        const title = /^(\d[\d-]*|微信图片.*|屏幕截图.*|下载.*)$/.test(stem) ? `证书珍藏 · ${String(index + 1).padStart(2, '0')}` : stem
        return { id: name, title, original, preview, previewSrcSet, previewSizes }
      }))
      return `export default ${JSON.stringify(entries)}`
    },
    configureServer(server) {
      server.watcher.add(folder)
      const onChange = (_event: string, file: string) => {
        if (path.dirname(path.resolve(file)) !== folder) return
        const module = server.moduleGraph.getModuleById(resolvedId)
        if (module) server.moduleGraph.invalidateModule(module)
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.on('all', onChange)
      server.httpServer?.once('close', () => server.watcher.off('all', onChange))
    },
  }
}
