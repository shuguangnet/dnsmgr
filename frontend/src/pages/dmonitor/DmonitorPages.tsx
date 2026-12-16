import * as React from "react"
import { Activity, AlertTriangle, CheckCircle2, Edit3, Eye, PauseCircle, PlayCircle, Plus, Save, Terminal, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm, postTable } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { CopyButton } from "@/components/common/CopyButton"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { NativeSelect } from "@/components/ui/select"

/* 1. 容灾运行概览 */
export function DmonitorOverviewPage() {
  const { props, shared, navigate } = useApp()
  const info = props.info || {}
  const cfg = props.config || {}
  const [noticeForm, setNoticeForm] = React.useState({
    notice_mail: cfg.notice_mail || "0",
    notice_wxtpl: cfg.notice_wxtpl || "0",
    notice_tgbot: cfg.notice_tgbot || "0",
    notice_qqbot: cfg.notice_qqbot || "0",
    notice_webhook: cfg.notice_webhook || "0",
    notice_custom_webhook: cfg.notice_custom_webhook || "0",
  })
  const [saving, setSaving] = React.useState(false)
  const [cleanDays, setCleanDays] = React.useState("30")
  const cmd = `php ${shared.root_path || "/app/www/"}think dmtask`

  const saveNotice = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm("/system/set", noticeForm)
      if (res.code === 0) toast.success("通知设置已保存")
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  const cleanLogs = async () => {
    const res = await postForm("/dmonitor/clean", { days: cleanDays })
    if (res.code === 0) toast.success(res.msg || "日志清理完成")
    else toast.error(res.msg || "清理失败")
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title="容灾运行概览"
        description="实时监控后台守护进程心跳、告警通知渠道与切换日志清理"
        actions={<Button size="sm" onClick={() => navigate("/dmonitor/task")}><Activity className="size-3.5" /> 管理切换策略</Button>}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="py-4 gap-2">
          <CardHeader><CardDescription>运行状态</CardDescription></CardHeader>
          <CardContent className="flex items-center gap-2">
            {info.run_state === 1 ? <CheckCircle2 className="size-5 text-emerald-500" /> : <AlertTriangle className="size-5 text-amber-500" />}
            <span className="text-lg font-semibold">{info.run_state === 1 ? "运行中" : "已停止"}</span>
          </CardContent>
        </Card>
        <Card className="py-4 gap-2">
          <CardHeader><CardDescription>上次心跳时间</CardDescription></CardHeader>
          <CardContent><span className="font-mono text-sm">{info.run_time || "未运行"}</span></CardContent>
        </Card>
        <Card className="py-4 gap-2">
          <CardHeader><CardDescription>运行错误提示</CardDescription></CardHeader>
          <CardContent><span className="text-xs text-muted-foreground">{info.run_error || "无异常"}</span></CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Terminal className="size-4" /> 常驻监控启动命令</CardTitle>
          <CardDescription>建议使用 Supervisor / systemd 守护运行以下命令以实现秒级容灾探测</CardDescription>
        </CardHeader>
        <CardContent className="flex items-center gap-2">
          <Input readOnly value={cmd} className="font-mono text-xs" />
          <CopyButton text={cmd} variant="outline" size="sm" label="复制" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">容灾告警通知渠道</CardTitle>
          <CardDescription>当策略触发故障切换或恢复时，通过以下已启用的渠道推送通知</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={saveNotice} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                ["notice_mail", "邮件通知"],
                ["notice_wxtpl", "微信模板通知"],
                ["notice_tgbot", "Telegram Bot"],
                ["notice_qqbot", "QQ Bot"],
                ["notice_webhook", "群机器人 Webhook"],
                ["notice_custom_webhook", "自定义 Webhook"],
              ].map(([k, label]) => (
                <div key={k} className="space-y-1.5">
                  <Label>{label}</Label>
                  <NativeSelect value={(noticeForm as any)[k]} onChange={(e) => setNoticeForm({ ...noticeForm, [k]: e.target.value })}>
                    <option value="0">关闭</option>
                    <option value="1">开启</option>
                  </NativeSelect>
                </div>
              ))}
            </div>
            <Button type="submit" disabled={saving}><Save className="size-4" /> {saving ? "保存中..." : "保存通知设置"}</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">清理历史监控日志</CardTitle></CardHeader>
        <CardContent className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">保留最近</span>
          <Input type="number" value={cleanDays} onChange={(e) => setCleanDays(e.target.value)} className="w-24" />
          <span className="text-sm text-muted-foreground">天</span>
          <Button variant="outline" size="sm" onClick={cleanLogs}>执行清理</Button>
        </CardContent>
      </Card>
    </div>
  )
}

