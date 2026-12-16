import * as React from "react"
import { Download, Globe, Plus, RefreshCw } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { NativeSelect } from "@/components/ui/select"

export function DomainAddPage() {
  const { props, navigate } = useApp()
  const accounts: Record<string, string> = props.accounts || {}
  const accountEntries = Object.entries(accounts)

  const [aid, setAid] = React.useState(accountEntries[0]?.[0] || "")
  const [kw, setKw] = React.useState("")
  const [loading, setLoading] = React.useState(false)
  const [list, setList] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [selectedKeys, setSelectedKeys] = React.useState<Set<string | number>>(new Set())
  const [selectedRows, setSelectedRows] = React.useState<any[]>([])

  // Create new domain on provider
  const [newDomain, setNewDomain] = React.useState("")
  const [creating, setCreating] = React.useState(false)

  const loadRemoteDomains = React.useCallback(
    async (targetAid = aid, p = page, search = kw) => {
      if (!targetAid) return
      setLoading(true)
      try {
        const res = await postForm("/domain/list", { aid: targetAid, kw: search, page: p, pagesize: 20 })
        if (res.code === 0 && res.data) {
          setList(Array.isArray(res.data.list) ? res.data.list : [])
          setTotal(Number(res.data.total ?? 0))
        } else {
          toast.error(res.msg || "获取平台域名列表失败")
          setList([])
          setTotal(0)
        }
      } finally {
        setLoading(false)
      }
    },
    [aid, page, kw]
  )

  React.useEffect(() => {
    if (aid) loadRemoteDomains(aid, page, kw)
  }, [aid, page])

  const handleImportOne = async (row: any) => {
    const res = await postForm("/domain/op?act=add", {
      aid,
      method: 0,
      name: row.Domain,
      thirdid: row.DomainId,
      recordcount: row.RecordCount ?? 0,
    })
    if (res.code === 0) {
      toast.success(`已导入 ${row.Domain}`)
      loadRemoteDomains()
    } else {
      toast.error(res.msg || "导入失败")
    }
  }

  const handleBatchImport = async () => {
    if (selectedRows.length === 0) return toast.error("请先勾选要导入的域名")
    const domains = selectedRows.map((r) => ({
      name: r.Domain,
      thirdid: r.DomainId,
      recordcount: r.RecordCount ?? 0,
    }))
    const res = await postForm("/domain/op?act=batchadd", { aid, domains: JSON.stringify(domains) })
    if (res.code === 0) {
      toast.success(res.msg || "批量导入成功")
      setSelectedKeys(new Set())
      setSelectedRows([])
      loadRemoteDomains()
    } else {
      toast.error(res.msg || "批量导入失败")
    }
  }

  const handleCreateRemote = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!aid) return toast.error("请先选择域名账户")
    if (!newDomain.trim()) return toast.error("请输入要添加的域名")
    setCreating(true)
    try {
      const res = await postForm("/domain/op?act=add", {
        aid,
        method: 1,
        name: newDomain.trim(),
      })
      if (res.code === 0) {
        toast.success(res.msg || "添加成功")
        setNewDomain("")
        navigate("/domain")
      } else {
        toast.error(res.msg || "添加失败")
      }
    } finally {
      setCreating(false)
    }
  }

  const columns: ColumnDef<any>[] = [
    {
      key: "domain",
      header: "域名",
      cell: (row) => <span className="font-mono font-medium">{row.Domain}</span>,
    },
    {
      key: "id",
      header: "平台 Zone / ID",
      cell: (row) => <span className="font-mono text-xs text-muted-foreground">{row.DomainId}</span>,
    },
    {
      key: "count",
      header: "记录数",
      cell: (row) => <Badge variant="secondary">{row.RecordCount ?? "-"}</Badge>,
    },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right",
      cell: (row) => (
        <Button size="xs" onClick={() => handleImportOne(row)}>
          <Download className="size-3.5" /> 导入
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="添加域名"
        description="从已配置的云平台账户同步导入已有域名，或直接在目标平台创建新域名"
        backHref="/domain"
        navigate={navigate}
      />

      <Card>
        <CardContent className="pt-1">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="space-y-1.5 flex-1 max-w-md">
              <Label>选择域名账户</Label>
              <NativeSelect
                value={aid}
                onChange={(e) => {
                  setAid(e.target.value)
                  setPage(1)
                }}
              >
                {accountEntries.length === 0 && <option value="">请先添加域名账户</option>}
                {accountEntries.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </div>
            {accountEntries.length === 0 && (
              <Button variant="outline" onClick={() => navigate("/account/add")}>
                <Plus className="size-4" /> 前往添加域名账户
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="import">
        <TabsList>
          <TabsTrigger value="import">从平台拉取导入</TabsTrigger>
          <TabsTrigger value="create">在平台新建域名</TabsTrigger>
        </TabsList>

        <TabsContent value="import" className="space-y-3">
          <DataTable
            columns={columns}
            data={list}
            total={total}
            loading={loading}
            rowKey={(r) => `${r.DomainId}-${r.Domain}`}
            selectable
            selectedKeys={selectedKeys}
            onSelectionChange={(keys, rows) => {
              setSelectedKeys(keys)
              setSelectedRows(rows)
            }}
            page={page}
            pageSize={20}
            onPageChange={setPage}
            onRefresh={() => loadRemoteDomains()}
            toolbar={
              <div className="flex items-center gap-2 flex-wrap">
                <Input
                  value={kw}
                  onChange={(e) => setKw(e.target.value)}
                  placeholder="筛选平台域名..."
                  className="h-8 w-52"
                />
                <Button size="sm" variant="secondary" onClick={() => { setPage(1); loadRemoteDomains(aid, 1, kw) }}>
                  <RefreshCw className="size-3.5" /> 拉取列表
                </Button>
                {selectedRows.length > 0 && (
                  <Button size="sm" onClick={handleBatchImport}>
                    <Download className="size-3.5" /> 批量导入 ({selectedRows.length})
                  </Button>
                )}
              </div>
            }
          />
        </TabsContent>

        <TabsContent value="create">
          <Card className="max-w-lg">
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <Globe className="size-4" /> 在所选云平台创建新域名
              </CardTitle>
              <CardDescription>将同时调用云平台 API 创建 Zone 并添加到本系统管理</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateRemote} className="space-y-4">
                <div className="space-y-1.5">
                  <Label>主域名</Label>
                  <Input
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value)}
                    placeholder="例如 example.com"
                    className="font-mono"
                  />
                </div>
                <Button type="submit" disabled={creating || !aid}>
                  <Plus className="size-4" /> {creating ? "创建中..." : "创建并导入"}
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
