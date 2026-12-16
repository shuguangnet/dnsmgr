import * as React from "react"
import { Edit3, PauseCircle, PlayCircle, Plus, RefreshCw, Save, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm, postTable } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { NativeSelect } from "@/components/ui/select"

export function OptimizeIpSetPage() {
  const { props } = useApp()
  const cfg = props.config || {}
  const [form, setForm] = React.useState({
    optimize_ip_api: cfg.optimize_ip_api || "0",
    optimize_ip_key: cfg.optimize_ip_key || "o1zrmHAF",
    optimize_ip_min: cfg.optimize_ip_min || "30",
    optimize_ip_proxy: cfg.optimize_ip_proxy || "",
  })
  const [saving, setSaving] = React.useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm("/optimizeip/opipset", form)
      if (res.code === 0) toast.success("优选 IP 设置已保存")
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title="CF 优选 IP 设置" description="配置优选 IP 数据源接口、更新频率与代理选项" />
      <Card>
        <CardHeader>
          <CardTitle className="text-base">接口参数</CardTitle>
          <CardDescription>配合计划任务自动将最新低延迟节点 IP 更新至对应解析记录</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label>优选 IP 接口源</Label>
              <NativeSelect value={form.optimize_ip_api} onChange={(e) => setForm({ ...form, optimize_ip_api: e.target.value })}>
                <option value="0">wetest.vip 公共接口</option>
                <option value="1">hostmonit.com 接口</option>
                <option value="2">自定义接口</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5"><Label>API Key / 授权码</Label><Input value={form.optimize_ip_key} onChange={(e) => setForm({ ...form, optimize_ip_key: e.target.value })} className="font-mono" /></div>
            <div className="space-y-1.5"><Label>更新间隔（分钟）</Label><Input type="number" value={form.optimize_ip_min} onChange={(e) => setForm({ ...form, optimize_ip_min: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>自定义接口 URL（选填）</Label><Input value={form.optimize_ip_proxy} onChange={(e) => setForm({ ...form, optimize_ip_proxy: e.target.value })} /></div>
            <Button type="submit" disabled={saving}><Save className="size-4" /> {saving ? "保存中..." : "保存配置"}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

export function OptimizeIpListPage() {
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
      const res = await postTable("/optimizeip/opiplist/data", { kw, offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [kw, page])

  React.useEffect(() => { fetchList(page) }, [page])

  const columns: ColumnDef<any>[] = [
    { key: "domain", header: "域名", cell: (r) => <span className="font-mono text-xs font-semibold">{r.rr === "@" ? r.domain : `${r.rr}.${r.domain}`}</span> },
    { key: "cdn", header: "CDN 类型", cell: (r) => <Badge variant="outline">{Number(r.cdn_type) === 2 ? "CloudFront" : Number(r.cdn_type) === 3 ? "Gcore" : "Cloudflare"}</Badge> },
    { key: "ip_type", header: "IP 类型", cell: (r) => <span className="font-mono text-xs">{r.ip_type || "v4"}</span> },
    { key: "num", header: "解析数量", cell: (r) => <span className="font-mono text-xs">{r.recordnum}</span> },
    { key: "status", header: "状态", cell: (r) => <Badge variant={Number(r.status) === 1 ? "success" : Number(r.status) === 2 ? "destructive" : "secondary"}>{Number(r.status) === 1 ? "正常" : Number(r.status) === 2 ? "失败" : "待运行"}</Badge> },
    { key: "active", header: "开关", cell: (r) => <Badge variant={Number(r.active) === 1 ? "info" : "secondary"}>{Number(r.active) === 1 ? "启用" : "暂停"}</Badge> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="ghost" size="icon-xs" title="立即执行" onClick={async () => {
            const res = await postForm("/optimizeip/opipform/run", { id: r.id })
            if (res.code === 0) { toast.success(res.msg || "更新完成"); fetchList() } else toast.error(res.msg || "执行失败")
          }}><RefreshCw className="size-3.5" /></Button>
          <Button variant="ghost" size="icon-xs" onClick={async () => {
            const next = Number(r.active) === 1 ? 0 : 1
            const res = await postForm("/optimizeip/opipform/setactive", { id: r.id, active: next })
            if (res.code === 0) { toast.success("状态已更新"); fetchList() } else toast.error(res.msg || "失败")
          }}>
            {Number(r.active) === 1 ? <PauseCircle className="size-3.5 text-amber-500" /> : <PlayCircle className="size-3.5 text-emerald-500" />}
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={() => navigate(`/optimizeip/opipform/edit?id=${r.id}`)}><Edit3 className="size-3.5" /></Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)}><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="CF 优选 IP 任务管理"
        description="定时将优选节点 IP 自动同步至对应域名解析记录"
        actions={<Button size="sm" onClick={() => navigate("/optimizeip/opipform/add")}><Plus className="size-3.5" /> 添加任务</Button>}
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
            <Input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="搜索域名..." className="h-8 w-52" />
            <Button type="submit" size="sm" variant="secondary">搜索</Button>
          </form>
        }
      />
      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="删除优选任务"
        description="确定删除该优选 IP 任务吗？"
        destructive
        onConfirm={async () => {
          if (!delRow) return
          const res = await postForm("/optimizeip/opipform/del", { id: delRow.id })
          if (res.code === 0) { toast.success("删除成功"); setDelRow(null); fetchList() }
          else toast.error(res.msg || "删除失败")
        }}
      />
    </div>
  )
}

export function OptimizeIpFormPage() {
  const { props, navigate } = useApp()
  const action = props.action === "edit" ? "edit" : "add"
  const info = props.info || {}
  const domains: Record<string, string> = props.domains || {}
  const domainEntries = Object.entries(domains)

  const [form, setForm] = React.useState({
    did: String(info.did || domainEntries[0]?.[0] || ""),
    rr: info.rr || "",
    type: String(info.type ?? "0"),
    cdn_type: String(info.cdn_type ?? "1"),
    ip_type: info.ip_type || "v4",
    recordnum: String(info.recordnum ?? "2"),
    ttl: String(info.ttl ?? "600"),
    remark: info.remark || "",
  })
  const [saving, setSaving] = React.useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm(`/optimizeip/opipform/${action}`, { ...(action === "edit" && info.id ? { id: info.id } : {}), ...form })
      if (res.code === 0) { toast.success("保存成功"); navigate("/optimizeip/opiplist") }
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title={action === "edit" ? "编辑优选任务" : "添加优选任务"} backHref="/optimizeip/opiplist" navigate={navigate} />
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
              <div className="space-y-1.5"><Label>主机记录 (RR)</Label><Input value={form.rr} onChange={(e) => setForm({ ...form, rr: e.target.value })} className="font-mono" /></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>CDN 类型</Label>
                <NativeSelect value={form.cdn_type} onChange={(e) => setForm({ ...form, cdn_type: e.target.value })}>
                  <option value="1">Cloudflare</option>
                  <option value="2">CloudFront</option>
                  <option value="3">Gcore</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>IP 类型</Label>
                <NativeSelect value={form.ip_type} onChange={(e) => setForm({ ...form, ip_type: e.target.value })}>
                  <option value="v4">IPv4 (A)</option>
                  <option value="v6">IPv6 (AAAA)</option>
                  <option value="v4,v6">IPv4 + IPv6</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5"><Label>每线路 IP 数量</Label><Input type="number" value={form.recordnum} onChange={(e) => setForm({ ...form, recordnum: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>TTL (秒)</Label><Input type="number" value={form.ttl} onChange={(e) => setForm({ ...form, ttl: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>备注</Label><Input value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} /></div>
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={saving}><Save className="size-4" /> 保存</Button>
              <Button variant="outline" onClick={() => navigate("/optimizeip/opiplist")}>取消</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
