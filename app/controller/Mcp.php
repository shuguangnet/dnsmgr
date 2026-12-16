<?php

namespace app\controller;

use app\BaseController;
use app\lib\mcp\AuditLogger;
use app\lib\mcp\McpServer;
use app\lib\mcp\TokenManager;
use app\lib\mcp\ToolRegistry;
use think\facade\Cache;
use think\facade\Db;
use think\facade\View;

class Mcp extends BaseController
{
    public function handle()
    {
        $origin = $this->request->header('origin', '');
        if ($origin !== '' && strcasecmp((string)parse_url($origin, PHP_URL_HOST), $this->request->host(true)) !== 0) {
            return $this->rpcError(-32000, 'Origin not allowed', 403);
        }

        if (!$this->request->isPost()) {
            return $this->rpcError(-32000, 'Method not allowed', 405)->header(['Allow' => 'POST']);
        }

        $body = $this->request->getContent();
        $server = new McpServer();
        $result = $server->handleBody($body);
        if ($result === null) {
            return response('', 202);
        }
        return json($result, 200, [], ['json_encode_param' => JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES]);
    }

    /**
     * MCP 接入配置与工具总览页
     */
    public function mcpconfig()
    {
        if (!checkPermission(1)) return $this->alert('error', '无权限');

        $isAdmin = intval($this->request->user['level'] ?? 0) === 2;
        $uid = intval($this->request->user['id'] ?? 0);
        $userRow = Db::name('user')->where('id', $uid)->withoutField('password,totp_secret')->find() ?: [];

        $stats = [
            'today_total' => 0,
            'today_write' => 0,
            'today_fail' => 0,
            'all_total' => 0,
        ];
        if (AuditLogger::ensureTable()) {
            $todayStart = date('Y-m-d 00:00:00');
            $q = Db::name('mcp_log');
            if (!$isAdmin) {
                $q->where('uid', $uid);
            }
            $row = $q->fieldRaw(
                "COUNT(*) AS all_total,
                SUM(CASE WHEN addtime >= ? THEN 1 ELSE 0 END) AS today_total,
                SUM(CASE WHEN addtime >= ? AND is_write = 1 THEN 1 ELSE 0 END) AS today_write,
                SUM(CASE WHEN addtime >= ? AND status = 0 THEN 1 ELSE 0 END) AS today_fail,
                SUM(CASE WHEN is_write = 1 THEN 1 ELSE 0 END) AS write_total",
                [$todayStart, $todayStart, $todayStart]
            )->find() ?: [];
            $stats['all_total'] = (int)($row['all_total'] ?? 0);
            $stats['today_total'] = (int)($row['today_total'] ?? 0);
            $stats['today_write'] = (int)($row['today_write'] ?? 0);
            $stats['today_fail'] = (int)($row['today_fail'] ?? 0);
            $stats['write_total'] = (int)($row['write_total'] ?? 0);
        }

        $registry = new ToolRegistry();
        $tools = $registry->getToolSummaryList();
        $mcpUrl = $this->request->root(true) . '/mcp';

        View::assign('isAdmin', $isAdmin);
        View::assign('mcpUrl', $mcpUrl);
        View::assign('stats', $stats);
        View::assign('tools', $tools);
        View::assign('userRow', $userRow);
        View::assign('mcpEnable', config_get('mcp_enable', '1'));
        View::assign('mcpReadonly', config_get('mcp_readonly', '0'));
        View::assign('mcpAuditRead', config_get('mcp_audit_read', '1'));
        View::assign('mcpAlertWrite', config_get('mcp_alert_write', '0'));
        View::assign('mcpAlertFail', config_get('mcp_alert_fail', '0'));
        View::assign('skillContent', $this->buildLightSkillMarkdown($mcpUrl));
        return view('mcp/mcpconfig');
    }

    /**
     * 保存 MCP 全局安全设置（仅管理员）
     */
    public function mcp_setting()
    {
        if (!checkPermission(2)) return json(['code' => -1, 'msg' => '无权限']);

        $mcpEnable = input('post.mcp_enable/d', 1) ? '1' : '0';
        $mcpReadonly = input('post.mcp_readonly/d', 0) ? '1' : '0';
        $mcpAuditRead = input('post.mcp_audit_read/d', 1) ? '1' : '0';
        $mcpAlertWrite = input('post.mcp_alert_write/d', 0) ? '1' : '0';
        $mcpAlertFail = input('post.mcp_alert_fail/d', 0) ? '1' : '0';

        config_set('mcp_enable', $mcpEnable);
        config_set('mcp_readonly', $mcpReadonly);
        config_set('mcp_audit_read', $mcpAuditRead);
        config_set('mcp_alert_write', $mcpAlertWrite);
        config_set('mcp_alert_fail', $mcpAlertFail);
        Cache::delete('configs');

        return json(['code' => 0, 'msg' => 'MCP 设置保存成功！']);
    }

