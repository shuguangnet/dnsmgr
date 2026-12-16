import * as React from "react"
import { Cpu, Eye, EyeOff, Lock, Moon, RefreshCw, ShieldCheck, Sun, User } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm } from "@/lib/api"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"

export function LoginPage() {
  const { props, resolvedTheme, setTheme } = useApp()
  const vcodeEnabled = String(props.config?.vcode ?? "1") === "1"

  const [username, setUsername] = React.useState("")
  const [password, setPassword] = React.useState("")
  const [code, setCode] = React.useState("")
  const [showPwd, setShowPwd] = React.useState(false)
  const [captchaTs, setCaptchaTs] = React.useState(() => Date.now())
  const [loading, setLoading] = React.useState(false)

  const [totpOpen, setTotpOpen] = React.useState(false)
  const [totpCode, setTotpCode] = React.useState("")
  const [totpLoading, setTotpLoading] = React.useState(false)

  const refreshCaptcha = () => {
    setCaptchaTs(Date.now())
    setCode("")
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password.trim()) {
      toast.error("请输入用户名和密码")
      return
    }
    if (vcodeEnabled && !code.trim()) {
      toast.error("请输入验证码")
      return
    }
    setLoading(true)
    try {
      const res = await postForm("/login", { username: username.trim(), password, code: code.trim() })
      if (res.code === 0) {
        toast.success("登录成功，正在进入控制台...")
        window.location.href = "/"
      } else if (res.vcode === 2) {
        setTotpOpen(true)
        setTotpCode("")
      } else {
        toast.error(res.msg || "登录失败")
        if (vcodeEnabled) refreshCaptcha()
      }
    } finally {
      setLoading(false)
    }
  }

  const handleTotpSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!totpCode.trim()) {
      toast.error("请输入 6 位动态口令")
      return
    }
    setTotpLoading(true)
    try {
      const res = await postForm("/auth/totp", { code: totpCode.trim() })
      if (res.code === 0) {
        toast.success("验证成功，正在进入控制台...")
        window.location.href = "/"
      } else {
        toast.error(res.msg || "动态口令错误")
      }
    } finally {
      setTotpLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-muted/30 p-4 relative">
      <div className="absolute top-4 right-4">
        <Button
          variant="outline"
          size="icon-sm"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          title="切换主题"
        >
          {resolvedTheme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
        </Button>
      </div>

      <div className="w-full max-w-[400px] space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
            <Cpu className="size-5" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">聚合DNS管理系统</h1>
          <p className="text-sm text-muted-foreground">多云域名解析、SSL 证书与 MCP AI 治理控制台</p>
        </div>

        <Card className="shadow-sm">
          <CardHeader>
            <CardTitle className="text-base">账户登录</CardTitle>
            <CardDescription>使用管理员或授权账号登录系统</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username">用户名</Label>
                <div className="relative">
                  <User className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    id="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="请输入用户名"
                    className="pl-9"
                    autoComplete="username"
                    autoFocus
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">密码</Label>
                <div className="relative">
                  <Lock className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input
                    id="password"
                    type={showPwd ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="请输入密码"
                    className="pl-9 pr-9"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    tabIndex={-1}
                  >
                    {showPwd ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              {vcodeEnabled && (
                <div className="space-y-2">
                  <Label htmlFor="vcode">图形验证码</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="vcode"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="输入验证码"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      onClick={refreshCaptcha}
                      className="h-9 rounded-md border overflow-hidden shrink-0 bg-background hover:opacity-85 transition-opacity cursor-pointer"
                      title="点击刷新验证码"
                    >
                      <img src={`/verifycode?r=${captchaTs}`} alt="验证码" className="h-full w-[112px] object-cover" />
                    </button>
                    <Button variant="outline" size="icon" onClick={refreshCaptcha} title="刷新验证码">
                      <RefreshCw className="size-3.5" />
                    </Button>
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "正在登录..." : "登 录"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <p className="text-center text-xs text-muted-foreground">
          Powered by DNS Manager · Built with shadcn/ui
        </p>
      </div>

      <Dialog open={totpOpen} onOpenChange={setTotpOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-primary" /> 二次验证 (TOTP)
            </DialogTitle>
            <DialogDescription>请输入身份验证器应用中显示的 6 位动态口令</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleTotpSubmit} className="space-y-4">
            <Input
              value={totpCode}
              onChange={(e) => setTotpCode(e.target.value)}
              placeholder="000000"
              maxLength={8}
              className="text-center font-mono text-lg tracking-[0.35em]"
              autoFocus
            />
            <DialogFooter>
              <Button variant="outline" onClick={() => setTotpOpen(false)}>
                取消
              </Button>
              <Button type="submit" disabled={totpLoading}>
                {totpLoading ? "验证中..." : "验证并登录"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
