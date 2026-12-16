import * as React from "react"
import { Bell, CheckCircle2, Clock, CloudDownload, Globe, RefreshCw, Save, Send, Shield, Terminal } from "lucide-react"
import { toast } from "sonner"
import { useApp } from "@/lib/router"
import { getJson, postForm } from "@/lib/api"
import { PageHeader } from "@/components/common/PageHeader"
import { CopyButton } from "@/components/common/CopyButton"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { NativeSelect } from "@/components/ui/select"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"

/* 1. 计划任务设置 */
export function CronSetPage() {
  const { props, shared } = useApp()
  const cfg = props.config || {}
  const siteurl = props.siteurl || shared.site_url || window.location.origin
  const rootPath = shared.root_path || "/app/www/"

  const [cronType, setCronType] = React.useState(cfg.cron_type || "0")
  const [cronKey, setCronKey] = React.useState(cfg.cron_key || "")
  const [saving, setSaving] = React.useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm("/system/set", { cron_type: cronType, cron_key: cronKey })
      if (res.code === 0) toast.success("计划任务配置已保存")
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  const tasks = [
    ["定时切换任务", cfg.schedule_time || "未运行", `php ${rootPath}think stask`],
    ["SSL 证书自动续签", cfg.certtask_time || "未运行", `php ${rootPath}think certtask`],
    ["SSL 证书自动部署", cfg.certdeploy_time || "未运行", `php ${rootPath}think certdeploy`],
    ["CF 优选 IP 更新", cfg.optimize_ip_time || "未运行", `php ${rootPath}think opiptask`],
    ["域名到期提醒检测", cfg.domain_expire_time || "未运行", `php ${rootPath}think expirenotice`],
  ]

  const webCronUrl = `${siteurl}/cron?key=${cronKey}`

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader title="计划任务配置" description="配置系统定时触发方式与各自动化后台任务运行心跳监控" />

      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Clock className="size-4" /> 执行方式</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>计划任务类型</Label>
                <NativeSelect value={cronType} onChange={(e) => setCronType(e.target.value)}>
                  <option value="0">系统 Crontab 命令行执行（推荐）</option>
                  <option value="1">URL 定时访问触发</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5">
                <Label>URL 访问密钥 (cron_key)</Label>
                <Input value={cronKey} onChange={(e) => setCronKey(e.target.value)} className="font-mono" placeholder="留空或自定义随机密钥" />
              </div>
            </div>
            {cronType === "1" && (
              <div className="space-y-1.5">
                <Label>定时访问 URL（每分钟访问一次）</Label>
                <div className="flex gap-2">
                  <Input readOnly value={webCronUrl} className="font-mono text-xs" />
                  <CopyButton text={webCronUrl} variant="outline" size="sm" label="复制" />
                </div>
              </div>
            )}
            <Button type="submit" disabled={saving}><Save className="size-4" /> 保存配置</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><Terminal className="size-4" /> 各子任务心跳与 CLI 命令</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {tasks.map(([name, time, cmd]) => (
            <div key={name} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border p-3">
              <div>
                <div className="text-sm font-medium">{name}</div>
                <div className="text-xs text-muted-foreground font-mono mt-0.5">{cmd}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Badge variant={time !== "未运行" ? "success" : "secondary"}>{time}</Badge>
                <CopyButton text={cmd} variant="outline" size="icon-xs" />
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}

/* 2. 登录安全设置 */
export function LoginSetPage() {
  const { props } = useApp()
  const [vcode, setVcode] = React.useState(String(props.config?.vcode ?? "1"))
  const [saving, setSaving] = React.useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm("/system/set", { vcode })
      if (res.code === 0) toast.success("登录设置已保存")
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5 max-w-xl">
      <PageHeader title="登录安全设置" description="配置后台登录页图形验证码校验策略" />
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Shield className="size-4" /> 登录防护</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="space-y-1.5">
              <Label>登录图形验证码</Label>
              <NativeSelect value={vcode} onChange={(e) => setVcode(e.target.value)}>
                <option value="1">开启（推荐）</option>
                <option value="0">关闭</option>
              </NativeSelect>
            </div>
            <Button type="submit" disabled={saving}><Save className="size-4" /> 保存配置</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/* 3. 通知设置（6 渠道完整配置 + 测试发送） */
export function NoticeSetPage() {
  const { props } = useApp()
  const cfg = props.config || {}
  const [form, setForm] = React.useState<Record<string, string>>({
    mail_type: cfg.mail_type || "0",
    mail_smtp: cfg.mail_smtp || "",
    mail_port: cfg.mail_port || "465",
    mail_name: cfg.mail_name || "",
    mail_pwd: cfg.mail_pwd || "",
    mail_apiuser: cfg.mail_apiuser || "",
    mail_apikey: cfg.mail_apikey || "",
    mail_recv: cfg.mail_recv || "",
    wechat_apptoken: cfg.wechat_apptoken || "",
    wechat_appuid: cfg.wechat_appuid || "",
    tgbot_token: cfg.tgbot_token || "",
    tgbot_chatid: cfg.tgbot_chatid || "",
    tgbot_topicid: cfg.tgbot_topicid || "",
    tgbot_url: cfg.tgbot_url || "",
    tgbot_proxy: cfg.tgbot_proxy || "0",
    qqbot_appid: cfg.qqbot_appid || "",
    qqbot_appsecret: cfg.qqbot_appsecret || "",
    webhook_url: cfg.webhook_url || "",
    webhook_user: cfg.webhook_user || "",
    custom_webhook_url: cfg.custom_webhook_url || "",
    custom_webhook_method: cfg.custom_webhook_method || "POST",
    custom_webhook_content_type: cfg.custom_webhook_content_type || "application/json",
    custom_webhook_headers: cfg.custom_webhook_headers || "",
    custom_webhook_body: cfg.custom_webhook_body || '{"title":"{title}","content":"{content}"}',
    custom_webhook_content_format: cfg.custom_webhook_content_format || "html",
  })
  const [saving, setSaving] = React.useState(false)

  const saveFields = async (keys: string[]) => {
    setSaving(true)
    try {
      const data: Record<string, string> = {}
      keys.forEach((k) => { data[k] = form[k] ?? "" })
      const res = await postForm("/system/set", data)
      if (res.code === 0) toast.success("配置已保存")
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  const runTest = async (url: string, label: string) => {
    const t = toast.loading(`正在发送${label}测试消息...`)
    const res = await getJson(url)
    toast.dismiss(t)
    if (res.code === 0) toast.success(res.msg || `${label}测试发送成功`)
    else toast.error(res.msg || `${label}测试失败`)
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <PageHeader title="消息通知设置" description="统一配置邮件、Telegram、微信、QQ、群机器人与自定义 Webhook 通知通道（复用于容灾、SSL、到期提醒与 MCP 告警）" />

      <Tabs defaultValue="mail">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="mail">邮件通知</TabsTrigger>
          <TabsTrigger value="tg">Telegram Bot</TabsTrigger>
          <TabsTrigger value="wechat">微信公众号</TabsTrigger>
          <TabsTrigger value="webhook">群机器人</TabsTrigger>
          <TabsTrigger value="custom">自定义 Webhook</TabsTrigger>
          <TabsTrigger value="qqbot">QQ Bot</TabsTrigger>
        </TabsList>

        <TabsContent value="mail">
          <Card>
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><Bell className="size-4" /> SMTP / API 邮件发送</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>发信模式</Label>
                  <NativeSelect value={form.mail_type} onChange={(e) => setForm({ ...form, mail_type: e.target.value })}>
                    <option value="0">SMTP 发信</option>
                    <option value="1">SendCloud API</option>
                    <option value="2">阿里云邮件推送</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5"><Label>收件邮箱（留空默认发信邮箱）</Label><Input value={form.mail_recv} onChange={(e) => setForm({ ...form, mail_recv: e.target.value })} /></div>
              </div>
              {form.mail_type === "0" ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>SMTP 服务器</Label><Input value={form.mail_smtp} onChange={(e) => setForm({ ...form, mail_smtp: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label>SMTP 端口</Label><Input value={form.mail_port} onChange={(e) => setForm({ ...form, mail_port: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label>发信邮箱账号</Label><Input value={form.mail_name} onChange={(e) => setForm({ ...form, mail_name: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label>邮箱密码 / 授权码</Label><Input type="password" value={form.mail_pwd} onChange={(e) => setForm({ ...form, mail_pwd: e.target.value })} /></div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5"><Label>API User / AccessKey</Label><Input value={form.mail_apiuser} onChange={(e) => setForm({ ...form, mail_apiuser: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label>API Key / Secret</Label><Input type="password" value={form.mail_apikey} onChange={(e) => setForm({ ...form, mail_apikey: e.target.value })} /></div>
                  <div className="space-y-1.5"><Label>发信地址</Label><Input value={form.mail_name} onChange={(e) => setForm({ ...form, mail_name: e.target.value })} /></div>
                </div>
              )}
              <div className="flex gap-2">
                <Button disabled={saving} onClick={() => saveFields(["mail_type", "mail_smtp", "mail_port", "mail_name", "mail_pwd", "mail_apiuser", "mail_apikey", "mail_recv"])}><Save className="size-4" /> 保存</Button>
                <Button variant="outline" onClick={() => runTest("/system/mailtest", "邮件")}><Send className="size-4" /> 发送测试邮件</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="tg">
          <Card>
            <CardHeader><CardTitle className="text-base">Telegram Bot 通知</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>Bot Token</Label><Input value={form.tgbot_token} onChange={(e) => setForm({ ...form, tgbot_token: e.target.value })} className="font-mono" /></div>
                <div className="space-y-1.5"><Label>Chat ID</Label><Input value={form.tgbot_chatid} onChange={(e) => setForm({ ...form, tgbot_chatid: e.target.value })} className="font-mono" /></div>
                <div className="space-y-1.5"><Label>Topic ID（群组话题选填）</Label><Input value={form.tgbot_topicid} onChange={(e) => setForm({ ...form, tgbot_topicid: e.target.value })} /></div>
                <div className="space-y-1.5"><Label>反代 API 地址（选填）</Label><Input value={form.tgbot_url} onChange={(e) => setForm({ ...form, tgbot_url: e.target.value })} placeholder="https://api.telegram.org" /></div>
              </div>
              <div className="space-y-1.5 max-w-xs">
                <Label>使用系统代理</Label>
                <NativeSelect value={form.tgbot_proxy} onChange={(e) => setForm({ ...form, tgbot_proxy: e.target.value })}>
                  <option value="0">否</option>
                  <option value="1">是</option>
                </NativeSelect>
              </div>
              <div className="flex gap-2">
                <Button disabled={saving} onClick={() => saveFields(["tgbot_token", "tgbot_chatid", "tgbot_topicid", "tgbot_url", "tgbot_proxy"])}><Save className="size-4" /> 保存</Button>
                <Button variant="outline" onClick={() => runTest("/system/tgbottest", "Telegram")}><Send className="size-4" /> 发送测试</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="wechat">
          <Card>
            <CardHeader><CardTitle className="text-base">WxPusher 微信公众号推送</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>AppToken</Label><Input value={form.wechat_apptoken} onChange={(e) => setForm({ ...form, wechat_apptoken: e.target.value })} className="font-mono" /></div>
                <div className="space-y-1.5"><Label>UID</Label><Input value={form.wechat_appuid} onChange={(e) => setForm({ ...form, wechat_appuid: e.target.value })} className="font-mono" /></div>
              </div>
              <Button disabled={saving} onClick={() => saveFields(["wechat_apptoken", "wechat_appuid"])}><Save className="size-4" /> 保存</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="webhook">
          <Card>
            <CardHeader><CardTitle className="text-base">企业微信 / 钉钉 / 飞书群机器人</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5"><Label>Webhook URL</Label><Input value={form.webhook_url} onChange={(e) => setForm({ ...form, webhook_url: e.target.value })} className="font-mono text-xs" /></div>
              <div className="space-y-1.5"><Label>@提醒手机号（可选，填 all 提醒全体）</Label><Input value={form.webhook_user} onChange={(e) => setForm({ ...form, webhook_user: e.target.value })} /></div>
              <div className="flex gap-2">
                <Button disabled={saving} onClick={() => saveFields(["webhook_url", "webhook_user"])}><Save className="size-4" /> 保存</Button>
                <Button variant="outline" onClick={() => runTest("/system/webhooktest", "群机器人")}><Send className="size-4" /> 发送测试</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="custom">
          <Card>
            <CardHeader><CardTitle className="text-base">自定义 Webhook</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5"><Label>Webhook URL</Label><Input value={form.custom_webhook_url} onChange={(e) => setForm({ ...form, custom_webhook_url: e.target.value })} className="font-mono text-xs" /></div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label>请求方式</Label>
                  <NativeSelect value={form.custom_webhook_method} onChange={(e) => setForm({ ...form, custom_webhook_method: e.target.value })}>
                    <option value="POST">POST</option><option value="GET">GET</option><option value="PUT">PUT</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>Content-Type</Label>
                  <NativeSelect value={form.custom_webhook_content_type} onChange={(e) => setForm({ ...form, custom_webhook_content_type: e.target.value })}>
                    <option value="application/json">application/json</option>
                    <option value="application/x-www-form-urlencoded">application/x-www-form-urlencoded</option>
                  </NativeSelect>
                </div>
                <div className="space-y-1.5">
                  <Label>内容格式</Label>
                  <NativeSelect value={form.custom_webhook_content_format} onChange={(e) => setForm({ ...form, custom_webhook_content_format: e.target.value })}>
                    <option value="html">HTML</option><option value="markdown">Markdown</option><option value="text">纯文本</option>
                  </NativeSelect>
                </div>
              </div>
              <div className="space-y-1.5"><Label>自定义请求头（每行 Header: Value）</Label><Textarea rows={3} value={form.custom_webhook_headers} onChange={(e) => setForm({ ...form, custom_webhook_headers: e.target.value })} className="font-mono text-xs" /></div>
              <div className="space-y-1.5"><Label>请求体模板（支持 {"{title}"} 与 {"{content}"} 变量）</Label><Textarea rows={4} value={form.custom_webhook_body} onChange={(e) => setForm({ ...form, custom_webhook_body: e.target.value })} className="font-mono text-xs" /></div>
              <div className="flex gap-2">
                <Button disabled={saving} onClick={() => saveFields(["custom_webhook_url", "custom_webhook_method", "custom_webhook_content_type", "custom_webhook_headers", "custom_webhook_body", "custom_webhook_content_format"])}><Save className="size-4" /> 保存</Button>
                <Button variant="outline" onClick={() => runTest("/system/customwebhooktest", "自定义Webhook")}><Send className="size-4" /> 发送测试</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="qqbot">
          <Card>
            <CardHeader><CardTitle className="text-base">QQ 官方机器人</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5"><Label>AppID</Label><Input value={form.qqbot_appid} onChange={(e) => setForm({ ...form, qqbot_appid: e.target.value })} className="font-mono" /></div>
                <div className="space-y-1.5"><Label>AppSecret</Label><Input type="password" value={form.qqbot_appsecret} onChange={(e) => setForm({ ...form, qqbot_appsecret: e.target.value })} className="font-mono" /></div>
              </div>
              {props.qqbot_webhook && (
                <div className="space-y-1.5">
                  <Label>回调 Webhook 地址</Label>
                  <div className="flex gap-2">
                    <Input readOnly value={props.qqbot_webhook} className="font-mono text-xs" />
                    <CopyButton text={props.qqbot_webhook} variant="outline" size="sm" label="复制" />
                  </div>
                </div>
              )}
              <Button disabled={saving} onClick={() => saveFields(["qqbot_appid", "qqbot_appsecret"])}><Save className="size-4" /> 保存</Button>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}

/* 4. 代理设置 */
export function ProxySetPage() {
  const { props } = useApp()
  const cfg = props.config || {}
  const [form, setForm] = React.useState({
    proxy_server: cfg.proxy_server || "",
    proxy_port: cfg.proxy_port || "",
    proxy_user: cfg.proxy_user || "",
    proxy_pwd: cfg.proxy_pwd || "",
    proxy_type: cfg.proxy_type || "http",
  })
  const [saving, setSaving] = React.useState(false)
  const [testing, setTesting] = React.useState(false)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await postForm("/system/set", form)
      if (res.code === 0) toast.success("代理设置已保存")
      else toast.error(res.msg || "保存失败")
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async () => {
    setTesting(true)
    try {
      const res = await postForm("/system/proxytest", form)
      if (res.code === 0) toast.success(res.msg || "代理连接测试成功")
      else toast.error(res.msg || "代理连接失败")
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title="网络代理设置" description="为海外云平台 API 与 Telegram 通知提供 HTTP / SOCKS5 代理加速" />
      <Card>
        <CardHeader><CardTitle className="text-base flex items-center gap-2"><Globe className="size-4" /> 代理服务器</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5 sm:col-span-2"><Label>服务器 IP / 域名</Label><Input value={form.proxy_server} onChange={(e) => setForm({ ...form, proxy_server: e.target.value })} placeholder="127.0.0.1" /></div>
              <div className="space-y-1.5"><Label>端口</Label><Input value={form.proxy_port} onChange={(e) => setForm({ ...form, proxy_port: e.target.value })} placeholder="7890" /></div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>代理协议</Label>
                <NativeSelect value={form.proxy_type} onChange={(e) => setForm({ ...form, proxy_type: e.target.value })}>
                  <option value="http">HTTP</option>
                  <option value="https">HTTPS</option>
                  <option value="socks5">SOCKS5</option>
                  <option value="socks5h">SOCKS5H</option>
                </NativeSelect>
              </div>
              <div className="space-y-1.5"><Label>用户名（可选）</Label><Input value={form.proxy_user} onChange={(e) => setForm({ ...form, proxy_user: e.target.value })} /></div>
              <div className="space-y-1.5"><Label>密码（可选）</Label><Input type="password" value={form.proxy_pwd} onChange={(e) => setForm({ ...form, proxy_pwd: e.target.value })} /></div>
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={saving}><Save className="size-4" /> 保存代理</Button>
              <Button variant="outline" onClick={handleTest} disabled={testing}>{testing ? "测试中..." : "测试连通性"}</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

/* 5. 在线更新 */
export function UpdatePage() {
  const { props } = useApp()
  const [checking, setChecking] = React.useState(false)
  const [updating, setUpdating] = React.useState(false)
  const [info, setInfo] = React.useState<any | null>(null)

  const checkUpdate = async () => {
    setChecking(true)
    try {
      const res = await postForm("/system/checkupdate", {})
      if (res.code === 0) setInfo(res.data || res)
      else toast.error(res.msg || "检查更新失败")
    } finally {
      setChecking(false)
    }
  }

  const doUpdate = async () => {
    setUpdating(true)
    try {
      const res = await postForm("/system/doupdate", { mirror: props.use_mirror ? "1" : "0" })
      if (res.code === 0) toast.success(res.msg || "更新完成")
      else toast.error(res.msg || "更新失败")
    } finally {
      setUpdating(false)
    }
  }

  return (
    <div className="space-y-5 max-w-2xl">
      <PageHeader title="系统在线更新" description="检查上游版本发布信息与系统运行环境自检" />
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2"><CloudDownload className="size-4" /> 当前版本 v{props.current_version || "-"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Button onClick={checkUpdate} disabled={checking}>
              <RefreshCw className={`size-4 ${checking ? "animate-spin" : ""}`} /> {checking ? "检查中..." : "检查新版本"}
            </Button>
            {info?.has_update && (
              <Button variant="secondary" onClick={doUpdate} disabled={updating}>{updating ? "更新中..." : "立即更新"}</Button>
            )}
          </div>
          {info && (
            <Alert variant={info.has_update ? "info" : "success"}>
              <CheckCircle2 className="size-4" />
              <AlertTitle>{info.has_update ? `发现新版本 ${info.latest_version || ""}` : "当前已是最新版本"}</AlertTitle>
              {info.changelog && <AlertDescription className="whitespace-pre-wrap text-xs mt-1">{info.changelog}</AlertDescription>}
            </Alert>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
