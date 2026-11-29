import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { hydrateSiteData } from '@/services/hydrate'
import { ThemeProvider } from './theme/ThemeProvider'

// 刷新 / 返回时不要让浏览器在 React 挂载之后再异步恢复上次的滚动位置：
// 那是移动端「加载一会儿页面突然上跳 / 下滑」的典型来源，滚动统一交给 Layout 的 ScrollToTop 管。
if (typeof window !== 'undefined' && 'scrollRestoration' in history) {
  history.scrollRestoration = 'manual'
}

// F-13：生产环境懒加载 Service Worker 注册（离线壳 + 新版本提示），不占入口包
if (import.meta.env.PROD) {
  window.addEventListener('load', () => {
    import('./sw-register')
      .then((m) => m.registerServiceWorker())
      .catch(() => {
        /* 注册失败不影响主流程 */
      })
  })
}

// 顶层 boundary（fx.md R1）：任何渲染异常都落到兜底版式，不再整页白屏
// 先渲染本地快照，再在后台水合服务端内容；水合完成后通知已挂载的页面重新读取数据。
// 最多等待 600ms，避免接口慢时首屏长期空白；接口失败则保持本地快照。
function boot() {
  let mounted = false
  const mount = () => {
    if (mounted) return
    mounted = true
    ReactDOM.createRoot(document.getElementById('root')!).render(
      <React.StrictMode>
        <ErrorBoundary boundary="root">
          <ThemeProvider>
            <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
              <App />
            </BrowserRouter>
          </ThemeProvider>
        </ErrorBoundary>
      </React.StrictMode>,
    )
  }

  const hydration = hydrateSiteData()
    .catch(() => {
      /* 未接服务端 / 网络失败：继续用 src/data 本地快照 */
    })
    .finally(() => {
      window.dispatchEvent(new CustomEvent('wyx:data-hydrated'))
    })

  const timeout = new Promise<void>((resolve) => {
    window.setTimeout(resolve, 600)
  })
  void Promise.race([hydration, timeout]).then(mount, mount)
}

boot()
