import * as React from "react"
import { ArrowRightLeft, Eye, Play } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { NativeSelect } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"

export function RecordSyncPage() {
  const { props, navigate } = useApp()
  const domainId = props.domainId
  const domainName = props.domainName || ""
  const sourceProvider = props.sourceProvider || ""
  const targetDomains: any[] = Array.isArray(props.targetDomains) ? props.targetDomains : []

  const [targetId, setTargetId] = React.useState(targetDomains[0]?.id ? String(targetDomains[0].id) : "")
  const [mode, setMode] = React.useState<"merge" | "mirror">("merge")
  const [preview, setPreview] = React.useState<any | null>(null)
  const [loading, setLoading] = React.useState(false)
  const [confirmOpen, setConfirmOpen] = React.useState(false)

  const handlePreview = async () => {
    if (!targetId) return toast.error("请选择目标域名")
    setLoading(true)
    try {
      const res = await postForm(`/record/sync/preview/${domainId}`, { target_id: targetId, mode })
      if (res.code === 0) {
        setPreview(res.data)
      } else {
        toast.error(res.msg || "预览失败")
      }
    } finally {
      setLoading(false)
    }
  }

  const handleExecute = async () => {
    setLoading(true)
    try {
      const res = await postForm(`/record/sync/execute/${domainId}`, { target_id: targetId, mode })
      if (res.code === 0) {
        toast.success(res.msg || "同步执行成功")
        setConfirmOpen(false)
        setPreview(null)
      } else {
        toast.error(res.msg || "同步失败")
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader
        title={`跨平台记录同步 · ${domainName}`}
        badge={<Badge variant="secondary">源平台: {sourceProvider}</Badge>}
        description="将当前域名的解析记录安全同步/迁移至另一个平台的域名（执行前自动为目标域名拍摄快照）"
        backHref={`/record/${domainId}`}
        navigate={navigate}
      />

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ArrowRightLeft className="size-4" /> 同步策略配置
          </CardTitle>
          <CardDescription>先执行 Dry-Run 预览差异，确认无误后再下发同步</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>目标域名</Label>
              <NativeSelect value={targetId} onChange={(e) => { setTargetId(e.target.value); setPreview(null) }}>
                {targetDomains.length === 0 && <option value="">无可用目标域名</option>}
                {targetDomains.map((t) => (
                  <option key={t.id} value={String(t.id)}>
                    {t.name} ({t.typename})
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label>同步模式</Label>
              <NativeSelect value={mode} onChange={(e) => { setMode(e.target.value as any); setPreview(null) }}>
                <option value="merge">增量合并 (Merge) — 仅补充缺失记录，不删目标原有记录</option>
                <option value="mirror">完全镜像 (Mirror) — 与源域名保持一致，删除目标多余记录</option>
              </NativeSelect>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button onClick={handlePreview} disabled={loading || !targetId}>
              <Eye className="size-4" /> {loading ? "计算差异中..." : "预览同步差异"}
            </Button>
            {preview && (preview.to_add?.length > 0 || preview.to_delete?.length > 0) && (
              <Button variant="destructive" onClick={() => setConfirmOpen(true)} disabled={loading}>
                <Play className="size-4" /> 立即执行同步
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {preview && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">差异预览结果</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="flex flex-wrap gap-2">
              <Badge variant="outline">源记录: {preview.source_count}</Badge>
              <Badge variant="outline">目标记录: {preview.target_count}</Badge>
              <Badge variant="success">将新增: {preview.to_add?.length ?? 0}</Badge>
              <Badge variant="destructive">将删除: {preview.to_delete?.length ?? 0}</Badge>
              <Badge variant="warning">跳过不兼容: {preview.skipped?.length ?? 0}</Badge>
              <Badge variant="secondary">一致无需改: {preview.unchanged_count ?? 0}</Badge>
            </div>

            {preview.to_add?.length > 0 && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 font-mono space-y-1">
                <div className="font-sans font-semibold text-emerald-700 dark:text-emerald-400">待新增记录</div>
                {preview.to_add.map((r: any, i: number) => (
                  <div key={i}>+ {r.Name} [{r.Type}] {r.Value} (TTL:{r.TTL})</div>
                ))}
              </div>
            )}

            {preview.to_delete?.length > 0 && (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 font-mono space-y-1">
                <div className="font-sans font-semibold text-destructive">待删除记录 (Mirror 模式)</div>
                {preview.to_delete.map((r: any, i: number) => (
                  <div key={i}>- {r.Name} [{r.Type}] {r.Value}</div>
                ))}
              </div>
            )}

            {preview.skipped?.length > 0 && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 font-mono space-y-1">
                <div className="font-sans font-semibold text-amber-700 dark:text-amber-400">自动跳过（目标平台不支持）</div>
                {preview.skipped.map((r: any, i: number) => (
                  <div key={i}>! {r.Name} [{r.Type}] {r.Value} — {r.reason}</div>
                ))}
              </div>
            )}

            {!preview.to_add?.length && !preview.to_delete?.length && (
              <Alert variant="success">
                <AlertDescription>源域名与目标域名解析记录已完全一致，无需同步。</AlertDescription>
              </Alert>
            )}
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="确认执行跨平台同步"
        description="系统将在修改目标域名之前自动为其拍摄保护快照，确定立即执行同步吗？"
        destructive={mode === "mirror"}
        loading={loading}
        onConfirm={handleExecute}
      />
    </div>
  )
}
