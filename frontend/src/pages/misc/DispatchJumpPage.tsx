import * as React from "react"
import { AlertCircle, CheckCircle2, Info } from "lucide-react"
import { useApp } from "@/lib/router"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export function DispatchJumpPage() {
  const { props, navigate } = useApp()
  const code = String(props.code ?? "error")
  const msg = String(props.msg ?? "操作提示")
  const url = props.url ? String(props.url) : ""
  const [left, setLeft] = React.useState(Number(props.wait ?? 3))

  React.useEffect(() => {
    if (!url || left <= 0) return
    const t = setInterval(() => {
      setLeft((prev) => {
        if (prev <= 1) {
          clearInterval(t)
          navigate(url)
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(t)
  }, [url, navigate])

  const Icon = code === "success" ? CheckCircle2 : code === "error" ? AlertCircle : Info
  const colorClass =
    code === "success" ? "text-emerald-500" : code === "error" ? "text-destructive" : "text-blue-500"

  return (
    <div className="min-h-[60vh] flex items-center justify-center p-4">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center">
          <Icon className={`size-10 ${colorClass}`} />
          <CardTitle className="mt-2">{code === "success" ? "操作成功" : "系统提示"}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{msg}</p>
          {url && <p className="text-xs text-muted-foreground mt-3">{left} 秒后自动跳转...</p>}
        </CardContent>
        <CardFooter className="justify-center gap-2">
          <Button variant="outline" onClick={() => window.history.back()}>
            返回上一页
          </Button>
          {url && <Button onClick={() => navigate(url)}>立即跳转</Button>}
        </CardFooter>
      </Card>
    </div>
  )
}
