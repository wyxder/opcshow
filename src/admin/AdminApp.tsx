import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import AdminShell, { getSection, sections, type SectionKey } from '@/admin/AdminShell'
import LoginPage from '@/admin/LoginPage'
import { useAdminToast } from '@/admin/ui'
import { useSeo } from '@/lib/seo'
import { getSession, logout, type AdminSession, type Permission } from '@/services/auth'
import { PermissionsProvider } from '@/admin/permissions'
import { serverConfig } from '@/services/config'
import { apiJsonSafe } from '@/services/http'
import { listPending } from '@/services/guestbook'
// 所有后台页面按需加载，Admin 壳只保留导航、会话与登录逻辑。
const AnalyticsPage = lazy(() => import('@/admin/pages/AnalyticsPage'))
const ContentPage = lazy(() => import('@/admin/pages/ContentPage'))
const FilesAdminPage = lazy(() => import('@/admin/pages/FilesAdminPage'))
const ModerationPage = lazy(() => import('@/admin/pages/ModerationPage'))
const OverviewPage = lazy(() => import('@/admin/pages/OverviewPage'))
const ProfilePage = lazy(() => import('@/admin/pages/ProfilePage'))
const SettingsPage = lazy(() => import('@/admin/pages/SettingsPage'))
const AiConfigPage = lazy(() => import('@/admin/pages/AiConfigPage'))
const ResumeAdminPage = lazy(() => import('@/admin/pages/ResumeAdminPage'))
const DiagnosticsPage = lazy(() => import('@/admin/pages/DiagnosticsPage'))
const LifeAdminPage = lazy(() => import('@/admin/pages/LifeAdminPage'))

