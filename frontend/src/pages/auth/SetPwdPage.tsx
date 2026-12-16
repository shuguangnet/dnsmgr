import * as React from "react"
import { KeyRound, Lock, ShieldCheck, ShieldOff } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { getJson, postForm } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { CopyButton } from "@/components/common/CopyButton"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { ConfirmDialog } from "@/components/common/ConfirmDialog"

export function SetPwdPage() {
  const { props, shared, reload } = useApp()
  const userInfo = props.user || shared.user || {}
  const [oldpwd, setOldpwd] = React.useState("")
  const [newpwd, setNewpwd] = React.useState("")
  const [newpwd2, setNewpwd2] = React.useState("")
  const [saving, setSaving] = React.useState(false)

  const [totpOpen, setTotpOpen] = React.useState(false)
  const [totpSecret, setTotpSecret] = React.useState("")
  const [totpUri, setTotpUri] = React.useState("")
  const [totpCode, setTotpCode] = React.useState("")
  const [totpBusy, setTotpBusy] = React.useState(false)
  const [closeConfirm, setCloseConfirm] = React.useState(false)

  const handleSavePwd = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!oldpwd || !newpwd || !newpwd2) return toast.error("请填写完整密码信息")
    if (newpwd !== newpwd2) return toast.error("两次输入的新密码不一致")
    setSaving(true)
    try {
      const res = await postForm("/setpwd", { oldpwd, newpwd, newpwd2 })
      if (res.code === 0) {
        toast.success("密码修改成功，请使用新密码重新登录")
        setOldpwd("")
        setNewpwd("")
        setNewpwd2("")
      } else {
        toast.error(res.msg || "修改失败")
      }
    } finally {
      setSaving(false)
    }
  }

  const handleGenerateTotp = async () => {
    setTotpBusy(true)
    try {
      const res = await getJson("/totp/generate")
      if (res.code === 0 && res.data) {
        setTotpSecret(res.data.secret || "")
        setTotpUri(res.data.qrcode || "")
        setTotpCode("")
        setTotpOpen(true)
      } else {
        toast.error(res.msg || "生成密钥失败")
      }
    } finally {
      setTotpBusy(false)
    }
  }

  const handleBindTotp = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!totpCode.trim()) return toast.error("请输入动态口令")
    setTotpBusy(true)
    try {
      const res = await postForm("/totp/bind", { secret: totpSecret, code: totpCode.trim() })
      if (res.code === 0) {
        toast.success("TOTP 二次验证已开启")
        setTotpOpen(false)
        await reload()
      } else {
        toast.error(res.msg || "绑定失败")
      }
    } finally {
      setTotpBusy(false)
    }
  }

  const handleCloseTotp = async () => {
    setTotpBusy(true)
    try {
      const res = await postForm("/totp/close", {})
      if (res.code === 0) {
        toast.success("TOTP 二次验证已关闭")
        setCloseConfirm(false)
        await reload()
      } else {
        toast.error(res.msg || "关闭失败")
      }
    } finally {
      setTotpBusy(false)
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader title="账号与安全设置" description="更新登录密码并管理 TOTP 双因素认证 (2FA)" />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="size-4" /> 修改登录密码
          </CardTitle>
          <CardDescription>建议使用包含大小写字母、数字与符号的强密码</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSavePwd} className="space-y-4 max-w-md">
            <div className="space-y-2">
              <Label>旧密码</Label>
              <Input type="password" value={oldpwd} onChange={(e) => setOldpwd(e.target.value)} placeholder="请输入当前密码" />
            </div>
            <div className="space-y-2">
              <Label>新密码</Label>
              <Input type="password" value={newpwd} onChange={(e) => setNewpwd(e.target.value)} placeholder="请输入新密码" />
            </div>
            <div className="space-y-2">
              <Label>确认新密码</Label>
              <Input type="password" value={newpwd2} onChange={(e) => setNewpwd2(e.target.value)} placeholder="请再次输入新密码" />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? "保存中..." : "保存新密码"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4" /> TOTP 二次验证 (2FA)
              </CardTitle>
              <CardDescription className="mt-1">
                兼容 Google Authenticator、1Password、Bitwarden 等标准身份验证器
              </CardDescription>
            </div>
            <Badge variant={Number(userInfo.totp_open) === 1 ? "success" : "secondary"}>
              {Number(userInfo.totp_open) === 1 ? "已开启" : "未开启"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {Number(userInfo.totp_open) === 1 ? (
            <Alert variant="success">
              <ShieldCheck className="size-4" />
              <AlertTitle>二次验证保护已启用</AlertTitle>
              <AlertDescription>登录控制台时将额外校验 6 位动态口令。</AlertDescription>
            </Alert>
          ) : (
            <Alert>
              <KeyRound className="size-4" />
              <AlertTitle>建议开启二次验证</AlertTitle>
              <AlertDescription>开启后即使密码意外泄露，未持有验证器设备也无法登录后台。</AlertDescription>
            </Alert>
          )}

          <div>
            {Number(userInfo.totp_open) === 1 ? (
              <Button variant="destructive" onClick={() => setCloseConfirm(true)}>
                <ShieldOff className="size-4" /> 关闭二次验证
              </Button>
            ) : (
              <Button onClick={handleGenerateTotp} disabled={totpBusy}>
                <ShieldCheck className="size-4" /> 开启二次验证
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Dialog open={totpOpen} onOpenChange={setTotpOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>绑定 TOTP 身份验证器</DialogTitle>
            <DialogDescription>将下方密钥添加到身份验证器 App，然后输入生成的 6 位验证码完成绑定</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleBindTotp} className="space-y-4">
            <div className="space-y-2">
              <Label>手动输入密钥 (Secret)</Label>
              <div className="flex items-center gap-2">
                <Input readOnly value={totpSecret} className="font-mono text-xs" />
                <CopyButton text={totpSecret} variant="outline" size="icon" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Provisioning URI</Label>
              <div className="flex items-center gap-2">
                <Input readOnly value={totpUri} className="font-mono text-xs" />
                <CopyButton text={totpUri} variant="outline" size="icon" />
              </div>
            </div>
            <div className="space-y-2">
              <Label>6 位动态口令</Label>
              <Input
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value)}
                placeholder="输入验证器显示的 6 位数字"
                className="font-mono tracking-widest"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setTotpOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={totpBusy}>
                {totpBusy ? "验证中..." : "确认绑定"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={closeConfirm}
        onOpenChange={setCloseConfirm}
        title="关闭 TOTP 二次验证"
        description="确定要关闭当前账号的二次验证保护吗？关闭后登录将不再校验动态口令。"
        destructive
        loading={totpBusy}
        onConfirm={handleCloseTotp}
      />
    </div>
  )
}