    /**
     * 独立 MCP Token 管理页
     */
    public function mcptokens()
    {
        if (!checkPermission(1)) return $this->alert('error', '无权限');
        TokenManager::ensureTable();
        $isAdmin = intval($this->request->user['level'] ?? 0) === 2;
        $registry = new ToolRegistry();
        $tools = $registry->getToolSummaryList();
        $users = $isAdmin ? Db::name('user')->field('id,username,level,status')->order('id', 'asc')->select()->toArray() : [];

        View::assign('isAdmin', $isAdmin);
        View::assign('tools', $tools);
        View::assign('users', $users);
        View::assign('mcpUrl', $this->request->root(true) . '/mcp');
        return view('mcp/mcptokens');
    }

    public function mcp_token_data()
    {
        if (!checkPermission(1)) return json(['total' => 0, 'rows' => []]);
        if (!TokenManager::ensureTable()) return json(['total' => 0, 'rows' => []]);

        $isAdmin = intval($this->request->user['level'] ?? 0) === 2;
        $offset = max(0, input('post.offset/d', 0));
        $limit = input('post.limit/d', 20);
        if ($limit <= 0 || $limit > 200) $limit = 20;

        $select = Db::name('mcp_token')->alias('A')
            ->leftJoin('user B', 'A.uid = B.id')
            ->field('A.id,A.uid,B.username,A.name,A.token_prefix,A.readonly,A.allowed_tools,A.ip_whitelist,A.expire_time,A.status,A.use_count,A.last_used_at,A.last_ip,A.addtime');
        if (!$isAdmin) {
            $select->where('A.uid', intval($this->request->user['id']));
        }
        $total = $select->count();
        $rows = $select->order('A.id', 'desc')->limit($offset, $limit)->select()->toArray();
        foreach ($rows as &$r) {
            $r['allowed_tools_list'] = !empty($r['allowed_tools']) ? (json_decode((string)$r['allowed_tools'], true) ?: []) : [];
        }
        return json(['total' => $total, 'rows' => $rows]);
    }

    public function mcp_token_op()
    {
        if (!checkPermission(1)) return json(['code' => -1, 'msg' => '无权限']);
        if (!TokenManager::ensureTable()) return json(['code' => -1, 'msg' => 'Token 表初始化失败']);

        $isAdmin = intval($this->request->user['level'] ?? 0) === 2;
        $currentUid = intval($this->request->user['id']);
        $act = input('post.act', '', 'trim');

        if ($act === 'add') {
            $uid = $isAdmin ? input('post.uid/d', $currentUid) : $currentUid;
            if ($uid <= 0) $uid = $currentUid;
            $res = TokenManager::create($uid, [
                'name' => input('post.name', '', 'trim'),
                'readonly' => input('post.readonly/d', 0),
                'allowed_tools' => input('post.allowed_tools/a', []),
                'ip_whitelist' => input('post.ip_whitelist', '', 'trim'),
                'expire_time' => input('post.expire_time', '', 'trim'),
            ]);
            return json($res);
        }

        $id = input('post.id/d', 0);
        if ($id <= 0) return json(['code' => -1, 'msg' => '参数错误']);
        $row = Db::name('mcp_token')->where('id', $id)->find();
        if (!$row) return json(['code' => -1, 'msg' => 'Token 不存在']);
        if (!$isAdmin && intval($row['uid']) !== $currentUid) {
            return json(['code' => -1, 'msg' => '无权限操作他人的 Token']);
        }

        if ($act === 'status') {
            $status = input('post.status/d', 0) ? 1 : 0;
            Db::name('mcp_token')->where('id', $id)->update(['status' => $status]);
            return json(['code' => 0, 'msg' => $status ? '已启用 Token' : '已禁用 Token']);
        }
        if ($act === 'del') {
            Db::name('mcp_token')->where('id', $id)->delete();
            return json(['code' => 0, 'msg' => '已吊销并删除 Token']);
        }
        return json(['code' => -1, 'msg' => '不支持的操作']);
    }

