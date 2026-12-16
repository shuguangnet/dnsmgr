import * as React from "react"
import { Bell, Edit3, FolderPlus, Plus, Save, Search, Trash2, Upload, Wand2 } from "lucide-react"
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
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { NativeSelect } from "@/components/ui/select"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/* 1. 域名分类管理 */
export function DomainCategoryPage() {
  const { props } = useApp()
  const initialList = props.initialList
  const [rows, setRows] = React.useState<any[]>(() => (Array.isArray(initialList?.rows) ? initialList.rows : []))
  const [total, setTotal] = React.useState<number>(() => Number(initialList?.total ?? 0))
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(!initialList)
  const [modalOpen, setModalOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<any | null>(null)
  const [form, setForm] = React.useState({ name: "", remark: "", sort: "0" })
  const [delRow, setDelRow] = React.useState<any | null>(null)
  const skipFirst = React.useRef(Boolean(initialList))

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable("/domain/category/data", { offset: (p - 1) * 15, limit: 15 })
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

  const openAdd = () => {
    setEditing(null)
    setForm({ name: "", remark: "", sort: "0" })
    setModalOpen(true)
  }

  const openEdit = (r: any) => {
    setEditing(r)
    setForm({ name: r.name || "", remark: r.remark || "", sort: String(r.sort ?? 0) })
    setModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const url = editing ? "/domain/category/edit" : "/domain/category/add"
    const res = await postForm(url, { ...(editing ? { id: editing.id } : {}), ...form })
    if (res.code === 0) {
      toast.success(res.msg || "保存成功")
      setModalOpen(false)
      fetchList()
    } else toast.error(res.msg || "保存失败")
  }

  const handleDelete = async () => {
    if (!delRow) return
    const res = await postForm("/domain/category/del", { id: delRow.id })
    if (res.code === 0) {
      toast.success("删除成功")
      setDelRow(null)
      fetchList()
    } else toast.error(res.msg || "删除失败")
  }

  const columns: ColumnDef<any>[] = [
    { key: "id", header: "ID", cell: (r) => <span className="font-mono text-xs">{r.id}</span> },
    { key: "name", header: "分类名称", cell: (r) => <span className="font-medium">{r.name}</span> },
    { key: "count", header: "域名数量", cell: (r) => <Badge variant="secondary">{r.domain_count ?? 0}</Badge> },
    { key: "sort", header: "排序", cell: (r) => <span className="font-mono text-xs">{r.sort}</span> },
    { key: "remark", header: "备注", cell: (r) => <span className="text-xs text-muted-foreground">{r.remark || "-"}</span> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="ghost" size="icon-xs" onClick={() => openEdit(r)}><Edit3 className="size-3.5" /></Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)}><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="域名分类"
        description="按业务线或项目对托管域名进行分组归类"
        actions={<Button size="sm" onClick={openAdd}><FolderPlus className="size-3.5" /> 新增分类</Button>}
      />
      <DataTable columns={columns} data={rows} total={total} loading={loading} rowKey={(r) => r.id} page={page} pageSize={15} onPageChange={setPage} onRefresh={() => fetchList()} />
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{editing ? "编辑分类" : "新增分类"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5"><Label>分类名称</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>排序 (越小越靠前)</Label><Input type="number" value={form.sort} onChange={(e) => setForm({ ...form, sort: e.target.value })} /></div>
            <div className="space-y-1.5"><Label>备注</Label><Input value={form.remark} onChange={(e) => setForm({ ...form, remark: e.target.value })} /></div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setModalOpen(false)}>取消</Button>
              <Button type="submit">保存</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog open={!!delRow} onOpenChange={(o) => !o && setDelRow(null)} title="删除分类" description={`确定删除分类「${delRow?.name}」吗？`} destructive onConfirm={handleDelete} />
    </div>
  )
}