/* 2. 切换策略列表 */
export function DmonitorTaskPage() {
  const { navigate } = useApp()
  const [kw, setKw] = React.useState("")
  const [status, setStatus] = React.useState("")
  const [rows, setRows] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [delRow, setDelRow] = React.useState<any | null>(null)

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable("/dmonitor/task/data", { kw, status, offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [kw, status, page])

  React.useEffect(() => { fetchList(page) }, [page, status])

  const toggleActive = async (r: any) => {
    const next = Number(r.active) === 1 ? 0 : 1
    const res = await postForm("/dmonitor/task/setactive", { id: r.id, active: next })
    if (res.code === 0) { toast.success(next ? "策略已启用" : "策略已暂停"); fetchList() }
    else toast.error(res.msg || "操作失败")
  }

  const columns: ColumnDef<any>[] = [
    {
      key: "domain",
      header: "监控域名",
      cell: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{r.rr === "@" ? r.domain : `${r.rr}.${r.domain}`}</div>
          {r.remark && <div className="text-[11px] text-muted-foreground">{r.remark}</div>}
        </div>
      ),
    },
    {
      key: "type",
      header: "切换方式",
      cell: (r) => <Badge variant="outline">{Number(r.type) === 1 ? "修改为备用" : Number(r.type) === 2 ? "仅告警" : "暂停解析"}</Badge>,
    },
    { key: "value", header: "主 / 备记录值", cell: (r) => <div className="font-mono text-xs">{r.main_value}{r.backup_value ? ` → ${r.backup_value}` : ""}</div> },
    {
      key: "status",
      header: "健康状态",
      cell: (r) => <Badge variant={Number(r.status) === 0 ? "success" : "destructive"}>{Number(r.status) === 0 ? "正常" : "异常"}</Badge>,
    },
    {
      key: "active",
      header: "开关",
      cell: (r) => <Badge variant={Number(r.active) === 1 ? "info" : "secondary"}>{Number(r.active) === 1 ? "运行中" : "已暂停"}</Badge>,
    },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="ghost" size="icon-xs" onClick={() => navigate(`/dmonitor/task/info/${r.id}`)} title="执行日志"><Eye className="size-3.5" /></Button>
          <Button variant="ghost" size="icon-xs" onClick={() => toggleActive(r)} title={Number(r.active) === 1 ? "暂停" : "启用"}>
            {Number(r.active) === 1 ? <PauseCircle className="size-3.5 text-amber-500" /> : <PlayCircle className="size-3.5 text-emerald-500" />}
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={() => navigate(`/dmonitor/task/edit?id=${r.id}`)} title="编辑"><Edit3 className="size-3.5" /></Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)} title="删除"><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="容灾切换策略"
        description="实时探测服务可用性，异常时自动暂停解析或无缝切换至备用记录"
        actions={<Button size="sm" onClick={() => navigate("/dmonitor/task/add")}><Plus className="size-3.5" /> 添加策略</Button>}
      />
      <DataTable
        columns={columns}
        data={rows}
        total={total}
        loading={loading}
        rowKey={(r) => r.id}
        page={page}
        pageSize={15}
        onPageChange={setPage}
        onRefresh={() => fetchList()}
        toolbar={
          <form onSubmit={(e) => { e.preventDefault(); setPage(1); fetchList(1) }} className="flex items-center gap-2">
            <Input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="搜索域名或备注..." className="h-8 w-48" />
            <div className="w-28">
              <NativeSelect value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="h-8 text-xs">
                <option value="">全部状态</option>
                <option value="0">正常</option>
                <option value="1">异常</option>
              </NativeSelect>
            </div>
            <Button type="submit" size="sm" variant="secondary">搜索</Button>
          </form>
        }
      />
      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="删除切换策略"
        description={`确定删除 ${delRow?.rr}.${delRow?.domain} 的容灾切换策略吗？`}
        destructive
        onConfirm={async () => {
          if (!delRow) return
          const res = await postForm("/dmonitor/task/del", { id: delRow.id })
          if (res.code === 0) { toast.success("删除成功"); setDelRow(null); fetchList() }
          else toast.error(res.msg || "删除失败")
        }}
      />
    </div>
  )
}

