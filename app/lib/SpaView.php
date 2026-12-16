<?php

declare(strict_types=1);

namespace app\lib;

use think\contract\TemplateHandlerInterface;
use think\view\driver\Think as ThinkDriver;

/**
 * React + shadcn/ui SPA 视图驱动
 * 无侵入接管 ThinkPHP View::fetch / view()，支持首屏直出与 X-SPA-Data 无刷新 JSON 导航。
 */
class SpaView implements TemplateHandlerInterface
{
    protected array $config = [];
    protected ?ThinkDriver $fallback = null;
    protected static ?array $manifestCache = null;

    public function __construct(array $config = [])
    {
        $this->config = $config;
    }

    protected function getFallback(): ThinkDriver
    {
        if ($this->fallback === null) {
            $this->fallback = new ThinkDriver(app(), $this->config);
        }
        return $this->fallback;
    }

    public function exists(string $template): bool
    {
        return true;
    }

    public function config(array $config): void
    {
        $this->config = array_merge($this->config, $config);
        if ($this->fallback !== null) {
            $this->fallback->config($config);
        }
    }

    public function getConfig(string $name)
    {
        return $this->config[$name] ?? null;
    }

    public function display(string $content, array $data = []): void
    {
        $this->getFallback()->display($content, $data);
    }

    public function fetch(string $template, array $data = []): void
    {
        $request = app()->request;

        // 显式要求旧版模板或构建产物缺失时回退原生 Think 模板引擎
        $manifest = $this->readManifest();
        if ($request->param('_legacy') === '1' || $manifest === null) {
            $this->getFallback()->fetch($template, $data);
            return;
        }

        $page = $this->resolvePageName($template, $request);
        $props = $this->buildProps($page, $data, $request);
        $shared = $this->buildShared($request);

        $payload = [
            'page' => $page,
            'path' => $request->url(),
            'props' => $props,
            'shared' => $shared,
        ];

        $jsonFlags = JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE;

        if ($request->header('X-SPA-Data') === '1') {
            echo json_encode($payload, $jsonFlags);
            return;
        }

        $safeJson = json_encode(
            $payload,
            $jsonFlags | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
        );

        echo $this->renderShellHtml($manifest, $safeJson ?: '{}', $page);
    }

    protected function resolvePageName(string $template, $request): string
    {
        $normalized = str_replace('\\', '/', trim($template));
        if (str_contains($normalized, 'dispatch_jump')) {
            return 'dispatch_jump';
        }
        if ($normalized !== '') {
            $normalized = preg_replace('/\.html$/i', '', $normalized);
            if (str_contains($normalized, '/view/')) {
                $parts = explode('/view/', $normalized, 2);
                return strtolower(trim($parts[1], '/'));
            }
            if (str_contains($normalized, '/')) {
                return strtolower(trim($normalized, '/'));
            }
            $ctrl = strtolower((string)$request->controller(true));
            return $ctrl . '/' . strtolower($normalized);
        }

        $ctrl = strtolower((string)$request->controller(true));
        $act = strtolower((string)$request->action(true));
        return $ctrl . '/' . $act;
    }

    protected function buildShared($request): array
    {
        $rawUser = $request->user ?? null;
        $safeUser = null;
        if (is_array($rawUser)) {
            $safeUser = [
                'id' => isset($rawUser['id']) ? (int)$rawUser['id'] : 0,
                'username' => (string)($rawUser['username'] ?? ($rawUser['name'] ?? '')),
                'type' => (string)($rawUser['type'] ?? 'user'),
                'level' => isset($rawUser['level']) ? (int)$rawUser['level'] : 0,
                'regtime' => (string)($rawUser['regtime'] ?? ''),
                'totp_open' => isset($rawUser['totp_open']) ? (int)$rawUser['totp_open'] : 0,
                'permission' => is_array($rawUser['permission'] ?? null) ? array_values($rawUser['permission']) : [],
                'domain_id' => ($rawUser['type'] ?? '') === 'domain' ? (int)($rawUser['id'] ?? 0) : 0,
            ];
        }

        $isSqlite = false;
        try {
            $isSqlite = function_exists('is_sqlite') ? (bool)is_sqlite() : DbHelper::isSqlite();
        } catch (\Throwable $e) {
            $isSqlite = false;
        }

        return [
            'islogin' => (bool)($request->islogin ?? false),
            'user' => $safeUser,
            'is_sqlite' => $isSqlite,
            'version' => (string)config('app.version', ''),
            'root_path' => app()->getRootPath(),
            'site_url' => $request->root(true),
        ];
    }