/* 2. 域名到期提醒设置 */
export function ExpireNoticePage() {
  const { props, navigate } = useApp()
  const cfg = props.config || {}
  const [form, setForm] = React.useState({
    expire_noticedays: cfg.expire_noticedays || "",
    expire_notice_mail: cfg.expire_notice_mail || "0",
    expire_notice_wxtpl: cfg.expire_notice_wxtpl || "0",
    expire_notice_tgbot: cfg.expire_notice_tgbot || "0",
    expire_notice_qqbot: cfg.expire_notice_qqbot || "0",
    expire_notice_webhook: cfg.expire_notice_webhook || "0",
    expire_notice_custom_webhook: cfg.expire_notice_custom_webhook || "0",
  })
  const [saving, setSaving] = React.useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm("/domain/expirenotice", form)
      if (res.code === 0) toast.success("到期提醒设置已保存")
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title="域名到期提醒设置" description="配置域名到期前提前告警天数及推送通知渠道" backHref="/domain" navigate={navigate} />
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Bell className="size-4" /> 到期告警策略</CardTitle>
          <CardDescription>支持优先直连 Dynadot/Porkbun/NameSilo/Spaceship API 同步到期日，其他域名自动回退 WHOIS/RDAP</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label>提前提醒天数（英文逗号分隔）</Label>
              <Input value={form.expire_noticedays} onChange={(e) => setForm({ ...form, expire_noticedays: e.target.value })} placeholder="例如 7,14,30（留空不提醒）" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                ["expire_notice_mail", "邮件通知"],
                ["expire_notice_wxtpl", "微信公众号通知"],
                ["expire_notice_tgbot", "Telegram Bot 通知"],
                ["expire_notice_qqbot", "QQ Bot 通知"],
                ["expire_notice_webhook", "群机器人 Webhook"],
                ["expire_notice_custom_webhook", "自定义 Webhook"],
              ].map(([k, label]) => (
                <div key={k} className="space-y-1.5">
                  <Label>{label}</Label>
                  <NativeSelect value={(form as any)[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })}>
                    <option value="0">关闭</option>
                    <option value="1">开启</option>
                  </NativeSelect>
                </div>
              ))}
            </div>
            <Button type="submit" disabled={saving}><Save className="size-4" /> {saving ? "保存中..." : "保存配置"}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/* 3. 域名解析操作日志 */
