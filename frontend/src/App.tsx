import * as React from "react"
import { AlertCircle, RefreshCw } from "lucide-react"
import { AppProvider, useApp } from "@/lib/router"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"

// Lazy-loaded Shell (not downloaded on /login or /install!)
const AppShell = React.lazy(() => import("@/components/layout/AppShell").then((m) => ({ default: m.AppShell })))

// Lazy-loaded Pages by Feature Module
const loadLogin = () => import("@/pages/auth/LoginPage")
const loadSetPwd = () => import("@/pages/auth/SetPwdPage")
const loadInstall = () => import("@/pages/misc/InstallPage")
const loadDispatch = () => import("@/pages/misc/DispatchJumpPage")
const loadDashboard = () => import("@/pages/dashboard/DashboardPage")
const loadDomainList = () => import("@/pages/domain/DomainListPage")
const loadDomainAdd = () => import("@/pages/domain/DomainAddPage")
const loadDomainHealth = () => import("@/pages/domain/DomainHealthPage")
const loadRecord = () => import("@/pages/domain/RecordPage")
const loadSnapshots = () => import("@/pages/domain/RecordSnapshotsPage")
const loadSync = () => import("@/pages/domain/RecordSyncPage")
const loadDomainTools = () => import("@/pages/domain/DomainToolsPages")
const loadAccount = () => import("@/pages/domain/AccountPage")
const loadCloudflare = () => import("@/pages/cloudflare/CloudflarePages")
const loadDmonitor = () => import("@/pages/dmonitor/DmonitorPages")
const loadSchedule = () => import("@/pages/schedule/SchedulePages")
const loadOptimizeIp = () => import("@/pages/optimizeip/OptimizeIpPages")
const loadCert = () => import("@/pages/cert/CertPages")
const loadMcp = () => import("@/pages/mcp/McpPages")
const loadSystem = () => import("@/pages/system/SystemPages")
const loadUser = () => import("@/pages/user/UserPages")

export function preloadChunkByUrl(url: string) {
  const path = url.split("?")[0]
  if (path === "/" || path === "") return loadDashboard()
  if (path === "/domain") return loadDomainList()
  if (path === "/domain/add") return loadDomainAdd()
  if (path === "/domain/health") return loadDomainHealth()
  if (path.startsWith("/record/snapshots/")) return loadSnapshots()
  if (path.startsWith("/record/sync/")) return loadSync()
  if (path.startsWith("/record/") && /^\/record\/\d+/.test(path)) return loadRecord()
  if (path.startsWith("/record/") || path.startsWith("/domain/")) return loadDomainTools()
  if (path.startsWith("/account")) return loadAccount()
  if (path.startsWith("/cloudflare/")) return loadCloudflare()
  if (path.startsWith("/dmonitor/")) return loadDmonitor()
  if (path.startsWith("/schedule/")) return loadSchedule()
  if (path.startsWith("/optimizeip/")) return loadOptimizeIp()
  if (path.startsWith("/cert/")) return loadCert()
  if (path.startsWith("/mcp/")) return loadMcp()
  if (path.startsWith("/system/")) return loadSystem()
  if (path === "/user" || path === "/log") return loadUser()
  if (path === "/setpwd") return loadSetPwd()
}

const LoginPage = React.lazy(() => loadLogin().then((m) => ({ default: m.LoginPage })))
const SetPwdPage = React.lazy(() => loadSetPwd().then((m) => ({ default: m.SetPwdPage })))
const InstallPage = React.lazy(() => loadInstall().then((m) => ({ default: m.InstallPage })))
const DispatchJumpPage = React.lazy(() => loadDispatch().then((m) => ({ default: m.DispatchJumpPage })))
const DashboardPage = React.lazy(() => loadDashboard().then((m) => ({ default: m.DashboardPage })))
const DomainListPage = React.lazy(() => loadDomainList().then((m) => ({ default: m.DomainListPage })))
const DomainAddPage = React.lazy(() => loadDomainAdd().then((m) => ({ default: m.DomainAddPage })))
const DomainHealthPage = React.lazy(() => loadDomainHealth().then((m) => ({ default: m.DomainHealthPage })))
const RecordPage = React.lazy(() => loadRecord().then((m) => ({ default: m.RecordPage })))
const RecordSnapshotsPage = React.lazy(() => loadSnapshots().then((m) => ({ default: m.RecordSnapshotsPage })))
const RecordSyncPage = React.lazy(() => loadSync().then((m) => ({ default: m.RecordSyncPage })))

