/**
 * GitHub 集成：仓库连通性测试 + README 同步。
 *
 * 使用 GitHub Contents API（REST v3），token 只从加密配置读取；
 * GITHUB_API_BASE 可覆盖为代理或本地 mock，便于离线验收。
 */
import { getIntegrations, integrationSecret } from './integrations.mjs'

const apiBase = () => (process.env.GITHUB_API_BASE || 'https://api.github.com').replace(/\/$/, '')

function notConfigured(message = 'GitHub 未配置，请先在「系统设置 → 集成」填写仓库与 Token') {
  return Object.assign(new Error(message), { status: 503, code: 'GITHUB_NOT_CONFIGURED' })
}

async function githubFetch(path, { token, method = 'GET', body } = {}) {
  if (!token) throw notConfigured()
  const res = await fetch(`${apiBase()}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'wyx-space-admin',
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  })
  const text = await res.text()
  let data = null
  try {
    data = text ? JSON.parse(text) : null
  } catch {
    data = { raw: text.slice(0, 500) }
  }
  if (!res.ok) {
    const message = data?.message ? `${data.message}（HTTP ${res.status}）` : `GitHub HTTP ${res.status}`
    throw Object.assign(new Error(message), { status: res.status === 401 ? 422 : 502, code: 'GITHUB_ERROR' })
  }
  return data
}

async function githubConfig() {
  const { github } = await getIntegrations()
  if (!github.owner || !github.repo) throw notConfigured()
  const token = await integrationSecret('github', 'token')
  if (!token) throw notConfigured('GitHub Token 无法解密：请检查 MODEL_SECRET')
  return { ...github, token }
}

export async function verifyGithub() {
  const cfg = await githubConfig()
  const repo = await githubFetch(`/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}`, { token: cfg.token })
  return {
    ok: true,
    repo: repo.full_name ?? `${cfg.owner}/${cfg.repo}`,
    private: Boolean(repo.private),
    defaultBranch: repo.default_branch ?? null,
    permissions: repo.permissions ?? null,
  }
}

/** 由已发布文章 / 项目生成 README Markdown（真实数据，不含示例值）。 */
export function buildReadme({ site, profile, articles = [], projects = [], generatedAt = new Date().toISOString() }) {
  const base = String(site?.url ?? '').replace(/\/$/, '')
  const link = (path) => (base ? `${base}${path}` : path)
  const name = profile?.name || site?.title || 'WYX.SPACE'
  const tagline = profile?.tagline || site?.description || 'AI 全栈 / 智能体开发者'
  const lines = [
    `# ${name}`,
    '',
    `> ${tagline}`,
    '',
    `本 README 由 WYX.SPACE 后台根据已发布内容自动生成 · ${generatedAt.slice(0, 10)}`,
    '',
    '## 最新文章',
    '',
  ]
  if (articles.length) {
    for (const a of articles.slice(0, 12)) {
      lines.push(`- [${a.title}](${link(`/learn/${a.id}`)}) · ${a.date ?? ''}${a.tags?.length ? ` · ${a.tags.slice(0, 4).join(' / ')}` : ''}`)
    }
  } else {
    lines.push('- 暂无已发布文章')
  }
  lines.push('', '## 项目', '')
  if (projects.length) {
    for (const p of projects.slice(0, 10)) {
      const summary = String(p.summary ?? '').replace(/\s+/g, ' ').slice(0, 120)
      lines.push(`- **${p.title}**${summary ? ` — ${summary}` : ''}`)
    }
  } else {
    lines.push('- 暂无已发布项目')
  }
  lines.push('', '---', '', `站点：${base || '（未配置站点地址）'}`, '')
  return lines.join('\n')
}

export async function syncReadme(markdown) {
  const cfg = await githubConfig()
  const contentPath = `/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${cfg.path
    .split('/')
    .map(encodeURIComponent)
    .join('/')}`
  let sha = null
  try {
    const current = await githubFetch(`${contentPath}?ref=${encodeURIComponent(cfg.branch)}`, { token: cfg.token })
    sha = current?.sha ?? null
  } catch (err) {
    if (err.status !== 502) throw err
  }
  const result = await githubFetch(contentPath, {
    token: cfg.token,
    method: 'PUT',
    body: {
      message: 'docs: sync README from WYX.SPACE admin',
      content: Buffer.from(markdown, 'utf8').toString('base64'),
      branch: cfg.branch,
      ...(sha ? { sha } : {}),
    },
  })
  return {
    ok: true,
    path: cfg.path,
    branch: cfg.branch,
    action: sha ? 'updated' : 'created',
    commitUrl: result?.commit?.html_url ?? null,
  }
}