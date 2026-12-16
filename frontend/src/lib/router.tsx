import * as React from "react"
import { fetchSpaPage, onApiMutation, type SpaPayload } from "@/lib/api"

export type ThemeMode = "light" | "dark" | "system"

interface CacheEntry {
  payload: SpaPayload
  ts: number
}

const CACHE_TTL_MS = 30_000
const pageCache = new Map<string, CacheEntry>()
const inflightMap = new Map<string, Promise<{ redirect?: string; payload?: SpaPayload }>>()

export function invalidateSpaCache(prefix?: string) {
  if (!prefix) {
    pageCache.clear()
    return
  }
  for (const key of Array.from(pageCache.keys())) {
    if (key.startsWith(prefix)) pageCache.delete(key)
  }
}

function getOrFetch(url: string) {
  const existing = inflightMap.get(url)
  if (existing) return existing
  const promise = fetchSpaPage(url)
    .then((res) => {
      if (res.payload) {
        pageCache.set(url, { payload: res.payload, ts: Date.now() })
      }
      return res
    })
    .finally(() => {
      inflightMap.delete(url)
    })
  inflightMap.set(url, promise)
  return promise
}

interface AppContextValue {
  page: string
  path: string
  props: Record<string, any>
  shared: SpaPayload["shared"]
  isNavigating: boolean
  navigate: (url: string, options?: { replace?: boolean }) => Promise<void>
  prefetch: (url: string) => void
  reload: () => Promise<void>
  theme: ThemeMode
  setTheme: (mode: ThemeMode) => void
  resolvedTheme: "light" | "dark"
}

const AppContext = React.createContext<AppContextValue | null>(null)

function readInitialPayload(): SpaPayload {
  try {
    const el = document.getElementById("dnsmgr-initial-data")
    if (el && el.textContent) {
      const parsed = JSON.parse(el.textContent) as SpaPayload
      if (parsed.path) {
        pageCache.set(parsed.path, { payload: parsed, ts: Date.now() })
      }
      return parsed
    }
  } catch (e) {
    console.error("Failed to parse initial payload:", e)
  }
  return {
    page: "index/index",
    path: window.location.pathname + window.location.search,
    props: {},
    shared: { islogin: false, user: null, is_sqlite: false },
  }
}

function getSystemTheme(): "light" | "dark" {
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
}

