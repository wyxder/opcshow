/**
 * 系统设置 → 集成：SMTP / GitHub / 微信公众号 / CDN / GitHub OAuth / AI 场景开关。
 *
 * 所有密钥输入框只写不读：已保存时显示占位「已保存，留空不变」，
 * 页面从不下发明文。配置完整后能力清单会实时变为可用。
 */
import { useCallback, useEffect, useState } from 'react'
import {
  AButton,
  Badge,
  Field,
  Input,
  LoadState,

  Panel,
  ReadOnlyNotice,
  Select,
  Toggle,
} from '@/admin/ui'
import { serverConfig } from '@/services/config'
import {
  getIntegrations,
  saveIntegration,
  syncGithubReadme,
  testIntegration,
  type IntegrationsState,
} from '@/services/adminx'

type Kind = 'smtp' | 'github' | 'wechat' | 'cdn' | 'oauth' | 'ai'

const readyBadge = (enabled: boolean, ready: boolean) =>
  ready ? <Badge tone="teal">已就绪</Badge> : enabled ? <Badge tone="amber">配置未完整</Badge> : <Badge tone="neutral">未启用</Badge>

export default function IntegrationsPanel({ show }: { show: (m: string) => void }) {
  const [data, setData] = useState<IntegrationsState | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [secrets, setSecrets] = useState({ smtp: '', github: '', wechat: '', cdn: '', oauth: '' })
  const setSecret = (key: keyof typeof secrets, value: string) => setSecrets((prev) => ({ ...prev, [key]: value }))

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const next = await getIntegrations()
      setData(next)
    } catch (err) {
      show(`读取集成配置失败：${(err as Error).message}`)
    } finally {
      setLoading(false)
    }
  }, [show])

  useEffect(() => {
    void load()
  }, [load])

  const patch = (updater: (draft: IntegrationsState) => IntegrationsState) => {
    setData((prev) => (prev ? updater(prev) : prev))
  }

  const save = async (kind: Kind, body: Record<string, unknown>, okText: string): Promise<boolean> => {
    setBusy(`save-${kind}`)
    try {
      const next = await saveIntegration(kind, body)
      setData(next)
      show(okText)
      return true
    } catch (err) {
      show(`保存失败：${(err as Error).message}`)
      return false
    } finally {
      setBusy(null)
    }
  }

  const test = async (kind: Kind, okText: string) => {
    setBusy(`test-${kind}`)
    try {
      const result = await testIntegration(kind)
      show(`${okText}${result.note ? ` · ${String(result.note)}` : ''}`)
    } catch (err) {
      show(`连接测试失败：${(err as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  const syncReadme = async () => {
    setBusy('sync-github')
    try {
      const result = await syncGithubReadme()
      show(`README 已${result.action === 'updated' ? '更新' : '创建'}：${result.path} · ${result.articles} 篇文章 / ${result.projects} 个项目`)
    } catch (err) {
      show(`README 同步失败：${(err as Error).message}`)
    } finally {
      setBusy(null)
    }
  }

  if (!serverConfig.enabled) {
    return (
      <ReadOnlyNotice show>未接入服务端：集成配置只保存在服务端，配置 VITE_API_BASE 后可编辑。</ReadOnlyNotice>
    )
  }

  return (
    <div className="space-y-4">
      <LoadState loading={loading} label="正在读取集成配置…">
        {data ? (
          <div className="grid gap-3 xl:grid-cols-2">
            {/* ------------------------------- SMTP ------------------------------- */}
            <Panel kicker="Email" title="邮件服务（SMTP）" desc="用于发送 AI 周报等通知邮件" right={readyBadge(data.smtp.enabled, data.smtp.ready)}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="SMTP 主机">
                  <Input value={data.smtp.host} onChange={(e) => patch((d) => ({ ...d, smtp: { ...d.smtp, host: e.target.value } }))} placeholder="smtp.example.com" />
                </Field>
                <Field label="端口">
                  <Input
                    type="number"
                    value={String(data.smtp.port)}
                    onChange={(e) => patch((d) => ({ ...d, smtp: { ...d.smtp, port: Number(e.target.value) || 465 } }))}
                  />
                </Field>
                <Field label="加密方式">
                  <Select
                    value={data.smtp.secure ? 'ssl' : 'starttls'}
                    onChange={(e) => patch((d) => ({ ...d, smtp: { ...d.smtp, secure: e.target.value === 'ssl' } }))}
                  >
                    <option value="ssl">SSL/TLS（465）</option>
                    <option value="starttls">STARTTLS（587）</option>
                  </Select>
                </Field>
                <Field label="用户名">
                  <Input value={data.smtp.user} onChange={(e) => patch((d) => ({ ...d, smtp: { ...d.smtp, user: e.target.value } }))} placeholder="通常为邮箱地址" />
                </Field>
                <Field label="密码 / 授权码">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={secrets.smtp}
                    onChange={(e) => setSecret('smtp', e.target.value)}
                    placeholder={data.smtp.hasPassword ? '已保存，留空不变' : '输入 SMTP 密码或授权码'}
                  />
                </Field>
                <Field label="发件人">
                  <Input value={data.smtp.from} onChange={(e) => patch((d) => ({ ...d, smtp: { ...d.smtp, from: e.target.value } }))} placeholder="WYX.SPACE <noreply@example.com>" />
                </Field>
                <Field label="默认收件人" className="sm:col-span-2">
                  <Input value={data.smtp.to} onChange={(e) => patch((d) => ({ ...d, smtp: { ...d.smtp, to: e.target.value } }))} placeholder="you@example.com" />
                </Field>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <Toggle on={data.smtp.enabled} label="启用邮件服务" onChange={(v) => patch((d) => ({ ...d, smtp: { ...d.smtp, enabled: v } }))} />
                <div className="flex gap-2">
                  <AButton size="sm" disabled={busy !== null} onClick={() => void test('smtp', 'SMTP 连接正常')}>
                    测试连接
                  </AButton>
                  <AButton
                    size="sm"
                    variant="primary"
                    disabled={busy !== null}
                    onClick={() =>
                      void save(
                        'smtp',
                        { enabled: data.smtp.enabled, host: data.smtp.host, port: data.smtp.port, secure: data.smtp.secure, user: data.smtp.user, from: data.smtp.from, to: data.smtp.to, ...(secrets.smtp ? { password: secrets.smtp } : {}) },
                        '邮件配置已保存',
                      ).then((ok) => { if (ok) setSecret('smtp', '') })
                    }
                  >
                    {busy === 'save-smtp' ? '保存中…' : '保存'}
                  </AButton>
                </div>
              </div>
            </Panel>

            {/* ------------------------------- GitHub ------------------------------- */}
            <Panel kicker="GitHub" title="GitHub README" desc="把已发布文章与项目同步到仓库 README" right={readyBadge(data.github.enabled, data.github.ready)}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="用户名 / 组织">
                  <Input value={data.github.owner} onChange={(e) => patch((d) => ({ ...d, github: { ...d.github, owner: e.target.value } }))} placeholder="wyxder" />
                </Field>
                <Field label="仓库">
                  <Input value={data.github.repo} onChange={(e) => patch((d) => ({ ...d, github: { ...d.github, repo: e.target.value } }))} placeholder="profile" />
                </Field>
                <Field label="分支">
                  <Input value={data.github.branch} onChange={(e) => patch((d) => ({ ...d, github: { ...d.github, branch: e.target.value } }))} placeholder="main" />
                </Field>
                <Field label="README 路径">
                  <Input value={data.github.path} onChange={(e) => patch((d) => ({ ...d, github: { ...d.github, path: e.target.value } }))} placeholder="README.md" />
                </Field>
                <Field label="Personal Access Token" className="sm:col-span-2">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={secrets.github}
                    onChange={(e) => setSecret('github', e.target.value)}
                    placeholder={data.github.hasToken ? '已保存，留空不变' : '需要 repo contents 写权限'}
                  />
                </Field>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <Toggle on={data.github.enabled} label="启用 GitHub 同步" onChange={(v) => patch((d) => ({ ...d, github: { ...d.github, enabled: v } }))} />
                <div className="flex flex-wrap gap-2">
                  <AButton size="sm" disabled={busy !== null} onClick={() => void test('github', 'GitHub 仓库连接正常')}>
                    测试连接
                  </AButton>
                  <AButton size="sm" disabled={busy !== null || !data.github.ready} onClick={() => void syncReadme()}>
                    {busy === 'sync-github' ? '同步中…' : '同步 README'}
                  </AButton>
                  <AButton
                    size="sm"
                    variant="primary"
                    disabled={busy !== null}
                    onClick={() =>
                      void save(
                        'github',
                        { enabled: data.github.enabled, owner: data.github.owner, repo: data.github.repo, branch: data.github.branch, path: data.github.path, ...(secrets.github ? { token: secrets.github } : {}) },
                        'GitHub 配置已保存',
                      ).then((ok) => { if (ok) setSecret('github', '') })
                    }
                  >
                    保存
                  </AButton>
                </div>
              </div>
            </Panel>

            {/* ------------------------------- 微信公众号 ------------------------------- */}
            <Panel kicker="WeChat" title="微信公众号草稿箱" desc="把文章同步为公众号图文草稿" right={readyBadge(data.wechat.enabled, data.wechat.ready)}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="AppID">
                  <Input value={data.wechat.appId} onChange={(e) => patch((d) => ({ ...d, wechat: { ...d.wechat, appId: e.target.value } }))} placeholder="wx..." />
                </Field>
                <Field label="AppSecret">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={secrets.wechat}
                    onChange={(e) => setSecret('wechat', e.target.value)}
                    placeholder={data.wechat.hasSecret ? '已保存，留空不变' : '公众号 AppSecret'}
                  />
                </Field>
                <Field label="封面素材 thumb_media_id" className="sm:col-span-2" hint="微信草稿要求必填；可在公众号素材库上传图片后取得 media_id">
                  <Input value={data.wechat.thumbMediaId} onChange={(e) => patch((d) => ({ ...d, wechat: { ...d.wechat, thumbMediaId: e.target.value } }))} placeholder="素材库图片 media_id" />
                </Field>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <Toggle on={data.wechat.enabled} label="启用公众号同步" onChange={(v) => patch((d) => ({ ...d, wechat: { ...d.wechat, enabled: v } }))} />
                <div className="flex gap-2">
                  <AButton size="sm" disabled={busy !== null} onClick={() => void test('wechat', '公众号 access_token 获取成功')}>
                    测试连接
                  </AButton>
                  <AButton
                    size="sm"
                    variant="primary"
                    disabled={busy !== null}
                    onClick={() =>
                      void save(
                        'wechat',
                        { enabled: data.wechat.enabled, appId: data.wechat.appId, thumbMediaId: data.wechat.thumbMediaId, ...(secrets.wechat ? { appSecret: secrets.wechat } : {}) },
                        '公众号配置已保存',
                      ).then((ok) => { if (ok) setSecret('wechat', '') })
                    }
                  >
                    保存
                  </AButton>
                </div>
              </div>
            </Panel>

            {/* ------------------------------- CDN ------------------------------- */}
            <Panel kicker="CDN" title="CDN 缓存刷新" desc="静态资源刷新按钮会真实提交 purge 请求" right={readyBadge(data.cdn.enabled, data.cdn.ready)}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="服务商">
                  <Select
                    value={data.cdn.provider}
                    onChange={(e) => patch((d) => ({ ...d, cdn: { ...d.cdn, provider: e.target.value === 'generic' ? 'generic' : 'cloudflare' } }))}
                  >
                    <option value="cloudflare">Cloudflare</option>
                    <option value="generic">通用 HTTP 端点</option>
                  </Select>
                </Field>
                {data.cdn.provider === 'cloudflare' ? (
                  <Field label="Zone ID">
                    <Input value={data.cdn.zoneId} onChange={(e) => patch((d) => ({ ...d, cdn: { ...d.cdn, zoneId: e.target.value } }))} placeholder="Cloudflare Zone ID" />
                  </Field>
                ) : (
                  <Field label="刷新端点">
                    <Input value={data.cdn.endpoint} onChange={(e) => patch((d) => ({ ...d, cdn: { ...d.cdn, endpoint: e.target.value } }))} placeholder="https://cdn.example.com/purge" />
                  </Field>
                )}
                <Field label="API Token" className="sm:col-span-2">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={secrets.cdn}
                    onChange={(e) => setSecret('cdn', e.target.value)}
                    placeholder={data.cdn.hasToken ? '已保存，留空不变' : 'Cloudflare API Token 或通用端点 Bearer Token'}
                  />
                </Field>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <Toggle on={data.cdn.enabled} label="启用 CDN 刷新" onChange={(v) => patch((d) => ({ ...d, cdn: { ...d.cdn, enabled: v } }))} />
                <div className="flex gap-2">
                  <AButton size="sm" disabled={busy !== null} onClick={() => void test('cdn', 'CDN 配置验证通过')}>
                    测试连接
                  </AButton>
                  <AButton
                    size="sm"
                    variant="primary"
                    disabled={busy !== null}
                    onClick={() =>
                      void save(
                        'cdn',
                        { enabled: data.cdn.enabled, provider: data.cdn.provider, zoneId: data.cdn.zoneId, endpoint: data.cdn.endpoint, ...(secrets.cdn ? { token: secrets.cdn } : {}) },
                        'CDN 配置已保存',
                      ).then((ok) => { if (ok) setSecret('cdn', '') })
                    }
                  >
                    保存
                  </AButton>
                </div>
              </div>
            </Panel>

            {/* ------------------------------- OAuth ------------------------------- */}
            <Panel kicker="OAuth" title="GitHub OAuth" desc="用于账号绑定与 GitHub 登录后台" right={readyBadge(data.oauth.github.enabled, data.oauth.github.ready)}>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Client ID">
                  <Input value={data.oauth.github.clientId} onChange={(e) => patch((d) => ({ ...d, oauth: { github: { ...d.oauth.github, clientId: e.target.value } } }))} placeholder="GitHub OAuth App Client ID" />
                </Field>
                <Field label="Client Secret">
                  <Input
                    type="password"
                    autoComplete="new-password"
                    value={secrets.oauth}
                    onChange={(e) => setSecret('oauth', e.target.value)}
                    placeholder={data.oauth.github.hasSecret ? '已保存，留空不变' : 'GitHub OAuth App Client Secret'}
                  />
                </Field>
                <Field label="回调地址" className="sm:col-span-2" hint="留空时按站点地址自动拼接 /api/oauth/github/callback">
                  <Input value={data.oauth.github.callbackUrl} onChange={(e) => patch((d) => ({ ...d, oauth: { github: { ...d.oauth.github, callbackUrl: e.target.value } } }))} placeholder="https://your.site/api/oauth/github/callback" />
                </Field>
              </div>
              <div className="mt-3 flex items-center justify-between gap-2">
                <Toggle on={data.oauth.github.enabled} label="启用 GitHub OAuth" onChange={(v) => patch((d) => ({ ...d, oauth: { github: { ...d.oauth.github, enabled: v } } }))} />
                <div className="flex gap-2">
                  <AButton size="sm" disabled={busy !== null} onClick={() => void test('oauth', 'OAuth 配置校验通过')}>
                    测试配置
                  </AButton>
                  <AButton
                    size="sm"
                    variant="primary"
                    disabled={busy !== null}
                    onClick={() =>
                      void save(
                        'oauth',
                        { github: { enabled: data.oauth.github.enabled, clientId: data.oauth.github.clientId, callbackUrl: data.oauth.github.callbackUrl, ...(secrets.oauth ? { clientSecret: secrets.oauth } : {}) } },
                        'OAuth 配置已保存',
                      ).then((ok) => { if (ok) setSecret('oauth', '') })
                    }
                  >
                    保存
                  </AButton>
                </div>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-admin-muted">保存后到「个人中心 → 账号 → 第三方绑定」完成一次真实绑定；绑定成功后登录页会显示 GitHub 登录入口。</p>
            </Panel>

            {/* ------------------------------- AI ------------------------------- */}
            <Panel kicker="AI Scenes" title="AI 场景接入" desc="让简历摘要与互动审核真正调用模型" right={<Badge tone="teal">已接入</Badge>}>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3 rounded-lg border border-ink/15 px-3 py-2.5">
                  <div>
                    <p className="text-[11.5px] font-medium">简历摘要使用模型</p>
                    <p className="mt-0.5 text-[9.5px] text-admin-muted">使用「提示词 → 简历解析」场景；失败自动降级规则模板并记录原因与用量</p>
                  </div>
                  <Toggle on={data.ai.resumeSummary} label="简历摘要使用模型" onChange={(v) => setData((d) => (d ? { ...d, ai: { ...d.ai, resumeSummary: v } } : d))} />
                </div>
                <div className="flex items-center justify-between gap-3 rounded-lg border border-ink/15 px-3 py-2.5">
                  <div>
                    <p className="text-[11.5px] font-medium">互动审核使用模型</p>
                    <p className="mt-0.5 text-[9.5px] text-admin-muted">使用「提示词 → 互动审核」场景；开启后投稿会等待模型分类，失败降级规则</p>
                  </div>
                  <Toggle on={data.ai.moderation} label="互动审核使用模型" onChange={(v) => setData((d) => (d ? { ...d, ai: { ...d.ai, moderation: v } } : d))} />
                </div>
              </div>
              <AButton className="mt-3 w-full" variant="primary" disabled={busy !== null} onClick={() => void save('ai', { resumeSummary: data.ai.resumeSummary, moderation: data.ai.moderation }, 'AI 场景开关已保存')}>
                {busy === 'save-ai' ? '保存中…' : '保存 AI 场景'}
              </AButton>
            </Panel>
          </div>
        ) : null}
      </LoadState>
    </div>
  )
}

export type { Kind as IntegrationKind }