const DomainCategoryPage = React.lazy(() => loadDomainTools().then((m) => ({ default: m.DomainCategoryPage })))
const ExpireNoticePage = React.lazy(() => loadDomainTools().then((m) => ({ default: m.ExpireNoticePage })))
const RecordLogPage = React.lazy(() => loadDomainTools().then((m) => ({ default: m.RecordLogPage })))
const RecordSearchPage = React.lazy(() => loadDomainTools().then((m) => ({ default: m.RecordSearchPage })))
const SmartParsePage = React.lazy(() => loadDomainTools().then((m) => ({ default: m.SmartParsePage })))
const BatchAddPage = React.lazy(() => loadDomainTools().then((m) => ({ default: m.BatchAddPage })))
const BatchMultiDomainPage = React.lazy(() => loadDomainTools().then((m) => ({ default: m.BatchMultiDomainPage })))
const RecordImportPage = React.lazy(() => loadDomainTools().then((m) => ({ default: m.RecordImportPage })))
const WeightPage = React.lazy(() => loadDomainTools().then((m) => ({ default: m.WeightPage })))
const AliasPage = React.lazy(() => loadDomainTools().then((m) => ({ default: m.AliasPage })))

const AccountListPage = React.lazy(() => loadAccount().then((m) => ({ default: m.AccountListPage })))
const AccountFormPage = React.lazy(() => loadAccount().then((m) => ({ default: m.AccountFormPage })))
const CloudflareHostnamesPage = React.lazy(() => loadCloudflare().then((m) => ({ default: m.CloudflareHostnamesPage })))
const CloudflareTunnelsPage = React.lazy(() => loadCloudflare().then((m) => ({ default: m.CloudflareTunnelsPage })))

const DmonitorOverviewPage = React.lazy(() => loadDmonitor().then((m) => ({ default: m.DmonitorOverviewPage })))
const DmonitorTaskPage = React.lazy(() => loadDmonitor().then((m) => ({ default: m.DmonitorTaskPage })))
const DmonitorTaskFormPage = React.lazy(() => loadDmonitor().then((m) => ({ default: m.DmonitorTaskFormPage })))
const DmonitorTaskInfoPage = React.lazy(() => loadDmonitor().then((m) => ({ default: m.DmonitorTaskInfoPage })))

const ScheduleTaskPage = React.lazy(() => loadSchedule().then((m) => ({ default: m.ScheduleTaskPage })))
const ScheduleTaskFormPage = React.lazy(() => loadSchedule().then((m) => ({ default: m.ScheduleTaskFormPage })))

const OptimizeIpSetPage = React.lazy(() => loadOptimizeIp().then((m) => ({ default: m.OptimizeIpSetPage })))
const OptimizeIpListPage = React.lazy(() => loadOptimizeIp().then((m) => ({ default: m.OptimizeIpListPage })))
const OptimizeIpFormPage = React.lazy(() => loadOptimizeIp().then((m) => ({ default: m.OptimizeIpFormPage })))

const CertAccountListPage = React.lazy(() => loadCert().then((m) => ({ default: m.CertAccountListPage })))
const CertAccountFormPage = React.lazy(() => loadCert().then((m) => ({ default: m.CertAccountFormPage })))
const CertOrderListPage = React.lazy(() => loadCert().then((m) => ({ default: m.CertOrderListPage })))
const CertOrderFormPage = React.lazy(() => loadCert().then((m) => ({ default: m.CertOrderFormPage })))
const CertDeployListPage = React.lazy(() => loadCert().then((m) => ({ default: m.CertDeployListPage })))
const CertDeployFormPage = React.lazy(() => loadCert().then((m) => ({ default: m.CertDeployFormPage })))
const CertCnamePage = React.lazy(() => loadCert().then((m) => ({ default: m.CertCnamePage })))
const CertSetPage = React.lazy(() => loadCert().then((m) => ({ default: m.CertSetPage })))

const McpConfigPage = React.lazy(() => loadMcp().then((m) => ({ default: m.McpConfigPage })))
const McpTokensPage = React.lazy(() => loadMcp().then((m) => ({ default: m.McpTokensPage })))
const McpAuditPage = React.lazy(() => loadMcp().then((m) => ({ default: m.McpAuditPage })))

const CronSetPage = React.lazy(() => loadSystem().then((m) => ({ default: m.CronSetPage })))
const LoginSetPage = React.lazy(() => loadSystem().then((m) => ({ default: m.LoginSetPage })))
const NoticeSetPage = React.lazy(() => loadSystem().then((m) => ({ default: m.NoticeSetPage })))
const ProxySetPage = React.lazy(() => loadSystem().then((m) => ({ default: m.ProxySetPage })))
const UpdatePage = React.lazy(() => loadSystem().then((m) => ({ default: m.UpdatePage })))

const UserListPage = React.lazy(() => loadUser().then((m) => ({ default: m.UserListPage })))
const SystemLogPage = React.lazy(() => loadUser().then((m) => ({ default: m.SystemLogPage })))

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, message: "" }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || "页面渲染异常" }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-background">
          <Card className="max-w-md w-full text-center">
            <CardHeader className="items-center">
              <AlertCircle className="size-10 text-destructive" />
              <CardTitle className="mt-2">界面渲染出现异常</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground break-all">{this.state.message}</CardContent>
            <CardFooter className="justify-center gap-2">
              <Button onClick={() => window.location.reload()}>
                <RefreshCw className="size-4" /> 重新加载
              </Button>
            </CardFooter>
          </Card>
        </div>
      )
    }
    return this.props.children
  }
}