export function AppProvider({
  children,
  chunkPreloader,
}: {
  children: React.ReactNode
  chunkPreloader?: (url: string) => void
}) {
  const [payload, setPayload] = React.useState<SpaPayload>(() => readInitialPayload())
  const [isNavigating, setIsNavigating] = React.useState(false)
  const navSeqRef = React.useRef(0)

  const [theme, setThemeState] = React.useState<ThemeMode>(() => {
    const saved = localStorage.getItem("dnsmgr_theme")
    return saved === "light" || saved === "dark" || saved === "system" ? saved : "system"
  })
  const [resolvedTheme, setResolvedTheme] = React.useState<"light" | "dark">(() =>
    theme === "system" ? getSystemTheme() : theme
  )

  const applyTheme = React.useCallback((mode: ThemeMode) => {
    const actual = mode === "system" ? getSystemTheme() : mode
    setResolvedTheme(actual)
    document.documentElement.classList.toggle("dark", actual === "dark")
    document.documentElement.setAttribute("data-theme", actual)
  }, [])

  React.useEffect(() => {
    applyTheme(theme)
    const mq = window.matchMedia("(prefers-color-scheme: dark)")
    const listener = () => {
      if (theme === "system") applyTheme("system")
    }
    mq.addEventListener("change", listener)
    return () => mq.removeEventListener("change", listener)
  }, [theme, applyTheme])

  const setTheme = React.useCallback((mode: ThemeMode) => {
    localStorage.setItem("dnsmgr_theme", mode)
    setThemeState(mode)
  }, [])

  const prefetch = React.useCallback(
    (url: string) => {
      if (!url || /^https?:\/\//i.test(url) || url.startsWith("/logout") || url.startsWith("/mcp/skill")) return
      chunkPreloader?.(url)
      const cached = pageCache.get(url)
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) return
      if (inflightMap.has(url)) return
      getOrFetch(url).catch(() => {})
    },
    [chunkPreloader]
  )

  const loadUrl = React.useCallback(
    async (url: string, pushState: boolean, replace = false, forceFresh = false) => {
      const seq = ++navSeqRef.current
      chunkPreloader?.(url)

      const cached = !forceFresh ? pageCache.get(url) : undefined
      const isFresh = cached && Date.now() - cached.ts < CACHE_TTL_MS

      // SWR 瞬开：命中缓存时立即 0ms 切换页面，后台静默刷新最新数据
      if (isFresh && cached) {
        setPayload(cached.payload)
        if (pushState) {
          if (replace) window.history.replaceState({}, "", url)
          else window.history.pushState({}, "", url)
        }
        window.scrollTo({ top: 0 })
        // 后台无感刷新（如果缓存已超过 5 秒）
        if (Date.now() - cached.ts > 5000) {
          getOrFetch(url)
            .then((res) => {
              if (seq === navSeqRef.current && res.payload) {
                setPayload(res.payload)
              }
            })
            .catch(() => {})
        }
        return
      }

      setIsNavigating(true)
      try {
        const res = await getOrFetch(url)
        if (seq !== navSeqRef.current) return
        if (res.redirect) {
          if (res.redirect.startsWith("/logout") || res.redirect.startsWith("http")) {
            window.location.href = res.redirect
            return
          }
          const redRes = await getOrFetch(res.redirect)
          if (seq !== navSeqRef.current) return
          if (redRes.payload) {
            setPayload(redRes.payload)
            window.history.replaceState({}, "", res.redirect)
            window.scrollTo({ top: 0 })
          } else {
            window.location.href = res.redirect
          }
          return
        }
        if (res.payload) {
          setPayload(res.payload)
          if (pushState) {
            if (replace) window.history.replaceState({}, "", url)
            else window.history.pushState({}, "", url)
          }
          window.scrollTo({ top: 0 })
        }
      } catch {
        window.location.href = url
      } finally {
        if (seq === navSeqRef.current) setIsNavigating(false)
      }
    },
    [chunkPreloader]
  )

  const navigate = React.useCallback(
    async (url: string, options?: { replace?: boolean }) => {
      if (!url) return
      if (/^https?:\/\//i.test(url) || url.startsWith("/logout") || url.startsWith("/mcp/skill")) {
        window.location.href = url
        return
      }
      await loadUrl(url, true, Boolean(options?.replace))
    },
    [loadUrl]
  )

  const reload = React.useCallback(async () => {
    await loadUrl(window.location.pathname + window.location.search, false, false, true)
  }, [loadUrl])

  React.useEffect(() => {
    const unsub = onApiMutation(() => invalidateSpaCache())
    return unsub
  }, [])

  React.useEffect(() => {
    const onPopState = () => {
      loadUrl(window.location.pathname + window.location.search, false)
    }
    window.addEventListener("popstate", onPopState)
    return () => window.removeEventListener("popstate", onPopState)
  }, [loadUrl])

  return (
    <AppContext.Provider
      value={{
        page: payload.page,
        path: payload.path,
        props: payload.props || {},
        shared: payload.shared,
        isNavigating,
        navigate,
        prefetch,
        reload,
        theme,
        setTheme,
        resolvedTheme,
      }}
    >
      {children}
    </AppContext.Provider>
  )
}

export function useApp() {
  const ctx = React.useContext(AppContext)
  if (!ctx) throw new Error("useApp must be used within AppProvider")
  return ctx
}

export function SpaLink({
  href,
  className,
  children,
  onClick,
  onMouseEnter,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { navigate, prefetch } = useApp()
  const handleClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || props.target === "_blank") {
      return
    }
    if (!/^https?:\/\//i.test(href) && !href.startsWith("/logout")) {
      e.preventDefault()
      navigate(href)
    }
  }
  return (
    <a
      href={href}
      className={className}
      onClick={handleClick}
      onMouseEnter={(e) => {
        onMouseEnter?.(e)
        prefetch(href)
      }}
      {...props}
    >
      {children}
    </a>
  )
}