    protected function buildProps(string $page, array $data, $request): array
    {
        $props = $this->sanitizeValue($data);
        if (!is_array($props)) {
            $props = [];
        }

        // 清理公共但已放入 shared 的字段或敏感用户字段
        unset($props['skin'], $props['islogin']);
        if (isset($props['user']) && is_array($props['user'])) {
            unset($props['user']['password'], $props['user']['totp_secret'], $props['user']['apikey']);
        }

        // 补充原模板中直接通过 config_get() 读取的页面配置项
        $extraConfig = $this->getPageConfigs($page, $request);
        if (!empty($extraConfig)) {
            $props['config'] = array_merge(is_array($props['config'] ?? null) ? $props['config'] : [], $extraConfig);
        }

        // 高频本地列表页首屏预注入第一页数据，消除二次 RTT 瀑布
        $initialList = $this->preloadPageList($page, $request);
        if ($initialList !== null) {
            $props['initialList'] = $initialList;
        }

        return $props;
    }

    protected function preloadPageList(string $page, $request): ?array
    {
        if (empty($request->islogin) || !is_array($request->user)) {
            return null;
        }
        $isAdmin = (int)($request->user['level'] ?? 0) === 2;
        try {
            if ($page === 'domain/domain') {
                $q = \think\facade\Db::name('domain')->alias('A')->join('account B', 'A.aid = B.id');
                if (!$isAdmin) {
                    $q->where('A.is_hide', 0)->where('A.name', 'in', $request->user['permission'] ?? []);
                }
                $total = (int)$q->count();
                $rows = $q->fieldRaw('A.*,B.type,B.remark aremark')->order('A.id', 'desc')->limit(0, 15)->select()->toArray();
                $cats = \think\facade\Db::name('domain_category')->column('name', 'id');
                foreach ($rows as &$r) {
                    $cfg = DnsHelper::$dns_config[$r['type']] ?? null;
                    $r['typename'] = $cfg['name'] ?? ($r['type'] ?: '未知');
                    $r['icon'] = $cfg['icon'] ?? '';
                    $r['category_name'] = $cats[$r['cid']] ?? '';
                    $r['is_mcp_lock'] = (int)($r['is_mcp_lock'] ?? 0);
                }
                return ['total' => $total, 'rows' => $rows];
            }
            if ($page === 'domain/account' && $isAdmin) {
                $kw = trim((string)$request->get('kw', ''));
                $q = \think\facade\Db::name('account');
                if ($kw !== '') {
                    $q->whereLike('name|remark', '%' . $kw . '%');
                }
                $total = (int)$q->count();
                $rows = $q->order('id', 'desc')->limit(0, 15)->select()->toArray();
                foreach ($rows as &$r) {
                    $cfg = DnsHelper::$dns_config[$r['type']] ?? null;
                    $r['typename'] = $cfg['name'] ?? ($r['type'] ?: '未知');
                    $r['icon'] = $cfg['icon'] ?? '';
                }
                return ['total' => $total, 'rows' => $rows];
            }
            if ($page === 'domain/category' && $isAdmin) {
                $total = (int)\think\facade\Db::name('domain_category')->count();
                $rows = \think\facade\Db::name('domain_category')->order('id', 'desc')->limit(0, 15)->select()->toArray();
                $counts = \think\facade\Db::name('domain')->group('cid')->column('COUNT(*)', 'cid');
                foreach ($rows as &$r) {
                    $r['domain_count'] = (int)($counts[$r['id']] ?? 0);
                }
                return ['total' => $total, 'rows' => $rows];
            }
            if ($page === 'user/user' && $isAdmin) {
                $total = (int)\think\facade\Db::name('user')->count();
                $rows = \think\facade\Db::name('user')->withoutField('password,totp_secret')->order('id', 'desc')->limit(0, 15)->select()->toArray();
                foreach ($rows as &$r) {
                    $r['permission'] = !empty($r['permission']) ? explode(',', (string)$r['permission']) : [];
                }
                return ['total' => $total, 'rows' => $rows];
            }
            if ($page === 'user/log') {
                $q = \think\facade\Db::name('log');
                if (!$isAdmin) {
                    if (($request->user['type'] ?? '') === 'domain') {
                        $q->where('domain', $request->user['name'] ?? '');
                    } else {
                        $q->where('uid', (int)($request->user['id'] ?? 0));
                    }
                }
                $total = (int)$q->count();
                $rows = $q->order('id', 'desc')->limit(0, 20)->select()->toArray();
                return ['total' => $total, 'rows' => $rows];
            }
            if ($page === 'mcp/mcptokens' && \app\lib\mcp\TokenManager::ensureTable()) {
                $q = \think\facade\Db::name('mcp_token')->alias('T')->leftJoin('user U', 'T.uid = U.id');
                if (!$isAdmin) {
                    $q->where('T.uid', (int)($request->user['id'] ?? 0));
                }
                $total = (int)$q->count();
                $rows = $q->fieldRaw('T.id,T.uid,T.name,T.token_prefix,T.readonly,T.allowed_tools,T.ip_whitelist,T.status,T.expire_time,T.last_used_at,T.use_count,T.addtime,U.username')
                    ->order('T.id', 'desc')->limit(0, 15)->select()->toArray();
                foreach ($rows as &$r) {
                    $r['allowed_tools'] = !empty($r['allowed_tools']) ? (json_decode((string)$r['allowed_tools'], true) ?: []) : [];
                }
                return ['total' => $total, 'rows' => $rows];
            }
            if ($page === 'mcp/mcpaudit' && \app\lib\mcp\AuditLogger::ensureTable()) {
                $q = \think\facade\Db::name('mcp_log');
                if (!$isAdmin) {
                    $q->where('uid', (int)($request->user['id'] ?? 0));
                }
                $total = (int)$q->count();
                $rows = $q->order('id', 'desc')->limit(0, 20)->select()->toArray();
                return ['total' => $total, 'rows' => $rows];
            }
        } catch (\Throwable $e) {
            return null;
        }
        return null;
    }