/* 3. 添加/编辑切换策略 */
export function DmonitorTaskFormPage() {
  const { props, navigate } = useApp()
  const action = props.action === "edit" ? "edit" : "add"
  const info = props.info || {}
  const domains: Record<string, string> = props.domains || {}
  const domainEntries = Object.entries(domains)

  const [form, setForm] = React.useState({
    did: String(info.did || domainEntries[0]?.[0] || ""),
    rr: info.rr || "",
    recordid: info.recordid || "",
    recordinfo: info.recordinfo || "",
    main_value: info.main_value || "",
    type: String(info.type ?? "0"),
    backup_value: info.backup_value || "",
    checktype: String(info.checktype ?? "1"),
    tcpport: String(info.tcpport ?? "80"),
    checkurl: info.checkurl || "",
    frequency: String(info.frequency ?? "10"),
    timeout: String(info.timeout ?? "3"),
    cycle: String(info.cycle ?? "3"),
    proxy: String(info.proxy ?? "0"),
    remark: info.remark || "",
  })
  const [records, setRecords] = React.useState<any[]>([])
  const [saving, setSaving] = React.useState(false)

  const loadSubRecords = async () => {
    if (!form.did || !form.rr.trim()) return toast.error("请先选择域名并输入主机记录")
    const res = await postForm("/record/list", { id: form.did, rr: form.rr.trim() })
    if (res.code === 0 && Array.isArray(res.data)) {
      setRecords(res.data)
      if (res.data[0]) {
        const r = res.data[0]
        setForm((f) => ({
          ...f,
          recordid: r.RecordId,
          main_value: r.Value,
          recordinfo: JSON.stringify({ line: r.Line, line_name: r.LineName, ttl: r.TTL }),
        }))
      }
      toast.success(`已拉取 ${res.data.length} 条记录`)
    } else toast.error(res.msg || "获取记录失败")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm(`/dmonitor/task/${action}`, {
        ...(action === "edit" && info.id ? { id: info.id } : {}),
        ...form,
      })
      if (res.code === 0) {
        toast.success(res.msg || "保存成功")
        navigate("/dmonitor/task")
      } else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader title={action === "edit" ? "编辑容灾切换策略" : "添加容灾切换策略"} backHref="/dmonitor/task" navigate={navigate} />
      <Card>
        <CardContent className="pt-1">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>选择域名</Label>
                <NativeSelect value={form.did} onChange={(e) => setForm({ ...form, did: e.target.value })}>
                  {domainEntries.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>主机记录 (RR)</Label>
                <div className="flex gap-2">
                  <Input value={form.rr} onChange={(e) => setForm({ ...form, rr: e.target.value })} placeholder="例如 www 或 @" className="font-mono" />
                  <Button variant="secondary" onClick={loadSubRecords}>拉取记录</Button>
                </div>
              </div>
            </div>

            {records.length > 0 && (
              <div className="space-y-1.5">
                <Label>选择解析记录</Label>
                <NativeSelect
                  value={form.recordid}
                  onChange={(e) => {
                    const r = records.find((x) => String(x.RecordId) === e.target.value)
                    if (r) {
                      setForm({
                        ...form,
                        recordid: r.RecordId,
                        main_value: r.Value,
                        recordinfo: JSON.stringify({ line: r.Line, line_name: r.LineName, ttl: r.TTL }),
                      })
                    }
                  }}
                >
                  {records.map((r) => <option key={r.RecordId} value={r.RecordId}>{r.Type} · {r.Value} ({r.LineName})</option>)}
                </NativeSelect>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5"><Label>主记录值</Label><Input value={form.main_value} onChange={(e) => setForm({ ...form, main_value: e.target.value })} className="font-mono" /></div>
              <div className="space-y-1.5">
                <Label>切换动作</Label>
                <NativeSelect value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  <option value="0">异常时暂停解析</option>
                  <option value="1">异常时修改为备用值</option>
                  <option value="2">仅发送告警通知</option>
                </NativeSelect>
              </div>
            </div>

            {form.type === "1" && (
              <div className="space-y-1.5"><Label>备用记录值</Label><Input value={form.backup_value} onChange={(e) => setForm({ ...form, backup_value: e.target.value })} className="font-mono" /></div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>探测协议</Label>
                <NativeSelect value={form.checktype} onChange={(e) => setForm({ ...form, checktype: e.target.value })}>
                  {props.support_ping && <option value="0">PING 探测</option>}
                  <option value="1">TCP 端口探测</option>
                  <option value="2">HTTP(S) 探测</option>
                </NativeSelect>
              </div>
              {form.checktype === "1" && (
                <div className="space-y-1.5"><Label>TCP 端口</Label><Input type="number" value={form.tcpport} onChange={(e) => setForm({ ...form, tcpport: e.target.value })} /></div>
              )}
              {form.checktype === "2" && (
                <div className="space-y-1.5 sm:col-span-2"><Label>探测 URL</Label><Input value={form.checkurl} onChange={(e) => setForm({ ...form, checkurl: e.target.value })} placeholder="https://example.com/health" /></div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5"><Label>检测间隔 (秒)</Label><Input type="number" value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>超时时间 (秒)</Label><Input type="number" value={form.timeout} onChange={(e) => setForm({ ...form, timeout: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>确认次数</Label><Input type="number" value={form.cycle} onChange={(e) => setForm({ ...form, cycle: e.target.value })} /></div>
            </div>

            <div className="space-y-1.5"><Label>备注</Label><Input value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} /></div>

            <div className="flex gap-2">
              <Button type="submit" disabled={saving}><Save className="size-4" /> {saving ? "保存中..." : "保存策略"}</Button>
              <Button variant="outline" onClick={() => navigate("/dmonitor/task")}>取消</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/* 4. 策略日志详情 */
export function DmonitorTaskInfoPage() {
  const { props, navigate } = useApp()
  const info = props.info || {}
  const [rows, setRows] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)

  const fetchLogs = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable(`/dmonitor/task/log/data/${info.id}`, { offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [info.id, page])

  React.useEffect(() => { if (info.id) fetchLogs(page) }, [info.id, page])

  const columns: ColumnDef<any>[] = [
    { key: "date", header: "时间", cell: (r) => <span className="font-mono text-xs">{r.date}</span> },
    { key: "action", header: "事件", cell: (r) => <Badge variant={Number(r.action) === 1 ? "destructive" : "success"}>{Number(r.action) === 1 ? "异常切换" : "恢复正常"}</Badge> },
    { key: "errmsg", header: "详情", cell: (r) => <span className="text-xs text-muted-foreground">{r.errmsg || "-"}</span> },
  ]

  return (
    <div className="space-y-5">
      <PageHeader title={`切换日志 · ${info.rr}.${info.domain}`} description={`主值 ${info.main_value} · 备值 ${info.backup_value || "-"}`} backHref="/dmonitor/task" navigate={navigate} />
      <DataTable columns={columns} data={rows} total={total} loading={loading} rowKey={(r) => r.id} page={page} pageSize={15} onPageChange={setPage} onRefresh={() => fetchLogs()} />
    </div>
  )
}
