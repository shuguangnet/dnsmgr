import * as React from "react"
import {
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Info,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm, postTable } from "@/lib/api"
import { copyToClipboard, downloadTextFile } from "@/lib/utils"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { DynamicSchemaFields, initSchemaValues } from "@/components/common/DynamicSchemaFields"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { NativeSelect } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

/* 1. 证书账户 / 自动部署账户列表 */
export function CertAccountListPage({ deploy }: { deploy: 0 | 1 }) {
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
      const res = await postTable(`/cert/account/data?deploy=${deploy}`, { kw, offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [deploy, kw, page])

  React.useEffect(() => { fetchList(page) }, [page])

  const columns: ColumnDef<any>[] = [
    { key: "id", header: "ID", cell: (r) => <span className="font-mono text-xs">{r.id}</span> },
    {
      key: "type",
      header: "平台类型",
      cell: (r) => (
        <div className="flex items-center gap-2">
          {r.icon && <img src={`/static/images/${r.icon}`} alt="" className="size-4 object-contain" />}
          <span className="font-medium text-sm">{r.typename || r.type}</span>
        </div>
      ),
    },
    { key: "name", header: "账户名", cell: (r) => <span className="font-mono text-xs">{r.name}</span> },
    { key: "remark", header: "备注", cell: (r) => <span className="text-xs text-muted-foreground">{r.remark || "-"}</span> },
    { key: "addtime", header: "添加时间", cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.addtime}</span> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="ghost" size="icon-xs" onClick={() => navigate(`/cert/account/edit?deploy=${deploy}&id=${r.id}`)}><Edit3 className="size-3.5" /></Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)}><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title={deploy === 1 ? "自动部署账户" : "SSL 证书账户"}
        description={deploy === 1 ? "配置云厂商 CDN/WAF/对象存储、宝塔/1Panel、SSH 等证书自动推送目标账户" : "配置 Let's Encrypt、ZeroSSL、Google Trust Services、阿里云/腾讯云等证书签发 CA 账户"}
        actions={
          <Button size="sm" onClick={() => navigate(`/cert/account/add?deploy=${deploy}`)}>
            <Plus className="size-3.5" /> 添加账户
          </Button>
        }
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
            <Input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="搜索账户或备注..." className="h-8 w-52" />
            <Button type="submit" size="sm" variant="secondary">搜索</Button>
          </form>
        }
      />
      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="删除账户"
        description={`确定删除账户「${delRow?.typename || delRow?.type} · ${delRow?.name}」吗？`}
        destructive
        onConfirm={async () => {
          if (!delRow) return
          const res = await postForm("/cert/account/del", { id: delRow.id })
          if (res.code === 0) { toast.success("删除成功"); setDelRow(null); fetchList() }
          else toast.error(res.msg || "删除失败")
        }}
      />
    </div>
  )
}

