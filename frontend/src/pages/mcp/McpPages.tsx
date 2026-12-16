import * as React from "react"
import {
  Activity,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  KeyRound,
  PauseCircle,
  PlayCircle,
  Plug,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm, postTable } from "@/lib/api"
import { copyToClipboard } from "@/lib/utils"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { CopyButton } from "@/components/common/CopyButton"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { NativeSelect } from "@/components/ui/select"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/* 1. MCP 接入与工具 */
export function McpConfigPage() {
  const { props, navigate } = useApp()
  const isAdmin = Boolean(props.isAdmin)
  const mcpUrl: string = props.mcpUrl || `${window.location.origin}/mcp`
  const tools: any[] = Array.isArray(props.tools) ? props.tools : []
  const stats = props.stats || {}
  const userRow = props.userRow || {}
  const skillContent: string = props.skillContent || ""

  const [cfg, setCfg] = React.useState({
    mcp_enable: Number(props.mcpEnable ?? 1),
    mcp_readonly: Number(props.mcpReadonly ?? 0),
    mcp_audit_read: Number(props.mcpAuditRead ?? 1),
    mcp_alert_write: Number(props.mcpAlertWrite ?? 0),
    mcp_alert_fail: Number(props.mcpAlertFail ?? 0),
  })
  const [saving, setSaving] = React.useState(false)
  const [testing, setTesting] = React.useState(false)
  const [toolKw, setToolKw] = React.useState("")

  const bearerHint = userRow.apikey ? `${userRow.id}:${userRow.apikey}` : "dmcp_你的独立Token"
  const claudeSnippet = JSON.stringify(
    {
      mcpServers: {
        dnsmgr: {
          type: "streamable-http",
          url: mcpUrl,
          headers: {
            Authorization: `Bearer ${bearerHint}`,
          },
        },
      },
    },
    null,
    2
  )

  const handleSave = async () => {
    setSaving(true)
    try {
      const res = await postForm("/mcp/setting", cfg)
      if (res.code === 0) toast.success(res.msg || "MCP 安全策略已保存")
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async () => {
    setTesting(true)
    try {
      const res = await postForm("/mcp/test", {})
      if (res.code === 0) toast.success(res.msg || "MCP 连通性测试通过")
      else toast.error(res.msg || "连通性测试失败")
    } finally {
      setTesting(false)
    }
  }

  const filteredTools = tools.filter((t) => {
    if (!toolKw.trim()) return true
    const q = toolKw.toLowerCase()
    return `${t.name} ${t.description || ""}`.toLowerCase().includes(q)
  })

  return (
    <div className="space-y-5">
      <PageHeader
        title="MCP 接入与工具治理"
        badge={<Badge variant={cfg.mcp_enable ? "success" : "destructive"}>{cfg.mcp_enable ? "已启用" : "已关闭"}</Badge>}
        description="内置 Model Context Protocol 服务端，支持独立 Token 隔离、全局只读熔断、实时告警与全链路审计"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={handleTest} disabled={testing}>
              <Activity className="size-3.5" /> {testing ? "测试中..." : "连通性自检"}
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate("/mcp/tokens")}>
              <KeyRound className="size-3.5" /> Token 管理
            </Button>
            <Button size="sm" onClick={() => navigate("/mcp/audit")}>
              <Eye className="size-3.5" /> 审计日志
            </Button>
          </>
        }
      />

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          ["今日调用", stats.today_total ?? 0, "次"],
          ["累计调用", stats.all_total ?? 0, "次"],
          ["历史写操作", stats.write_total ?? stats.today_write ?? 0, "次"],
          ["已注册工具", tools.length, "个"],
        ].map(([label, val, unit]) => (
          <Card key={String(label)} className="py-4 gap-1">
            <CardHeader><CardDescription>{label}</CardDescription></CardHeader>
            <CardContent>
              <div className="text-2xl font-bold tabular-nums">
                {val} <span className="text-xs font-normal text-muted-foreground">{unit}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Security Policy */}
        {isAdmin && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><ShieldCheck className="size-4" /> 全局安全策略</CardTitle>
              <CardDescription>立即生效，保护生产域名免受 AI 误操作</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                ["mcp_enable", "启用 MCP 服务", "关闭后所有外部 MCP 请求立即返回 403"],
                ["mcp_readonly", "全局只读熔断", "开启后强制拦截全部新增/修改/删除类写工具"],
                ["mcp_audit_read", "记录只读查询审计", "写操作和鉴权失败始终强制审计"],
                ["mcp_alert_write", "写操作实时告警", "AI 执行任何变更工具时推送通知（60s 去重）"],
                ["mcp_alert_fail", "异常/拦截实时告警", "鉴权失败、锁拦截或工具报错时推送告警"],
              ].map(([key, title, desc]) => (
                <div key={key} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                  <div className="space-y-0.5">
                    <div className="text-sm font-medium">{title}</div>
                    <div className="text-xs text-muted-foreground">{desc}</div>
                  </div>
                  <Switch
                    checked={(cfg as any)[key] === 1}
                    onCheckedChange={(c) => setCfg({ ...cfg, [key]: c ? 1 : 0 })}
                  />
                </div>
              ))}
              <Button className="w-full" onClick={handleSave} disabled={saving}>
                <Save className="size-4" /> {saving ? "保存中..." : "保存安全策略"}
              </Button>
            </CardContent>
          </Card>
        )}

        {/* Endpoint & Client Config */}
        <Card className={isAdmin ? "lg:col-span-2" : "lg:col-span-3"}>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><Plug className="size-4" /> 客户端接入配置</CardTitle>
            <CardDescription>推荐使用独立 <code className="font-mono">dmcp_</code> Token 替代主账号 API Key</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label>MCP Streamable HTTP 端点</Label>
              <div className="flex items-center gap-2">
                <Input readOnly value={mcpUrl} className="font-mono text-xs" />
                <CopyButton text={mcpUrl} variant="outline" size="sm" label="复制" />
              </div>
            </div>

            <Tabs defaultValue="json">
              <TabsList>
                <TabsTrigger value="json">Claude / Cursor / Antigravity JSON</TabsTrigger>
                <TabsTrigger value="skill">轻量 Skill 模板 (SKILL.md)</TabsTrigger>
              </TabsList>
              <TabsContent value="json" className="space-y-2">
                <div className="flex justify-end">
                  <Button variant="outline" size="xs" onClick={() => copyToClipboard(claudeSnippet, "客户端 JSON 配置已复制")}>
                    <Copy className="size-3.5" /> 复制 JSON
                  </Button>
                </div>
                <pre className="rounded-lg border bg-muted/40 p-3.5 text-xs font-mono overflow-x-auto">{claudeSnippet}</pre>
              </TabsContent>
              <TabsContent value="skill" className="space-y-2">
                <div className="flex justify-end gap-2">
                  <Button variant="outline" size="xs" onClick={() => copyToClipboard(skillContent, "SKILL.md 内容已复制")}>
                    <Copy className="size-3.5" /> 复制
                  </Button>
                  <Button variant="outline" size="xs" onClick={() => (window.location.href = "/mcp/skill")}>
                    <Download className="size-3.5" /> 下载 SKILL.md
                  </Button>
                </div>
                <pre className="rounded-lg border bg-muted/40 p-3.5 text-xs font-mono overflow-x-auto max-h-72">{skillContent}</pre>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>

      {/* Tool Catalog */}
      <Card>
        <CardHeader>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base flex items-center gap-2"><Sparkles className="size-4" /> 已注册 MCP 工具目录 ({filteredTools.length})</CardTitle>
              <CardDescription className="mt-1">标注「写操作」的工具会受全局只读熔断、Token 权限与域名写保护锁三重约束</CardDescription>
            </div>
            <Input value={toolKw} onChange={(e) => setToolKw(e.target.value)} placeholder="筛选工具名称或说明..." className="h-8 w-56" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {filteredTools.map((t: any) => (
              <div key={t.name} className="rounded-lg border p-3.5 space-y-1.5 hover:bg-muted/30 transition-colors">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold">{t.name}</span>
                  <div className="flex gap-1">
                    {t.is_write ? <Badge variant="warning" className="text-[10px]">写操作</Badge> : <Badge variant="secondary" className="text-[10px]">只读</Badge>}
                    {t.admin_only && <Badge variant="outline" className="text-[10px]">管理员</Badge>}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed">{t.description}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

/* 2. MCP 独立 Token 管理 */
export function McpTokensPage() {
  const { props, navigate } = useApp()
  const isAdmin = Boolean(props.isAdmin)
  const tools: any[] = Array.isArray(props.tools) ? props.tools : []
  const users: any[] = Array.isArray(props.users) ? props.users : []

  const initialList = props.initialList
  const [rows, setRows] = React.useState<any[]>(() => (Array.isArray(initialList?.rows) ? initialList.rows : []))
  const [total, setTotal] = React.useState<number>(() => Number(initialList?.total ?? 0))
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(!initialList)
  const skipFirst = React.useRef(Boolean(initialList))

  const [createOpen, setCreateOpen] = React.useState(false)
  const [form, setForm] = React.useState({
    name: "",
    uid: users[0]?.id ? String(users[0].id) : "",
    readonly: 1,
    ip_whitelist: "",
    expire_time: "",
    allowed_tools: [] as string[],
  })
  const [createdToken, setCreatedToken] = React.useState<string | null>(null)
  const [delRow, setDelRow] = React.useState<any | null>(null)

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable("/mcp/tokens/data", { offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [page])

  React.useEffect(() => {
    if (skipFirst.current) { skipFirst.current = false; return }
    fetchList(page)
  }, [page])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) return toast.error("请输入 Token 名称")
    const res = await postForm("/mcp/tokens/op", {
      act: "create",
      ...form,
    })
    if (res.code === 0) {
      toast.success("独立 Token 创建成功")
      setCreateOpen(false)
      setCreatedToken(res.data?.token || null)
      setForm({ name: "", uid: users[0]?.id ? String(users[0].id) : "", readonly: 1, ip_whitelist: "", expire_time: "", allowed_tools: [] })
      fetchList(1)
    } else toast.error(res.msg || "创建失败")
  }

  const toggleTool = (name: string) => {
    setForm((f) => ({
      ...f,
      allowed_tools: f.allowed_tools.includes(name) ? f.allowed_tools.filter((x) => x !== name) : [...f.allowed_tools, name],
    }))
  }

  const columns: ColumnDef<any>[] = [
    { key: "name", header: "Token 名称", cell: (r) => <div><div className="font-medium text-sm">{r.name}</div><div className="font-mono text-[11px] text-muted-foreground">{r.token_prefix}...</div></div> },
    ...(isAdmin ? [{ key: "user", header: "所属用户", cell: (r: any) => <span className="text-xs">{r.username || `#${r.uid}`}</span> }] : []),
    {
      key: "perm",
      header: "权限范围",
      cell: (r) => (
        <div className="flex flex-wrap gap-1">
          <Badge variant={Number(r.readonly) === 1 ? "secondary" : "warning"}>{Number(r.readonly) === 1 ? "只读" : "可读写"}</Badge>
          {r.allowed_tools && r.allowed_tools.length > 0 && <Badge variant="outline">限定 {r.allowed_tools.length} 工具</Badge>}
          {r.ip_whitelist && <Badge variant="info">IP白名单</Badge>}
        </div>
      ),
    },
    { key: "usage", header: "调用统计", cell: (r) => <div className="text-xs font-mono">{r.use_count ?? 0} 次<div className="text-[10px] text-muted-foreground">{r.last_used_at || "未使用"}</div></div> },
    { key: "expire", header: "过期时间", cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.expire_time || "永不过期"}</span> },
    { key: "status", header: "状态", cell: (r) => <Badge variant={Number(r.status) === 1 ? "success" : "secondary"}>{Number(r.status) === 1 ? "启用" : "禁用"}</Badge> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="ghost" size="icon-xs" onClick={async () => {
            const next = Number(r.status) === 1 ? 0 : 1
            const res = await postForm("/mcp/tokens/op", { act: "status", id: r.id, status: next })
            if (res.code === 0) { toast.success(next ? "已启用" : "已禁用"); fetchList() }
          }}>
            {Number(r.status) === 1 ? <PauseCircle className="size-3.5 text-amber-500" /> : <PlayCircle className="size-3.5 text-emerald-500" />}
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)}><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="MCP 独立 Token 管理"
        description="为每个 AI Agent / IDE 签发最小权限 dmcp_ 独立令牌（数据库仅存 SHA-256 哈希，支持 IPv4/IPv6 CIDR 与工具白名单）"
        backHref="/mcp/config"
        navigate={navigate}
        actions={<Button size="sm" onClick={() => setCreateOpen(true)}><Plus className="size-3.5" /> 签发新 Token</Button>}
      />

      {createdToken && (
        <Alert variant="warning">
          <ShieldAlert className="size-4" />
          <AlertTitle>新 Token 已生成（仅展示一次，请立即保存）</AlertTitle>
          <AlertDescription className="w-full mt-2 flex items-center gap-2">
            <Input readOnly value={createdToken} className="font-mono text-xs bg-background" />
            <CopyButton text={createdToken} variant="outline" size="sm" label="复制 Token" />
          </AlertDescription>
        </Alert>
      )}

      <DataTable columns={columns} data={rows} total={total} loading={loading} rowKey={(r) => r.id} page={page} pageSize={15} onPageChange={setPage} onRefresh={() => fetchList()} />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>签发 MCP 独立 Token</DialogTitle>
            <DialogDescription>遵循最小权限原则：建议优先设为只读或仅勾选所需工具</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>Token 名称</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="例如 Cursor-Readonly" /></div>
              {isAdmin && users.length > 0 && (
                <div className="space-y-1.5">
                  <Label>绑定用户</Label>
                  <NativeSelect value={form.uid} onChange={(e) => setForm({ ...form, uid: e.target.value })}>
                    {users.map((u: any) => <option key={u.id} value={String(u.id)}>{u.username}</option>)}
                  </NativeSelect>
                </div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>操作模式</Label>
                <NativeSelect value={String(form.readonly)} onChange={(e) => setForm({ ...form, readonly: Number(e.target.value) })}>
                  <option value="1">仅只读查询（推荐）</option>
                  <option value="0">允许读写操作</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>过期时间（选填）</Label>
                <Input type="datetime-local" value={form.expire_time} onChange={(e) => setForm({ ...form, expire_time: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>IP / CIDR 白名单（选填，逗号分隔）</Label>
              <Input value={form.ip_whitelist} onChange={(e) => setForm({ ...form, ip_whitelist: e.target.value })} placeholder="例如 1.2.3.4, 10.0.0.0/24" className="font-mono text-xs" />
            </div>
            <div className="space-y-1.5">
              <Label>工具白名单（不勾选则允许该模式下全部工具）</Label>
              <div className="max-h-40 overflow-y-auto rounded-lg border p-2.5 grid grid-cols-2 gap-1.5">
                {tools.map((t: any) => (
                  <label key={t.name} className="flex items-center gap-2 text-xs font-mono cursor-pointer">
                    <Checkbox checked={form.allowed_tools.includes(t.name)} onCheckedChange={() => toggleTool(t.name)} />
                    <span className="truncate">{t.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>取消</Button>
              <Button type="submit">立即签发</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="吊销并删除 Token"
        description={`确定吊销「${delRow?.name}」吗？使用该 Token 的客户端将立即失去访问权限。`}
        destructive
        onConfirm={async () => {
          if (!delRow) return
          const res = await postForm("/mcp/tokens/op", { act: "delete", id: delRow.id })
          if (res.code === 0) { toast.success("已吊销"); setDelRow(null); fetchList() }
          else toast.error(res.msg || "失败")
        }}
      />
    </div>
  )
}

/* 3. MCP 审计日志 */
export function McpAuditPage() {
  const { props, navigate } = useApp()
  const isAdmin = Boolean(props.isAdmin)
  const tools: any[] = Array.isArray(props.tools) ? props.tools : []
  const initialList = props.initialList
  const [kw, setKw] = React.useState("")
  const [tool, setTool] = React.useState("")
  const [status, setStatus] = React.useState("")
  const [isWrite, setIsWrite] = React.useState("")
  const [rows, setRows] = React.useState<any[]>(() => (Array.isArray(initialList?.rows) ? initialList.rows : []))
  const [total, setTotal] = React.useState<number>(() => Number(initialList?.total ?? 0))
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(!initialList)
  const [detailRow, setDetailRow] = React.useState<any | null>(null)
  const [cleanOpen, setCleanOpen] = React.useState(false)
  const skipFirst = React.useRef(Boolean(initialList))

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable("/mcp/audit/data", { kw, tool, status, is_write: isWrite, offset: (p - 1) * 20, limit: 20 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [kw, tool, status, isWrite, page])

  React.useEffect(() => {
    if (skipFirst.current) { skipFirst.current = false; return }
    fetchList(page)
  }, [page, tool, status, isWrite])

  const columns: ColumnDef<any>[] = [
    { key: "time", header: "时间", cell: (r) => <span className="font-mono text-xs whitespace-nowrap">{r.addtime}</span> },
    { key: "user", header: "调用者 / IP", cell: (r) => <div className="text-xs"><div>{r.username || `UID:${r.uid}`}</div><div className="font-mono text-[11px] text-muted-foreground">{r.ip}</div></div> },
    {
      key: "tool",
      header: "工具 / 动作",
      cell: (r) => (
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="font-mono text-xs font-medium">{r.tool_name || r.method}</span>
          {Number(r.is_write) === 1 && <Badge variant="warning" className="text-[10px]">写</Badge>}
        </div>
      ),
    },
    {
      key: "status",
      header: "结果",
      cell: (r) => <Badge variant={Number(r.status) === 1 ? "success" : "destructive"}>{Number(r.status) === 1 ? "成功" : "失败/拦截"}</Badge>,
    },
    { key: "ms", header: "耗时", cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.duration_ms ?? 0} ms</span> },
    { key: "summary", header: "摘要", cell: (r) => <span className="text-xs text-muted-foreground line-clamp-1 max-w-[260px]">{r.result_summary || r.error_msg || "-"}</span> },
    {
      key: "op",
      header: "详情",
      headerClassName: "text-right",
      className: "text-right",
      cell: (r) => <Button variant="ghost" size="icon-xs" onClick={() => setDetailRow(r)}><Eye className="size-3.5" /></Button>,
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="MCP 调用审计日志"
        description="全链路脱敏记录所有 AI 工具调用、耗时、参数与安全拦截详情"
        backHref="/mcp/config"
        navigate={navigate}
        actions={isAdmin ? <Button variant="outline" size="sm" onClick={() => setCleanOpen(true)}><Trash2 className="size-3.5" /> 清理 30 天前日志</Button> : undefined}
      />

      <DataTable
        columns={columns}
        data={rows}
        total={total}
        loading={loading}
        rowKey={(r) => r.id}
        page={page}
        pageSize={20}
        onPageChange={setPage}
        onRefresh={() => fetchList()}
        toolbar={
          <form onSubmit={(e) => { e.preventDefault(); setPage(1); fetchList(1) }} className="flex gap-2 flex-wrap">
            <Input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="搜索参数/IP/摘要..." className="h-8 w-48" />
            <div className="w-36">
              <NativeSelect value={tool} onChange={(e) => { setTool(e.target.value); setPage(1) }} className="h-8 text-xs">
                <option value="">全部工具</option>
                {tools.map((t: any) => <option key={t.name} value={t.name}>{t.name}</option>)}
              </NativeSelect>
            </div>
            <div className="w-24">
              <NativeSelect value={isWrite} onChange={(e) => { setIsWrite(e.target.value); setPage(1) }} className="h-8 text-xs">
                <option value="">全部类型</option>
                <option value="1">写操作</option>
                <option value="0">只读</option>
              </NativeSelect>
            </div>
            <div className="w-24">
              <NativeSelect value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="h-8 text-xs">
                <option value="">全部状态</option>
                <option value="1">成功</option>
                <option value="0">失败</option>
              </NativeSelect>
            </div>
            <Button type="submit" size="sm" variant="secondary">筛选</Button>
          </form>
        }
      />

      <Dialog open={!!detailRow} onOpenChange={(o) => !o && setDetailRow(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">{detailRow?.tool_name || detailRow?.method}</DialogTitle>
            <DialogDescription>{detailRow?.addtime} · {detailRow?.ip} · {detailRow?.duration_ms}ms</DialogDescription>
          </DialogHeader>
          {detailRow && (
            <div className="space-y-3 text-xs">
              <div>
                <div className="font-medium mb-1">脱敏请求参数</div>
                <pre className="rounded-lg border bg-muted/40 p-3 font-mono overflow-x-auto max-h-56">{detailRow.arguments || "{}"}</pre>
              </div>
              <div>
                <div className="font-medium mb-1">返回摘要 / 错误信息</div>
                <pre className="rounded-lg border bg-muted/40 p-3 font-mono overflow-x-auto max-h-40">{detailRow.result_summary || detailRow.error_msg || "-"}</pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={cleanOpen}
        onOpenChange={setCleanOpen}
        title="清理历史审计日志"
        description="确定清理 30 天之前的 MCP 审计日志吗？"
        destructive
        onConfirm={async () => {
          const res = await postForm("/mcp/audit/clean", { days: 30 })
          if (res.code === 0) { toast.success(res.msg || "清理完成"); setCleanOpen(false); fetchList(1) }
          else toast.error(res.msg || "清理失败")
        }}
      />
    </div>
  )
}
