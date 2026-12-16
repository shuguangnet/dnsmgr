import * as React from "react"
import { Cloud, Copy, Edit3, KeyRound, Plus, RefreshCw, Route, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm } from "@/lib/api"
import { copyToClipboard } from "@/lib/utils"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { NativeSelect } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/* 1. Cloudflare 自定义主机名 (SaaS) */
export function CloudflareHostnamesPage() {
  const { props, navigate } = useApp()
  const domainId = props.domainId
  const domainName = props.domainName || ""

  const [rows, setRows] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(true)
  const [fallbackOrigin, setFallbackOrigin] = React.useState("")
  const [dcvUuid, setDcvUuid] = React.useState("")

  const [addOpen, setAddOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<any | null>(null)
  const [form, setForm] = React.useState({ hostname: "", ssl_method: "txt", min_tls_version: "1.2", custom_origin_server: "" })
  const [batchOpen, setBatchOpen] = React.useState(false)
  const [batchText, setBatchText] = React.useState("")
  const [delRow, setDelRow] = React.useState<any | null>(null)

  const loadAll = React.useCallback(async () => {
    setLoading(true)
    try {
      const [hRes, fRes, dRes] = await Promise.all([
        postForm(`/cloudflare/hostnames/data/${domainId}`, {}),
        postForm(`/cloudflare/fallback/get/${domainId}`, {}),
        postForm(`/cloudflare/dcv_delegation_uuid/${domainId}`, {}),
      ])
      setRows(Array.isArray(hRes.rows) ? hRes.rows : Array.isArray(hRes.data) ? hRes.data : [])
      if (fRes.code === 0 && fRes.data) setFallbackOrigin(fRes.data.origin || "")
      if (dRes.code === 0 && dRes.data) setDcvUuid(dRes.data.uuid || "")
    } finally {
      setLoading(false)
    }
  }, [domainId])

  React.useEffect(() => { loadAll() }, [loadAll])

  const handleSaveFallback = async () => {
    const res = await postForm(`/cloudflare/fallback/set/${domainId}`, { origin: fallbackOrigin.trim() })
    if (res.code === 0) toast.success("回退源已更新")
    else toast.error(res.msg || "更新失败")
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const url = editing ? `/cloudflare/hostnames/update/${domainId}` : `/cloudflare/hostnames/add/${domainId}`
    const res = await postForm(url, editing ? { ...form, hostname_id: editing.id } : form)
    if (res.code === 0) {
      toast.success(res.msg || "操作成功")
      setAddOpen(false)
      loadAll()
    } else toast.error(res.msg || "操作失败")
  }

  const handleBatchAdd = async (e: React.FormEvent) => {
    e.preventDefault()
    const res = await postForm(`/cloudflare/hostnames/batch_add/${domainId}`, {
      hostnames: batchText,
      ssl_method: form.ssl_method,
      min_tls_version: form.min_tls_version,
      custom_origin_server: form.custom_origin_server,
    })
    if (res.code === 0) {
      toast.success(res.msg || "批量添加完成")
      setBatchOpen(false)
      setBatchText("")
      loadAll()
    } else toast.error(res.msg || "批量添加失败")
  }

  const handleDelete = async () => {
    if (!delRow) return
    const res = await postForm(`/cloudflare/hostnames/delete/${domainId}`, { hostname_id: delRow.id, hostname: delRow.hostname })
    if (res.code === 0) {
      toast.success("删除成功")
      setDelRow(null)
      loadAll()
    } else toast.error(res.msg || "删除失败")
  }

  const columns: ColumnDef<any>[] = [
    { key: "hostname", header: "自定义主机名", cell: (r) => <span className="font-mono text-xs font-medium">{r.hostname}</span> },
    {
      key: "status",
      header: "主机名状态",
      cell: (r) => <Badge variant={r.status === "active" ? "success" : "warning"}>{r.status || "-"}</Badge>,
    },
    {
      key: "ssl",
      header: "SSL 证书状态",
      cell: (r) => <Badge variant={r.ssl?.status === "active" ? "success" : "secondary"}>{r.ssl?.status || "-"}</Badge>,
    },
    {
      key: "origin",
      header: "自定义源站",
      cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.custom_origin_server || "使用回退源"}</span>,
    },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={async () => {
              const res = await postForm(`/cloudflare/hostnames/refresh/${domainId}`, { hostname_id: r.id })
              if (res.code === 0) { toast.success("状态已刷新"); loadAll() } else toast.error(res.msg || "刷新失败")
            }}
            title="刷新状态"
          >
            <RefreshCw className="size-3.5" />
          </Button>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => {
              setEditing(r)
              setForm({
                hostname: r.hostname,
                ssl_method: r.ssl?.method || "txt",
                min_tls_version: r.ssl?.settings?.min_tls_version || "1.2",
                custom_origin_server: r.custom_origin_server || "",
              })
              setAddOpen(true)
            }}
          >
            <Edit3 className="size-3.5" />
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)}>
            <Trash2 className="size-3.5 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Cloudflare 自定义主机名 · ${domainName}`}
        description="管理 Cloudflare for SaaS 自定义主机名、回退源与 DCV 委托验证"
        backHref="/domain"
        navigate={navigate}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setBatchOpen(true)}>批量添加</Button>
            <Button
              size="sm"
              onClick={() => {
                setEditing(null)
                setForm({ hostname: "", ssl_method: "txt", min_tls_version: "1.2", custom_origin_server: "" })
                setAddOpen(true)
              }}
            >
              <Plus className="size-3.5" /> 添加主机名
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle className="text-sm">回退源 (Fallback Origin)</CardTitle></CardHeader>
          <CardContent className="flex gap-2">
            <Input value={fallbackOrigin} onChange={(e) => setFallbackOrigin(e.target.value)} placeholder="origin.example.com" className="font-mono text-xs" />
            <Button size="sm" onClick={handleSaveFallback}>保存</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="text-sm">DCV 委托 UUID</CardTitle></CardHeader>
          <CardContent className="flex gap-2">
            <Input readOnly value={dcvUuid || "未获取"} className="font-mono text-xs" />
            {dcvUuid && <Button variant="outline" size="sm" onClick={() => copyToClipboard(dcvUuid)}><Copy className="size-3.5" /> 复制</Button>}
          </CardContent>
        </Card>
      </div>

      <DataTable columns={columns} data={rows} total={rows.length} loading={loading} rowKey={(r) => r.id} onRefresh={loadAll} hidePagination />

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{editing ? "编辑自定义主机名" : "添加自定义主机名"}</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5"><Label>主机名</Label><Input value={form.hostname} onChange={(e) => setForm({ ...form, hostname: e.target.value })} disabled={!!editing} className="font-mono" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>SSL 验证方式</Label>
                <NativeSelect value={form.ssl_method} onChange={(e) => setForm({ ...form, ssl_method: e.target.value })}>
                  <option value="txt">TXT 验证</option>
                  <option value="http">HTTP 验证</option>
                  <option value="email">Email 验证</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>最低 TLS 版本</Label>
                <NativeSelect value={form.min_tls_version} onChange={(e) => setForm({ ...form, min_tls_version: e.target.value })}>
                  {["1.0", "1.1", "1.2", "1.3"].map((v) => <option key={v} value={v}>TLS {v}</option>)}
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1.5"><Label>自定义源站（可选）</Label><Input value={form.custom_origin_server} onChange={(e) => setForm({ ...form, custom_origin_server: e.target.value })} className="font-mono" /></div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddOpen(false)}>取消</Button>
              <Button type="submit">保存</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={batchOpen} onOpenChange={setBatchOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>批量添加自定义主机名</DialogTitle><DialogDescription>每行输入一个域名</DialogDescription></DialogHeader>
          <form onSubmit={handleBatchAdd} className="space-y-4">
            <Textarea rows={6} value={batchText} onChange={(e) => setBatchText(e.target.value)} className="font-mono text-xs" placeholder={"a.example.com\nb.example.com"} />
            <DialogFooter>
              <Button variant="outline" onClick={() => setBatchOpen(false)}>取消</Button>
              <Button type="submit">批量提交</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog open={!!delRow} onOpenChange={(o) => !o && setDelRow(null)} title="删除自定义主机名" description={`确定删除 ${delRow?.hostname} 吗？`} destructive onConfirm={handleDelete} />
    </div>
  )
}