/* 2. 添加/编辑 证书账户 / 部署账户 */
export function CertAccountFormPage() {
  const { props, navigate } = useApp()
  const deploy = Number(props.deploy ?? 0)
  const action = props.action === "edit" ? "edit" : "add"
  const info = props.info || null
  const typeList: Record<string, any> = props.typeList || {}
  const typeKeys = Object.keys(typeList)
  const backUrl = deploy === 1 ? "/cert/deployaccount" : "/cert/certaccount"

  const initialType = info?.type && typeList[info.type] ? info.type : typeKeys[0] || ""
  const [type, setType] = React.useState(initialType)
  const [remark, setRemark] = React.useState(info?.remark || "")
  const [config, setConfig] = React.useState<Record<string, any>>(() => {
    let parsed: Record<string, any> | null = null
    if (info?.config) {
      try { parsed = typeof info.config === "string" ? JSON.parse(info.config) : info.config } catch { parsed = null }
    }
    return initSchemaValues(typeList[initialType]?.inputs, parsed)
  })
  const [saving, setSaving] = React.useState(false)

  const currentMeta = typeList[type] || {}
  const inputs = currentMeta.inputs || {}

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const firstKey = Object.keys(inputs)[0]
    const accountName = firstKey ? String(config[firstKey] ?? "").trim() : type
    setSaving(true)
    try {
      const res = await postForm(`/cert/account/${action}`, {
        ...(action === "edit" && info?.id ? { id: info.id } : {}),
        deploy,
        type,
        name: accountName || type,
        config: JSON.stringify(config),
        remark,
      })
      if (res.code === 0) { toast.success(res.msg || "保存成功"); navigate(backUrl) }
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title={`${action === "edit" ? "编辑" : "添加"}${deploy === 1 ? "自动部署账户" : "SSL 证书账户"}`} backHref={backUrl} navigate={navigate} />
      <Card>
        <CardContent className="pt-1">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>平台类型</Label>
              <NativeSelect
                value={type}
                onChange={(e) => {
                  setType(e.target.value)
                  setConfig(initSchemaValues(typeList[e.target.value]?.inputs, null))
                }}
                disabled={action === "edit"}
              >
                {typeKeys.map((k) => <option key={k} value={k}>{typeList[k]?.name || k}</option>)}
              </NativeSelect>
            </div>
            <DynamicSchemaFields inputs={inputs} values={config} onChange={setConfig} />
            <div className="space-y-1.5"><Label>备注</Label><Input value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="可留空" /></div>
            {currentMeta.note && (
              <Alert variant="info">
                <Info className="size-4" />
                <AlertDescription><div className="[&_a]:underline" dangerouslySetInnerHTML={{ __html: currentMeta.note }} /></AlertDescription>
              </Alert>
            )}
            <div className="flex gap-2">
              <Button type="submit" disabled={saving}><Save className="size-4" /> {saving ? "保存中..." : "保存"}</Button>
              <Button variant="outline" onClick={() => navigate(backUrl)}>取消</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/* 3. SSL 证书订单列表 */
const ORDER_STATUS_MAP: Record<number, { label: string; variant: any }> = {
  0: { label: "待提交", variant: "secondary" },
  1: { label: "DNS验证中", variant: "info" },
  2: { label: "签发中", variant: "info" },
  3: { label: "已签发", variant: "success" },
  4: { label: "已吊销", variant: "outline" },
}

export function CertOrderListPage() {
  const { props, navigate } = useApp()
  const types: Record<string, string> = props.types || {}
  const [domain, setDomain] = React.useState("")
  const [status, setStatus] = React.useState("")
  const [type, setType] = React.useState("")
  const [rows, setRows] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [delRow, setDelRow] = React.useState<any | null>(null)
  const [certModal, setCertModal] = React.useState<{ open: boolean; domain: string; crt: string; key: string }>({
    open: false,
    domain: "",
    crt: "",
    key: "",
  })

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable("/cert/order/data", { domain, status, type, offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [domain, status, type, page])

  React.useEffect(() => { fetchList(page) }, [page, status, type])

  const handleProcess = async (r: any, reset = 0) => {
    const t = toast.loading(`正在签发/续签证书 #${r.id}...`)
    try {
      const res = await postForm("/cert/order/process", { id: r.id, reset })
      toast.dismiss(t)
      if (res.code === 0) { toast.success(res.msg || "证书签发成功"); fetchList() }
      else toast.error(res.msg || "签发失败")
    } catch { toast.dismiss(t) }
  }

  const handleViewCert = async (r: any) => {
    const res = await postForm("/cert/order/get", { id: r.id })
    if (res.code === 0 && res.data) {
      setCertModal({
        open: true,
        domain: Array.isArray(r.domains) ? r.domains[0] || `cert-${r.id}` : `cert-${r.id}`,
        crt: res.data.fullchain || "",
        key: res.data.privatekey || "",
      })
    } else toast.error(res.msg || "获取证书内容失败")
  }

  const columns: ColumnDef<any>[] = [
    { key: "id", header: "ID", cell: (r) => <span className="font-mono text-xs">#{r.id}</span> },
    {
      key: "domains",
      header: "绑定域名",
      cell: (r) => (
        <div className="space-y-0.5 max-w-[260px]">
          {(Array.isArray(r.domains) ? r.domains : []).slice(0, 3).map((d: string) => (
            <div key={d} className="font-mono text-xs truncate">{d}</div>
          ))}
          {Array.isArray(r.domains) && r.domains.length > 3 && (
            <div className="text-[11px] text-muted-foreground">等共 {r.domains.length} 个域名</div>
          )}
        </div>
      ),
    },
    { key: "ca", header: "证书机构", cell: (r) => <span className="text-xs">{r.typename || "手动上传"}</span> },
    { key: "keytype", header: "算法", cell: (r) => <Badge variant="outline" className="font-mono text-[10px]">{r.keytype || "-"}</Badge> },
    {
      key: "status",
      header: "状态",
      cell: (r) => {
        const s = Number(r.status)
        if (s < 0) return <Badge variant="destructive" title={r.error || ""}>失败</Badge>
        const m = ORDER_STATUS_MAP[s] || { label: String(s), variant: "secondary" }
        return <Badge variant={m.variant}>{m.label}</Badge>
      },
    },
    {
      key: "expire",
      header: "剩余天数 / 到期时间",
      cell: (r) => r.expiretime ? (
        <div className="text-xs font-mono">
          <div>{String(r.expiretime).slice(0, 10)}</div>
          {r.end_day != null && (
            <Badge variant={r.end_day <= 0 ? "destructive" : r.end_day <= 14 ? "warning" : "success"} className="text-[10px] mt-0.5">
              {r.end_day > 0 ? `剩余 ${r.end_day} 天` : "已过期"}
            </Badge>
          )}
        </div>
      ) : <span className="text-xs text-muted-foreground">-</span>,
    },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="outline" size="xs" onClick={() => handleProcess(r, Number(r.status) === 3 ? 1 : 0)} title="立即签发/续签">
            <Play className="size-3" /> {Number(r.status) === 3 ? "续签" : "签发"}
          </Button>
          {Number(r.status) === 3 && (
            <Button variant="ghost" size="icon-xs" onClick={() => handleViewCert(r)} title="查看/下载证书"><Eye className="size-3.5" /></Button>
          )}
          <Button variant="ghost" size="icon-xs" onClick={() => navigate(`/cert/order/edit?id=${r.id}`)} title="编辑"><Edit3 className="size-3.5" /></Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)} title="删除"><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="SSL 证书订单"
        description="自动化 ACME / DNS-01 申请、续签与证书下载管理"
        actions={<Button size="sm" onClick={() => navigate("/cert/order/add")}><Plus className="size-3.5" /> 申请证书</Button>}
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
          <form onSubmit={(e) => { e.preventDefault(); setPage(1); fetchList(1) }} className="flex gap-2 flex-wrap">
            <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="搜索域名..." className="h-8 w-44" />
            <div className="w-32">
              <NativeSelect value={type} onChange={(e) => { setType(e.target.value); setPage(1) }} className="h-8 text-xs">
                <option value="">全部机构</option>
                {Object.entries(types).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </NativeSelect>
            </div>
            <div className="w-28">
              <NativeSelect value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} className="h-8 text-xs">
                <option value="">全部状态</option>
                <option value="3">已签发</option>
                <option value="5">签发失败</option>
                <option value="6">7天到期</option>
                <option value="7">已过期</option>
              </NativeSelect>
            </div>
            <Button type="submit" size="sm" variant="secondary">搜索</Button>
          </form>
        }
      />

      <Dialog open={certModal.open} onOpenChange={(o) => setCertModal((s) => ({ ...s, open: o }))}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>证书详情 · {certModal.domain}</DialogTitle>
            <DialogDescription>可直接复制或下载 PEM 证书链与私钥文件</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>证书链 (fullchain.pem)</Label>
                <div className="flex gap-1.5">
                  <Button variant="outline" size="xs" onClick={() => copyToClipboard(certModal.crt, "证书链已复制")}>复制</Button>
                  <Button variant="outline" size="xs" onClick={() => downloadTextFile(`${certModal.domain}.pem`, certModal.crt)}><Download className="size-3" /> 下载</Button>
                </div>
              </div>
              <Textarea readOnly rows={6} value={certModal.crt} className="font-mono text-[11px]" />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>私钥 (privkey.key)</Label>
                <div className="flex gap-1.5">
                  <Button variant="outline" size="xs" onClick={() => copyToClipboard(certModal.key, "私钥已复制")}>复制</Button>
                  <Button variant="outline" size="xs" onClick={() => downloadTextFile(`${certModal.domain}.key`, certModal.key)}><Download className="size-3" /> 下载</Button>
                </div>
              </div>
              <Textarea readOnly rows={6} value={certModal.key} className="font-mono text-[11px]" />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="删除证书订单"
        description={`确定删除证书订单 #${delRow?.id} 吗？`}
        destructive
        onConfirm={async () => {
          if (!delRow) return
          const res = await postForm("/cert/order/del", { id: delRow.id })
          if (res.code === 0) { toast.success("删除成功"); setDelRow(null); fetchList() }
          else toast.error(res.msg || "删除失败")
        }}
      />
    </div>
  )
}

/* 4. 添加/编辑 SSL 证书订单 */
export function CertOrderFormPage() {
  const { props, navigate } = useApp()
  const action = props.action === "edit" ? "edit" : "add"
  const info = props.info || {}
  const accounts: Record<string, any> = props.accounts || {}
  const accountEntries = Object.entries(accounts)

  const [aid, setAid] = React.useState(String(info.aid ?? accountEntries[0]?.[0] ?? "-1"))
  const [domains, setDomains] = React.useState(Array.isArray(info.domains) ? info.domains.join("\n") : (info.domains || ""))
  const [keytype, setKeytype] = React.useState(info.keytype || "ECC")
  const [keysize, setKeysize] = React.useState(String(info.keysize || "256"))
  const [isauto, setIsauto] = React.useState(String(info.isauto ?? "1"))
  const [fullchain, setFullchain] = React.useState(info.fullchain || "")
  const [privatekey, setPrivatekey] = React.useState(info.privatekey || "")
  const [saving, setSaving] = React.useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const domainList = domains.split(/\r?\n/).map((s: string) => s.trim()).filter(Boolean)
      const res = await postForm(`/cert/order/${action}`, {
        ...(action === "edit" && info.id ? { id: info.id } : {}),
        aid,
        domains: domainList.join("\n"),
        keytype,
        keysize,
        isauto,
        ...(aid === "-1" ? { fullchain, privatekey } : {}),
      })
      if (res.code === 0) { toast.success(res.msg || "保存成功"); navigate("/cert/certorder") }
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title={action === "edit" ? "编辑证书订单" : "申请 SSL 证书"} backHref="/cert/certorder" navigate={navigate} />
      <Card>
        <CardContent className="pt-1">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>证书签发账户</Label>
              <NativeSelect value={aid} onChange={(e) => setAid(e.target.value)}>
                {accountEntries.map(([id, item]: any) => (
                  <option key={id} value={id}>{typeof item === "string" ? item : item.name}</option>
                ))}
                <option value="-1">手动上传已有证书 (PEM + KEY)</option>
              </NativeSelect>
            </div>
            {aid === "-1" ? (
              <>
                <div className="space-y-1.5"><Label>证书链 PEM</Label><Textarea rows={5} value={fullchain} onChange={(e) => setFullchain(e.target.value)} className="font-mono text-xs" /></div>
                <div className="space-y-1.5"><Label>私钥 KEY</Label><Textarea rows={5} value={privatekey} onChange={(e) => setPrivatekey(e.target.value)} className="font-mono text-xs" /></div>
              </>
            ) : (
              <>
                <div className="space-y-1.5">
                  <Label>绑定域名（每行一个，支持泛域名 *.example.com）</Label>
                  <Textarea rows={4} value={domains} onChange={(e) => setDomains(e.target.value)} placeholder={"example.com\n*.example.com"} className="font-mono text-xs" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label>密钥算法</Label>
                    <NativeSelect value={keytype} onChange={(e) => { setKeytype(e.target.value); setKeysize(e.target.value === "RSA" ? "2048" : "256") }}>
                      <option value="ECC">ECC (推荐)</option>
                      <option value="RSA">RSA</option>
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label>密钥长度</Label>
                    <NativeSelect value={keysize} onChange={(e) => setKeysize(e.target.value)}>
                      {keytype === "RSA" ? (
                        <>
                          <option value="2048">2048</option>
                          <option value="3072">3072</option>
                          <option value="4096">4096</option>
                        </>
                      ) : (
                        <>
                          <option value="256">P-256</option>
                          <option value="384">P-384</option>
                        </>
                      )}
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label>自动续签</Label>
                    <NativeSelect value={isauto} onChange={(e) => setIsauto(e.target.value)}>
                      <option value="1">开启</option>
                      <option value="0">关闭</option>
                    </NativeSelect>
                  </div>
                </div>
              </>
            )}
            <div className="flex gap-2">
              <Button type="submit" disabled={saving}><Save className="size-4" /> 保存订单</Button>
              <Button variant="outline" onClick={() => navigate("/cert/certorder")}>取消</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/* 5. 自动部署任务列表 */
export function CertDeployListPage() {
  const { navigate } = useApp()
  const [remark, setRemark] = React.useState("")
  const [rows, setRows] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [delRow, setDelRow] = React.useState<any | null>(null)

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable("/cert/deploy/data", { remark, offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [remark, page])

  React.useEffect(() => { fetchList(page) }, [page])

  const columns: ColumnDef<any>[] = [
    { key: "id", header: "ID", cell: (r) => <span className="font-mono text-xs">#{r.id}</span> },
    { key: "type", header: "部署平台", cell: (r) => <span className="font-medium text-sm">{r.typename || r.type}</span> },
    { key: "oid", header: "关联证书", cell: (r) => <span className="font-mono text-xs">订单 #{r.oid} {r.domains?.[0] || ""}</span> },
    { key: "remark", header: "备注", cell: (r) => <span className="text-xs text-muted-foreground">{r.remark || "-"}</span> },
    {
      key: "status",
      header: "部署状态",
      cell: (r) => (
        <Badge variant={Number(r.status) === 1 ? "success" : Number(r.status) === -1 ? "destructive" : "secondary"}>
          {Number(r.status) === 1 ? "已部署" : Number(r.status) === -1 ? "失败" : "待部署"}
        </Badge>
      ),
    },
    { key: "lasttime", header: "上次部署", cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.lasttime || "-"}</span> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="outline" size="xs" onClick={async () => {
            const t = toast.loading(`正在部署任务 #${r.id}...`)
            const res = await postForm("/cert/deploy/process", { id: r.id, reset: 1 })
            toast.dismiss(t)
            if (res.code === 0) { toast.success(res.msg || "部署成功"); fetchList() }
            else toast.error(res.msg || "部署失败")
          }}><Play className="size-3" /> 部署</Button>
          <Button variant="ghost" size="icon-xs" onClick={async () => {
            const next = Number(r.active) === 1 ? 0 : 1
            const res = await postForm("/cert/deploy/setactive", { id: r.id, active: next })
            if (res.code === 0) { toast.success("状态已更新"); fetchList() }
          }}>
            {Number(r.active) === 1 ? <PauseCircle className="size-3.5 text-amber-500" /> : <PlayCircle className="size-3.5 text-emerald-500" />}
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={() => navigate(`/cert/deploy/edit?id=${r.id}`)}><Edit3 className="size-3.5" /></Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)}><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="SSL 自动部署任务"
        description="证书签发或续签成功后自动推送部署到 CDN、WAF、面板或服务器"
        actions={<Button size="sm" onClick={() => navigate("/cert/deploy/add")}><Plus className="size-3.5" /> 添加部署任务</Button>}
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
            <Input value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="搜索备注..." className="h-8 w-52" />
            <Button type="submit" size="sm" variant="secondary">搜索</Button>
          </form>
        }
      />
      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="删除部署任务"
        description={`确定删除自动部署任务 #${delRow?.id} 吗？`}
        destructive
        onConfirm={async () => {
          if (!delRow) return
          const res = await postForm("/cert/deploy/del", { id: delRow.id })
          if (res.code === 0) { toast.success("删除成功"); setDelRow(null); fetchList() }
          else toast.error(res.msg || "删除失败")
        }}
      />
    </div>
  )
}

/* 6. 添加/编辑 自动部署任务 */
export function CertDeployFormPage() {
  const { props, navigate } = useApp()
  const action = props.action === "edit" ? "edit" : "add"
  const info = props.info || null
  const accounts: Record<string, { name: string; type: string }> = props.accounts || {}
  const orders: Record<string, { name: string }> = props.orders || {}
  const typeList: Record<string, any> = props.typeList || {}
  const accEntries = Object.entries(accounts)
  const ordEntries = Object.entries(orders)

  const initAid = String(info?.aid ?? accEntries[0]?.[0] ?? "")
  const initType = accounts[initAid]?.type || info?.type || ""
  const [aid, setAid] = React.useState(initAid)
  const [oid, setOid] = React.useState(String(info?.oid ?? ordEntries[0]?.[0] ?? ""))
  const [remark, setRemark] = React.useState(info?.remark || "")
  const [config, setConfig] = React.useState<Record<string, any>>(() => {
    let parsed: Record<string, any> | null = null
    if (info?.config) {
      try { parsed = typeof info.config === "string" ? JSON.parse(info.config) : info.config } catch { parsed = null }
    }
    return initSchemaValues(typeList[initType]?.taskinputs, parsed)
  })
  const [saving, setSaving] = React.useState(false)

  const curType = accounts[aid]?.type || ""
  const taskInputs = typeList[curType]?.taskinputs || {}

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm(`/cert/deploy/${action}`, {
        ...(action === "edit" && info?.id ? { id: info.id } : {}),
        aid,
        oid,
        config: JSON.stringify(config),
        remark,
      })
      if (res.code === 0) { toast.success(res.msg || "保存成功"); navigate("/cert/deploytask") }
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title={action === "edit" ? "编辑自动部署任务" : "添加自动部署任务"} backHref="/cert/deploytask" navigate={navigate} />
      <Card>
        <CardContent className="pt-1">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>部署账户</Label>
              <NativeSelect
                value={aid}
                onChange={(e) => {
                  const nextAid = e.target.value
                  setAid(nextAid)
                  const nextType = accounts[nextAid]?.type || ""
                  setConfig(initSchemaValues(typeList[nextType]?.taskinputs, null))
                }}
              >
                {accEntries.map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label>关联 SSL 证书订单</Label>
              <NativeSelect value={oid} onChange={(e) => setOid(e.target.value)}>
                {ordEntries.map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}
              </NativeSelect>
            </div>
            <DynamicSchemaFields inputs={taskInputs} values={config} onChange={setConfig} />
            <div className="space-y-1.5"><Label>备注</Label><Input value={remark} onChange={(e) => setRemark(e.target.value)} /></div>
            <div className="flex gap-2">
              <Button type="submit" disabled={saving}><Save className="size-4" /> 保存任务</Button>
              <Button variant="outline" onClick={() => navigate("/cert/deploytask")}>取消</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/* 7. CNAME 代理管理 */
export function CertCnamePage() {
  const { props } = useApp()
  const domains: Record<string, string> = props.domains || {}
  const domainEntries = Object.entries(domains)
  const [rows, setRows] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(true)
  const [addOpen, setAddOpen] = React.useState(false)
  const [form, setForm] = React.useState({ domain: "", did: domainEntries[0]?.[0] || "", rr: "" })
  const [delRow, setDelRow] = React.useState<any | null>(null)

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable("/cert/cname/data", { offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [page])

  React.useEffect(() => { fetchList(page) }, [page])

  const columns: ColumnDef<any>[] = [
    { key: "domain", header: "源域名", cell: (r) => <span className="font-mono text-xs">{r.domain}</span> },
    { key: "host", header: "CNAME 主机记录", cell: (r) => <span className="font-mono text-xs">_acme-challenge.{r.domain}</span> },
    { key: "record", header: "代理指向记录", cell: (r) => <span className="font-mono text-xs">{r.record || `${r.rr}.${r.cdomain || ""}`}</span> },
    { key: "status", header: "验证状态", cell: (r) => <Badge variant={Number(r.status) === 1 ? "success" : "warning"}>{Number(r.status) === 1 ? "已生效" : "未验证"}</Badge> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="outline" size="xs" onClick={async () => {
            const res = await postForm("/cert/cname/check", { id: r.id })
            if (res.code === 0) { toast.success(res.msg || "检测通过"); fetchList() }
            else toast.error(res.msg || "尚未生效")
          }}><CheckCircle2 className="size-3.5" /> 检测</Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)}><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="CNAME 代理"
        description="为外部未托管域名配置 _acme-challenge CNAME 委托代理，实现全自动 SSL 证书申请与续签"
        actions={<Button size="sm" onClick={() => setAddOpen(true)}><Plus className="size-3.5" /> 添加 CNAME 代理</Button>}
      />
      <DataTable columns={columns} data={rows} total={total} loading={loading} rowKey={(r) => r.id} page={page} pageSize={15} onPageChange={setPage} onRefresh={() => fetchList()} />
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>添加 CNAME 代理</DialogTitle></DialogHeader>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const res = await postForm("/cert/cname/add", form)
              if (res.code === 0) { toast.success("添加成功"); setAddOpen(false); fetchList() }
              else toast.error(res.msg || "添加失败")
            }}
            className="space-y-4"
          >
            <div className="space-y-1.5"><Label>需签发证书的域名</Label><Input value={form.domain} onChange={(e) => setForm({ ...form, domain: e.target.value })} placeholder="例如 example.org" className="font-mono" /></div>
            <div className="space-y-1.5">
              <Label>系统托管的代理主域名</Label>
              <NativeSelect value={form.did} onChange={(e) => setForm({ ...form, did: e.target.value })}>
                {domainEntries.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </NativeSelect>
            </div>
            <div className="space-y-1.5"><Label>代理主机记录前缀（可选，留空自动生成）</Label><Input value={form.rr} onChange={(e) => setForm({ ...form, rr: e.target.value })} className="font-mono" /></div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setAddOpen(false)}>取消</Button>
              <Button type="submit">保存</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="删除 CNAME 代理"
        description={`确定删除 ${delRow?.domain} 的 CNAME 代理记录吗？`}
        destructive
        onConfirm={async () => {
          if (!delRow) return
          const res = await postForm("/cert/cname/del", { id: delRow.id })
          if (res.code === 0) { toast.success("删除成功"); setDelRow(null); fetchList() }
          else toast.error(res.msg || "删除失败")
        }}
      />
    </div>
  )
}

/* 8. 自动续签设置 */
export function CertSetPage() {
  const { props } = useApp()
  const cfg = props.config || {}
  const [form, setForm] = React.useState({
    cert_renewdays: cfg.cert_renewdays || "7",
    deploy_hour_start: cfg.deploy_hour_start || "0",
    deploy_hour_end: cfg.deploy_hour_end || "23",
    cert_notice_mail: cfg.cert_notice_mail || "0",
    cert_notice_wxtpl: cfg.cert_notice_wxtpl || "0",
    cert_notice_tgbot: cfg.cert_notice_tgbot || "0",
    cert_notice_qqbot: cfg.cert_notice_qqbot || "0",
    cert_notice_webhook: cfg.cert_notice_webhook || "0",
    cert_notice_custom_webhook: cfg.cert_notice_custom_webhook || "0",
  })
  const [saving, setSaving] = React.useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm("/system/set", form)
      if (res.code === 0) toast.success("自动续签设置已保存")
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title="SSL 自动续签与部署设置" description="配置证书到期续签窗口、部署时间段与结果通知策略" />
      <Card>
        <CardContent className="pt-1">
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>提前续签天数</Label>
                <Input type="number" value={form.cert_renewdays} onChange={(e) => setForm({ ...form, cert_renewdays: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>允许部署开始时段</Label>
                <NativeSelect value={form.deploy_hour_start} onChange={(e) => setForm({ ...form, deploy_hour_start: e.target.value })}>
                  {Array.from({ length: 24 }, (_, i) => <option key={i} value={String(i)}>{i}:00</option>)}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>允许部署结束时段</Label>
                <NativeSelect value={form.deploy_hour_end} onChange={(e) => setForm({ ...form, deploy_hour_end: e.target.value })}>
                  {Array.from({ length: 24 }, (_, i) => <option key={i} value={String(i)}>{i}:59</option>)}
                </NativeSelect>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t">
              {[
                ["cert_notice_mail", "邮件通知"],
                ["cert_notice_wxtpl", "微信模板通知"],
                ["cert_notice_tgbot", "Telegram Bot"],
                ["cert_notice_qqbot", "QQ Bot"],
                ["cert_notice_webhook", "群机器人 Webhook"],
                ["cert_notice_custom_webhook", "自定义 Webhook"],
              ].map(([k, label]) => (
                <div key={k} className="space-y-1.5">
                  <Label>{label}</Label>
                  <NativeSelect value={(form as any)[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })}>
                    <option value="0">关闭</option>
                    <option value="1">开启（全部结果）</option>
                    <option value="2">开启（仅失败时）</option>
                  </NativeSelect>
                </div>
              ))}
            </div>
            <Button type="submit" disabled={saving}><Save className="size-4" /> 保存设置</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
