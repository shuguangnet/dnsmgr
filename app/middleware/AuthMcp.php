<?php

declare (strict_types=1);

namespace app\middleware;

use app\lib\mcp\AuditLogger;
use think\facade\Db;

class AuthMcp
{
    public function handle($request, \Closure $next)
    {
        if (config_get('mcp_enable', '1') == '0') {
            AuditLogger::record([
                'uid' => 0,
                'method' => 'disabled',
                'is_write' => 0,
                'status' => 0,
                'response' => 'MCP 接口已被管理员关闭',
            ]);
            return json([
                'jsonrpc' => '2.0',
                'id' => null,
                'error' => ['code' => -32000, 'message' => 'MCP 接口已被管理员关闭'],
            ])->code(403);
        }

        $auth = trim((string)$request->header('authorization', ''));
        if (stripos($auth, 'Bearer ') !== 0) {
            return $this->deny('缺少认证信息，请使用 Authorization: Bearer <Token> 或 <uid>:<apikey>');
        }
        $token = trim(substr($auth, 7));
        $clientIp = function_exists('real_ip') ? (string)real_ip() : (string)$request->ip();

        // 优先支持独立 MCP Token（dmcp_ 前缀）
        if (str_starts_with($token, \app\lib\mcp\TokenManager::TOKEN_PREFIX)) {
            $res = \app\lib\mcp\TokenManager::authenticate($token, $clientIp);
            if (!$res['ok']) {
                return $this->deny($res['error'] ?? 'MCP Token 鉴权失败', intval($res['uid'] ?? 0), $res['username'] ?? null);
            }
            $request->islogin = true;
            $request->isApi = true;
            $request->user = $res['user'];
            $request->mcpToken = $res['token'];
            return $next($request);
        }

        // 向后兼容原有 <uid>:<apikey> 认证方式
        $parts = explode(':', $token, 2);
        if (count($parts) !== 2 || !ctype_digit($parts[0]) || $parts[1] === '') {
            return $this->deny('认证信息格式错误，应为 dmcp_xxx 或 <uid>:<apikey>');
        }
        list($uid, $apikey) = $parts;

        $user = Db::name('user')->where('id', intval($uid))->find();
        if (!$user || empty($user['apikey']) || !hash_equals((string)$user['apikey'], $apikey)) {
            return $this->deny('用户不存在或API密钥错误', intval($uid));
        }
        if ($user['status'] == 0) {
            return $this->deny('该用户已被封禁', intval($uid), $user['username'] ?? null);
        }
        if ($user['is_api'] == 0) {
            return $this->deny('该用户未开启API权限', intval($uid), $user['username'] ?? null);
        }

        $user['type'] = 'user';
        $user['permission'] = [];
        if ($user['level'] == 1) {
            $user['permission'] = Db::name('permission')->where('uid', $user['id'])->column('domain');
        }

        $request->islogin = true;
        $request->isApi = true;
        $request->user = $user;
        $request->mcpToken = null;
        return $next($request);
    }

    private function deny($msg, int $uid = 0, ?string $username = null)
    {
        AuditLogger::record([
            'uid' => $uid,
            'username' => $username,
            'method' => 'auth_failed',
            'is_write' => 0,
            'status' => 0,
            'response' => $msg,
        ]);
        return json([
            'jsonrpc' => '2.0',
            'id' => null,
            'error' => ['code' => -32001, 'message' => $msg],
        ])->code(401)->header(['WWW-Authenticate' => 'Bearer realm="dnsmgr-mcp"']);
    }
}