export function RecordLogPage() {
  const { props, navigate } = useApp()
  const domainId = props.domainId
  const domainName = props.domainName || ""
  const [rows, setRows] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable(`/record/log/${domainId}`, { offset: (p - 1) * 20, limit: 20 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [domainId, page])

  React.useEffect(() => { fetchList(page) }, [page])

  const columns: ColumnDef<any>[] = [
    { key: "time", header: "操作时间", cell: (r) => <span className="font-mono text-xs">{r.time || r.addtime}</span> },
    { key: "data", header: "日志内容", cell: (r) => <span className="text-xs font-mono break-all">{r.data}</span> },
  ]

  return (
    <div className="space-y-5">
      <PageHeader title={`解析日志 · ${domainName}`} description="来自 DNS 服务商或系统的解析变更历史" backHref={`/record/${domainId}`} navigate={navigate} />
      <DataTable columns={columns} data={rows} total={total} loading={loading} rowKey={(r, i) => i} page={page} pageSize={20} onPageChange={setPage} onRefresh={() => fetchList()} />
    </div>
  )
}

/* 4. 全局解析搜索 */
export function RecordSearchPage() {
  const { props, navigate } = useApp()
  const domainList: any[] = Array.isArray(props.domainList) ? props.domainList : []
  const [keyword, setKeyword] = React.useState("")
  const [type, setType] = React.useState("")
  const [searching, setSearching] = React.useState(false)
  const [results, setResults] = React.useState<any[]>([])

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!keyword.trim()) return toast.error("请输入搜索关键词（主机记录或 IP/记录值）")
    setSearching(true)
    setResults([])
    const found: any[] = []
    try {
      for (const dom of domainList) {
        const res = await postTable(`/record/data/${dom.id}`, { keyword: keyword.trim(), type, offset: 0, limit: 100 })
        for (const row of res.rows) {
          const hay = `${row.Name || ""} ${row.Value || ""} ${row.Remark || ""}`.toLowerCase()
          if (hay.includes(keyword.trim().toLowerCase()) && (!type || row.Type === type)) {
            found.push({ ...row, _domainId: dom.id, _domainName: dom.name })
          }
        }
      }
      setResults(found)
      toast.success(`搜索完成，共在 ${domainList.length} 个域名中找到 ${found.length} 条记录`)
    } finally {
      setSearching(false)
    }
  }

  const columns: ColumnDef<any>[] = [
    {
      key: "domain",
      header: "所属域名",
      cell: (r) => (
        <button type="button" onClick={() => navigate(`/record/${r._domainId}`)} className="font-mono text-xs font-semibold hover:underline cursor-pointer">
          {r._domainName}
        </button>
      ),
    },
    { key: "name", header: "主机记录", cell: (r) => <span className="font-mono text-xs">{r.Name}</span> },
    { key: "type", header: "类型", cell: (r) => <Badge variant="outline" className="font-mono text-[11px]">{r.Type}</Badge> },
    { key: "value", header: "记录值", cell: (r) => <span className="font-mono text-xs break-all">{Array.isArray(r.Value) ? r.Value.join(",") : r.Value}</span> },
    { key: "ttl", header: "TTL", cell: (r) => <span className="font-mono text-xs">{r.TTL}</span> },
  ]

  return (
    <div className="space-y-5">
      <PageHeader title="全局解析记录搜索" description={`跨全部 ${domainList.length} 个已托管域名实时检索主机记录或目标 IP`} backHref="/domain" navigate={navigate} />
      <Card>
        <CardContent className="pt-1">
          <form onSubmit={handleSearch} className="flex items-center gap-2 flex-wrap">
            <Input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="输入子域名、IP 或关键字..." className="w-72" />
            <div className="w-32">
              <NativeSelect value={type} onChange={(e) => setType(e.target.value)}>
                <option value="">全部类型</option>
                {["A", "AAAA", "CNAME", "TXT", "MX", "NS", "SRV", "CAA", "ALIAS"].map((t) => <option key={t} value={t}>{t}</option>)}
              </NativeSelect>
            </div>
            <Button type="submit" disabled={searching}><Search className="size-4" /> {searching ? "扫描中..." : "全局检索"}</Button>
          </form>
        </CardContent>
      </Card>
      <DataTable columns={columns} data={results} total={results.length} loading={searching} rowKey={(r, i) => `${r._domainId}-${r.RecordId}-${i}`} hidePagination />
    </div>
  )
}

