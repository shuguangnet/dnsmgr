import * as React from "react"
import { fetchSpaPage, type SpaPayload } from "@/lib/api"

export type ThemeMode = "light" | "dark" | "system"

interface AppContextValue {
  page: string
  path: string
  props: Record<string, any>
  shared: SpaPayload["shared"]
  isNavigating: boolean
  navigate: (url: string, options?: { replace?: boolean }) => Promise<void>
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
      return JSON.parse(el.textContent)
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

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [payload, setPayload] = React.useState<SpaPayload>(() => readInitialPayload())
  const [isNavigating, setIsNavigating] = React.useState(false)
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

  const loadUrl = React.useCallback(async (url: string, pushState: boolean, replace = false) => {
    setIsNavigating(true)
    try {
      const res = await fetchSpaPage(url)
      if (res.redirect) {
        if (res.redirect.startsWith("/logout") || res.redirect.startsWith("http")) {
          window.location.href = res.redirect
          return
        }
        const redRes = await fetchSpaPage(res.redirect)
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
      setIsNavigating(false)
    }
  }, [])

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
    await loadUrl(window.location.pathname + window.location.search, false)
  }, [loadUrl])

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
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const { navigate } = useApp()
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
    <a href={href} className={className} onClick={handleClick} {...props}>
      {children}
    </a>
  )
}