    /**
     * MCP 自检测试
     */
    public function mcp_test()
    {
        if (!checkPermission(1)) return json(['code' => -1, 'msg' => '无权限']);

        if (config_get('mcp_enable', '1') == '0') {
            return json(['code' => -1, 'msg' => 'MCP 接口当前已关闭，请先开启后再测试']);
        }

        $uid = intval($this->request->user['id'] ?? 0);
        $userRow = Db::name('user')->where('id', $uid)->find();
        if (!$userRow || intval($userRow['is_api'] ?? 0) !== 1 || empty($userRow['apikey'])) {
            return json(['code' => -1, 'msg' => '当前账号尚未开启 API 权限或未设置 API 密钥，请先在“用户管理”中开启']);
        }

        $start = microtime(true);
        $server = new McpServer();
        $initRes = $server->handleBody(json_encode([
            'jsonrpc' => '2.0',
            'id' => 1,
            'method' => 'initialize',
            'params' => [
                'protocolVersion' => McpServer::SUPPORTED_VERSIONS[0],
                'clientInfo' => ['name' => 'dnsmgr-self-test', 'version' => '1.0'],
            ],
        ]));
        $listRes = $server->handleBody(json_encode([
            'jsonrpc' => '2.0',
            'id' => 2,
            'method' => 'tools/list',
            'params' => [],
        ]));
        $elapsed = max(0, (int)round((microtime(true) - $start) * 1000));

        if (!is_array($initRes) || isset($initRes['error']) || !is_array($listRes) || isset($listRes['error'])) {
            $err = $initRes['error']['message'] ?? ($listRes['error']['message'] ?? '未知错误');
            return json(['code' => -1, 'msg' => '自检失败：' . $err]);
        }

        $toolCount = count($listRes['result']['tools'] ?? []);
        $proto = $initRes['result']['protocolVersion'] ?? '';
        $readonlyTip = config_get('mcp_readonly', '0') == '1' ? '（当前处于全局只读保护模式）' : '';

        return json([
            'code' => 0,
            'msg' => "自检通过！协议版本 {$proto}，当前账号可用 {$toolCount} 个 MCP 工具，耗时 {$elapsed} ms{$readonlyTip}",
        ]);
    }

    /**
     * 下载配套轻量 SKILL.md
     */
    public function mcp_skill()
    {
        if (!checkPermission(1)) return $this->alert('error', '无权限');
        $mcpUrl = $this->request->root(true) . '/mcp';
        $content = $this->buildLightSkillMarkdown($mcpUrl);
        return response($content, 200, [
            'Content-Type' => 'text/markdown; charset=utf-8',
            'Content-Disposition' => 'attachment; filename="SKILL.md"',
        ]);
    }

    /**
     * MCP 审计日志页面
     */
    public function mcpaudit()
    {
        if (!checkPermission(1)) return $this->alert('error', '无权限');

        AuditLogger::ensureTable();
        $isAdmin = intval($this->request->user['level'] ?? 0) === 2;
        $registry = new ToolRegistry();
        $tools = $registry->getToolSummaryList();

        View::assign('isAdmin', $isAdmin);
        View::assign('tools', $tools);
        return view('mcp/mcpaudit');
    }

    /**
     * MCP 审计日志分页数据
     */
    public function mcp_audit_data()
    {
        if (!checkPermission(1)) return json(['total' => 0, 'rows' => []]);
        if (!AuditLogger::ensureTable()) return json(['total' => 0, 'rows' => []]);

        $isAdmin = intval($this->request->user['level'] ?? 0) === 2;
        $uid = input('post.uid', null, 'trim');
        $tool = input('post.tool', null, 'trim');
        $isWrite = input('post.is_write', null, 'trim');
        $status = input('post.status', null, 'trim');
        $kw = input('post.kw', null, 'trim');
        $offset = max(0, input('post.offset/d', 0));
        $limit = input('post.limit/d', 20);
        if ($limit <= 0 || $limit > 200) {
            $limit = 20;
        }

        $select = Db::name('mcp_log');
        if (!$isAdmin) {
            $select->where('uid', intval($this->request->user['id']));
        } elseif (!isNullOrEmpty($uid) && ctype_digit((string)$uid)) {
            $select->where('uid', intval($uid));
        }
        if (!isNullOrEmpty($tool)) {
            $select->where('tool', $tool);
        }
        if ($isWrite === '0' || $isWrite === '1') {
            $select->where('is_write', intval($isWrite));
        }
        if ($status === '0' || $status === '1') {
            $select->where('status', intval($status));
        }
        if (!isNullOrEmpty($kw)) {
            $select->whereLike('method|tool|action|username|ip|request|response', '%' . $kw . '%');
        }

        $total = $select->count();
        $rows = $select->order('id', 'desc')->limit($offset, $limit)->select();

        return json(['total' => $total, 'rows' => $rows]);
    }