function PageFallback() {
  return (
    <div className="space-y-4 py-2">
      <div className="flex items-center justify-between">
        <Skeleton className="h-7 w-44" />
        <Skeleton className="h-8 w-28" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
        <Skeleton className="h-24 rounded-xl" />
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  )
}

const STANDALONE_PAGES = new Set(["auth/login", "install/index"])

function renderPage(page: string): React.ReactNode {
  switch (page) {
    case "auth/login":
      return <LoginPage />
    case "install/index":
      return <InstallPage />
    case "dispatch_jump":
      return <DispatchJumpPage />
    case "index/index":
      return <DashboardPage />
    case "index/setpwd":
      return <SetPwdPage />
    case "domain/domain":
      return <DomainListPage />
    case "domain/domain_add":
      return <DomainAddPage />
    case "domain/health":
      return <DomainHealthPage />
    case "domain/record":
    case "domain/qingcloud":
      return <RecordPage />
    case "domain/snapshots":
      return <RecordSnapshotsPage />
    case "domain/record_sync":
      return <RecordSyncPage />
    case "domain/category":
      return <DomainCategoryPage />
    case "domain/expire_notice":
      return <ExpireNoticePage />
    case "domain/log":
      return <RecordLogPage />
    case "domain/record_search":
      return <RecordSearchPage />
    case "domain/smartparse":
      return <SmartParsePage />
    case "domain/batchadd":
      return <BatchAddPage />
    case "domain/batchadd2":
      return <BatchMultiDomainPage mode="add" />
    case "domain/batchedit":
      return <BatchMultiDomainPage mode="edit" />
    case "domain/record_import":
      return <RecordImportPage />
    case "domain/weight":
      return <WeightPage />
    case "domain/alias":
      return <AliasPage />
    case "domain/account":
      return <AccountListPage />
    case "domain/account_add":
      return <AccountFormPage />
    case "cloudflare/hostnames":
      return <CloudflareHostnamesPage />
    case "cloudflare/tunnels":
      return <CloudflareTunnelsPage />
    case "dmonitor/overview":
      return <DmonitorOverviewPage />
    case "dmonitor/task":
      return <DmonitorTaskPage />
    case "dmonitor/taskform":
      return <DmonitorTaskFormPage />
    case "dmonitor/taskinfo":
      return <DmonitorTaskInfoPage />
    case "schedule/stask":
      return <ScheduleTaskPage />
    case "schedule/staskform":
      return <ScheduleTaskFormPage />
    case "optimizeip/opipset":
      return <OptimizeIpSetPage />
    case "optimizeip/opiplist":
      return <OptimizeIpListPage />
    case "optimizeip/opipform":
      return <OptimizeIpFormPage />
    case "cert/certaccount":
      return <CertAccountListPage deploy={0} />
    case "cert/deployaccount":
      return <CertAccountListPage deploy={1} />
    case "cert/account_form":
      return <CertAccountFormPage />
    case "cert/certorder":
      return <CertOrderListPage />
    case "cert/order_form":
      return <CertOrderFormPage />
    case "cert/deploytask":
      return <CertDeployListPage />
    case "cert/deploy_form":
      return <CertDeployFormPage />
    case "cert/cname":
      return <CertCnamePage />
    case "cert/certset":
      return <CertSetPage />
    case "mcp/mcpconfig":
      return <McpConfigPage />
    case "mcp/mcptokens":
      return <McpTokensPage />
    case "mcp/mcpaudit":
      return <McpAuditPage />
    case "system/cronset":
      return <CronSetPage />
    case "system/loginset":
      return <LoginSetPage />
    case "system/noticeset":
      return <NoticeSetPage />
    case "system/proxyset":
      return <ProxySetPage />
    case "system/update":
      return <UpdatePage />
    case "user/user":
      return <UserListPage />
    case "user/log":
      return <SystemLogPage />
    default:
      return (
        <div className="py-16 text-center space-y-3">
          <div className="text-lg font-semibold">未找到页面模块</div>
          <div className="text-xs text-muted-foreground font-mono">{page}</div>
          <Button variant="outline" size="sm" onClick={() => (window.location.href = "/")}>
            返回首页
          </Button>
        </div>
      )
  }
}

function AppContent() {
  const { page, shared, resolvedTheme } = useApp()
  const content = renderPage(page)
  const useStandalone = STANDALONE_PAGES.has(page) || (!shared.islogin && page === "dispatch_jump")

  return (
    <>
      <TooltipProvider delayDuration={200}>
        {useStandalone ? (
          <React.Suspense fallback={<div className="min-h-screen bg-background" />}>{content}</React.Suspense>
        ) : (
          <React.Suspense fallback={<div className="min-h-screen bg-background p-6"><PageFallback /></div>}>
            <AppShell>
              <React.Suspense fallback={<PageFallback />}>{content}</React.Suspense>
            </AppShell>
          </React.Suspense>
        )}
      </TooltipProvider>
      <Toaster theme={resolvedTheme} />
    </>
  )
}

export function App() {
  return (
    <ErrorBoundary>
      <AppProvider chunkPreloader={preloadChunkByUrl}>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  )
}
