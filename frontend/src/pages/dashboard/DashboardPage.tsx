import * as React from "react"
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Globe,
  HeartPulse,
  KeyRound,
  Plug,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
} from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { getJson, postForm } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Skeleton } from "@/components/ui/skeleton"
import { Separator } from "@/components/ui/separator"

export function DashboardPage() {
  const { props, shared, navigate } = useApp()
  const isAdmin = shared.user?.level === 2
  const isSqlite = shared.is_sqlite
  const info = props.info || {}

  const [stat, setStat] = React.useState<Record<string, any> | null>(() => props.initialStat || null)
  const [loading, setLoading] = React.useState(() => !props.initialStat)

  const loadStat = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await postForm("/", { do: "stat" })
      if (res && typeof res === "object") {
        setStat(res)
      }
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    if (props.initialStat) {
      setStat(props.initialStat)
      setLoading(false)
    } else {
      loadStat()
    }
  }, [props.initialStat, loadStat])

  const handleCleanCache = async () => {
    const res = await getJson("/cleancache")
    if (res.code === 0) toast.success("系统缓存清理成功")
    else toast.error(res.msg || "清理失败")
  }

  const kpiCards = [
    {
      label: "托管域名",
      value: stat?.domains ?? 0,
      icon: Globe,
      href: "/domain",
      hint: "查看与管理解析记录",
    },
    ...(isAdmin
      ? [
          {
            label: "SSL 证书订单",
            value: stat?.certs ?? 0,
            icon: ShieldCheck,
            href: "/cert/certorder",
            hint: `已签发 ${stat?.certorder_status_3 ?? 0} · 异常 ${stat?.certorder_status_5 ?? 0}`,
          },
          {
            label: "自动部署任务",
            value: stat?.deploys ?? 0,
            icon: UploadCloud,
            href: "/cert/deploytask",
            hint: `成功 ${stat?.certdeploy_status_1 ?? 0} · 失败 ${stat?.certdeploy_status_2 ?? 0}`,
          },
          ...(!isSqlite
            ? [
                {
                  label: "容灾切换策略",
                  value: stat?.tasks ?? 0,
                  icon: Activity,
                  href: "/dmonitor/task",
                  hint: `启用 ${stat?.dmonitor_active ?? 0} · 异常 ${stat?.dmonitor_status_1 ?? 0}`,
                },
              ]
            : []),
        ]
      : []),
  ]

  return (
    <div className="space-y-6">
      <PageHeader
        title={`欢迎回来，${shared.user?.username || "管理员"}`}
        description="多平台域名解析、SSL 证书自动化与 AI MCP 治理中心"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadStat} disabled={loading}>
              <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /> 刷新数据
            </Button>
            <Button variant="outline" size="sm" onClick={handleCleanCache}>
              <Trash2 className="size-3.5" /> 清理缓存
            </Button>
            <Button size="sm" onClick={() => navigate("/domain")}>
              <Globe className="size-3.5" /> 管理域名
            </Button>
          </>
        }
      />

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon
          return (
            <Card
              key={card.label}
              onClick={() => navigate(card.href)}
              className="cursor-pointer transition-all hover:border-foreground/25 hover:shadow-sm gap-3 py-5"
            >
              <CardHeader className="flex-row items-center justify-between space-y-0 pb-1">
                <CardDescription className="text-xs font-medium">{card.label}</CardDescription>
                <div className="flex size-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <Icon className="size-4" />
                </div>
              </CardHeader>
              <CardContent className="space-y-1">
                {loading ? (
                  <Skeleton className="h-8 w-20" />
                ) : (
                  <div className="text-3xl font-bold tracking-tight tabular-nums">{card.value}</div>
                )}
                <div className="flex items-center justify-between text-xs text-muted-foreground pt-1">
                  <span className="truncate">{card.hint}</span>
                  <ArrowUpRight className="size-3.5 shrink-0 opacity-60" />
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Operations Status + Quick Actions */}
      {isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* SSL & Deploy Health */}
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">服务运行态势</CardTitle>
              <CardDescription>实时聚合 SSL 证书、容灾引擎与 CF 优选任务健康状态</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-lg border p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">SSL 证书状态</span>
                    <ShieldCheck className="size-4 text-muted-foreground" />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="success">已签发 {stat?.certorder_status_3 ?? 0}</Badge>
                    <Badge variant="warning">7天到期 {stat?.certorder_status_6 ?? 0}</Badge>
                    <Badge variant="destructive">已过期 {stat?.certorder_status_7 ?? 0}</Badge>
                    {(stat?.certorder_status_5 ?? 0) > 0 && (
                      <Badge variant="destructive">失败 {stat?.certorder_status_5}</Badge>
                    )}
                  </div>
                </div>

                <div className="rounded-lg border p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">证书自动部署</span>
                    <UploadCloud className="size-4 text-muted-foreground" />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="success">正常 {stat?.certdeploy_status_1 ?? 0}</Badge>
                    <Badge variant="secondary">待部署 {stat?.certdeploy_status_0 ?? 0}</Badge>
                    <Badge variant={Number(stat?.certdeploy_status_2 ?? 0) > 0 ? "destructive" : "outline"}>
                      失败 {stat?.certdeploy_status_2 ?? 0}
                    </Badge>
                  </div>
                </div>

                <div className="rounded-lg border p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">CF 优选 IP</span>
                    <Sparkles className="size-4 text-muted-foreground" />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="info">运行中 {stat?.optimizeip_active ?? 0}</Badge>
                    <Badge variant="success">正常 {stat?.optimizeip_status_1 ?? 0}</Badge>
                    <Badge variant={Number(stat?.optimizeip_status_2 ?? 0) > 0 ? "destructive" : "outline"}>
                      异常 {stat?.optimizeip_status_2 ?? 0}
                    </Badge>
                  </div>
                </div>
              </div>

              {!isSqlite && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border bg-muted/30 px-4 py-3">
                  <div className="flex items-center gap-2.5">
                    {stat?.dmonitor_state === 1 ? (
                      <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />
                    ) : (
                      <AlertTriangle className="size-4 text-amber-500 shrink-0" />
                    )}
                    <div>
                      <div className="text-sm font-medium">
                        容灾监控引擎：{stat?.dmonitor_state === 1 ? "正常运行中" : "未检测到心跳"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        正常策略 {stat?.dmonitor_status_0 ?? 0} · 异常告警 {stat?.dmonitor_status_1 ?? 0} · 已启用{" "}
                        {stat?.dmonitor_active ?? 0}
                      </div>
                    </div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => navigate("/dmonitor/overview")}>
                    运行概览
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Quick Actions */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">常用快捷入口</CardTitle>
              <CardDescription>高频运维与 AI 接口治理操作</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-2">
              <Button variant="outline" className="justify-start" onClick={() => navigate("/domain/add")}>
                <Globe className="size-4 text-muted-foreground" /> 添加托管域名
              </Button>
              <Button variant="outline" className="justify-start" onClick={() => navigate("/domain/health")}>
                <HeartPulse className="size-4 text-muted-foreground" /> 域名健康度体检中心
              </Button>
              <Button variant="outline" className="justify-start" onClick={() => navigate("/record/search")}>
                <Search className="size-4 text-muted-foreground" /> 全局解析记录搜索
              </Button>
              <Button variant="outline" className="justify-start" onClick={() => navigate("/account")}>
                <KeyRound className="size-4 text-muted-foreground" /> 管理云平台 API 账户
              </Button>
              <Button variant="outline" className="justify-start" onClick={() => navigate("/mcp/config")}>
                <Plug className="size-4 text-muted-foreground" /> MCP 接口与安全审计
              </Button>
              <Button variant="outline" className="justify-start" onClick={() => navigate("/domain/expirenotice")}>
                <Clock className="size-4 text-muted-foreground" /> 域名到期提醒设置
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* System Info */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Server className="size-4" /> 运行环境信息
              </CardTitle>
              <CardDescription className="mt-1">当前服务器与框架运行参数</CardDescription>
            </div>
            {shared.version && <Badge variant="secondary">v{shared.version}</Badge>}
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 text-sm">
            {[
              ["PHP 版本", info.php_version],
              ["数据库版本", info.mysql_version],
              ["框架版本", `ThinkPHP ${info.framework_version || ""}`],
              ["Web 服务器", info.software],
              ["服务器时间", info.date],
              ["操作系统", info.os],
            ].map(([k, v]) => (
              <div key={String(k)} className="flex flex-col gap-0.5 py-2 border-b last:border-b-0">
                <span className="text-xs text-muted-foreground">{k}</span>
                <span className="font-mono text-xs truncate" title={String(v || "")}>
                  {v || "-"}
                </span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
