<?php

namespace app\lib\mcp;

use app\lib\DbHelper;
use think\facade\Db;

/**
 * 独立 MCP Token 管理与细粒度鉴权（支持只读、工具白名单、IP/CIDR 白名单与过期时间）
 */
class TokenManager
{
    public const TOKEN_PREFIX = 'dmcp_';
    private static bool $tableChecked = false;

    public static function ensureTable(): bool
    {
        if (self::$tableChecked) {
            return true;
        }
        try {
            if (!DbHelper::tableExists('mcp_token')) {
                $prefix = DbHelper::prefix();
                $sql = "CREATE TABLE IF NOT EXISTS `{$prefix}mcp_token` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `uid` int(11) unsigned NOT NULL,
  `name` varchar(80) NOT NULL,
  `token_prefix` varchar(24) NOT NULL,
  `token_hash` varchar(64) NOT NULL,
  `readonly` tinyint(1) NOT NULL DEFAULT 0,
  `allowed_tools` text DEFAULT NULL,
  `ip_whitelist` text DEFAULT NULL,
  `expire_time` datetime DEFAULT NULL,
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `use_count` int(11) unsigned NOT NULL DEFAULT 0,
  `last_used_at` datetime DEFAULT NULL,
  `last_ip` varchar(45) DEFAULT NULL,
  `addtime` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `token_hash` (`token_hash`),
  KEY `uid` (`uid`),
  KEY `status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";
                $statements = DbHelper::isSqlite() ? DbHelper::toSqlite($sql) : [$sql];
                foreach ($statements as $stmt) {
                    Db::execute($stmt);
                }
            }
            self::$tableChecked = true;
            return true;
        } catch (\Throwable $e) {
            return false;
        }
    }

    /**
     * 创建新的独立 MCP Token（返回一次性明文 token）
     */
    public static function create(int $uid, array $data): array
    {
        if (!self::ensureTable()) {
            return ['code' => -1, 'msg' => 'Token 表初始化失败'];
        }
        $name = trim((string)($data['name'] ?? ''));
        if ($name === '') {
            return ['code' => -1, 'msg' => 'Token 名称不能为空'];
        }

        $plain = self::TOKEN_PREFIX . bin2hex(random_bytes(24));
        $prefix = substr($plain, 0, 13) . '...';
        $hash = hash('sha256', $plain);

        $allowedTools = $data['allowed_tools'] ?? [];
        if (is_string($allowedTools)) {
            $decoded = json_decode($allowedTools, true);
            $allowedTools = is_array($decoded) ? $decoded : array_filter(array_map('trim', explode(',', $allowedTools)));
        }
        $allowedTools = array_values(array_unique(array_filter(array_map('strval', (array)$allowedTools))));

        $ipWhitelist = trim((string)($data['ip_whitelist'] ?? ''));
        $expireTime = trim((string)($data['expire_time'] ?? ''));
        if ($expireTime !== '') {
            $ts = strtotime($expireTime);
            if ($ts === false) {
                return ['code' => -1, 'msg' => '过期时间格式无效'];
            }
            $expireTime = date('Y-m-d H:i:s', $ts);
        } else {
            $expireTime = null;
        }

        $id = Db::name('mcp_token')->insertGetId([
            'uid' => $uid,
            'name' => mb_substr($name, 0, 80),
            'token_prefix' => $prefix,
            'token_hash' => $hash,
            'readonly' => !empty($data['readonly']) ? 1 : 0,
            'allowed_tools' => !empty($allowedTools) ? json_encode($allowedTools, JSON_UNESCAPED_UNICODE) : null,
            'ip_whitelist' => $ipWhitelist !== '' ? $ipWhitelist : null,
            'expire_time' => $expireTime,
            'status' => 1,
            'use_count' => 0,
            'addtime' => date('Y-m-d H:i:s'),
        ]);

        return [
            'code' => 0,
            'msg' => '创建独立 MCP Token 成功（请立即妥善保存，仅展示一次）',
            'data' => [
                'id' => intval($id),
                'token' => $plain,
                'token_prefix' => $prefix,
            ],
        ];
    }

    /**
     * 校验独立 MCP Token（前缀 dmcp_）
     *
     * @return array{ok:bool,error?:string,uid?:int,username?:string,user?:array,token?:array}
     */
    public static function authenticate(string $plainToken, string $clientIp): array
    {
        if (!self::ensureTable()) {
            return ['ok' => false, 'error' => 'MCP Token 存储不可用'];
        }
        $hash = hash('sha256', $plainToken);
        $row = Db::name('mcp_token')->where('token_hash', $hash)->find();
        if (!$row) {
            return ['ok' => false, 'error' => 'MCP Token 无效或已被吊销'];
        }
        if (intval($row['status']) !== 1) {
            return ['ok' => false, 'error' => '该 MCP Token 已被禁用', 'uid' => intval($row['uid'])];
        }
        if (!empty($row['expire_time']) && strtotime((string)$row['expire_time']) < time()) {
            return ['ok' => false, 'error' => '该 MCP Token 已过期', 'uid' => intval($row['uid'])];
        }
        if (!empty($row['ip_whitelist']) && !self::ipMatchesWhitelist($clientIp, (string)$row['ip_whitelist'])) {
            return ['ok' => false, 'error' => '来源 IP（' . $clientIp . '）不在该 Token 白名单中', 'uid' => intval($row['uid'])];
        }

        $user = Db::name('user')->where('id', intval($row['uid']))->find();
        if (!$user) {
            return ['ok' => false, 'error' => 'Token 关联用户不存在', 'uid' => intval($row['uid'])];
        }
        if (intval($user['status']) === 0) {
            return ['ok' => false, 'error' => 'Token 关联用户已被封禁', 'uid' => intval($user['id']), 'username' => $user['username'] ?? null];
        }

        $user['type'] = 'user';
        $user['permission'] = [];
        if (intval($user['level']) === 1) {
            $user['permission'] = Db::name('permission')->where('uid', $user['id'])->column('domain');
        }

        $allowedTools = [];
        if (!empty($row['allowed_tools'])) {
            $decoded = json_decode((string)$row['allowed_tools'], true);
            if (is_array($decoded)) {
                $allowedTools = $decoded;
            }
        }

        try {
            Db::name('mcp_token')->where('id', $row['id'])->update([
                'use_count' => intval($row['use_count']) + 1,
                'last_used_at' => date('Y-m-d H:i:s'),
                'last_ip' => mb_substr($clientIp, 0, 45),
            ]);
        } catch (\Throwable $e) {
        }

        return [
            'ok' => true,
            'uid' => intval($user['id']),
            'username' => $user['username'] ?? null,
            'user' => $user,
            'token' => [
                'id' => intval($row['id']),
                'name' => $row['name'],
                'readonly' => intval($row['readonly']) === 1,
                'allowed_tools' => $allowedTools,
            ],
        ];
    }

    /**
     * 检查工具是否被当前 Token 策略允许
     */
    public static function isToolVisible(?array $tokenPolicy, string $toolName, bool $isWrite): bool
    {
        if (!$tokenPolicy) {
            return true;
        }
        if (!empty($tokenPolicy['readonly']) && $isWrite) {
            return false;
        }
        $allowed = $tokenPolicy['allowed_tools'] ?? [];
        if (!empty($allowed) && !in_array($toolName, $allowed, true)) {
            return false;
        }
        return true;
    }

    /**
     * 校验 IP 是否命中白名单（支持单个 IPv4/IPv6 与 CIDR 网段）
     */
    public static function ipMatchesWhitelist(string $ip, string $whitelist): bool
    {
        $entries = preg_split('/[\s,;]+/', trim($whitelist), -1, PREG_SPLIT_NO_EMPTY);
        if (empty($entries)) {
            return true;
        }
        $ipBin = @inet_pton($ip);
        foreach ($entries as $entry) {
            $entry = trim($entry);
            if ($entry === '' || $entry === '*') {
                return true;
            }
            if (str_contains($entry, '/')) {
                [$subnet, $bits] = explode('/', $entry, 2);
                $subnetBin = @inet_pton($subnet);
                if ($ipBin === false || $subnetBin === false || strlen($ipBin) !== strlen($subnetBin)) {
                    continue;
                }
                $maxBits = strlen($ipBin) * 8;
                $bits = intval($bits);
                if ($bits < 0 || $bits > $maxBits) {
                    continue;
                }
                if (self::matchCidrBinary($ipBin, $subnetBin, $bits)) {
                    return true;
                }
            } else {
                if (strcasecmp($ip, $entry) === 0) {
                    return true;
                }
                $entryBin = @inet_pton($entry);
                if ($ipBin !== false && $entryBin !== false && $ipBin === $entryBin) {
                    return true;
                }
            }
        }
        return false;
    }

    private static function matchCidrBinary(string $ipBin, string $subnetBin, int $bits): bool
    {
        $fullBytes = intdiv($bits, 8);
        $remBits = $bits % 8;
        if ($fullBytes > 0 && substr($ipBin, 0, $fullBytes) !== substr($subnetBin, 0, $fullBytes)) {
            return false;
        }
        if ($remBits > 0) {
            $mask = (0xFF << (8 - $remBits)) & 0xFF;
            if ((ord($ipBin[$fullBytes]) & $mask) !== (ord($subnetBin[$fullBytes]) & $mask)) {
                return false;
            }
        }
        return true;
    }
}
