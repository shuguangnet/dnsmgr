import * as React from "react"
import {
  AlertCircle,
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  Globe,
  HeartPulse,
  Info,
  Link2Off,
  MailWarning,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Square,
} from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm } from "@/lib/api"
import { cn, copyToClipboard, downloadTextFile } from "@/lib/utils"
import { PageHeader } from "@/components/common/PageHeader"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

interface HealthIssue {
  level: "critical" | "warning" | "info"
  category: "ns" | "dangling" | "mail" | "ssl" | "expire"
  title: string
  suggestion: string
}

interface HealthItem {
  did: number
  domain: string
  type: string
  typename: string
  icon?: string
  remark?: string
  scanned: boolean
  score: number | null
  grade: string | null
  ns_status: string
  ns_detail: any
  dangling_count: number
  dangling_detail: any
  mail_status: string
  mail_detail: any
  ssl_status: string
  ssl_detail: any
  expire_status: string
  expire_detail: any
  issues: HealthIssue[]
  checked_at: string | null
}

function computeSummary(items: HealthItem[]) {
  let scanned = 0
  let scoreSum = 0
  let criticalDomains = 0
  let nsIssues = 0
  let danglingDomains = 0
  let danglingRecords = 0
  let mailIssues = 0
  let sslIssues = 0
  let expireIssues = 0

  for (const it of items) {
    if (!it.scanned) continue
    scanned++
    scoreSum += it.score ?? 0
    if (it.ns_status !== "ok") nsIssues++
    if (it.dangling_count > 0) {
      danglingDomains++
      danglingRecords += it.dangling_count
    }
    if (it.mail_status !== "ok") mailIssues++
    if (it.ssl_status === "expired" || it.ssl_status === "warning") sslIssues++
    if (it.expire_status === "expired" || it.expire_status === "warning") expireIssues++
    if (it.issues?.some((x) => x.level === "critical")) criticalDomains++
  }

  const avgScore = scanned > 0 ? Math.round(scoreSum / scanned) : null
  const avgGrade =
    avgScore === null ? "-" : avgScore >= 90 ? "A" : avgScore >= 75 ? "B" : avgScore >= 60 ? "C" : "D"

  return {
    total_domains: items.length,
    scanned_domains: scanned,
    avg_score: avgScore,
    avg_grade: avgGrade,
    critical_domains: criticalDomains,
    ns_issues: nsIssues,
    dangling_domains: danglingDomains,
    dangling_records: danglingRecords,
    mail_issues: mailIssues,
    ssl_issues: sslIssues,
    expire_issues: expireIssues,
  }
}

function scoreColorClass(score: number | null) {
  if (score === null) return "text-muted-foreground"
  if (score >= 90) return "text-emerald-600 dark:text-emerald-400"
  if (score >= 75) return "text-blue-600 dark:text-blue-400"
  if (score >= 60) return "text-amber-600 dark:text-amber-400"
  return "text-destructive"
}

function scoreStrokeColor(score: number | null) {
  if (score === null) return "stroke-muted-foreground/30"
  if (score >= 90) return "stroke-emerald-500"
  if (score >= 75) return "stroke-blue-500"
  if (score >= 60) return "stroke-amber-500"
  return "stroke-destructive"
}

function gradeBadgeVariant(grade: string | null): any {
  if (grade === "A") return "success"
  if (grade === "B") return "info"
  if (grade === "C") return "warning"
  if (grade === "D") return "destructive"
  return "secondary"
}

function ScoreGauge({ score, grade }: { score: number | null; grade: string }) {
  const radius = 52
  const circumference = 2 * Math.PI * radius
  const pct = score === null ? 0 : Math.max(0, Math.min(100, score))
  const offset = circumference * (1 - pct / 100)

  return (
    <div className="relative flex items-center justify-center size-36 shrink-0">
      <svg className="size-36 -rotate-90" viewBox="0 0 128 128">
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          strokeWidth="10"
          className="stroke-muted"
        />
        <circle
          cx="64"
          cy="64"
          r={radius}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={cn("transition-all duration-700 ease-out", scoreStrokeColor(score))}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className={cn("text-3xl font-bold tabular-nums leading-none", scoreColorClass(score))}>
          {score === null ? "--" : score}
        </div>
        <div className="text-xs text-muted-foreground mt-1">
          评级 <span className="font-semibold text-foreground">{grade}</span>
        </div>
      </div>
    </div>
  )
}