    protected function getPageConfigs(string $page, $request): array
    {
        if ($page === 'auth/login') {
            return ['vcode' => (string)config_get('vcode', '1')];
        }

        $isAdmin = !empty($request->islogin) && isset($request->user['level']) && (int)$request->user['level'] === 2;
        if (!$isAdmin) {
            return [];
        }

        $map = [
            'cert/certset' => [
                'cert_renewdays' => '7',
                'deploy_hour_start' => '0',
                'deploy_hour_end' => '23',
                'cert_notice_mail' => '0',
                'cert_notice_wxtpl' => '0',
                'cert_notice_tgbot' => '0',
                'cert_notice_qqbot' => '0',
                'cert_notice_webhook' => '0',
                'cert_notice_custom_webhook' => '0',
            ],
            'dmonitor/overview' => [
                'notice_mail' => '0',
                'notice_wxtpl' => '0',
                'notice_tgbot' => '0',
                'notice_qqbot' => '0',
                'notice_webhook' => '0',
                'notice_custom_webhook' => '0',
            ],
            'domain/expire_notice' => [
                'expire_noticedays' => '',
                'expire_notice_mail' => '0',
                'expire_notice_wxtpl' => '0',
                'expire_notice_tgbot' => '0',
                'expire_notice_qqbot' => '0',
                'expire_notice_webhook' => '0',
                'expire_notice_custom_webhook' => '0',
            ],
            'optimizeip/opipform' => [
                'optimize_ip_api' => '0',
            ],
            'optimizeip/opipset' => [
                'optimize_ip_api' => '0',
                'optimize_ip_key' => 'o1zrmHAF',
                'optimize_ip_min' => '30',
                'optimize_ip_proxy' => '',
            ],
            'system/cronset' => [
                'cron_type' => '0',
                'cron_key' => '',
                'schedule_time' => ['未运行', true],
                'certtask_time' => ['未运行', true],
                'certdeploy_time' => ['未运行', true],
                'optimize_ip_time' => ['未运行', true],
                'domain_expire_time' => ['未运行', true],
            ],
            'system/loginset' => [
                'vcode' => '1',
            ],
            'system/noticeset' => [
                'mail_type' => '0',
                'mail_smtp' => '',
                'mail_port' => '',
                'mail_name' => '',
                'mail_pwd' => '',
                'mail_apiuser' => '',
                'mail_apikey' => '',
                'mail_recv' => '',
                'wechat_apptoken' => '',
                'wechat_appuid' => '',
                'tgbot_token' => '',
                'tgbot_chatid' => '',
                'tgbot_topicid' => '',
                'tgbot_url' => '',
                'tgbot_proxy' => '0',
                'qqbot_appid' => '',
                'qqbot_appsecret' => '',
                'webhook_url' => '',
                'webhook_user' => '',
                'custom_webhook_url' => '',
                'custom_webhook_method' => 'POST',
                'custom_webhook_content_type' => 'application/json',
                'custom_webhook_headers' => '',
                'custom_webhook_body' => '{"title":"{title}","content":"{content}"}',
                'custom_webhook_content_format' => 'html',
            ],
            'system/proxyset' => [
                'proxy_server' => '',
                'proxy_port' => '',
                'proxy_user' => '',
                'proxy_pwd' => '',
                'proxy_type' => 'http',
            ],
        ];

        if (!isset($map[$page])) {
            return [];
        }

        $result = [];
        foreach ($map[$page] as $key => $spec) {
            if (is_array($spec)) {
                $val = config_get($key, $spec[0], (bool)$spec[1]);
            } else {
                $val = config_get($key, $spec);
            }
            $result[$key] = $val === null ? '' : (string)$val;
        }
        return $result;
    }