/* 2. Cloudflare Tunnels */
export function CloudflareTunnelsPage() {
  const { props, navigate } = useApp()
  const accountId = props.accountId
  const accountName = props.accountName || ""

  const [tunnels, setTunnels] = React.useState<any[]>([])
  const [loading, setLoading] = React.useState(true)
  const [addOpen, setAddOpen] = React.useState(false)
  const [newName, setNewName] = React.useState("")
  const [delTunnel, setDelTunnel] = React.useState<any | null>(null)

  const [activeTunnel, setActiveTunnel] = React.useState<any | null>(null)
  const [pubRows, setPubRows] = React.useState<any[]>([])
  const [cidrRows, setCidrRows] = React.useState<any[]>([])
  const [hostRows, setHostRows] = React.useState<any[]>([])
  const [pubForm, setPubForm] = React.useState({ hostname: "", path: "", service: "http://localhost:80" })
  const [cidrForm, setCidrForm] = React.useState({ network: "", comment: "" })
  const [hostForm, setHostForm] = React.useState({ hostname: "", comment: "" })

  const loadTunnels = React.useCallback(async () => {
    setLoading(true)
    try {
      const res = await postForm(`/cloudflare/tunnels/data/${accountId}`, {})
      setTunnels(Array.isArray(res.rows) ? res.rows : Array.isArray(res.data) ? res.data : [])
    } finally {
      setLoading(false)
    }
  }, [accountId])

  React.useEffect(() => { loadTunnels() }, [loadTunnels])

  const loadTunnelRoutes = async (t: any) => {
    setActiveTunnel(t)
    const [p, c, h] = await Promise.all([
      postForm(`/cloudflare/tunnels/publichostnames/data/${accountId}`, { tunnel_id: t.id }),
      postForm(`/cloudflare/tunnels/cidr/data/${accountId}`, { tunnel_id: t.id }),
      postForm(`/cloudflare/tunnels/hostnameroutes/data/${accountId}`, { tunnel_id: t.id }),
    ])
    setPubRows(Array.isArray(p.rows) ? p.rows : Array.isArray(p.data) ? p.data : [])
    setCidrRows(Array.isArray(c.rows) ? c.rows : Array.isArray(c.data) ? c.data : [])
    setHostRows(Array.isArray(h.rows) ? h.rows : Array.isArray(h.data) ? h.data : [])
  }

  const handleCreateTunnel = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newName.trim()) return
    const res = await postForm(`/cloudflare/tunnels/add/${accountId}`, { name: newName.trim() })
    if (res.code === 0) { toast.success("Tunnel 创建成功"); setAddOpen(false); setNewName(""); loadTunnels() }
    else toast.error(res.msg || "创建失败")
  }

  const handleCopyToken = async (t: any) => {
    const res = await postForm(`/cloudflare/tunnels/token/${accountId}`, { tunnel_id: t.id })
    if (res.code === 0 && res.data?.token) {
      copyToClipboard(res.data.token, "Tunnel Token 已复制")
    } else toast.error(res.msg || "获取 Token 失败")
  }

  const columns: ColumnDef<any>[] = [
    { key: "name", header: "Tunnel 名称", cell: (r) => <span className="font-medium">{r.name}</span> },
    { key: "id", header: "Tunnel ID", cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.id}</span> },
    { key: "status", header: "状态", cell: (r) => <Badge variant={r.status === "healthy" ? "success" : "secondary"}>{r.status || "-"}</Badge> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="outline" size="xs" onClick={() => loadTunnelRoutes(r)}><Route className="size-3.5" /> 路由配置</Button>
          <Button variant="outline" size="xs" onClick={() => handleCopyToken(r)}><KeyRound className="size-3.5" /> Token</Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelTunnel(r)}><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Cloudflare Tunnels · ${accountName}`}
        description="管理 Zero Trust 内网穿透隧道、公网主机名、CIDR 与私有主机名路由"
        backHref="/account"
        navigate={navigate}
        actions={<Button size="sm" onClick={() => setAddOpen(true)}><Plus className="size-3.5" /> 新建 Tunnel</Button>}
      />

      <DataTable columns={columns} data={tunnels} total={tunnels.length} loading={loading} rowKey={(r) => r.id} onRefresh={loadTunnels} hidePagination />

      {activeTunnel && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><Cloud className="size-4" /> 隧道配置 · {activeTunnel.name}</CardTitle>
            <CardDescription className="font-mono text-xs">{activeTunnel.id}</CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs defaultValue="pub">
              <TabsList>
                <TabsTrigger value="pub">公网主机名 ({pubRows.length})</TabsTrigger>
                <TabsTrigger value="cidr">CIDR 路由 ({cidrRows.length})</TabsTrigger>
                <TabsTrigger value="host">主机名路由 ({hostRows.length})</TabsTrigger>
              </TabsList>

              <TabsContent value="pub" className="space-y-3">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const res = await postForm(`/cloudflare/tunnels/publichostnames/save/${accountId}`, { tunnel_id: activeTunnel.id, ...pubForm })
                    if (res.code === 0) { toast.success("保存成功"); loadTunnelRoutes(activeTunnel) } else toast.error(res.msg || "失败")
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-2"
                >
                  <Input placeholder="hostname (如 app.example.com)" value={pubForm.hostname} onChange={(e) => setPubForm({ ...pubForm, hostname: e.target.value })} />
                  <Input placeholder="path (可选)" value={pubForm.path} onChange={(e) => setPubForm({ ...pubForm, path: e.target.value })} />
                  <Input placeholder="service (如 http://127.0.0.1:8080)" value={pubForm.service} onChange={(e) => setPubForm({ ...pubForm, service: e.target.value })} />
                  <Button type="submit" size="sm">添加 / 更新</Button>
                </form>
                <div className="divide-y rounded-lg border text-xs font-mono">
                  {pubRows.map((p, i) => (
                    <div key={i} className="flex items-center justify-between px-3 py-2">
                      <span>{p.hostname}{p.path || ""} → {p.service}</span>
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        onClick={async () => {
                          await postForm(`/cloudflare/tunnels/publichostnames/delete/${accountId}`, { tunnel_id: activeTunnel.id, hostname: p.hostname, path: p.path || "" })
                          loadTunnelRoutes(activeTunnel)
                        }}
                      >
                        <Trash2 className="size-3.5 text-destructive" />
                      </Button>
                    </div>
                  ))}
                </div>
              </TabsContent>

              <TabsContent value="cidr" className="space-y-3">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const res = await postForm(`/cloudflare/tunnels/cidr/add/${accountId}`, { tunnel_id: activeTunnel.id, ...cidrForm })
                    if (res.code === 0) { toast.success("添加成功"); setCidrForm({ network: "", comment: "" }); loadTunnelRoutes(activeTunnel) } else toast.error(res.msg || "失败")
                  }}
                  className="flex gap-2 flex-wrap"
                >
                  <Input placeholder="CIDR 网段 (如 10.0.0.0/24)" value={cidrForm.network} onChange={(e) => setCidrForm({ ...cidrForm, network: e.target.value })} className="w-56" />
                  <Input placeholder="备注" value={cidrForm.comment} onChange={(e) => setCidrForm({ ...cidrForm, comment: e.target.value })} className="w-56" />
                  <Button type="submit" size="sm">添加 CIDR</Button>
                </form>
                <div className="divide-y rounded-lg border text-xs font-mono">
                  {cidrRows.map((c: any) => (
                    <div key={c.id} className="flex items-center justify-between px-3 py-2">
                      <span>{c.network} {c.comment ? `(${c.comment})` : ""}</span>
                      <Button variant="ghost" size="icon-xs" onClick={async () => { await postForm(`/cloudflare/tunnels/cidr/delete/${accountId}`, { tunnel_id: activeTunnel.id, route_id: c.id }); loadTunnelRoutes(activeTunnel) }}><Trash2 className="size-3.5 text-destructive" /></Button>
                    </div>
                  ))}
                </div>
              </TabsContent>

              <TabsContent value="host" className="space-y-3">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const res = await postForm(`/cloudflare/tunnels/hostnameroutes/add/${accountId}`, { tunnel_id: activeTunnel.id, ...hostForm })
                    if (res.code === 0) { toast.success("添加成功"); setHostForm({ hostname: "", comment: "" }); loadTunnelRoutes(activeTunnel) } else toast.error(res.msg || "失败")
                  }}
                  className="flex gap-2 flex-wrap"
                >
                  <Input placeholder="内部主机名" value={hostForm.hostname} onChange={(e) => setHostForm({ ...hostForm, hostname: e.target.value })} className="w-56" />
                  <Input placeholder="备注" value={hostForm.comment} onChange={(e) => setHostForm({ ...hostForm, comment: e.target.value })} className="w-56" />
                  <Button type="submit" size="sm">添加主机名路由</Button>
                </form>
                <div className="divide-y rounded-lg border text-xs font-mono">
                  {hostRows.map((h: any) => (
                    <div key={h.id} className="flex items-center justify-between px-3 py-2">
                      <span>{h.hostname} {h.comment ? `(${h.comment})` : ""}</span>
                      <Button variant="ghost" size="icon-xs" onClick={async () => { await postForm(`/cloudflare/tunnels/hostnameroutes/delete/${accountId}`, { tunnel_id: activeTunnel.id, route_id: h.id }); loadTunnelRoutes(activeTunnel) }}><Trash2 className="size-3.5 text-destructive" /></Button>
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      )}

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader><DialogTitle>新建 Cloudflare Tunnel</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateTunnel} className="space-y-4">
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="隧道名称" />
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddOpen(false)}>取消</Button>
              <Button type="submit">创建</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!delTunnel}
        onOpenChange={(o) => !o && setDelTunnel(null)}
        title="删除 Tunnel"
        description={`确定要删除隧道「${delTunnel?.name}」吗？`}
        destructive
        onConfirm={async () => {
          if (!delTunnel) return
          const res = await postForm(`/cloudflare/tunnels/delete/${accountId}`, { tunnel_id: delTunnel.id })
          if (res.code === 0) { toast.success("删除成功"); setDelTunnel(null); setActiveTunnel(null); loadTunnels() }
          else toast.error(res.msg || "删除失败")
        }}
      />
    </div>
  )
}
