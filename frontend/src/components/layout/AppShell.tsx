import * as React from "react"
import {
  Activity,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Cpu,
  FolderKanban,
  Globe,
  HeartPulse,
  Home,
  KeyRound,
  LayoutDashboard,
  ListChecks,
  Lock,
  LogOut,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  User as UserIcon,
  Users,
} from "lucide-react"
import { toast } from "sonner"
import { useApp, type ThemeMode } from "@/lib/router"
import { getJson, postForm } from "@/lib/api"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"

interface NavItem {
  title: string
  href?: string
  icon: React.ComponentType<{ className?: string }>
  pages?: string[]
  external?: boolean
  children?: { title: string; href: string; pages: string[]; external?: boolean }[]
}

const PAGE_TITLES: Record<string, string> = {
  "index/index": "仪表盘概览",
  "index/setpwd": "账号与安全设置",
  "domain/domain": "域名管理",
  "domain/domain_add": "添加域名",
  "domain/health": "域名健康体检",
  "domain/record": "解析记录管理",
  "domain/qingcloud": "解析记录管理 (青云)",
  "domain/batchadd": "批量添加解析",
  "domain/batchadd2": "多域名批量添加解析",
  "domain/batchedit": "批量修改解析",
  "domain/record_import": "批量导入解析记录",
  "domain/record_search": "全局解析搜索",
  "domain/smartparse": "智能解析助手",
  "domain/weight": "权重管理",
  "domain/alias": "别名管理",
  "domain/log": "域名操作日志",
  "domain/snapshots": "解析快照与回滚",
  "domain/record_sync": "跨平台记录同步",
  "domain/account": "域名账户",
  "domain/account_add": "配置域名账户",
  "domain/category": "域名分类",
  "domain/expire_notice": "域名到期提醒",
  "cloudflare/hostnames": "Cloudflare 自定义主机名",
  "cloudflare/tunnels": "Cloudflare Tunnels",
  "dmonitor/overview": "容灾运行概览",
  "dmonitor/task": "容灾切换策略",
  "dmonitor/taskform": "编辑切换策略",
  "dmonitor/taskinfo": "策略执行日志",
  "schedule/stask": "定时切换任务",
  "schedule/staskform": "编辑定时任务",
  "cert/certaccount": "SSL 证书账户",
  "cert/deployaccount": "自动部署账户",
  "cert/account_form": "配置证书/部署账户",
  "cert/certorder": "SSL 证书订单",
  "cert/order_form": "申请/编辑证书订单",
  "cert/deploytask": "自动部署任务",
  "cert/deploy_form": "编辑部署任务",
  "cert/cname": "CNAME 代理",
  "cert/certset": "自动续签设置",
  "optimizeip/opipset": "CF 优选 IP 设置",
  "optimizeip/opiplist": "CF 优选任务管理",
  "optimizeip/opipform": "编辑优选任务",
  "mcp/mcpconfig": "MCP 接入与工具",
  "mcp/mcptokens": "MCP Token 管理",
  "mcp/mcpaudit": "MCP 审计日志",
  "system/cronset": "计划任务配置",
  "system/loginset": "登录安全设置",
  "system/noticeset": "消息通知设置",
  "system/proxyset": "网络代理设置",
  "system/update": "系统在线更新",
  "user/user": "用户管理",
  "user/log": "系统操作日志",
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { page, shared, navigate, prefetch, isNavigating, theme, setTheme } = useApp()
  const user = shared.user
  const isAdmin = user?.level === 2
  const isUserType = user?.type === "user"
  const isSqlite = shared.is_sqlite

  const [collapsed, setCollapsed] = React.useState(false)
  const [mobileOpen, setMobileOpen] = React.useState(false)
  const [cmdOpen, setCmdOpen] = React.useState(false)
  const [cmdKw, setCmdKw] = React.useState("")
  const [searchResults, setSearchResults] = React.useState<{ domains: any[]; accounts: any[] }>({
    domains: [],
    accounts: [],
  })

  const navGroups = React.useMemo(() => {
    const groups: { label: string; items: NavItem[] }[] = []

    const mainItems: NavItem[] = []
    if (isUserType) {
      mainItems.push({ title: "后台首页", href: "/", icon: LayoutDashboard, pages: ["index/index"] })
    }
    mainItems.push({
      title: "域名管理",
      href: "/domain",
      icon: Globe,
      pages: [
        "domain/domain",
        "domain/domain_add",
        "domain/record",
        "domain/qingcloud",
        "domain/batchadd",
        "domain/batchadd2",
        "domain/batchedit",
        "domain/record_import",
        "domain/record_search",
        "domain/smartparse",
        "domain/weight",
        "domain/alias",
        "domain/log",
        "domain/snapshots",
        "domain/record_sync",
        "domain/expire_notice",
        "cloudflare/hostnames",
        "cloudflare/tunnels",
      ],
    })
    mainItems.push({
      title: "健康体检",
      href: "/domain/health",
      icon: HeartPulse,
      pages: ["domain/health"],
    })
    if (isAdmin) {
      mainItems.push({
        title: "域名账户",
        href: "/account",
        icon: KeyRound,
        pages: ["domain/account", "domain/account_add"],
      })
      mainItems.push({
        title: "域名分类",
        href: "/domain/category",
        icon: FolderKanban,
        pages: ["domain/category"],
      })
    }
    groups.push({ label: "核心管理", items: mainItems })

    if (isAdmin) {
      const opsItems: NavItem[] = []
      if (!isSqlite) {
        opsItems.push({
          title: "容灾切换",
          icon: Activity,
          pages: ["dmonitor/overview", "dmonitor/task", "dmonitor/taskform", "dmonitor/taskinfo"],
          children: [
            { title: "运行概览", href: "/dmonitor/overview", pages: ["dmonitor/overview"] },
            { title: "切换策略", href: "/dmonitor/task", pages: ["dmonitor/task", "dmonitor/taskform", "dmonitor/taskinfo"] },
          ],
        })
      }
      opsItems.push({
        title: "定时切换",
        href: "/schedule/stask",
        icon: CalendarClock,
        pages: ["schedule/stask", "schedule/staskform"],
      })
      opsItems.push({
        title: "SSL 证书",
        icon: ShieldCheck,
        pages: [
          "cert/certaccount",
          "cert/deployaccount",
          "cert/account_form",
          "cert/certorder",
          "cert/order_form",
          "cert/deploytask",
          "cert/deploy_form",
          "cert/cname",
          "cert/certset",
        ],
        children: [
          { title: "SSL 证书账户", href: "/cert/certaccount", pages: ["cert/certaccount"] },
          { title: "SSL 证书订单", href: "/cert/certorder", pages: ["cert/certorder", "cert/order_form"] },
          { title: "自动部署账户", href: "/cert/deployaccount", pages: ["cert/deployaccount"] },
          { title: "自动部署任务", href: "/cert/deploytask", pages: ["cert/deploytask", "cert/deploy_form"] },
          { title: "CNAME 代理", href: "/cert/cname", pages: ["cert/cname"] },
          { title: "自动续签设置", href: "/cert/certset", pages: ["cert/certset"] },
        ],
      })
      opsItems.push({
        title: "CF 优选 IP",
        icon: Sparkles,
        pages: ["optimizeip/opipset", "optimizeip/opiplist", "optimizeip/opipform"],
        children: [
          { title: "优选设置", href: "/optimizeip/opipset", pages: ["optimizeip/opipset"] },
          { title: "任务管理", href: "/optimizeip/opiplist", pages: ["optimizeip/opiplist", "optimizeip/opipform"] },
        ],
      })
      groups.push({ label: "高可用与证书", items: opsItems })
    }

    const sysItems: NavItem[] = []
    if (isUserType) {
      sysItems.push({
        title: "MCP 接口",
        icon: Plug,
        pages: ["mcp/mcpconfig", "mcp/mcptokens", "mcp/mcpaudit"],
        children: [
          { title: "接入与工具", href: "/mcp/config", pages: ["mcp/mcpconfig"] },
          { title: "Token 管理", href: "/mcp/tokens", pages: ["mcp/mcptokens"] },
          { title: "审计日志", href: "/mcp/audit", pages: ["mcp/mcpaudit"] },
        ],
      })
    }
    if (isAdmin) {
      sysItems.push({
        title: "系统设置",
        icon: Settings,
        pages: ["system/cronset", "system/loginset", "system/noticeset", "system/proxyset", "system/update"],
        children: [
          { title: "计划任务", href: "/system/cronset", pages: ["system/cronset"] },
          { title: "登录设置", href: "/system/loginset", pages: ["system/loginset"] },
          { title: "通知设置", href: "/system/noticeset", pages: ["system/noticeset"] },
          { title: "代理设置", href: "/system/proxyset", pages: ["system/proxyset"] },
          { title: "在线更新", href: "/system/update", pages: ["system/update"] },
          { title: "接口文档", href: "https://www.showdoc.com.cn/dnsmgr/11058996709621562", pages: [], external: true },
        ],
      })
      sysItems.push({ title: "用户管理", href: "/user", icon: Users, pages: ["user/user"] })
    }
    sysItems.push({ title: "操作日志", href: "/log", icon: ListChecks, pages: ["user/log"] })
    groups.push({ label: "AI 治理与系统", items: sysItems })

    return groups
  }, [isAdmin, isUserType, isSqlite])

  // Keyboard shortcut Ctrl/Cmd + K
  React.useEffect(() => {
    if (!isUserType) return
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setCmdOpen((o) => !o)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [isUserType])

  // Debounced quick search
  React.useEffect(() => {
    if (!cmdOpen || !isUserType) return
    const timer = setTimeout(async () => {
      const res = await postForm("/quicksearch", { kw: cmdKw })
      if (res.code === 0 && res.data) {
        setSearchResults({
          domains: Array.isArray(res.data.domains) ? res.data.domains : [],
          accounts: Array.isArray(res.data.accounts) ? res.data.accounts : [],
        })
      }
    }, 180)
    return () => clearTimeout(timer)
  }, [cmdOpen, cmdKw, isUserType])

  React.useEffect(() => {
    document.title = `${PAGE_TITLES[page] || "控制台"} - 聚合DNS管理系统`
  }, [page])

  const handleGo = (href: string, external?: boolean) => {
    setMobileOpen(false)
    setCmdOpen(false)
    if (external) {
      window.open(href, "_blank", "noreferrer")
      return
    }
    navigate(href)
  }

  const handleCleanCache = async () => {
    const res = await getJson("/cleancache")
    if (res.code === 0) toast.success("系统缓存已清理")
    else toast.error(res.msg || "清理失败")
  }

  const pageTitle = PAGE_TITLES[page] || "控制台"

  const renderNavContent = (isCompact: boolean) => (
    <div className="flex h-full flex-col">
      {/* Brand */}
      <div className={cn("flex h-14 items-center gap-2.5 border-b px-4 shrink-0", isCompact && "justify-center px-2")}>
        <button
          type="button"
          onClick={() => handleGo(isUserType ? "/" : "/domain")}
          className="flex items-center gap-2.5 text-left cursor-pointer group min-w-0"
        >
          <div className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shrink-0 shadow-xs">
            <Cpu className="size-4" />
          </div>
          {!isCompact && (
            <div className="min-w-0">
              <div className="text-sm font-semibold tracking-tight truncate leading-tight">聚合DNS</div>
              <div className="text-[11px] text-muted-foreground truncate leading-tight">DNS Manager</div>
            </div>
          )}
        </button>
      </div>

      {/* Nav Groups */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            {!isCompact && (
              <div className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">
                {group.label}
              </div>
            )}
            {group.items.map((item) => {
              const Icon = item.icon
              const isActive = item.pages?.includes(page) ?? false

              if (item.children && !isCompact) {
                return (
                  <Collapsible key={item.title} defaultOpen={isActive}>
                    <CollapsibleTrigger asChild>
                      <button
                        type="button"
                        className={cn(
                          "group flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors cursor-pointer",
                          isActive
                            ? "bg-sidebar-accent text-sidebar-accent-foreground"
                            : "text-sidebar-foreground/75 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
                        )}
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className="flex-1 text-left truncate">{item.title}</span>
                        <ChevronDown className="size-3.5 text-muted-foreground transition-transform duration-200 group-data-[state=closed]:-rotate-90" />
                      </button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="mt-1 ml-4 border-l pl-3 space-y-0.5">
                      {item.children.map((sub) => {
                        const subActive = sub.pages.includes(page)
                        return (
                          <button
                            key={sub.href}
                            type="button"
                            onMouseEnter={() => !sub.external && prefetch(sub.href)}
                            onFocus={() => !sub.external && prefetch(sub.href)}
                            onClick={() => handleGo(sub.href, sub.external)}
                            className={cn(
                              "flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                              subActive
                                ? "bg-primary text-primary-foreground shadow-xs"
                                : "text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                            )}
                          >
                            <span className="truncate">{sub.title}</span>
                          </button>
                        )
                      })}
                    </CollapsibleContent>
                  </Collapsible>
                )
              }

              // Leaf or compact dropdown
              const targetHref = item.href || item.children?.[0]?.href || "/"
              return (
                <button
                  key={item.title}
                  type="button"
                  title={item.title}
                  onMouseEnter={() => !item.external && prefetch(targetHref)}
                  onFocus={() => !item.external && prefetch(targetHref)}
                  onClick={() => handleGo(targetHref, item.external)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors cursor-pointer",
                    isCompact && "justify-center px-2",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-sidebar-foreground/75 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground"
                  )}
                >
                  <Icon className="size-4 shrink-0" />
                  {!isCompact && <span className="truncate">{item.title}</span>}
                </button>
              )
            })}
          </div>
        ))}
      </div>

      {/* Footer User */}
      <div className="border-t p-2.5 shrink-0">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg p-2 text-left transition-colors hover:bg-sidebar-accent cursor-pointer",
                isCompact && "justify-center"
              )}
            >
              <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-primary font-semibold text-xs shrink-0">
                {(user?.username || "U").slice(0, 2).toUpperCase()}
              </div>
              {!isCompact && (
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{user?.username || "用户"}</div>
                  <div className="text-[11px] text-muted-foreground truncate">
                    {isAdmin ? "超级管理员" : user?.type === "domain" ? "域名独立会话" : "普通用户"}
                  </div>
                </div>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-52">
            <DropdownMenuLabel>
              <div className="font-medium text-foreground">{user?.username}</div>
              <div className="text-xs font-normal text-muted-foreground mt-0.5">{user?.regtime || "在线"}</div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {isUserType && (
              <DropdownMenuItem onClick={() => handleGo("/setpwd")}>
                <Lock className="size-4" /> 修改密码 & 2FA
              </DropdownMenuItem>
            )}
            {isUserType && (
              <DropdownMenuItem onClick={handleCleanCache}>
                <Trash2 className="size-4" /> 清理系统缓存
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => (window.location.href = "/logout")}>
              <LogOut className="size-4" /> 退出登录
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Top Navigating Indicator */}
      {isNavigating && (
        <div className="fixed top-0 left-0 right-0 z-[100] h-0.5 bg-primary/15 overflow-hidden">
          <div className="h-full w-1/2 bg-primary animate-indeterminate" />
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col border-r bg-sidebar text-sidebar-foreground shrink-0 sticky top-0 h-screen transition-[width] duration-200",
          collapsed ? "w-16" : "w-60"
        )}
      >
        {renderNavContent(collapsed)}
      </aside>

      {/* Mobile Sidebar Sheet */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="p-0 w-64 bg-sidebar text-sidebar-foreground">
          <SheetHeader className="sr-only">
            <SheetTitle>导航菜单</SheetTitle>
          </SheetHeader>
          {renderNavContent(false)}
        </SheetContent>
      </Sheet>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/75 px-4 lg:px-6">
          <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setMobileOpen(true)}>
            <Menu className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden lg:inline-flex text-muted-foreground"
            onClick={() => setCollapsed((c) => !c)}
            title={collapsed ? "展开侧边栏" : "折叠侧边栏"}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          </Button>

          <Separator orientation="vertical" className="h-4 hidden sm:block" />

          {/* Breadcrumb */}
          <nav className="flex items-center gap-1.5 text-sm min-w-0">
            <button
              type="button"
              onClick={() => handleGo(isUserType ? "/" : "/domain")}
              className="text-muted-foreground hover:text-foreground transition-colors hidden sm:inline cursor-pointer"
            >
              控制台
            </button>
            <ChevronRight className="size-3.5 text-muted-foreground hidden sm:inline shrink-0" />
            <span className="font-medium truncate">{pageTitle}</span>
          </nav>

          <div className="ml-auto flex items-center gap-2">
            {isUserType && (
              <Button
                variant="outline"
                size="sm"
                className="text-muted-foreground font-normal h-8 px-2.5 sm:w-52 justify-between"
                onClick={() => setCmdOpen(true)}
              >
                <span className="flex items-center gap-2">
                  <Search className="size-3.5" />
                  <span className="hidden sm:inline text-xs">快捷搜索...</span>
                </span>
                <kbd className="hidden sm:inline-flex h-5 items-center rounded border bg-muted px-1.5 font-mono text-[10px] font-medium">
                  ⌘K
                </kbd>
              </Button>
            )}

            {/* Theme Switcher */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm" title="切换外观主题">
                  {theme === "dark" ? (
                    <Moon className="size-4" />
                  ) : theme === "light" ? (
                    <Sun className="size-4" />
                  ) : (
                    <Monitor className="size-4" />
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-36">
                <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as ThemeMode)}>
                  <DropdownMenuRadioItem value="light">浅色模式</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="dark">深色模式</DropdownMenuRadioItem>
                  <DropdownMenuRadioItem value="system">跟随系统</DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="ghost"
              size="icon-sm"
              title="平台首页"
              onClick={() => handleGo(isUserType ? "/" : "/domain")}
            >
              <Home className="size-4" />
            </Button>

            {/* Quick Account Dropdown on top right */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="sm" className="h-8 gap-1.5 px-2">
                  <UserIcon className="size-4" />
                  <span className="hidden md:inline text-xs font-medium max-w-[100px] truncate">
                    {user?.username}
                  </span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                  当前账户：{user?.username}
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {isUserType && (
                  <DropdownMenuItem onClick={() => handleGo("/setpwd")}>
                    <Lock className="size-4" /> 修改密码 & 2FA
                  </DropdownMenuItem>
                )}
                {isAdmin && (
                  <DropdownMenuItem onClick={() => handleGo("/mcp/config")}>
                    <Plug className="size-4" /> MCP 接口管理
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={() => window.open("https://www.showdoc.com.cn/dnsmgr/11058996709621562", "_blank", "noreferrer")}>
                  <BookOpen className="size-4" /> 接口文档
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => (window.location.href = "/logout")}>
                  <LogOut className="size-4" /> 退出登录
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 md:p-6 max-w-[1600px] w-full mx-auto space-y-5">{children}</main>
      </div>

      {/* Global Command Dialog (Ctrl+K) */}
      <CommandDialog open={cmdOpen} onOpenChange={setCmdOpen}>
        <CommandInput placeholder="输入域名、账户或功能名称快速跳转..." value={cmdKw} onValueChange={setCmdKw} />
        <CommandList>
          <CommandEmpty>没有找到匹配结果</CommandEmpty>
          {searchResults.domains.length > 0 && (
            <CommandGroup heading="域名解析">
              {searchResults.domains.map((d) => (
                <CommandItem key={`dom-${d.id}`} value={`domain-${d.name}-${d.remark || ""}`} onSelect={() => handleGo(d.url)}>
                  <Globe className="size-4 text-muted-foreground" />
                  <span className="font-mono font-medium">{d.name}</span>
                  {d.remark && <span className="text-xs text-muted-foreground truncate">({d.remark})</span>}
                  <Badge variant="secondary" className="ml-auto text-[10px]">
                    {d.typename}
                  </Badge>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {searchResults.accounts.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="域名账户">
                {searchResults.accounts.map((a) => (
                  <CommandItem key={`acc-${a.id}`} value={`account-${a.name}-${a.typename}`} onSelect={() => handleGo(a.url)}>
                    <KeyRound className="size-4 text-muted-foreground" />
                    <span>{a.name}</span>
                    {a.remark && <span className="text-xs text-muted-foreground truncate">({a.remark})</span>}
                    <Badge variant="outline" className="ml-auto text-[10px]">
                      {a.typename}
                    </Badge>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}
          <CommandSeparator />
          <CommandGroup heading="快捷导航">
            <CommandItem value="nav-dashboard 首页" onSelect={() => handleGo("/")}>
              <LayoutDashboard className="size-4 text-muted-foreground" /> 后台首页
            </CommandItem>
            <CommandItem value="nav-domain 域名管理" onSelect={() => handleGo("/domain")}>
              <Globe className="size-4 text-muted-foreground" /> 域名管理
            </CommandItem>
            <CommandItem value="nav-health 域名健康体检 DNS Health Check" onSelect={() => handleGo("/domain/health")}>
              <HeartPulse className="size-4 text-muted-foreground" /> 域名健康度体检中心
            </CommandItem>
            <CommandItem value="nav-search 全局解析搜索" onSelect={() => handleGo("/record/search")}>
              <Search className="size-4 text-muted-foreground" /> 全局解析搜索
            </CommandItem>
            {isAdmin && (
              <>
                <CommandItem value="nav-account 域名账户" onSelect={() => handleGo("/account")}>
                  <KeyRound className="size-4 text-muted-foreground" /> 域名账户
                </CommandItem>
                <CommandItem value="nav-cert SSL证书" onSelect={() => handleGo("/cert/certorder")}>
                  <ShieldCheck className="size-4 text-muted-foreground" /> SSL 证书订单
                </CommandItem>
                <CommandItem value="nav-mcp MCP接口" onSelect={() => handleGo("/mcp/config")}>
                  <Plug className="size-4 text-muted-foreground" /> MCP 接入与工具
                </CommandItem>
                <CommandItem value="nav-tokens MCP Token" onSelect={() => handleGo("/mcp/tokens")}>
                  <KeyRound className="size-4 text-muted-foreground" /> MCP Token 管理
                </CommandItem>
                <CommandItem value="nav-audit MCP审计日志" onSelect={() => handleGo("/mcp/audit")}>
                  <ListChecks className="size-4 text-muted-foreground" /> MCP 审计日志
                </CommandItem>
                <CommandItem value="nav-system 系统设置" onSelect={() => handleGo("/system/noticeset")}>
                  <Settings className="size-4 text-muted-foreground" /> 通知设置
                </CommandItem>
              </>
            )}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </div>
  )
}