    protected function sanitizeValue($value)
    {
        if (is_null($value) || is_scalar($value)) {
            return $value;
        }
        if (is_array($value)) {
            $out = [];
            foreach ($value as $k => $v) {
                $out[$k] = $this->sanitizeValue($v);
            }
            return $out;
        }
        if (is_object($value)) {
            if (method_exists($value, 'toArray')) {
                return $this->sanitizeValue($value->toArray());
            }
            if ($value instanceof \JsonSerializable) {
                return $this->sanitizeValue($value->jsonSerialize());
            }
            return null;
        }
        return null;
    }

    protected function readManifest(): ?array
    {
        if (self::$manifestCache !== null) {
            return self::$manifestCache;
        }
        $paths = [
            public_path() . 'static/app/.vite/manifest.json',
            public_path() . 'static/app/manifest.json',
        ];
        foreach ($paths as $path) {
            if (is_file($path)) {
                $decoded = json_decode((string)file_get_contents($path), true);
                if (is_array($decoded)) {
                    self::$manifestCache = $decoded;
                    return $decoded;
                }
            }
        }
        return null;
    }

    protected function renderShellHtml(array $manifest, string $safeJson, string $page = ''): string
    {
        $entry = $manifest['src/main.tsx'] ?? reset($manifest);
        $jsFile = is_array($entry) && !empty($entry['file']) ? '/static/app/' . ltrim($entry['file'], '/') : '';
        $cssFiles = [];
        if (is_array($entry) && !empty($entry['css']) && is_array($entry['css'])) {
            foreach ($entry['css'] as $css) {
                $cssFiles[] = '/static/app/' . ltrim((string)$css, '/');
            }
        }

        $cssTags = '';
        foreach ($cssFiles as $href) {
            $cssTags .= '  <link rel="stylesheet" href="' . htmlspecialchars($href, ENT_QUOTES, 'UTF-8') . "\" />\n";
        }

        $preloadSet = [];
        $collectPreloads = function (string $key) use (&$collectPreloads, &$preloadSet, $manifest) {
            if (!isset($manifest[$key]) || !is_array($manifest[$key])) {
                return;
            }
            $node = $manifest[$key];
            if (!empty($node['file'])) {
                $href = '/static/app/' . ltrim((string)$node['file'], '/');
                $preloadSet[$href] = true;
            }
            if (!empty($node['imports']) && is_array($node['imports'])) {
                foreach ($node['imports'] as $imp) {
                    if (!isset($preloadSet['__seen:' . $imp])) {
                        $preloadSet['__seen:' . $imp] = true;
                        $collectPreloads((string)$imp);
                    }
                }
            }
        };

        if (is_array($entry) && !empty($entry['imports']) && is_array($entry['imports'])) {
            foreach ($entry['imports'] as $impKey) {
                $collectPreloads((string)$impKey);
            }
        }

        // 按当前首屏页面预加载对应异步 chunk，彻底消除懒加载二次往返
        $pageEntryMap = [
            'auth/login' => 'src/pages/auth/LoginPage.tsx',
            'install/index' => 'src/pages/misc/InstallPage.tsx',
            'index/index' => 'src/pages/dashboard/DashboardPage.tsx',
            'index/setpwd' => 'src/pages/auth/SetPwdPage.tsx',
            'domain/domain' => 'src/pages/domain/DomainListPage.tsx',
            'domain/domain_add' => 'src/pages/domain/DomainAddPage.tsx',
            'domain/health' => 'src/pages/domain/DomainHealthPage.tsx',
            'domain/record' => 'src/pages/domain/RecordPage.tsx',
            'domain/qingcloud' => 'src/pages/domain/RecordPage.tsx',
            'domain/snapshots' => 'src/pages/domain/RecordSnapshotsPage.tsx',
            'domain/record_sync' => 'src/pages/domain/RecordSyncPage.tsx',
            'domain/account' => 'src/pages/domain/AccountPage.tsx',
            'domain/account_add' => 'src/pages/domain/AccountPage.tsx',
            'mcp/mcpconfig' => 'src/pages/mcp/McpPages.tsx',
            'mcp/mcptokens' => 'src/pages/mcp/McpPages.tsx',
            'mcp/mcpaudit' => 'src/pages/mcp/McpPages.tsx',
            'user/user' => 'src/pages/user/UserPages.tsx',
            'user/log' => 'src/pages/user/UserPages.tsx',
        ];
        if (!in_array($page, ['auth/login', 'install/index'], true)) {
            $collectPreloads('src/components/layout/AppShell.tsx');
        }
        if (isset($pageEntryMap[$page])) {
            $collectPreloads($pageEntryMap[$page]);
        }

        $preloadTags = '';
        foreach (array_keys($preloadSet) as $href) {
            if (str_starts_with($href, '__seen:') || $href === $jsFile) {
                continue;
            }
            $preloadTags .= '  <link rel="modulepreload" href="' . htmlspecialchars($href, ENT_QUOTES, 'UTF-8') . "\" />\n";
        }
        $jsTag = $jsFile !== ''
            ? '  <script type="module" src="' . htmlspecialchars($jsFile, ENT_QUOTES, 'UTF-8') . "\"></script>\n"
            : '';

        return <<<HTML
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="renderer" content="webkit" />
  <title>聚合DNS管理系统</title>
  <link rel="icon" href="/favicon.ico" />
  <script>(function(){try{var m=localStorage.getItem('dnsmgr_theme')||'system';var d=m==='dark'||(m==='system'&&window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(d){document.documentElement.classList.add('dark');document.documentElement.setAttribute('data-theme','dark');}else{document.documentElement.classList.remove('dark');document.documentElement.setAttribute('data-theme','light');}}catch(e){}})();</script>
{$cssTags}{$preloadTags}</head>
<body class="min-h-screen bg-background text-foreground antialiased">
  <div id="root"></div>
  <script id="dnsmgr-initial-data" type="application/json">{$safeJson}</script>
{$jsTag}</body>
</html>
HTML;
    }
}