function DimPill({ label, status }: { label: string; status: "ok" | "warning" | "error" | "muted" }) {
  const styles = {
    ok: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400 border-emerald-500/20",
    warning: "bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/25",
    error: "bg-destructive/12 text-destructive border-destructive/25",
    muted: "bg-muted text-muted-foreground border-transparent",
  }[status]
  return (
    <span className={cn("inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium", styles)}>
      {label}
    </span>
  )
}

type FilterMode = "all" | "critical" | "ns" | "dangling" | "mail" | "ssl" | "expire" | "healthy" | "unscanned"

export function DomainHealthPage() {
  const { props, navigate, prefetch } = useApp()
  const initialData = props.healthData || { items: [], summary: {} }

  const [items, setItems] = React.useState<HealthItem[]>(() =>
    Array.isArray(initialData.items) ? initialData.items : []
  )
  const [kw, setKw] = React.useState("")
  const [filter, setFilter] = React.useState<FilterMode>("all")
  const [scanningAll, setScanningAll] = React.useState(false)
  const [scanningId, setScanningId] = React.useState<number | null>(null)
  const [progress, setProgress] = React.useState({ done: 0, total: 0, current: "" })
  const stopRef = React.useRef(false)
  const [detailItem, setDetailItem] = React.useState<HealthItem | null>(null)

  React.useEffect(() => {
    if (Array.isArray(props.healthData?.items)) {
      setItems(props.healthData.items)
    }
  }, [props.healthData])

  const summary = React.useMemo(() => computeSummary(items), [items])

  const upsertItem = React.useCallback((updated: HealthItem) => {
    setItems((prev) => {
      const next = prev.map((it) => (it.did === updated.did ? updated : it))
      next.sort((a, b) => {
        if (a.scanned !== b.scanned) return a.scanned ? -1 : 1
        if (a.scanned && b.scanned) return (a.score ?? 100) - (b.score ?? 100)
        return a.did - b.did
      })
      return next
    })
    setDetailItem((cur) => (cur && cur.did === updated.did ? updated : cur))
  }, [])

  const scanSingle = async (item: HealthItem, silent = false) => {
    setScanningId(item.did)
    try {
      const res = await postForm("/domain/health/scan", { id: item.did })
      if (res.code === 0 && res.data) {
        upsertItem(res.data)
        if (!silent) toast.success(`${item.domain} 体检完成（${res.data.score} 分 / ${res.data.grade} 级）`)
        return true
      } else {
        if (!silent) toast.error(res.msg || `${item.domain} 体检失败`)
        return false
      }
    } finally {
      setScanningId((cur) => (cur === item.did ? null : cur))
    }
  }

  const scanAll = async () => {
    if (items.length === 0) return toast.info("当前没有可体检的托管域名")
    stopRef.current = false
    setScanningAll(true)
    const queue = [...items]
    const total = queue.length
    let done = 0
    let okCount = 0
    setProgress({ done: 0, total, current: queue[0]?.domain || "" })

    const concurrency = Math.min(3, total)
    let cursor = 0

    const worker = async () => {
      while (!stopRef.current) {
        const idx = cursor++
        if (idx >= queue.length) break
        const target = queue[idx]
        setProgress((p) => ({ ...p, current: target.domain }))
        const res = await postForm("/domain/health/scan", { id: target.did })
        if (res.code === 0 && res.data) {
          upsertItem(res.data)
          okCount++
        }
        done++
        setProgress((p) => ({ ...p, done }))
      }
    }

    await Promise.all(Array.from({ length: concurrency }, () => worker()))
    setScanningAll(false)
    if (stopRef.current) {
      toast.info(`已停止体检，已完成 ${done} / ${total} 个域名`)
    } else {
      toast.success(`全站健康体检完成：成功扫描 ${okCount} / ${total} 个域名`)
    }
  }

  const refreshSaved = async () => {
    const res = await postForm("/domain/health/data", {})
    if (res.code === 0 && res.data?.items) {
      setItems(res.data.items)
      toast.success("已刷新最新体检报告")
    }
  }

  const exportReport = () => {
    const payload = {
      generated_at: new Date().toISOString(),
      summary,
      items,
    }
    downloadTextFile(`dns-health-report-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(payload, null, 2), "application/json")
    toast.success("健康体检报告已导出")
  }

  const filteredItems = React.useMemo(() => {
    const q = kw.trim().toLowerCase()
    return items.filter((it) => {
      if (q && !`${it.domain} ${it.typename} ${it.remark || ""}`.toLowerCase().includes(q)) {
        return false
      }
      switch (filter) {
        case "critical":
          return it.scanned && it.issues?.some((x) => x.level === "critical")
        case "ns":
          return it.scanned && it.ns_status !== "ok"
        case "dangling":
          return it.scanned && it.dangling_count > 0
        case "mail":
          return it.scanned && it.mail_status !== "ok"
        case "ssl":
          return it.scanned && (it.ssl_status === "expired" || it.ssl_status === "warning")
        case "expire":
          return it.scanned && (it.expire_status === "expired" || it.expire_status === "warning")
        case "healthy":
          return it.scanned && (it.score ?? 0) >= 90
        case "unscanned":
          return !it.scanned
        default:
          return true
      }
    })
  }, [items, kw, filter])

  const dimensionCards: {
    key: FilterMode
    label: string
    count: number
    sub: string
    icon: React.ComponentType<{ className?: string }>
    danger?: boolean
  }[] = [
    {
      key: "ns",
      label: "NS 归属异常",
      count: summary.ns_issues,
      sub: "公网权威 NS 与绑定账户不一致",
      icon: Globe,
      danger: summary.ns_issues > 0,
    },
    {
      key: "dangling",
      label: "悬空 CNAME 风险",
      count: summary.dangling_domains,
      sub: summary.dangling_records > 0 ? `共发现 ${summary.dangling_records} 条悬空记录` : "未发现子域名接管风险",
      icon: Link2Off,
      danger: summary.dangling_domains > 0,
    },
    {
      key: "mail",
      label: "邮件安全缺失",
      count: summary.mail_issues,
      sub: "SPF / DMARC / DKIM 不完整",
      icon: MailWarning,
    },
    {
      key: "ssl",
      label: "SSL 证书异常",
      count: summary.ssl_issues,
      sub: "已过期或 14 天内临期",
      icon: ShieldAlert,
      danger: summary.ssl_issues > 0,
    },
    {
      key: "expire",
      label: "域名临期/过期",
      count: summary.expire_issues,
      sub: "30 天内到期或已过期",
      icon: CalendarClock,
      danger: summary.expire_issues > 0,
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="域名健康度体检中心"
        badge={<Badge variant="secondary">DNS Health Check</Badge>}
        description="一键扫描全部托管域名的权威 NS 归属、悬空 CNAME 接管风险、SPF/DMARC/DKIM 邮件安全、SSL 与域名临期状态"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={refreshSaved} disabled={scanningAll}>
              <RefreshCw className="size-3.5" /> 刷新
            </Button>
            <Button variant="outline" size="sm" onClick={exportReport} disabled={items.length === 0}>
              <Download className="size-3.5" /> 导出报告
            </Button>
            {scanningAll ? (
              <Button variant="destructive" size="sm" onClick={() => { stopRef.current = true }}>
                <Square className="size-3.5" /> 停止扫描
              </Button>
            ) : (
              <Button size="sm" onClick={scanAll} disabled={items.length === 0}>
                <Play className="size-3.5" /> 一键全量体检 ({items.length})
              </Button>
            )}
          </>
        }
      />

      {/* Live Scan Progress Bar */}
      {scanningAll && (
        <Card className="border-primary/30 bg-primary/[0.03] py-4 gap-2">
          <CardContent className="space-y-2.5">
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-2 font-medium">
                <RefreshCw className="size-4 animate-spin text-primary" />
                <span>正在并发体检全站域名...</span>
                {progress.current && (
                  <Badge variant="outline" className="font-mono text-xs">{progress.current}</Badge>
                )}
              </div>
              <span className="font-mono text-xs text-muted-foreground tabular-nums">
                {progress.done} / {progress.total} ({progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0}%)
              </span>
            </div>
            <Progress value={progress.total > 0 ? (progress.done / progress.total) * 100 : 0} />
          </CardContent>
        </Card>
      )}

      {/* Health Score Dashboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Overall Gauge Card */}
        <Card className="lg:col-span-4 justify-center">
          <CardContent className="flex items-center gap-5 pt-1">
            <ScoreGauge score={summary.avg_score} grade={summary.avg_grade} />
            <div className="space-y-2 min-w-0 flex-1">
              <div className="text-sm font-semibold">全站综合健康分</div>
              <div className="text-xs text-muted-foreground space-y-1">
                <div>
                  已体检：<strong className="text-foreground tabular-nums">{summary.scanned_domains}</strong> / {summary.total_domains} 个域名
                </div>
                <div>
                  高危域名：
                  <strong className={summary.critical_domains > 0 ? "text-destructive tabular-nums" : "text-emerald-600 dark:text-emerald-400 tabular-nums"}>
                    {summary.critical_domains}
                  </strong>{" "}
                  个
                </div>
              </div>
              {summary.scanned_domains === 0 && (
                <Button size="xs" onClick={scanAll} disabled={scanningAll || items.length === 0}>
                  <HeartPulse className="size-3.5" /> 立即首次体检
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 5 Dimension Cards (clickable to filter) */}
        <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
          {dimensionCards.map((c) => {
            const Icon = c.icon
            const active = filter === c.key
            return (
              <Card
                key={c.key}
                onClick={() => setFilter((cur) => (cur === c.key ? "all" : c.key))}
                className={cn(
                  "cursor-pointer transition-all py-4 gap-2 hover:border-foreground/30",
                  active && "ring-2 ring-primary border-primary"
                )}
              >
                <CardHeader className="px-4 flex-row items-center justify-between space-y-0">
                  <CardDescription className="text-xs font-medium truncate">{c.label}</CardDescription>
                  <Icon className={cn("size-4 shrink-0", c.count > 0 && c.danger ? "text-destructive" : "text-muted-foreground")} />
                </CardHeader>
                <CardContent className="px-4 space-y-1">
                  <div
                    className={cn(
                      "text-2xl font-bold tabular-nums",
                      c.count > 0 ? (c.danger ? "text-destructive" : "text-amber-600 dark:text-amber-400") : "text-emerald-600 dark:text-emerald-400"
                    )}
                  >
                    {c.count}
                  </div>
                  <div className="text-[11px] text-muted-foreground leading-snug line-clamp-2">{c.sub}</div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(
            [
              ["all", `全部 (${items.length})`],
              ["critical", `高危 (${summary.critical_domains})`],
              ["healthy", "健康 A 级"],
              ["unscanned", `未体检 (${items.length - summary.scanned_domains})`],
            ] as [FilterMode, string][]
          ).map(([k, label]) => (
            <Button
              key={k}
              size="xs"
              variant={filter === k ? "default" : "outline"}
              onClick={() => setFilter(k)}
            >
              {label}
            </Button>
          ))}
          {!["all", "critical", "healthy", "unscanned"].includes(filter) && (
            <Button size="xs" variant="secondary" onClick={() => setFilter("all")}>
              清除维度筛选 ×
            </Button>
          )}
        </div>
        <Input
          value={kw}
          onChange={(e) => setKw(e.target.value)}
          placeholder="搜索域名或解析商..."
          className="h-8 w-full sm:w-56"
        />
      </div>

      {/* Domain Health Matrix Table */}
      <div className="rounded-xl border bg-card shadow-xs overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead>域名</TableHead>
              <TableHead>健康评分</TableHead>
              <TableHead>5 维度安全状态</TableHead>
              <TableHead>问题摘要</TableHead>
              <TableHead>体检时间</TableHead>
              <TableHead className="text-right">操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredItems.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="h-32 text-center text-sm text-muted-foreground">
                  当前筛选条件下没有匹配的域名
                </TableCell>
              </TableRow>
            ) : (
              filteredItems.map((it) => {
                const critCount = it.issues?.filter((x) => x.level === "critical").length ?? 0
                const warnCount = it.issues?.filter((x) => x.level === "warning").length ?? 0
                const isRowScanning = scanningId === it.did

                return (
                  <TableRow key={it.did}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {it.icon && (
                          <img src={`/static/images/${it.icon}`} alt="" className="size-4 object-contain shrink-0" />
                        )}
                        <div>
                          <button
                            type="button"
                            onMouseEnter={() => prefetch(`/record/${it.did}`)}
                            onClick={() => navigate(`/record/${it.did}`)}
                            className="font-mono font-semibold text-sm hover:underline text-left cursor-pointer"
                          >
                            {it.domain}
                          </button>
                          <div className="text-[11px] text-muted-foreground">{it.typename}</div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {it.scanned ? (
                        <div className="flex items-center gap-2">
                          <Badge variant={gradeBadgeVariant(it.grade)} className="font-mono">
                            {it.grade} · {it.score}
                          </Badge>
                        </div>
                      ) : (
                        <Badge variant="outline">未体检</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {it.scanned ? (
                        <div className="flex flex-wrap gap-1">
                          <DimPill
                            label="NS"
                            status={it.ns_status === "ok" ? "ok" : it.ns_status === "mismatch" ? "error" : "warning"}
                          />
                          <DimPill
                            label={it.dangling_count > 0 ? `CNAME(${it.dangling_count})` : "CNAME"}
                            status={it.dangling_count > 0 ? "error" : "ok"}
                          />
                          <DimPill
                            label="邮件"
                            status={it.mail_status === "ok" ? "ok" : it.mail_status === "missing" ? "warning" : "warning"}
                          />
                          <DimPill
                            label="SSL"
                            status={
                              it.ssl_status === "ok"
                                ? "ok"
                                : it.ssl_status === "expired"
                                ? "error"
                                : it.ssl_status === "warning"
                                ? "warning"
                                : "muted"
                            }
                          />
                          <DimPill
                            label="到期"
                            status={
                              it.expire_status === "ok"
                                ? "ok"
                                : it.expire_status === "expired"
                                ? "error"
                                : it.expire_status === "warning"
                                ? "warning"
                                : "muted"
                            }
                          />
                        </div>
                      ) : (
                        <span className="text-xs text-muted-foreground">等待扫描</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {!it.scanned ? (
                        <span className="text-xs text-muted-foreground">-</span>
                      ) : it.issues.length === 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="size-3.5" /> 全部健康
                        </span>
                      ) : (
                        <div className="flex items-center gap-1.5 flex-wrap text-xs">
                          {critCount > 0 && <Badge variant="destructive">{critCount} 高危</Badge>}
                          {warnCount > 0 && <Badge variant="warning">{warnCount} 警告</Badge>}
                          {critCount === 0 && warnCount === 0 && (
                            <Badge variant="secondary">{it.issues.length} 建议</Badge>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground whitespace-nowrap">
                      {it.checked_at || "-"}
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {it.scanned && (
                          <Button variant="outline" size="xs" onClick={() => setDetailItem(it)}>
                            诊断详情
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          disabled={isRowScanning || scanningAll}
                          onClick={() => scanSingle(it)}
                          title="立即重新体检"
                        >
                          <RefreshCw className={cn("size-3.5", isRowScanning && "animate-spin")} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onMouseEnter={() => prefetch(`/record/${it.did}`)}
                          onClick={() => navigate(`/record/${it.did}`)}
                          title="前往解析管理"
                        >
                          <ExternalLink className="size-3.5" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Detailed Diagnosis Dialog */}
      <Dialog open={!!detailItem} onOpenChange={(o) => !o && setDetailItem(null)}>
        <DialogContent className="sm:max-w-3xl">
          {detailItem && (
            <>
              <DialogHeader>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <DialogTitle className="font-mono text-lg">{detailItem.domain}</DialogTitle>
                  <Badge variant={gradeBadgeVariant(detailItem.grade)} className="font-mono">
                    {detailItem.grade} 级 · {detailItem.score} 分
                  </Badge>
                  <Badge variant="outline">{detailItem.typename}</Badge>
                </div>
                <DialogDescription>
                  体检时间：{detailItem.checked_at || "-"} · 共检测 {detailItem.dangling_detail?.total_records ?? 0} 条解析记录
                </DialogDescription>
              </DialogHeader>

              <Tabs defaultValue="issues">
                <TabsList className="flex-wrap h-auto">
                  <TabsTrigger value="issues">风险与建议 ({detailItem.issues.length})</TabsTrigger>
                  <TabsTrigger value="ns">权威 NS</TabsTrigger>
                  <TabsTrigger value="cname">悬空 CNAME ({detailItem.dangling_count})</TabsTrigger>
                  <TabsTrigger value="mail">邮件安全</TabsTrigger>
                  <TabsTrigger value="ssl">SSL 与到期</TabsTrigger>
                </TabsList>

                <TabsContent value="issues" className="space-y-2.5 max-h-[52vh] overflow-y-auto pr-1">
                  {detailItem.issues.length === 0 ? (
                    <Alert variant="success">
                      <ShieldCheck className="size-4" />
                      <AlertTitle>恭喜，该域名全部 5 大安全维度均表现良好！</AlertTitle>
                      <AlertDescription>未发现 NS 漂移、悬空 CNAME、邮件配置缺陷或证书/域名临期风险。</AlertDescription>
                    </Alert>
                  ) : (
                    detailItem.issues.map((iss, idx) => (
                      <Alert
                        key={idx}
                        variant={iss.level === "critical" ? "destructive" : iss.level === "warning" ? "warning" : "info"}
                      >
                        {iss.level === "critical" ? (
                          <AlertCircle className="size-4" />
                        ) : iss.level === "warning" ? (
                          <AlertTriangle className="size-4" />
                        ) : (
                          <Info className="size-4" />
                        )}
                        <AlertTitle>{iss.title}</AlertTitle>
                        <AlertDescription>{iss.suggestion}</AlertDescription>
                      </Alert>
                    ))
                  )}
                </TabsContent>

                <TabsContent value="ns" className="space-y-3 text-sm">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-lg border p-3">
                      <div className="text-xs text-muted-foreground">系统绑定平台</div>
                      <div className="font-semibold mt-1">{detailItem.ns_detail?.expected_name || "-"}</div>
                    </div>
                    <div className="rounded-lg border p-3">
                      <div className="text-xs text-muted-foreground">公网识别结果</div>
                      <div className="font-semibold mt-1 flex items-center gap-2">
                        <span>{detailItem.ns_detail?.detected_name || "-"}</span>
                        <Badge variant={detailItem.ns_detail?.matched ? "success" : "destructive"}>
                          {detailItem.ns_detail?.matched ? "一致" : "不一致"}
                        </Badge>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/40 p-3 font-mono text-xs space-y-1">
                    {detailItem.ns_detail?.ns_servers?.length > 0 ? (
                      detailItem.ns_detail.ns_servers.map((ns: string) => <div key={ns}>{ns}</div>)
                    ) : (
                      <div className="text-muted-foreground">未查询到公网权威 NS</div>
                    )}
                  </div>
                </TabsContent>

                <TabsContent value="cname" className="space-y-3 text-xs">
                  {detailItem.dangling_count === 0 ? (
                    <Alert variant="success">
                      <CheckCircle2 className="size-4" />
                      <AlertTitle>未发现悬空 CNAME 记录</AlertTitle>
                      <AlertDescription>所有在用 CNAME 指向的目标均正常可解析，无已知子域名接管隐患。</AlertDescription>
                    </Alert>
                  ) : (
                    <div className="space-y-2">
                      {(detailItem.dangling_detail?.items || []).map((c: any, idx: number) => (
                        <div key={idx} className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-foreground">{c.host} → {c.target}</span>
                            {c.takeover_provider && <Badge variant="destructive">高危 · {c.takeover_provider}</Badge>}
                          </div>
                          <div className="text-muted-foreground">{c.reason}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="mail" className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-lg border p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">SPF</span>
                        <Badge variant={detailItem.mail_detail?.spf?.present ? "success" : "warning"}>
                          {detailItem.mail_detail?.spf?.present ? "已配置" : "缺失"}
                        </Badge>
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground break-all">
                        {detailItem.mail_detail?.spf?.value || "未检测到 v=spf1 记录"}
                      </div>
                      {!detailItem.mail_detail?.spf?.present && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() => copyToClipboard("v=spf1 -all", "已复制推荐 SPF 防伪造记录")}
                        >
                          复制推荐值 (v=spf1 -all)
                        </Button>
                      )}
                    </div>

                    <div className="rounded-lg border p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">DMARC (_dmarc)</span>
                        <Badge variant={detailItem.mail_detail?.dmarc?.present ? "success" : "warning"}>
                          {detailItem.mail_detail?.dmarc?.present ? "已配置" : "缺失"}
                        </Badge>
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground break-all">
                        {detailItem.mail_detail?.dmarc?.value || "未检测到 v=DMARC1 记录"}
                      </div>
                      {!detailItem.mail_detail?.dmarc?.present && (
                        <Button
                          size="xs"
                          variant="outline"
                          onClick={() =>
                            copyToClipboard("v=DMARC1; p=quarantine; adkim=r; aspf=r", "已复制推荐 DMARC 记录")
                          }
                        >
                          复制推荐 DMARC 值
                        </Button>
                      )}
                    </div>

                    <div className="rounded-lg border p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">DKIM</span>
                        <Badge variant={detailItem.mail_detail?.dkim?.present ? "success" : "secondary"}>
                          {detailItem.mail_detail?.dkim?.present ? "已检测" : detailItem.mail_detail?.has_mx ? "建议配置" : "无 MX"}
                        </Badge>
                      </div>
                      <div className="font-mono text-[11px] text-muted-foreground break-all">
                        {detailItem.mail_detail?.dkim?.selectors?.length > 0
                          ? detailItem.mail_detail.dkim.selectors.join(", ")
                          : "未检测到 ._domainkey 记录"}
                      </div>
                    </div>
                  </div>
                </TabsContent>

                <TabsContent value="ssl" className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">SSL 证书状态</span>
                      <Badge
                        variant={
                          detailItem.ssl_status === "ok"
                            ? "success"
                            : detailItem.ssl_status === "expired"
                            ? "destructive"
                            : detailItem.ssl_status === "warning"
                            ? "warning"
                            : "secondary"
                        }
                      >
                        {detailItem.ssl_detail?.source_label || "无"}
                      </Badge>
                    </div>
                    <div className="space-y-1 text-muted-foreground">
                      <div>到期时间：<span className="font-mono text-foreground">{detailItem.ssl_detail?.expire_time || "-"}</span></div>
                      <div>剩余天数：<span className="font-mono text-foreground">{detailItem.ssl_detail?.days_left != null ? `${detailItem.ssl_detail.days_left} 天` : "-"}</span></div>
                      {detailItem.ssl_detail?.issuer && (
                        <div>颁发机构：<span className="text-foreground">{detailItem.ssl_detail.issuer}</span></div>
                      )}
                    </div>
                  </div>

                  <div className="rounded-lg border p-3.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">域名到期状态</span>
                      <Badge
                        variant={
                          detailItem.expire_status === "ok"
                            ? "success"
                            : detailItem.expire_status === "expired"
                            ? "destructive"
                            : detailItem.expire_status === "warning"
                            ? "warning"
                            : "secondary"
                        }
                      >
                        {detailItem.expire_status === "ok"
                          ? "正常"
                          : detailItem.expire_status === "expired"
                          ? "已过期"
                          : detailItem.expire_status === "warning"
                          ? "临期"
                          : "未同步"}
                      </Badge>
                    </div>
                    <div className="space-y-1 text-muted-foreground">
                      <div>到期时间：<span className="font-mono text-foreground">{detailItem.expire_detail?.expire_time || "未同步"}</span></div>
                      <div>剩余天数：<span className="font-mono text-foreground">{detailItem.expire_detail?.days_left != null ? `${detailItem.expire_detail.days_left} 天` : "-"}</span></div>
                    </div>
                  </div>
                </TabsContent>
              </Tabs>

              <DialogFooter>
                <Button variant="outline" onClick={() => navigate(`/record/${detailItem.did}`)}>
                  <ExternalLink className="size-4" /> 前往管理解析
                </Button>
                <Button onClick={() => scanSingle(detailItem)} disabled={scanningId === detailItem.did}>
                  <RefreshCw className={cn("size-4", scanningId === detailItem.did && "animate-spin")} /> 重新体检
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
