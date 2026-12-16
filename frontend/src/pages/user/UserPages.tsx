import * as React from "react"
import { Edit3, KeyRound, PauseCircle, PlayCircle, Plus, RefreshCw, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm, postTable } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { DataTable, type ColumnDef } from "@/components/common/DataTable"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { NativeSelect } from "@/components/ui/select"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

function randomKey(len = 24) {
  const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
  return Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join("")
}

/* 1. 用户管理 */
export function UserListPage() {
  const { props } = useApp()
  const allDomains: string[] = Array.isArray(props.domains) ? props.domains : []

  const initialList = props.initialList
  const [kw, setKw] = React.useState("")
  const [rows, setRows] = React.useState<any[]>(() => (Array.isArray(initialList?.rows) ? initialList.rows : []))
  const [total, setTotal] = React.useState<number>(() => Number(initialList?.total ?? 0))
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(!initialList)
  const skipFirst = React.useRef(Boolean(initialList))

  const [modalOpen, setModalOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<any | null>(null)
  const [form, setForm] = React.useState({
    username: "",
    password: "",
    repwd: "",
    level: "1",
    is_api: "0",
    apikey: "",
    permission: [] as string[],
  })
  const [delRow, setDelRow] = React.useState<any | null>(null)

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable("/user/data", { kw, offset: (p - 1) * 15, limit: 15 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [kw, page])

  React.useEffect(() => {
    if (skipFirst.current) { skipFirst.current = false; return }
    fetchList(page)
  }, [page])

  const openAdd = () => {
    setEditing(null)
    setForm({ username: "", password: "", repwd: "", level: "1", is_api: "0", apikey: randomKey(), permission: [] })
    setModalOpen(true)
  }

  const openEdit = (r: any) => {
    setEditing(r)
    const perms = Array.isArray(r.permission) ? r.permission : []
    setForm({
      username: r.username || "",
      password: "",
      repwd: "",
      level: String(r.level ?? 1),
      is_api: String(r.is_api ?? 0),
      apikey: r.apikey || "",
      permission: perms,
    })
    setModalOpen(true)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const act = editing ? "edit" : "add"
    const res = await postForm(`/user/op?act=${act}`, {
      ...(editing ? { id: editing.id } : {}),
      ...form,
    })
    if (res.code === 0) {
      toast.success(res.msg || "保存成功")
      setModalOpen(false)
      fetchList()
    } else toast.error(res.msg || "保存失败")
  }

  const togglePerm = (d: string) => {
    setForm((f) => ({
      ...f,
      permission: f.permission.includes(d) ? f.permission.filter((x) => x !== d) : [...f.permission, d],
    }))
  }

  const columns: ColumnDef<any>[] = [
    { key: "id", header: "UID", cell: (r) => <span className="font-mono text-xs">{r.id}</span> },
    { key: "username", header: "用户名", cell: (r) => <span className="font-medium">{r.username}</span> },
    {
      key: "level",
      header: "角色",
      cell: (r) => <Badge variant={Number(r.level) === 2 ? "default" : "secondary"}>{Number(r.level) === 2 ? "管理员" : "普通用户"}</Badge>,
    },
    {
      key: "api",
      header: "API / MCP",
      cell: (r) => <Badge variant={Number(r.is_api) === 1 ? "info" : "outline"}>{Number(r.is_api) === 1 ? "已开启" : "未开启"}</Badge>,
    },
    { key: "lasttime", header: "最后登录", cell: (r) => <span className="font-mono text-xs text-muted-foreground">{r.lasttime || "-"}</span> },
    { key: "status", header: "状态", cell: (r) => <Badge variant={Number(r.status) === 1 ? "success" : "destructive"}>{Number(r.status) === 1 ? "正常" : "封禁"}</Badge> },
    {
      key: "op",
      header: "操作",
      headerClassName: "text-right",
      className: "text-right whitespace-nowrap",
      cell: (r) => (
        <div className="inline-flex gap-1">
          <Button variant="ghost" size="icon-xs" onClick={async () => {
            const next = Number(r.status) === 1 ? 0 : 1
            const res = await postForm("/user/op?act=set", { id: r.id, status: next })
            if (res.code === 0) { toast.success("状态已更新"); fetchList() }
            else toast.error(res.msg || "失败")
          }}>
            {Number(r.status) === 1 ? <PauseCircle className="size-3.5 text-amber-500" /> : <PlayCircle className="size-3.5 text-emerald-500" />}
          </Button>
          <Button variant="ghost" size="icon-xs" onClick={() => openEdit(r)}><Edit3 className="size-3.5" /></Button>
          <Button variant="ghost" size="icon-xs" onClick={() => setDelRow(r)}><Trash2 className="size-3.5 text-destructive" /></Button>
        </div>
      ),
    },
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="用户管理"
        description="管理管理员与普通子用户、分配域名管理权限与 API 访问开关"
        actions={<Button size="sm" onClick={openAdd}><Plus className="size-3.5" /> 新增用户</Button>}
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
            <Input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="搜索用户名..." className="h-8 w-52" />
            <Button type="submit" size="sm" variant="secondary">搜索</Button>
          </form>
        }
      />

      <Dialog open={modalOpen} onOpenChange={setModalOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? `编辑用户 · ${editing.username}` : "新增用户"}</DialogTitle>
            <DialogDescription>可按域名粒度精确授权普通用户的解析管理范围</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label>用户名</Label><Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></div>
              <div className="space-y-1.5">
                <Label>角色权限</Label>
                <NativeSelect value={form.level} onChange={(e) => setForm({ ...form, level: e.target.value })}>
                  <option value="1">普通用户</option>
                  <option value="2">超级管理员</option>
                </NativeSelect>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{editing ? "重置密码（留空则不修改）" : "登录密码"}</Label>
              <Input
                type="password"
                value={editing ? form.repwd : form.password}
                onChange={(e) => setForm(editing ? { ...form, repwd: e.target.value } : { ...form, password: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>API 接口</Label>
                <NativeSelect value={form.is_api} onChange={(e) => setForm({ ...form, is_api: e.target.value })}>
                  <option value="0">关闭</option>
                  <option value="1">开启</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>API 密钥</Label>
                <div className="flex gap-1.5">
                  <Input value={form.apikey} onChange={(e) => setForm({ ...form, apikey: e.target.value })} className="font-mono text-xs" />
                  <Button variant="outline" size="icon" onClick={() => setForm({ ...form, apikey: randomKey() })} title="随机生成"><RefreshCw className="size-3.5" /></Button>
                </div>
              </div>
            </div>
            {form.level === "1" && allDomains.length > 0 && (
              <div className="space-y-1.5">
                <Label>授权可管理域名（已选 {form.permission.length}）</Label>
                <div className="max-h-40 overflow-y-auto rounded-lg border p-2.5 grid grid-cols-2 gap-1.5">
                  {allDomains.map((d) => (
                    <label key={d} className="flex items-center gap-2 text-xs font-mono cursor-pointer">
                      <Checkbox checked={form.permission.includes(d)} onCheckedChange={() => togglePerm(d)} />
                      <span className="truncate">{d}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <DialogFooter>
              <Button variant="outline" onClick={() => setModalOpen(false)}>取消</Button>
              <Button type="submit">保存</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!delRow}
        onOpenChange={(o) => !o && setDelRow(null)}
        title="删除用户"
        description={`确定删除用户「${delRow?.username}」吗？`}
        destructive
        onConfirm={async () => {
          if (!delRow) return
          const res = await postForm("/user/op?act=del", { id: delRow.id })
          if (res.code === 0) { toast.success("删除成功"); setDelRow(null); fetchList() }
          else toast.error(res.msg || "删除失败")
        }}
      />
    </div>
  )
}

/* 2. 系统操作日志 */
export function SystemLogPage() {
  const { props } = useApp()
  const initialList = props.initialList
  const [kw, setKw] = React.useState("")
  const [domain, setDomain] = React.useState("")
  const [rows, setRows] = React.useState<any[]>(() => (Array.isArray(initialList?.rows) ? initialList.rows : []))
  const [total, setTotal] = React.useState<number>(() => Number(initialList?.total ?? 0))
  const [page, setPage] = React.useState(1)
  const [loading, setLoading] = React.useState(!initialList)
  const skipFirst = React.useRef(Boolean(initialList))

  const fetchList = React.useCallback(async (p = page) => {
    setLoading(true)
    try {
      const res = await postTable("/log/data", { kw, domain, offset: (p - 1) * 20, limit: 20 })
      setRows(res.rows)
      setTotal(res.total)
    } finally {
      setLoading(false)
    }
  }, [kw, domain, page])

  React.useEffect(() => {
    if (skipFirst.current) { skipFirst.current = false; return }
    fetchList(page)
  }, [page])

  const columns: ColumnDef<any>[] = [
    { key: "id", header: "ID", cell: (r) => <span className="font-mono text-xs">{r.id}</span> },
    { key: "uid", header: "用户", cell: (r) => <span className="text-xs font-mono">UID:{r.uid}</span> },
    { key: "action", header: "操作类型", cell: (r) => <Badge variant="outline">{r.action}</Badge> },
    { key: "domain", header: "相关域名", cell: (r) => <span className="font-mono text-xs">{r.domain || "-"}</span> },
    { key: "data", header: "详细内容", cell: (r) => <span className="font-mono text-xs text-muted-foreground break-all">{r.data}</span> },
    { key: "addtime", header: "操作时间", cell: (r) => <span className="font-mono text-xs whitespace-nowrap">{r.addtime}</span> },
  ]

  return (
    <div className="space-y-5">
      <PageHeader title="系统操作日志" description="追踪后台登录、解析变更、快照回滚与系统管理记录" />
      <DataTable
        columns={columns}
        data={rows}
        total={total}
        loading={loading}
        rowKey={(r) => r.id}
        page={page}
        pageSize={20}
        onPageChange={setPage}
        onRefresh={() => fetchList()}
        toolbar={
          <form onSubmit={(e) => { e.preventDefault(); setPage(1); fetchList(1) }} className="flex gap-2 flex-wrap">
            <Input value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="筛选域名..." className="h-8 w-44" />
            <Input value={kw} onChange={(e) => setKw(e.target.value)} placeholder="搜索操作或详情..." className="h-8 w-48" />
            <Button type="submit" size="sm" variant="secondary">搜索</Button>
          </form>
        }
      />
    </div>
  )
}
