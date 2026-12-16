import * as React from "react"
import { Cloud, Edit3, Info, Plus, Save, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm, postTable } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { DynamicSchemaFields, initSchemaValues } from "@/components/common/DynamicSchemaFields"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"

export function AccountListPage() {
  const { props, navigate } = useApp()
  const initialList = props.initialList
  const [kw, setKw] = React.useState(() => new URLSearchParams(window.location.search).get("kw") || "")
  const [rows, setRows] = React.useState<any[]>(() => (Array.isArray(initialList?.rows) ? initialList.rows : []))
  const [total, setTotal] = React.useState<number>(() => Number(initialList?.total ?? 0))
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(15)
  const [loading, setLoading] = React.useState(!initialList)
  const [delRow, setDelRow] = React.useState<any | null>(null)
  const skipFirst = React.useRef(Boolean(initialList))

  const fetchList = React.useCallback(
    async (p = page, ps = pageSize) => {
      setLoading(true)
      try {
        const res = await postTable("/account/data", { kw, offset: (p - 1) * ps, limit: ps })
        setRows(res.rows)
        setTotal(res.total)
      } finally {
        setLoading(false)
      }
    },
    [kw, page, pageSize]
  )

  React.useEffect(() => {
    if (skipFirst.current) {
      skipFirst.current = false
      return
    }
    fetchList(page, pageSize)
  }, [page, pageSize])

  React.useEffect(() => {
    if (props.initialList && page === 1) {
      setRows(Array.isArray(props.initialList.rows) ? props.initialList.rows : [])
      setTotal(Number(props.initialList.total ?? 0))
      setLoading(false)
    }
  }, [props.initialList])

  const handleDelete = async () => {
    if (!delRow) return
    const res = await postForm("/account/del", { id: delRow.id })
    if (res.code === 0) {
      toast.success("删除成功")
      setDelRow(null)
      fetchList()
    } else toast.error(res.msg || "删除失败")
  }

  const columns: ColumnDef<any>[] = [
    { key: "id", header: "ID", cell: (r) => <span className="font-mono text-xs">{r.id}</span> },
    {
      key: "provider",
      header: "平台类型",
      cell: (r) => (
        <div className="flex items-center gap-2">
          {r.icon && <img src={`/static/images/${r.icon}`} alt="" className="size-4 object-contain" />}
          <span className="text-sm font-medium">{r.typename}</span>
        </div>
      ),
    },
    { key: "name", header: "账户标识", cell: (r) => <span className="font-mono text-xs">{r.name}</span> },
    { key: "remark", header: "备注", cell: (r) => <span className="text-xs text-muted-foreground">{r.remark || "-"}</span> },
    { key: "addtime", header: "添加时间", cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.addtime}</span> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex items-center gap-1">
          {r.type === "cloudflare" && (
            <Button variant="outline" size="xs" onClick={() => navigate(`/cloudflare/tunnels/${r.id}`)}>
              <Cloud className="size-3.5" /> Tunnels
            </Button>
          )}
          <Button variant="ghost" size="icon-xs" onClick={() => navigate(`/account/edit?id=${r.id}`)} title="编辑">
            <Edit3 className="size-3.5" />
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)} title="删除">
            <Trash2 className="size-3.5 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="域名账户"
        description="接入 Cloudflare、阿里云、腾讯云、Dynadot、Porkbun、Bunny、Hetzner、DigitalOcean 等 20+ DNS 服务商 API 密钥"
        actions={
          <Button size="sm" onClick={() => navigate("/account/add")}>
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
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        onRefresh={() => fetchList()}
        toolbar={
          <form
            onSubmit={(e) => {
              e.preventDefault()
              setPage(1)
              fetchList(1, pageSize)
            }}
            className="flex items-center gap-2"
          >
            <Input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="搜索账户名或备注..." className="h-8 w-56" />
            <Button type="submit" size="sm" variant="secondary">搜索</Button>
          </form>
        }
      />

      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="删除域名账户"
        description={`确定要删除域名账户「${delRow?.typename} · ${delRow?.name}」吗？`}
        destructive
        onConfirm={handleDelete}
      />
    </div>
  )
}

export function AccountFormPage() {
  const { props, navigate } = useApp()
  const action = props.action === "edit" ? "edit" : "add"
  const info = props.info || null
  const typeList: Record<string, any> = props.typeList || {}
  const typeKeys = Object.keys(typeList)

  const initialType = info?.type && typeList[info.type] ? info.type : typeKeys[0] || ""
  const [type, setType] = React.useState(initialType)
  const [remark, setRemark] = React.useState(info?.remark || "")
  const [config, setConfig] = React.useState<Record<string, any>>(() => {
    let parsed: Record<string, any> | null = null
    if (info?.config) {
      try {
        parsed = typeof info.config === "string" ? JSON.parse(info.config) : info.config
      } catch {
        parsed = null
      }
    }
    return initSchemaValues(typeList[initialType]?.inputs, parsed)
  })
  const [saving, setSaving] = React.useState(false)

  const handleTypeChange = (nextType: string) => {
    setType(nextType)
    setConfig(initSchemaValues(typeList[nextType]?.inputs, null))
  }

  const currentMeta = typeList[type] || {}
  const inputs = currentMeta.inputs || {}

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const firstKey = Object.keys(inputs)[0]
    const accountName = firstKey ? String(config[firstKey] ?? "").trim() : ""
    if (!accountName) return toast.error("请填写必填配置项")
    setSaving(true)
    try {
      const res = await postForm(`/account/${action}`, {
        ...(action === "edit" && info?.id ? { id: info.id } : {}),
        type,
        name: accountName,
        config: JSON.stringify(config),
        remark,
      })
      if (res.code === 0) {
        toast.success(res.msg || "保存并验证成功")
        navigate("/account")
      } else toast.error(res.msg || "验证失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader
        title={action === "edit" ? "编辑域名账户" : "添加域名账户"}
        description="提交时系统会自动向目标 DNS 服务商发起连通性与凭据校验"
        backHref="/account"
        navigate={navigate}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">API 凭据配置</CardTitle>
          <CardDescription>请选择云服务商并填入对应密钥参数</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>账户类型 <span className="text-destructive">*</span></Label>
              <NativeSelect value={type} onChange={(e) => handleTypeChange(e.target.value)} disabled={action === "edit"}>
                {typeKeys.map((k) => (
                  <option key={k} value={k}>
                    {typeList[k]?.name || k}
                  </option>
                ))}
              </NativeSelect>
            </div>

            <DynamicSchemaFields inputs={inputs} values={config} onChange={setConfig} />

            <div className="space-y-1.5">
              <Label>备注（可选）</Label>
              <Input value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="方便区分多个同平台账户" />
            </div>

            {currentMeta.note && (
              <Alert variant="info">
                <Info className="size-4" />
                <AlertDescription>
                  <div className="[&_a]:underline" dangerouslySetInnerHTML={{ __html: currentMeta.note }} />
                </AlertDescription>
              </Alert>
            )}

            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={saving}>
                <Save className="size-4" /> {saving ? "正在校验并保存..." : "校验并保存"}
              </Button>
              <Button variant="outline" onClick={() => navigate("/account")}>取消</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
