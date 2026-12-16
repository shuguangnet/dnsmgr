import * as React from "react"
import {
  Activity,
  ArrowRightLeft,
  CheckCircle2,
  Download,
  Edit3,
  History,
  MoreHorizontal,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm, postTable } from "@/lib/api"
import { copyToClipboard, downloadTextFile, formatRecordHost } from "@/lib/utils"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { NativeSelect } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

const BASE_TYPES = ["A", "AAAA", "CNAME", "TXT", "MX", "NS", "SRV", "CAA"]

export function RecordPage() {
  const { props, navigate } = useApp()
  const domainId = props.domainId
  const domainName: string = props.domainName || ""
  const minTTL = Number(props.minTTL || 600)
  const dnsconfig: Record<string, any> = props.dnsconfig || {}
  const recordLine: any[] = Array.isArray(props.recordLine) ? props.recordLine : []
  const isClientPage = Boolean(dnsconfig.page)

  const recordTypes = React.useMemo(() => {
    const arr = [...BASE_TYPES]
    if (dnsconfig.alias) arr.push("ALIAS")
    if (dnsconfig.redirect) {
      arr.push("REDIRECT_URL", "FORWARD_URL")
    }
    return arr
  }, [dnsconfig])

  const defaultLineId = React.useMemo(() => {
    if (recordLine.length > 0) return String(recordLine[0].id ?? "default")
    return "default"
  }, [recordLine])

  // Filters
  const [keyword, setKeyword] = React.useState("")
  const [filterType, setFilterType] = React.useState("")
  const [filterLine, setFilterLine] = React.useState("")
  const [filterStatus, setFilterStatus] = React.useState("")

  // Table state
  const [allRows, setAllRows] = React.useState<any[]>([])
  const [rows, setRows] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(20)
  const [loading, setLoading] = React.useState(true)
  const [selectedKeys, setSelectedKeys] = React.useState<Set<string | number>>(new Set())
  const [selectedRows, setSelectedRows] = React.useState<any[]>([])

  // Add/Edit dialog
  const [modalOpen, setModalOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<any | null>(null)
  const [form, setForm] = React.useState({
    name: "",
    type: "A",
    value: "",
    line: defaultLineId,
    ttl: String(Math.max(minTTL, 600)),
    mx: "10",
    weight: "",
    remark: "",
  })
  const [saving, setSaving] = React.useState(false)

  // Delete confirm
  const [delRow, setDelRow] = React.useState<any | null>(null)
  const [batchAction, setBatchAction] = React.useState<"delete" | "open" | "pause" | null>(null)

  // Batch edit dialog
  const [batchEditOpen, setBatchEditOpen] = React.useState(false)
  const [batchEditMode, setBatchEditMode] = React.useState<"value" | "line" | "remark">("value")
  const [batchType, setBatchType] = React.useState("A")
  const [batchVal, setBatchVal] = React.useState("")
  const [batchLineVal, setBatchLineVal] = React.useState(defaultLineId)
  const [batchRemarkVal, setBatchRemarkVal] = React.useState("")

  // Multi-node DNS check dialog
  const [checkModal, setCheckModal] = React.useState<{ open: boolean; title: string; data: any }>({
    open: false,
    title: "",
    data: null,
  })

  const fetchRecords = React.useCallback(
    async (p = page, ps = pageSize) => {
      setLoading(true)
      try {
        const res = await postTable(`/record/data/${domainId}`, {
          keyword,
          type: filterType,
          line: filterLine,
          status: filterStatus,
          offset: (p - 1) * ps,
          limit: ps,
        })
        if (isClientPage) {
          setAllRows(res.rows)
        } else {
          setRows(res.rows)
          setTotal(res.total)
        }
      } finally {
        setLoading(false)
      }
    },
    [domainId, keyword, filterType, filterLine, filterStatus, page, pageSize, isClientPage]
  )

  React.useEffect(() => {
    fetchRecords(page, pageSize)
  }, [page, pageSize, filterType, filterLine, filterStatus])

  // Client-side filter + pagination when driver returns full list
  const displayRows = React.useMemo(() => {
    if (!isClientPage) return rows
    const kwLower = keyword.trim().toLowerCase()
    const filtered = allRows.filter((r) => {
      if (filterType && String(r.Type) !== filterType) return false
      if (filterLine && String(r.Line) !== filterLine) return false
      if (filterStatus && String(r.Status) !== filterStatus) return false
      if (kwLower) {
        const hay = `${r.Name || ""} ${r.Value || ""} ${r.Remark || ""}`.toLowerCase()
        if (!hay.includes(kwLower)) return false
      }
      return true
    })
    return filtered.slice((page - 1) * pageSize, page * pageSize)
  }, [isClientPage, rows, allRows, keyword, filterType, filterLine, filterStatus, page, pageSize])

  const displayTotal = React.useMemo(() => {
    if (!isClientPage) return total
    const kwLower = keyword.trim().toLowerCase()
    return allRows.filter((r) => {
      if (filterType && String(r.Type) !== filterType) return false
      if (filterLine && String(r.Line) !== filterLine) return false
      if (filterStatus && String(r.Status) !== filterStatus) return false
      if (kwLower) {
        const hay = `${r.Name || ""} ${r.Value || ""} ${r.Remark || ""}`.toLowerCase()
        if (!hay.includes(kwLower)) return false
      }
      return true
    }).length
  }, [isClientPage, total, allRows, keyword, filterType, filterLine, filterStatus])

  const openAdd = () => {
    setEditing(null)
    setForm({
      name: "",
      type: "A",
      value: "",
      line: defaultLineId,
      ttl: String(Math.max(minTTL, 600)),
      mx: "10",
      weight: "",
      remark: "",
    })
    setModalOpen(true)
  }

  const openEdit = (row: any) => {
    setEditing(row)
    const val = Array.isArray(row.Value) ? row.Value.join(",") : String(row.Value ?? "")
    setForm({
      name: String(row.Name ?? "@"),
      type: String(row.Type ?? "A"),
      value: val,
      line: String(row.Line ?? defaultLineId),
      ttl: String(row.TTL ?? minTTL),
      mx: String(row.MX ?? 10),
      weight: row.Weight != null ? String(row.Weight) : "",
      remark: String(row.Remark ?? ""),
    })
    setModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim() || !form.value.trim()) {
      return toast.error("主机记录和记录值不能为空")
    }
    setSaving(true)
    try {
      const payload: Record<string, any> = {
        name: form.name.trim(),
        type: form.type,
        value: form.value.trim(),
        line: form.line,
        ttl: Number(form.ttl) || minTTL,
        mx: form.type === "MX" ? Number(form.mx) || 10 : 1,
        weight: form.weight ? Number(form.weight) : 0,
        remark: form.remark.trim(),
      }
      let url = `/record/add/${domainId}`
      if (editing) {
        url = `/record/update/${domainId}`
        payload.recordid = editing.RecordId
        payload.recordinfo = JSON.stringify(editing)
      }
      const res = await postForm(url, payload)
      if (res.code === 0) {
        toast.success(res.msg || (editing ? "修改成功" : "添加成功"))
        setModalOpen(false)
        fetchRecords()
      } else {
        toast.error(res.msg || "操作失败")
      }
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (row: any) => {
    const nextStatus = String(row.Status) === "1" ? "0" : "1"
    const res = await postForm(`/record/status/${domainId}`, {
      recordid: row.RecordId,
      status: nextStatus,
      recordinfo: JSON.stringify(row),
    })
    if (res.code === 0) {
      toast.success(nextStatus === "1" ? "已启用记录" : "已暂停记录")
      fetchRecords()
    } else {
      toast.error(res.msg || "操作失败")
    }
  }

  const handleDelete = async () => {
    if (!delRow) return
    const res = await postForm(`/record/delete/${domainId}`, {
      recordid: delRow.RecordId,
      recordinfo: JSON.stringify(delRow),
    })
    if (res.code === 0) {
      toast.success("删除成功")
      setDelRow(null)
      fetchRecords()
    } else {
      toast.error(res.msg || "删除失败")
    }
  }

  const handleBatchOp = async () => {
    if (!batchAction || selectedRows.length === 0) return
    const res = await postForm(`/record/batch/${domainId}`, {
      action: batchAction,
      recordinfo: JSON.stringify(selectedRows),
    })
    if (res.code === 0) {
      toast.success(res.msg || "批量操作成功")
      setSelectedKeys(new Set())
      setSelectedRows([])
      setBatchAction(null)
      fetchRecords()
    } else {
      toast.error(res.msg || "批量操作失败")
    }
  }

  const handleBatchEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (selectedRows.length === 0) return
    let res: any
    if (batchEditMode === "remark") {
      res = await postForm(`/record/batch/${domainId}`, {
        action: "remark",
        remark: batchRemarkVal,
        recordinfo: JSON.stringify(selectedRows),
      })
    } else if (batchEditMode === "line") {
      res = await postForm(`/record/batchedit/${domainId}`, {
        action: "line",
        line: batchLineVal,
        recordinfo: JSON.stringify(selectedRows),
      })
    } else {
      res = await postForm(`/record/batchedit/${domainId}`, {
        action: "value",
        type: batchType,
        value: batchVal,
        recordinfo: JSON.stringify(selectedRows),
      })
    }
    if (res.code === 0) {
      toast.success(res.msg || "批量修改成功")
      setBatchEditOpen(false)
      setSelectedKeys(new Set())
      setSelectedRows([])
      fetchRecords()
    } else {
      toast.error(res.msg || "批量修改失败")
    }
  }

  const handleMultiCheck = async (row: any) => {
    const val = Array.isArray(row.Value) ? row.Value.join(",") : String(row.Value ?? "")
    const host = formatRecordHost(row.Name, domainName)
    const t = toast.loading(`正在通过全球 5 节点 DoH 探测 ${host} (${row.Type})...`)
    try {
      const res = await postForm(`/record/check/${domainId}`, {
        recordid: row.RecordId,
        name: row.Name,
        type: row.Type,
        value: val,
      })
      toast.dismiss(t)
      if (res.code === 0) {
        setCheckModal({ open: true, title: `${host} [${row.Type}]`, data: res.data })
      } else {
        toast.error(res.msg || "探测失败")
      }
    } catch {
      toast.dismiss(t)
    }
  }

  const handleExportTxt = () => {
    const source = isClientPage ? allRows : rows
    const content = source
      .map((r) => `${r.Name}\t${r.Type}\t${Array.isArray(r.Value) ? r.Value.join(",") : r.Value}\t${r.TTL}\t${r.LineName || r.Line}`)
      .join("\n")
    downloadTextFile(`${domainName}-records.txt`, content)
    toast.success(`已导出 ${source.length} 条记录`)
  }

  const columns: ColumnDef<any>[] = [
    {
      key: "name",
      header: "主机记录",
      cell: (row) => {
        const fqdn = formatRecordHost(row.Name, domainName)
        return (
          <div className="space-y-0.5 max-w-[240px]">
            <button
              type="button"
              onClick={() => copyToClipboard(fqdn, `已复制 ${fqdn}`)}
              className="font-mono font-medium text-xs sm:text-sm hover:underline text-left break-all cursor-pointer"
              title={`点击复制 ${fqdn}`}
            >
              {row.Name}
            </button>
            <div className="text-[11px] text-muted-foreground font-mono truncate">{fqdn}</div>
          </div>
        )
      },
    },
    {
      key: "type",
      header: "类型",
      cell: (row) => (
        <Badge variant="outline" className="font-mono text-[11px]">
          {row.Type}
        </Badge>
      ),
    },
    {
      key: "line",
      header: "线路",
      cell: (row) => <span className="text-xs text-muted-foreground">{row.LineName || row.Line || "默认"}</span>,
    },
    {
      key: "value",
      header: "记录值",
      cell: (row) => {
        const val = Array.isArray(row.Value) ? row.Value.join("\n") : String(row.Value ?? "")
        return (
          <div className="max-w-[320px] space-y-0.5">
            <button
              type="button"
              onClick={() => copyToClipboard(val, "记录值已复制")}
              className="font-mono text-xs break-all text-left hover:text-primary transition-colors cursor-pointer"
              title="点击复制记录值"
            >
              {val}
            </button>
            {row.Type === "MX" && row.MX != null && (
              <div className="text-[11px] text-muted-foreground">MX 优先级: {row.MX}</div>
            )}
            {row.Remark && <div className="text-[11px] text-muted-foreground truncate">备注: {row.Remark}</div>}
          </div>
        )
      },
    },
    {
      key: "ttl",
      header: "TTL",
      cell: (row) => <span className="font-mono text-xs tabular-nums text-muted-foreground">{row.TTL}</span>,
    },
    ...(dnsconfig.status
      ? [
          {
            key: "status",
            header: "状态",
            cell: (row: any) => (
              <Badge variant={String(row.Status) === "1" ? "success" : "secondary"}>
                {String(row.Status) === "1" ? "正常" : "暂停"}
              </Badge>
            ),
          } as ColumnDef<any>,
        ]
      : []),
    {
      key: "actions",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (row) => (
        <div className="inline-flex items-center justify-end gap-1">
          <Button variant="ghost" size="icon-xs" onClick={() => openEdit(row)} title="编辑">
            <Edit3 className="size-3.5" />
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={() => handleMultiCheck(row)} title="全球 5 节点生效检测">
            <Activity className="size-3.5" />
          </Button>
          {dnsconfig.status && (
            <Button
              variant="ghost"
              size="icon-xs"
              onClick={() => handleToggleStatus(row)}
              title={String(row.Status) === "1" ? "暂停解析" : "启用解析"}
            >
              {String(row.Status) === "1" ? (
                <PauseCircle className="size-3.5 text-amber-500" />
              ) : (
                <PlayCircle className="size-3.5 text-emerald-500" />
              )}
            </Button>
          )}
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(row)} title="删除">
            <Trash2 className="size-3.5 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title={<span className="font-mono">{domainName}</span>}
        badge={dnsconfig.name ? <Badge variant="secondary">{dnsconfig.name}</Badge> : undefined}
        description="管理域名 DNS 解析记录，支持自动快照备份与全球 5 节点 DoH 实时生效探测"
        backHref="/domain"
        navigate={navigate}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => navigate(`/record/snapshots/${domainId}`)}>
              <History className="size-3.5" /> 解析快照
            </Button>
            <Button variant="outline" size="sm" onClick={() => navigate(`/record/sync/${domainId}`)}>
              <ArrowRightLeft className="size-3.5" /> 跨平台同步
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <MoreHorizontal className="size-3.5" /> 更多工具
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onClick={() => navigate(`/record/batchadd/${domainId}`)}>
                  <Plus className="size-4" /> 批量添加记录
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate(`/record/import/${domainId}`)}>
                  <Upload className="size-4" /> 批量导入记录
                </DropdownMenuItem>
                <DropdownMenuItem onClick={handleExportTxt}>
                  <Download className="size-4" /> 导出当前记录
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={() => navigate(`/record/log/${domainId}`)}>
                  <History className="size-4" /> 解析操作日志
                </DropdownMenuItem>
                {dnsconfig.weight && (
                  <DropdownMenuItem onClick={() => navigate(`/record/weight/${domainId}`)}>
                    <Sparkles className="size-4" /> 权重管理
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
            <Button size="sm" onClick={openAdd}>
              <Plus className="size-3.5" /> 添加记录
            </Button>
          </>
        }
      />

      <DataTable
        columns={columns}
        data={displayRows}
        total={displayTotal}
        loading={loading}
        rowKey={(r, i) => r.RecordId ?? `${r.Name}-${r.Type}-${i}`}
        selectable
        selectedKeys={selectedKeys}
        onSelectionChange={(keys, rws) => {
          setSelectedKeys(keys)
          setSelectedRows(rws)
        }}
        page={page}
        pageSize={pageSize}
        onPageChange={setPage}
        onPageSizeChange={(s) => {
          setPageSize(s)
          setPage(1)
        }}
        onRefresh={() => fetchRecords()}
        toolbar={
          <>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                setPage(1)
                if (!isClientPage) fetchRecords(1, pageSize)
              }}
              className="flex items-center gap-2 flex-wrap"
            >
              <Input
                value={keyword}
                onChange={(e) => {
                  setKeyword(e.target.value)
                  if (isClientPage) setPage(1)
                }}
                placeholder="搜索主机记录、记录值或备注..."
                className="h-8 w-56"
              />
              <div className="w-28">
                <NativeSelect
                  value={filterType}
                  onChange={(e) => {
                    setFilterType(e.target.value)
                    setPage(1)
                  }}
                  className="h-8 text-xs"
                >
                  <option value="">全部类型</option>
                  {recordTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              {recordLine.length > 1 && (
                <div className="w-32">
                  <NativeSelect
                    value={filterLine}
                    onChange={(e) => {
                      setFilterLine(e.target.value)
                      setPage(1)
                    }}
                    className="h-8 text-xs"
                  >
                    <option value="">全部线路</option>
                    {recordLine.map((l: any) => (
                      <option key={l.id} value={String(l.id)}>
                        {l.name}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
              )}
              {dnsconfig.status && (
                <div className="w-28">
                  <NativeSelect
                    value={filterStatus}
                    onChange={(e) => {
                      setFilterStatus(e.target.value)
                      setPage(1)
                    }}
                    className="h-8 text-xs"
                  >
                    <option value="">全部状态</option>
                    <option value="1">正常</option>
                    <option value="0">暂停</option>
                  </NativeSelect>
                </div>
              )}
              {!isClientPage && (
                <Button type="submit" size="sm" variant="secondary">
                  <Search className="size-3.5" /> 搜索
                </Button>
              )}
            </form>

            {selectedRows.length > 0 && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {dnsconfig.status && (
                  <>
                    <Button variant="outline" size="xs" onClick={() => setBatchAction("open")}>
                      启用 ({selectedRows.length})
                    </Button>
                    <Button variant="outline" size="xs" onClick={() => setBatchAction("pause")}>
                      暂停
                    </Button>
                  </>
                )}
                <Button variant="outline" size="xs" onClick={() => setBatchEditOpen(true)}>
                  批量修改
                </Button>
                <Button variant="destructive" size="xs" onClick={() => setBatchAction("delete")}>
                  批量删除
                </Button>
              </div>
            )}
          </>
        }
      />

      {/* Add / Edit Record Dialog */}
      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "修改解析记录" : "添加解析记录"}</DialogTitle>
            <DialogDescription className="font-mono">{domainName}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>主机记录 (RR)</Label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="@ / www / *"
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label>记录类型</Label>
                <NativeSelect value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                  {recordTypes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>记录值</Label>
              <Input
                value={form.value}
                onChange={(e) => setForm({ ...form, value: e.target.value })}
                placeholder="IP 地址、域名或 TXT 文本"
                className="font-mono"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>解析线路</Label>
                <NativeSelect value={form.line} onChange={(e) => setForm({ ...form, line: e.target.value })}>
                  {recordLine.length > 0 ? (
                    recordLine.map((l: any) => (
                      <option key={l.id} value={String(l.id)}>
                        {l.name}
                      </option>
                    ))
                  ) : (
                    <option value="default">默认</option>
                  )}
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>TTL (秒, 最小 {minTTL})</Label>
                <Input
                  type="number"
                  min={minTTL}
                  value={form.ttl}
                  onChange={(e) => setForm({ ...form, ttl: e.target.value })}
                  className="font-mono"
                />
              </div>
              {form.type === "MX" ? (
                <div className="space-y-1.5">
                  <Label>MX 优先级</Label>
                  <Input
                    type="number"
                    min={1}
                    max={65535}
                    value={form.mx}
                    onChange={(e) => setForm({ ...form, mx: e.target.value })}
                    className="font-mono"
                  />
                </div>
              ) : dnsconfig.weight ? (
                <div className="space-y-1.5">
                  <Label>权重 (可选)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={form.weight}
                    onChange={(e) => setForm({ ...form, weight: e.target.value })}
                    className="font-mono"
                    placeholder="0"
                  />
                </div>
              ) : (
                <div />
              )}
            </div>

            {dnsconfig.remark && (
              <div className="space-y-1.5">
                <Label>备注 (可选)</Label>
                <Input
                  value={form.remark}
                  onChange={(e) => setForm({ ...form, remark: e.target.value })}
                  placeholder="记录说明备注"
                />
              </div>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? "提交中..." : editing ? "保存修改" : "确认添加"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Batch Edit Dialog */}
      <Dialog open={batchEditOpen} onOpenChange={setBatchEditOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>批量修改 ({selectedRows.length} 条记录)</DialogTitle>
            <DialogDescription>统一修改选中记录的记录值、线路或备注</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleBatchEditSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label>修改项目</Label>
              <NativeSelect value={batchEditMode} onChange={(e) => setBatchEditMode(e.target.value as any)}>
                <option value="value">修改记录类型与记录值</option>
                <option value="line">修改解析线路</option>
                {dnsconfig.remark && <option value="remark">修改备注</option>}
              </NativeSelect>
            </div>
            {batchEditMode === "value" && (
              <>
                <div className="space-y-1.5">
                  <Label>记录类型</Label>
                  <NativeSelect value={batchType} onChange={(e) => setBatchType(e.target.value)}>
                    {recordTypes.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>新记录值</Label>
                  <Input value={batchVal} onChange={(e) => setBatchVal(e.target.value)} className="font-mono" />
                </div>
              </>
            )}
            {batchEditMode === "line" && (
              <div className="space-y-1.5">
                <Label>新解析线路</Label>
                <NativeSelect value={batchLineVal} onChange={(e) => setBatchLineVal(e.target.value)}>
                  {recordLine.map((l: any) => (
                    <option key={l.id} value={String(l.id)}>
                      {l.name}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            )}
            {batchEditMode === "remark" && (
              <div className="space-y-1.5">
                <Label>新备注</Label>
                <Input value={batchRemarkVal} onChange={(e) => setBatchRemarkVal(e.target.value)} />
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setBatchEditOpen(false)}>
                取消
              </Button>
              <Button type="submit">确认执行</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Multi-Node DNS Check Modal */}
      <Dialog open={checkModal.open} onOpenChange={(o) => setCheckModal((s) => ({ ...s, open: o }))}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">全球多节点解析探测 · {checkModal.title}</DialogTitle>
            <DialogDescription>
              目标值：<span className="font-mono text-foreground">{checkModal.data?.expected || "-"}</span>
            </DialogDescription>
          </DialogHeader>
          {checkModal.data?.nodes && (
            <div className="rounded-lg border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/40">
                    <TableHead>DoH 节点</TableHead>
                    <TableHead>生效状态</TableHead>
                    <TableHead>解析结果</TableHead>
                    <TableHead className="text-right">耗时</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {checkModal.data.nodes.map((node: any, idx: number) => (
                    <TableRow key={idx}>
                      <TableCell className="font-medium text-xs whitespace-nowrap">{node.node}</TableCell>
                      <TableCell>
                        {node.matched ? (
                          <Badge variant="success">
                            <CheckCircle2 className="size-3" /> 已生效
                          </Badge>
                        ) : (
                          <Badge variant={node.error ? "destructive" : "warning"}>
                            <XCircle className="size-3" /> {node.error ? "查询失败" : "未匹配"}
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="font-mono text-xs break-all">
                        {Array.isArray(node.answers) && node.answers.length > 0
                          ? node.answers.join(", ")
                          : node.error || "无记录"}
                      </TableCell>
                      <TableCell className="text-right font-mono text-xs text-muted-foreground">
                        {node.latency_ms ?? "-"} ms
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="删除解析记录"
        description={`确定删除 ${delRow?.Name} [${delRow?.Type}] ${delRow?.Value} 吗？（系统将自动拍摄回滚快照）`}
        destructive
        onConfirm={handleDelete}
      />

      <ConfirmDialog
        open={!!batchAction}
        onOpenChange={(o) => !o && setBatchAction(null)}
        title={`批量${batchAction === "delete" ? "删除" : batchAction === "open" ? "启用" : "暂停"}解析记录`}
        description={`确定对选中的 ${selectedRows.length} 条解析记录执行此操作吗？`}
        destructive={batchAction === "delete"}
        onConfirm={handleBatchOp}
      />
    </div>
  )
}