    /**
     * 清理历史 MCP 审计日志（仅管理员）
     */
    public function mcp_audit_clean()
    {
        if (!checkPermission(2)) return json(['code' => -1, 'msg' => '无权限']);
        if (!AuditLogger::ensureTable()) return json(['code' => -1, 'msg' => '审计日志表初始化失败']);

        $days = input('post.days/d', 30);
        if ($days <= 0) {
            $deleted = Db::name('mcp_log')->where('id', '>', 0)->delete();
            return json(['code' => 0, 'msg' => '已清空全部 MCP 审计日志（共 ' . $deleted . ' 条）']);
        }
        $before = date('Y-m-d H:i:s', time() - $days * 86400);
        $deleted = Db::name('mcp_log')->where('addtime', '<', $before)->delete();
        return json(['code' => 0, 'msg' => '已清理 ' . $days . ' 天前的 MCP 审计日志（共 ' . $deleted . ' 条）']);
    }

    private function buildLightSkillMarkdown(string $mcpUrl): string
    {
        return <<<MD
---
name: dnsmgr-mcp
description: 通过聚合DNS管理系统内置 MCP（{$mcpUrl}）安全管理多平台域名解析（阿里云、腾讯云、Cloudflare、Dynadot、Route53 等）、SSL 证书、容灾与定时切换。当用户要求查询/新增/修改/删除 DNS 记录、排查解析、管理域名账户或证书时触发。
---

# 聚合DNS管理系统 MCP 操作规范（轻量 Skill）

所有执行操作均通过已接入的 `dnsmgr` MCP 工具完成，无需手写 HTTP/签名脚本。

## 1. 标准执行流程（先查后改）

1. **查域名 ID**：先调用 `domain_query(action="list", kw="...")` 获取 `domain_id` 与域名类型（`type`）。
2. **查线路与现状**：变更解析前，先调用 `record_query(action="subdomain", domain_id=..., rr="...")` 或 `record_query(action="list", ...)` 确认现有记录、`RecordId`、线路与 TTL。
3. **高风险变更确认**：执行删除记录、批量修改、修改主站根域（`@` / `www`）、删账户或删任务前，先向用户简述变更前后差异并确认。
4. **执行与核验**：调用 `record_manage` 后，通过 `record_query(action="check", ...)` 或本地 `dig` 验证解析生效。

## 2. 常见平台避坑规则

- **同主机 CNAME 互斥**：同一主机名下不要让 `CNAME` 与 `A`/`AAAA`/`TXT` 冲突；切换类型时先改或先删旧记录。
- **Dynadot 域名**：
  - 仅支持使用 **Dynadot DNS** 托管解析的域名（若域名当前 NS 指向 Cloudflare/阿里云等第三方，系统会安全拦截，不可强制覆盖）；
  - 最低 TTL 为 `300` 秒，主域（`@`）最多 20 条、子域最多 100 条；支持显性/隐性 URL 转发，不支持记录级暂停/备注/`CAA`/`NS`/`ALIAS`。
- **Cloudflare 域名**：线路 `0` 为仅 DNS（灰云），`1` 为开启代理（橙云）。
- **新增域名账户前**：先调用 `list_provider_types(category="dns", type="<类型>")` 核对 `config` 必填字段，避免填错键名。

## 3. 安全与审计

- 所有 MCP 工具调用都会记录到系统「MCP 接口 → 审计日志」中并自动脱敏密钥。
- 若遇到「MCP 全局只读保护已拦截写操作」，提示用户前往面板「MCP 接口 → 接入与工具」按需关闭全局只读模式。
- 禁止在对话回复、提交记录或日志中回显明文 API Key / Secret / 私钥。
MD;
    }

    private function rpcError($code, $message, $httpCode)
    {
        return json([
            'jsonrpc' => '2.0',
            'id' => null,
            'error' => ['code' => $code, 'message' => $message],
        ])->code($httpCode);
    }
}