export default function AdminApp() {
  const location = useLocation()
  const navigate = useNavigate()
  const { show, node } = useAdminToast()
  const [session, setSession] = useState<AdminSession | null>(null)
  const [ready, setReady] = useState(false)
  const [pending, setPending] = useState<number | null>(null)

  // 真实会话按权限点过滤侧栏；demo 会话 permissions 为 null，视为全部可见（写操作仍受演示模式禁用）
  const permissions = (session?.permissions ?? null) as readonly Permission[] | null
  const allowed = permissions
    ? (sections
      .filter((s) => {
        const p = (s as { permission?: string }).permission
        return !p || permissions.includes(p as Permission)
      })
      .map((s) => s.key) as SectionKey[])
    : undefined

  // fx.md S3：后台不参与索引
  useSeo({ title: '后台管理 · WYX.SPACE', description: '站点后台。', path: '/admin', robots: 'noindex, nofollow' })

  const reloadSession = useCallback(() => {
    setReady(false)
    getSession().then((s) => {
      setSession(s)
      setReady(true)
    })
  }, [])

  // fx.md B2：会话适配层。后台始终校验会话，未登录一律回到登录页。
  useEffect(() => {
    reloadSession()
  }, [reloadSession])

  // F-02 / F-07 / F-15：侧栏 badge 用真实待审数，不再写死
  const refreshPending = useCallback(() => {
    if (serverConfig.enabled) {
      if (!session) {
        setPending(null)
        return
      }
      apiJsonSafe<{ total: number }>('/api/admin/submissions/pending/count').then((r) => setPending(r?.total ?? null))
      return
    }
    // 演示模式：数本机留言队列（不含预置种子），没有服务端也能对上
    listPending().then((l) => setPending(l.length))
  }, [session])

  // 切页 / 审核完成后都刷新一次待审数，保证侧栏 badge 与列表同步
  useEffect(() => {
    refreshPending()
  }, [refreshPending, location.pathname])

  const handleLogout = async () => {
    if (!serverConfig.enabled) {
      show('演示模式：没有真实会话可退出')
      return
    }
    await logout()
    setSession(null)
    setPending(null)
    show('已退出登录')
    navigate('/admin/overview/overview', { replace: true })
  }

  const parts = location.pathname.replace(/^\/admin\/?/, '').split('/').filter(Boolean)
  const known = sections.some((s) => s.key === parts[0])
  let section = getSection(known ? parts[0] : 'overview')
  // 无权限访问的分区回退到首个可见分区，避免直接输 URL 越权进入
  if (allowed && !allowed.includes(section.key)) section = getSection(allowed[0] ?? 'overview')
  const key = section.key as SectionKey
  const tab = section.tabs.some((t) => t.key === parts[1]) ? parts[1] : section.tabs[0].key

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location.pathname])

  const go = (target: SectionKey, t?: string) => {
    const next = getSection(target)
    navigate(`/admin/${target}/${t ?? next.tabs[0].key}`)
  }
  const setTab = (t: string) => navigate(`/admin/${key}/${t}`)

  // F-02：后台必须登录。无论是否接入服务端，未取得会话一律回到登录页（不再有免鉴权旁路）。
  if (!ready) {
    return <div className="flex min-h-screen items-center justify-center bg-paper font-mono text-[11px] text-admin-muted">正在校验会话…</div>
  }
  if (!session) {
    return (
      <LoginPage
        onDone={() => {
          reloadSession()
          navigate('/admin/overview/overview', { replace: true })
        }}
      />
    )
  }

  const page = (() => {
    switch (key) {
      case 'overview':
        return tab === 'analytics' ? <AnalyticsPage show={show} /> : tab === 'diagnostics' ? <DiagnosticsPage show={show} /> : <OverviewPage show={show} go={go} />
      case 'profile':
        return <ProfilePage tab={tab as 'profile' | 'account' | 'security'} setTab={setTab} show={show} />
      case 'content':
        return <ContentPage tab={tab as 'articles' | 'projects' | 'moments'} setTab={setTab} show={show} />
      case 'life':
        return <LifeAdminPage tab={tab as 'trips' | 'tracks' | 'love' | 'media'} setTab={setTab} show={show} />
      case 'resume':
        return <ResumeAdminPage tab={tab as 'parse' | 'modules' | 'versions'} setTab={setTab} show={show} />
      case 'files':
        return <FilesAdminPage tab={tab as 'upload' | 'share' | 'clean'} setTab={setTab} show={show} />
      case 'review':
        return (
          <ModerationPage
            tab={tab as 'danmaku' | 'guestbook' | 'friends'}
            setTab={setTab}
            show={show}
            onPendingChange={refreshPending}
          />
        )
      case 'ai':
        return <AiConfigPage tab={tab as 'models' | 'prompts' | 'usage'} setTab={setTab} show={show} />
      case 'settings':
        return <SettingsPage tab={tab as 'theme' | 'seo' | 'backup' | 'integrations'} setTab={setTab} show={show} />
      default:
        return null
    }
  })()

  return (
    <AdminShell section={key} onNavigate={(k) => go(k)} onLogout={handleLogout} pending={pending} allowed={allowed}>
      <PermissionsProvider permissions={permissions}>
        {session?.mode === 'demo' && (
          <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border-1.5 border-dashed border-warning/60 bg-warning/10 px-3 py-2 text-[11.5px] text-ink">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-admin-warning">DEMO · 未鉴权</span>
            <span>演示模式：未配置 VITE_API_BASE。列表只读本地快照，写操作（新建 / 编辑 / 发布 / 删除 / 审核 / 上传 / 分享）已全部禁用，不会伪装成功。</span>
            <span className="font-mono text-[9.5px] text-ink/45">接入方式：VITE_API_BASE=/api（同源代理到 {serverConfig.authLoginPath}）</span>
          </div>
        )}
        <Suspense
          fallback={
            <div className="flex min-h-[40vh] items-center justify-center font-mono text-[11px] text-admin-muted">
              正在加载管理模块…
            </div>
          }
        >
          {page}
        </Suspense>
        {node}
      </PermissionsProvider>
    </AdminShell>
  )
}
