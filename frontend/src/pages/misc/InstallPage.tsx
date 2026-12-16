import * as React from "react"
import { CheckCircle2, Cpu, Database } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { postForm } from "@/lib/api"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect } from "@/components/ui/select"
import { Alert, AlertDescription } from "@/components/ui/alert"

export function InstallPage() {
  const { props } = useApp()
  const dbconfig = String(props.dbconfig ?? "0")
  const sqliteSupport = Boolean(props.sqlite_support)

  const [dbType, setDbType] = React.useState<"mysql" | "sqlite">("mysql")
  const [mysqlHost, setMysqlHost] = React.useState("127.0.0.1")
  const [mysqlPort, setMysqlPort] = React.useState("3306")
  const [mysqlUser, setMysqlUser] = React.useState("")
  const [mysqlPwd, setMysqlPwd] = React.useState("")
  const [mysqlName, setMysqlName] = React.useState("")
  const [mysqlPrefix, setMysqlPrefix] = React.useState("dnsmgr_")
  const [sqlitePrefix, setSqlitePrefix] = React.useState("dnsmgr_")
  const [adminUser, setAdminUser] = React.useState("admin")
  const [adminPwd, setAdminPwd] = React.useState("")
  const [loading, setLoading] = React.useState(false)
  const [doneMsg, setDoneMsg] = React.useState("")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await postForm("/install", {
        db_type: dbType,
        mysql_host: mysqlHost,
        mysql_port: mysqlPort,
        mysql_user: mysqlUser,
        mysql_pwd: mysqlPwd,
        mysql_name: mysqlName,
        mysql_prefix: mysqlPrefix,
        sqlite_prefix: sqlitePrefix,
        admin_username: adminUser,
        admin_password: adminPwd,
      })
      if (res.code === 1) {
        setDoneMsg(res.msg || "安装成功！")
        toast.success(res.msg || "安装成功！")
      } else {
        toast.error(res.msg || "安装失败")
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <div className="flex size-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Cpu className="size-4" />
            </div>
            <div>
              <CardTitle>聚合DNS管理系统 · 安装向导</CardTitle>
              <CardDescription>配置数据库并初始化管理员账号</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {doneMsg ? (
            <div className="space-y-4 py-4 text-center">
              <CheckCircle2 className="size-12 text-emerald-500 mx-auto" />
              <div className="font-medium">{doneMsg}</div>
              <Button onClick={() => (window.location.href = "/login")}>前往登录后台</Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {dbconfig === "0" ? (
                <>
                  <div className="space-y-2">
                    <Label>数据库类型</Label>
                    <NativeSelect value={dbType} onChange={(e) => setDbType(e.target.value as any)}>
                      <option value="mysql">MySQL / MariaDB（推荐，支持完整容灾功能）</option>
                      {sqliteSupport && <option value="sqlite">SQLite（轻量本地文件）</option>}
                    </NativeSelect>
                  </div>
                  {dbType === "mysql" ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>数据库主机</Label>
                        <Input value={mysqlHost} onChange={(e) => setMysqlHost(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>端口</Label>
                        <Input value={mysqlPort} onChange={(e) => setMysqlPort(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>用户名</Label>
                        <Input value={mysqlUser} onChange={(e) => setMysqlUser(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>密码</Label>
                        <Input type="password" value={mysqlPwd} onChange={(e) => setMysqlPwd(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>数据库名</Label>
                        <Input value={mysqlName} onChange={(e) => setMysqlName(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>表前缀</Label>
                        <Input value={mysqlPrefix} onChange={(e) => setMysqlPrefix(e.target.value)} />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Label>数据表前缀</Label>
                      <Input value={sqlitePrefix} onChange={(e) => setSqlitePrefix(e.target.value)} />
                    </div>
                  )}
                </>
              ) : (
                <Alert variant="info">
                  <Database className="size-4" />
                  <AlertDescription>已检测到现有 .env 数据库配置，将直接初始化数据表并创建管理员。</AlertDescription>
                </Alert>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t">
                <div className="space-y-1.5">
                  <Label>管理员用户名</Label>
                  <Input value={adminUser} onChange={(e) => setAdminUser(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>管理员密码</Label>
                  <Input type="password" value={adminPwd} onChange={(e) => setAdminPwd(e.target.value)} />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "正在安装..." : "开始安装"}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