/* 5. 智能解析助手 */
export function SmartParsePage() {
  const { props, navigate } = useApp()
  const domainList: any[] = Array.isArray(props.domainList) ? props.domainList : []
  const [text, setText] = React.useState("")
  const [parsed, setParsed] = React.useState<{ domainId: number; domainName: string; name: string; type: string; value: string; ttl: number }[]>([])
  const [running, setRunning] = React.useState(false)

  const parseInput = () => {
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    const out: any[] = []
    for (const line of lines) {
      const parts = line.split(/[\s,;]+/).filter(Boolean)
      if (parts.length < 2) continue
      const fqdn = parts[0].toLowerCase().replace(/\.$/, "")
      const value = parts[parts.length - 1]
      const matched = domainList.find((d) => fqdn === d.name || fqdn.endsWith("." + d.name))
      if (!matched) continue
      const rr = fqdn === matched.name ? "@" : fqdn.slice(0, -(matched.name.length + 1))
      const isIpv4 = /^(\d{1,3}\.){3}\d{1,3}$/.test(value)
      const isIpv6 = value.includes(":")
      const type = parts.length >= 3 && ["A", "AAAA", "CNAME", "TXT", "MX"].includes(parts[1].toUpperCase())
        ? parts[1].toUpperCase()
        : isIpv4 ? "A" : isIpv6 ? "AAAA" : "CNAME"
      out.push({ domainId: matched.id, domainName: matched.name, name: rr, type, value, ttl: 600 })
    }
    setParsed(out)
    if (out.length === 0) toast.error("未识别到匹配的托管域名记录，请检查格式（如: www.example.com 1.2.3.4）")
  }

  const executeAll = async () => {
    setRunning(true)
    let ok = 0
    for (const item of parsed) {
      const res = await postForm(`/record/add/${item.domainId}`, {
        name: item.name,
        type: item.type,
        value: item.value,
        line: "default",
        ttl: item.ttl,
      })
      if (res.code === 0) ok++
    }
    setRunning(false)
    toast.success(`智能解析执行完毕：成功 ${ok} / ${parsed.length} 条`)
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader title="智能解析助手" description="粘贴「完整域名 记录值」列表，自动匹配所属主域名与记录类型并批量下发" backHref="/domain" navigate={navigate} />
      <Card>
        <CardContent className="space-y-4 pt-1">
          <Textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={"每行一条，例如：\nwww.example.com 1.2.3.4\napi.example.com CNAME target.cdn.com"} className="font-mono text-xs" />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={parseInput}><Wand2 className="size-4" /> 识别解析</Button>
            {parsed.length > 0 && <Button onClick={executeAll} disabled={running}>{running ? "下发中..." : `批量添加 (${parsed.length} 条)`}</Button>}
          </div>
          {parsed.length > 0 && (
            <div className="rounded-lg border p-3 font-mono text-xs space-y-1 bg-muted/30">
              {parsed.map((p, i) => (
                <div key={i}>{p.name}.{p.domainName} [{p.type}] → {p.value}</div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

/* 6. 单域名批量添加解析 */
export function BatchAddPage() {
  const { props, navigate } = useApp()
  const domainId = props.domainId
  const domainName = props.domainName || ""
  const minTTL = Number(props.minTTL || 600)
  const recordLine: any[] = Array.isArray(props.recordLine) ? props.recordLine : []

  const [record, setRecord] = React.useState("")
  const [type, setType] = React.useState("A")
  const [line, setLine] = React.useState(recordLine[0]?.id ? String(recordLine[0].id) : "default")
  const [ttl, setTtl] = React.useState(String(Math.max(minTTL, 600)))
  const [mx, setMx] = React.useState("10")
  const [remark, setRemark] = React.useState("")
  const [saving, setSaving] = React.useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!record.trim()) return toast.error("请输入解析记录内容")
    setSaving(true)
    try {
      const res = await postForm(`/record/batchadd/${domainId}`, { record, type, line, ttl, mx, remark })
      if (res.code === 0) {
        toast.success(res.msg || "批量添加完成")
        navigate(`/record/${domainId}`)
      } else toast.error(res.msg || "批量添加失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader title={`批量添加解析 · ${domainName}`} description="每行一条记录，格式：「主机记录 空格 记录值」（如 www 1.2.3.4）" backHref={`/record/${domainId}`} navigate={navigate} />
      <Card>
        <CardContent className="pt-1">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>记录类型</Label>
                <NativeSelect value={type} onChange={(e) => setType(e.target.value)}>
                  {["A", "AAAA", "CNAME", "TXT", "MX", "NS", "SRV", "CAA"].map((t) => <option key={t} value={t}>{t}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>解析线路</Label>
                <NativeSelect value={line} onChange={(e) => setLine(e.target.value)}>
                  {recordLine.map((l: any) => <option key={l.id} value={String(l.id)}>{l.name}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>TTL (秒)</Label>
                <Input type="number" value={ttl} onChange={(e) => setTtl(e.target.value)} className="font-mono" />
              </div>
            </div>
            {type === "MX" && (
              <div className="space-y-1.5 max-w-xs"><Label>MX 优先级</Label><Input type="number" value={mx} onChange={(e) => setMx(e.target.value)} /></div>
            )}
            <div className="space-y-1.5">
              <Label>批量记录列表</Label>
              <Textarea rows={8} value={record} onChange={(e) => setRecord(e.target.value)} placeholder={"www 1.2.3.4\napi 1.2.3.5"} className="font-mono text-xs" />
            </div>
            <div className="space-y-1.5"><Label>统一备注（可选）</Label><Input value={remark} onChange={(e) => setRemark(e.target.value)} /></div>
            <Button type="submit" disabled={saving}><Plus className="size-4" /> {saving ? "添加中..." : "开始批量添加"}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/* 7. 批量导入解析记录 */
export function RecordImportPage() {
  const { props, navigate } = useApp()
  const domainId = props.domainId
  const domainName = props.domainName || ""
  const minTTL = Number(props.minTTL || 600)
  const defaultLine = String(props.defaultLine || "default")
  const [content, setContent] = React.useState("")
  const [importing, setImporting] = React.useState(false)

  const handleImport = async () => {
    const lines = content.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    if (lines.length === 0) return toast.error("请粘贴或导入记录内容")
    setImporting(true)
    let ok = 0
    for (const line of lines) {
      const parts = line.split(/[\t,\s]+/).filter(Boolean)
      if (parts.length < 3) continue
      const [name, type, value, ttl] = parts
      const res = await postForm(`/record/add/${domainId}`, {
        name,
        type: type.toUpperCase(),
        value,
        line: defaultLine,
        ttl: Number(ttl) || Math.max(minTTL, 600),
      })
      if (res.code === 0) ok++
    }
    setImporting(false)
    toast.success(`导入完成：成功 ${ok} / ${lines.length} 条`)
    if (ok > 0) navigate(`/record/${domainId}`)
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <PageHeader title={`批量导入解析 · ${domainName}`} description="支持制表符 / 空格 / 逗号分隔格式：「主机记录 类型 记录值 [TTL]」" backHref={`/record/${domainId}`} navigate={navigate} />
      <Card>
        <CardContent className="space-y-4 pt-1">
          <Textarea rows={10} value={content} onChange={(e) => setContent(e.target.value)} placeholder={"@\tA\t1.2.3.4\t600\nwww\tCNAME\texample.com\t600"} className="font-mono text-xs" />
          <Button onClick={handleImport} disabled={importing}><Upload className="size-4" /> {importing ? "导入中..." : "执行导入"}</Button>
        </CardContent>
      </Card>
    </div>
  )
}

/* 8. 多域名批量添加 / 批量修改 */
export function BatchMultiDomainPage({ mode }: { mode: "add" | "edit" }) {
  const { navigate } = useApp()
  const [domains, setDomains] = React.useState<any[]>([])
  const [selectedIds, setSelectedIds] = React.useState<Set<number>>(new Set())
  const [name, setName] = React.useState("@")
  const [type, setType] = React.useState("A")
  const [value, setValue] = React.useState("")
  const [ttl, setTtl] = React.useState("600")
  const [mx, setMx] = React.useState("10")
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    postTable("/domain/data", { offset: 0, limit: 500 }).then((res) => setDomains(res.rows))
  }, [])

  const toggleId = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault()
    if (selectedIds.size === 0) return toast.error("请至少选择一个域名")
    if (!name.trim() || !value.trim()) return toast.error("主机记录与记录值不能为空")
    setBusy(true)
    let ok = 0
    for (const id of Array.from(selectedIds)) {
      const res = mode === "add"
        ? await postForm(`/record/add/${id}`, { name, type, value, line: "default", ttl, mx })
        : await postForm("/record/batchedit", { id, name, type, value, ttl, mx })
      if (res.code === 0) ok++
    }
    setBusy(false)
    toast.success(`批量${mode === "add" ? "添加" : "修改"}完成：成功 ${ok} / ${selectedIds.size} 个域名`)
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader title={mode === "add" ? "多域名批量添加解析" : "多域名批量修改解析"} description="一次勾选多个托管域名，批量下发相同的解析配置" backHref="/domain" navigate={navigate} />
      <Card>
        <CardContent className="pt-1">
          <form onSubmit={handleRun} className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>选择目标域名（已选 {selectedIds.size} / {domains.length}）</Label>
                <div className="flex gap-2">
                  <Button size="xs" variant="outline" onClick={() => setSelectedIds(new Set(domains.map((d) => d.id)))}>全选</Button>
                  <Button size="xs" variant="outline" onClick={() => setSelectedIds(new Set())}>清空</Button>
                </div>
              </div>
              <div className="max-h-48 overflow-y-auto rounded-lg border p-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2">
                {domains.map((d) => (
                  <label key={d.id} className="flex items-center gap-2 text-xs font-mono cursor-pointer hover:bg-muted/50 rounded p-1">
                    <input type="checkbox" checked={selectedIds.has(d.id)} onChange={() => toggleId(d.id)} />
                    <span className="truncate">{d.name}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="space-y-1.5"><Label>主机记录</Label><Input value={name} onChange={(e) => setName(e.target.value)} className="font-mono" /></div>
              <div className="space-y-1.5">
                <Label>类型</Label>
                <NativeSelect value={type} onChange={(e) => setType(e.target.value)}>
                  {["A", "AAAA", "CNAME", "TXT", "MX"].map((t) => <option key={t} value={t}>{t}</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-1.5 sm:col-span-2"><Label>记录值</Label><Input value={value} onChange={(e) => setValue(e.target.value)} className="font-mono" /></div>
            </div>
            <div className="grid grid-cols-2 gap-3 max-w-sm">
              <div className="space-y-1.5"><Label>TTL</Label><Input value={ttl} onChange={(e) => setTtl(e.target.value)} /></div>
              {type === "MX" && <div className="space-y-1.5"><Label>MX 优先级</Label><Input value={mx} onChange={(e) => setMx(e.target.value)} /></div>}
            </div>
            <Button type="submit" disabled={busy}>{busy ? "批量执行中..." : "开始执行"}</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/* 9. 权重管理 & 10. 别名管理 */
export function WeightPage() {
  const { props, navigate } = useApp()
  const domainId = props.domainId
  const domainName = props.domainName || ""
  const [rows, setRows] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable(`/record/weight/data/${domainId}`, { offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [domainId, page])

  React.useEffect(() => { fetchList(page) }, [page])

  const columns: ColumnDef<any>[] = [
    { key: "sub", header: "子域名", cell: (r) => <span className="font-mono text-xs">{r.SubDomain || r.Name}</span> },
    { key: "type", header: "类型", cell: (r) => <Badge variant="outline">{r.Type}</Badge> },
    { key: "line", header: "线路", cell: (r) => <span className="text-xs">{r.LineName || r.Line}</span> },
    { key: "status", header: "权重状态", cell: (r) => <Badge variant={r.Status === "1" || r.Status === 1 ? "success" : "secondary"}>{r.Status === "1" || r.Status === 1 ? "已开启" : "未开启"}</Badge> },
  ]

  return (
    <div className="space-y-5">
      <PageHeader title={`权重管理 · ${domainName}`} backHref={`/record/${domainId}`} navigate={navigate} />
      <DataTable columns={columns} data={rows} total={total} loading={loading} rowKey={(r, i) => i} page={page} pageSize={15} onPageChange={setPage} onRefresh={() => fetchList()} />
    </div>
  )
}

export function AliasPage() {
  const { props, navigate, reload } = useApp()
  const domainId = props.domainId
  const domainName = props.domainName || ""
  const list: any[] = Array.isArray(props.domainAliasList) ? props.domainAliasList : []
  const [alias, setAlias] = React.useState("")

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!alias.trim()) return
    const res = await postForm(`/record/alias/${domainId}?act=add`, { alias: alias.trim() })
    if (res.code === 0) {
      toast.success("添加别名成功")
      setAlias("")
      reload()
    } else toast.error(res.msg || "添加失败")
  }

  const handleDel = async (id: any) => {
    const res = await postForm(`/record/alias/${domainId}?act=del`, { alias_id: id })
    if (res.code === 0) {
      toast.success("删除成功")
      reload()
    } else toast.error(res.msg || "删除失败")
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title={`域名别名 · ${domainName}`} backHref={`/record/${domainId}`} navigate={navigate} />
      <Card>
        <CardContent className="space-y-4 pt-1">
          <form onSubmit={handleAdd} className="flex gap-2">
            <Input value={alias} onChange={(e) => setAlias(e.target.value)} placeholder="输入别名域名" className="font-mono" />
            <Button type="submit"><Plus className="size-4" /> 添加</Button>
          </form>
          <div className="divide-y rounded-lg border">
            {list.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground">暂无域名别名</div>
            ) : list.map((item: any) => (
              <div key={item.id || item.domain} className="flex items-center justify-between px-3 py-2 text-sm">
                <span className="font-mono">{item.domain || item.name}</span>
                <Button variant="ghost" size="icon-xs" onClick={() => handleDel(item.id)}><Trash2 className="size-3.5 text-destructive" /></Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
