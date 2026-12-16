import * as React from "react"
import { Camera, GitCompare, RotateCcw, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm, postTable } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Alert, AlertDescription } from "@/components/ui/alert"

export function RecordSnapshotsPage() {
  const { props, navigate } = useApp()
  const domainId = props.domainId
  const domainName = props.domainName || ""

  const [rows, setRows] = React.useState<any[]>([])
  const [total, setTotal] = React.useState(0)
  const [page, setPage] = React.useState(1)
  const [pageSize, setPageSize] = React.useState(15)
  const [loading, setLoading] = React.useState(true)

  const [createOpen, setCreateOpen] = React.useState(false)
  const [remark, setRemark] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  const [diffState, setDiffState] = React.useState<{ open: boolean; sid: number; data: any }>({
    open: false,
    sid: 0,
    data: null,
  })
  const [rollbackSid, setRollbackSid] = React.useState<number | null>(null)
  const [deleteSid, setDeleteSid] = React.useState<number | null>(null)

  const fetchList = React.useCallback(
    async (p = page, ps = pageSize) => {
      setLoading(true)
      try {
        const res = await postTable(`/record/snapshots/data/${domainId}`, {
          offset: (p - 1) * ps,
          limit: ps,
        })
        setRows(res.rows)
        setTotal(res.total)
      } finally {
        setLoading(false)
      }
    },
    [domainId, page, pageSize]
  )

  React.useEffect(() => {
    fetchList(page, pageSize)
  }, [page, pageSize])

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await postForm(`/record/snapshots/create/${domainId}`, { remark })
      if (res.code === 0) {
        toast.success(res.msg || "快照拍摄成功")
        setRemark("")
        setCreateOpen(false)
        fetchList(1, pageSize)
      } else {
        toast.error(res.msg || "拍摄失败")
      }
    } finally {
      setBusy(false)
    }
  }

  const handleDiff = async (sid: number) => {
    const t = toast.loading("正在对比快照与当前线上记录差异...")
    try {
      const res = await postForm(`/record/snapshots/diff/${domainId}`, { sid })
      toast.dismiss(t)
      if (res.code === 0) {
        setDiffState({ open: true, sid, data: res.data })
      } else {
        toast.error(res.msg || "差异对比失败")
      }
    } catch {
      toast.dismiss(t)
    }
  }

  const handleRollback = async () => {
    if (!rollbackSid) return
    setBusy(true)
    try {
      const res = await postForm(`/record/snapshots/rollback/${domainId}`, { sid: rollbackSid })
      if (res.code === 0) {
        toast.success(res.msg || "回滚完成")
        setRollbackSid(null)
        setDiffState({ open: false, sid: 0, data: null })
        fetchList()
      } else {
        toast.error(res.msg || "回滚失败")
      }
    } finally {
      setBusy(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteSid) return
    const res = await postForm(`/record/snapshots/delete/${domainId}`, { sid: deleteSid })
    if (res.code === 0) {
      toast.success("快照已删除")
      setDeleteSid(null)
      fetchList()
    } else {
      toast.error(res.msg || "删除失败")
    }
  }

  const columns: ColumnDef<any>[] = [
    { key: "id", header: "快照 ID", cell: (r) => <span className="font-mono text-xs">#{r.id}</span> },
    {
      key: "source",
      header: "触发来源",
      cell: (r) => <Badge variant="secondary">{r.source || "auto"}</Badge>,
    },
    { key: "action", header: "触发动作", cell: (r) => <span className="text-sm font-medium">{r.action}</span> },
    { key: "count", header: "记录数", cell: (r) => <Badge variant="outline" className="font-mono">{r.record_count}</Badge> },
    { key: "remark", header: "备注", cell: (r) => <span className="text-xs text-muted-foreground">{r.remark || "-"}</span> },
    { key: "addtime", header: "拍摄时间", cell: (r) => <span className="font-mono text-xs">{r.addtime}</span> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex items-center gap-1">
          <Button variant="outline" size="xs" onClick={() => handleDiff(r.id)}>
            <GitCompare className="size-3.5" /> 对比差异
          </Button>
          <Button variant="secondary" size="xs" onClick={() => setRollbackSid(r.id)}>
            <RotateCcw className="size-3.5" /> 回滚
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDeleteSid(r.id)}>
            <Trash2 className="size-3.5 text-destructive" />
          </Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title={`解析快照 · ${domainName}`}
        description="每次修改、删除、同步前自动备份，支持 Diff 差异对比与一键安全回滚（每域名最多保留 50 份）"
        backHref={`/record/${domainId}`}
        navigate={navigate}
        actions={
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Camera className="size-3.5" /> 手动拍摄快照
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
      />

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>手动拍摄解析快照</DialogTitle>
            <DialogDescription>立即拉取 {domainName} 当前全量解析记录并存档</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <Input value={remark} onChange={(e) => setRemark(e.target.value)} placeholder="快照备注（例如：迁移服务器前备份）" />
            <DialogFooter>
              <Button variant="outline" onClick={() => setCreateOpen(false)}>取消</Button>
              <Button type="submit" disabled={busy}>{busy ? "拍摄中..." : "立即拍摄"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={diffState.open} onOpenChange={(o) => setDiffState((s) => ({ ...s, open: o }))}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>快照 #{diffState.sid} 差异对比 (Dry-Run)</DialogTitle>
            <DialogDescription>如果回滚到该快照，将执行以下变更</DialogDescription>
          </DialogHeader>
          {diffState.data && (
            <div className="space-y-3 text-xs">
              <div className="flex gap-2 flex-wrap">
                <Badge variant="success">将恢复新增: {diffState.data.to_add?.length ?? 0}</Badge>
                <Badge variant="destructive">将移除多余: {diffState.data.to_delete?.length ?? 0}</Badge>
                <Badge variant="secondary">保持不变: {diffState.data.unchanged_count ?? 0}</Badge>
              </div>
              {diffState.data.to_add?.length > 0 && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 space-y-1 font-mono">
                  <div className="font-sans font-medium text-emerald-700 dark:text-emerald-400 mb-1">将新增的记录：</div>
                  {diffState.data.to_add.map((r: any, i: number) => (
                    <div key={i}>+ {r.Name} [{r.Type}] {r.Value} (TTL:{r.TTL})</div>
                  ))}
                </div>
              )}
              {diffState.data.to_delete?.length > 0 && (
                <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 space-y-1 font-mono">
                  <div className="font-sans font-medium text-destructive mb-1">将删除的记录：</div>
                  {diffState.data.to_delete.map((r: any, i: number) => (
                    <div key={i}>- {r.Name} [{r.Type}] {r.Value} (TTL:{r.TTL})</div>
                  ))}
                </div>
              )}
              {!diffState.data.to_add?.length && !diffState.data.to_delete?.length && (
                <Alert variant="success">
                  <AlertDescription>当前线上记录与快照 #{diffState.sid} 完全一致，无需回滚。</AlertDescription>
                </Alert>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDiffState({ open: false, sid: 0, data: null })}>关闭</Button>
            {(diffState.data?.to_add?.length > 0 || diffState.data?.to_delete?.length > 0) && (
              <Button variant="destructive" onClick={() => setRollbackSid(diffState.sid)}>
                <RotateCcw className="size-4" /> 执行回滚
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={rollbackSid !== null}
        onOpenChange={(o) => !o && setRollbackSid(null)}
        title="确认回滚解析快照"
        description={`确定将 ${domainName} 回滚至快照 #${rollbackSid} 吗？回滚前系统会自动拍摄一份当前状态的保护快照。`}
        destructive
        loading={busy}
        onConfirm={handleRollback}
      />

      <ConfirmDialog
        open={deleteSid !== null}
        onOpenChange={(o) => !o && setDeleteSid(null)}
        title="删除快照"
        description={`确定删除快照 #${deleteSid} 吗？删除后无法恢复。`}
        destructive
        onConfirm={handleDelete}
      />
    </div>
  )
}
