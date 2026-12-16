import * as React from "react"
import { AlertCircle, RefreshCw } from "lucide-react"
import { AppProvider, useApp } from "@/lib/router"
import { AppShell } from "@/components/layout/AppShell"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

import { LoginPage } from "@/pages/auth/LoginPage"
import { SetPwdPage } from "@/pages/auth/SetPwdPage"
import { InstallPage } from "@/pages/misc/InstallPage"
import { DispatchJumpPage } from "@/pages/misc/DispatchJumpPage"
import { DashboardPage } from "@/pages/dashboard/DashboardPage"
import { DomainListPage } from "@/pages/domain/DomainListPage"
import { DomainAddPage } from "@/pages/domain/DomainAddPage"
import { RecordPage } from "@/pages/domain/RecordPage"
import { RecordSnapshotsPage } from "@/pages/domain/RecordSnapshotsPage"
import { RecordSyncPage } from "@/pages/domain/RecordSyncPage"
import {
  AliasPage,
  BatchAddPage,
  BatchMultiDomainPage,
  DomainCategoryPage,
  ExpireNoticePage,
  RecordImportPage,
  RecordLogPage,
  RecordSearchPage,
  SmartParsePage,
  WeightPage,
} from "@/pages/domain/DomainToolsPages"
import { AccountFormPage, AccountListPage } from "@/pages/domain/AccountPage"
import { CloudflareHostnamesPage, CloudflareTunnelsPage } from "@/pages/cloudflare/CloudflarePages"
import {
  DmonitorOverviewPage,
  DmonitorTaskFormPage,
  DmonitorTaskInfoPage,
  DmonitorTaskPage,
} from "@/pages/dmonitor/DmonitorPages"
import { ScheduleTaskFormPage, ScheduleTaskPage } from "@/pages/schedule/SchedulePages"
import { OptimizeIpFormPage, OptimizeIpListPage, OptimizeIpSetPage } from "@/pages/optimizeip/OptimizeIpPages"
import {
  CertAccountFormPage,
  CertAccountListPage,
  CertCnamePage,
  CertDeployFormPage,
  CertDeployListPage,
  CertOrderFormPage,
  CertOrderListPage,
  CertSetPage,
} from "@/pages/cert/CertPages"
import { McpAuditPage, McpConfigPage, McpTokensPage } from "@/pages/mcp/McpPages"
import { CronSetPage, LoginSetPage, NoticeSetPage, ProxySetPage, UpdatePage } from "@/pages/system/SystemPages"
import { SystemLogPage, UserListPage } from "@/pages/user/UserPages"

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

    // Domain & Records
    case "domain/domain":
      return <DomainListPage />
    case "domain/domain_add":
      return <DomainAddPage />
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

    // Accounts & Cloudflare
    case "domain/account":
      return <AccountListPage />
    case "domain/account_add":
      return <AccountFormPage />
    case "cloudflare/hostnames":
      return <CloudflareHostnamesPage />
    case "cloudflare/tunnels":
      return <CloudflareTunnelsPage />

    // Dmonitor / Schedule / OptimizeIP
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

    // SSL Certificates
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

    // MCP Governance
    case "mcp/mcpconfig":
      return <McpConfigPage />
    case "mcp/mcptokens":
      return <McpTokensPage />
    case "mcp/mcpaudit":
      return <McpAuditPage />

    // System & Users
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
        {useStandalone ? content : <AppShell>{content}</AppShell>}
      </TooltipProvider>
      <Toaster theme={resolvedTheme} />
    </>
  )
}

export function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ErrorBoundary>
  )
}
