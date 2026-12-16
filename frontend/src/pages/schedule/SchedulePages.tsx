import * as React from "react"
import { Edit3, PauseCircle, PlayCircle, Plus, Save, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm, postTable } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { NativeSelect } from "@/components/ui/select"

export function ScheduleTaskPage() {
  const { navigate } = useApp()
  const [kw, setKw] = React.useState("")
  const [rows, setRows] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [delRow, setDelRow] = React.useState<any | null>(null)

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable("/schedule/stask/data", { kw, offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [kw, page])

  React.useEffect(() => { fetchList(page) }, [page])

  const toggleActive = async (r: any) => {
    const next = Number(r.active) === 1 ? 0 : 1
    const res = await postForm("/schedule/stask/setactive", { id: r.id, active: next })
    if (res.code === 0) { toast.success(next ? "任务已启用" : "任务已暂停"); fetchList() }
    else toast.error(res.msg || "操作失败")
  }

  const columns: ColumnDef<any>[] = [
    {
      key: "domain",
      header: "域名记录",
      cell: (r) => (
        <div>
          <div className="font-mono text-xs font-semibold">{r.rr === "@" ? r.domain : `${r.rr}.${r.domain}`}</div>
          {r.remark && <div className="text-[11px] text-muted-foreground">{r.remark}</div>}
        </div>
      ),
    },
    {
      key: "action",
      header: "定时操作",
      cell: (r) => (
        <Badge variant="outline">
          {Number(r.type) === 0 ? "开启解析" : Number(r.type) === 1 ? "暂停解析" : Number(r.type) === 2 ? `修改为 ${r.value}` : "删除解析"}
        </Badge>
      ),
    },
    { key: "time", header: "触发时间", cell: (r) => <span className="font-mono text-xs">{r.switchdate || ""} {r.switchtime || ""}</span> },
    { key: "active", header: "状态", cell: (r) => <Badge variant={Number(r.active) === 1 ? "success" : "secondary"}>{Number(r.active) === 1 ? "已启用" : "已暂停"}</Badge> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="ghost" size="icon-xs" onClick={() => toggleActive(r)}>
            {Number(r.active) === 1 ? <PauseCircle className="size-3.5 text-amber-500" /> : <PlayCircle className="size-3.5 text-emerald-500" />}
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={() => navigate(`/schedule/stask/edit?id=${r.id}`)}><Edit3 className="size-3.5" /></Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)}><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="定时切换任务"
        description="按指定时间或周期自动开启、暂停、修改或删除域名解析记录"
        actions={<Button size="sm" onClick={() => navigate("/schedule/stask/add")}><Plus className="size-3.5" /> 添加定时任务</Button>}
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
          <form onSubmit={(e) => { e.preventDefault(); setPage(1); fetchList(1) }} className="flex gap-2">
            <Input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="搜索域名或备注..." className="h-8 w-52" />
            <Button type="submit" size="sm" variant="secondary">搜索</Button>
          </form>
        }
      />
      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="删除定时任务"
        description="确定删除该定时切换任务吗？"
        destructive
        onConfirm={async () => {
          if (!delRow) return
          const res = await postForm("/schedule/stask/del", { id: delRow.id })
          if (res.code === 0) { toast.success("删除成功"); setDelRow(null); fetchList() }
          else toast.error(res.msg || "删除失败")
        }}
      />
    </div>
  )
}

export function ScheduleTaskFormPage() {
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
    type: String(info.type ?? "2"),
    value: info.value || "",
    line: info.line || "default",
    switchtype: String(info.switchtype ?? "0"),
    switchdate: info.switchdate || "",
    switchtime: info.switchtime || "00:00",
    cycle: String(info.cycle ?? "0"),
    remark: info.remark || "",
  })
  const [records, setRecords] = React.useState<any[]>([])
  const [saving, setSaving] = React.useState(false)

  const loadRecords = async () => {
    if (!form.did || !form.rr.trim()) return toast.error("请选择域名并填写主机记录")
    const res = await postForm("/record/list", { id: form.did, rr: form.rr.trim() })
    if (res.code === 0 && Array.isArray(res.data)) {
      setRecords(res.data)
      if (res.data[0]) {
        const r = res.data[0]
        setForm((f) => ({ ...f, recordid: r.RecordId, line: r.Line, recordinfo: JSON.stringify({ line: r.Line, line_name: r.LineName, ttl: r.TTL, type: r.Type, value: r.Value }) }))
      }
      toast.success(`已拉取 ${res.data.length} 条记录`)
    } else toast.error(res.msg || "拉取失败")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm(`/schedule/stask/${action}`, { ...(action === "edit" && info.id ? { id: info.id } : {}), ...form })
      if (res.code === 0) { toast.success("保存成功"); navigate("/schedule/stask") }
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title={action === "edit" ? "编辑定时任务" : "添加定时任务"} backHref="/schedule/stask" navigate={navigate} />
      <Card>
        <CardContent className="pt-1">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>域名</Label>
                <NativeSelect value={form.did} onChange={(e) => setForm({ ...form, did: e.target.value })}>
                  {domainEntries.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>主机记录</Label>
                <div className="flex gap-2">
                  <Input value={form.rr} onChange={(e) => setForm({ ...form, rr: e.target.value })} className="font-mono" />
                  <Button variant="secondary" onClick={loadRecords}>拉取记录</Button>
                </div>
              </div>
            </div>
            {records.length > 0 && (
              <div className="space-y-1.5">
                <Label>目标解析记录</Label>
                <NativeSelect value={form.recordid} onChange={(e) => {
                  const r = records.find((x) => String(x.RecordId) === e.target.value)
                  if (r) setForm({ ...form, recordid: r.RecordId, line: r.Line, recordinfo: JSON.stringify({ line: r.Line, line_name: r.LineName, ttl: r.TTL, type: r.Type, value: r.Value }) })
                }}>
                  {records.map((r) => <option key={r.RecordId} value={r.RecordId}>{r.Type} · {r.Value} ({r.LineName})</option>)}
                </NativeSelect>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>执行操作</Label>
                <NativeSelect value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  <option value="0">开启解析</option>
                  <option value="1">暂停解析</option>
                  <option value="2">修改记录值</option>
                  <option value="3">删除解析</option>
                </NativeSelect>
              </div>
              {form.type === "2" && (
                <div className="space-y-1.5"><Label>目标记录值</Label><Input value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} className="font-mono" /></div>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>执行周期</Label>
                <NativeSelect value={form.switchtype} onChange={(e) => setForm({ ...form, switchtype: e.target.value })}>
                  <option value="0">指定日期执行一次</option>
                  <option value="1">每天定时执行</option>
                  <option value="2">每周定时执行</option>
                </NativeSelect>
              </div>
              {form.switchtype === "0" && (
                <div className="space-y-1.5"><Label>日期</Label><Input type="date" value={form.switchdate} onChange={(e) => setForm({ ...form, switchdate: e.target.value })} /></div>
              )}
              <div className="space-y-1.5"><Label>时间 (HH:mm)</Label><Input value={form.switchtime} onChange={(e) => setForm({ ...form, switchtime: e.target.value })} placeholder="08:00" /></div>
            </div>
            <div className="space-y-1.5"><Label>备注</Label><Input value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} /></div>
            <div className="flex gap-2">
              <Button type="submit" disabled={saving}><Save className="size-4" /> 保存</Button>
              <Button variant="outline" onClick={() => navigate("/schedule/stask")}>取消</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
