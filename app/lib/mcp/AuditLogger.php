<?php

namespace app\lib\mcp;

use app\lib\DbHelper;
use think\facade\Db;

/**
 * MCP 调用审计日志记录与脱敏模块
 */
class AuditLogger
{
    private static bool $tableChecked = false;

    /**
     * 需要脱敏的敏感字段关键词（大小写不敏感子串匹配）
     */
    private const SENSITIVE_KEYS = [
        'apikey',
        'api_key',
        'apisecret',
        'api_secret',
        'secret',
        'password',
        'passwd',
        'pwd',
        'token',
        'privatekey',
        'private_key',
        'fullchain',
        'authorization',
        'cookie',
        'totp',
    ];

    /**
     * 确保 mcp_log 表已存在（兼容 MySQL / SQLite，首次调用时懒建表）
     */
    public static function ensureTable(): bool
    {
        if (self::$tableChecked) {
            return true;
        }
        try {
            if (!DbHelper::tableExists('mcp_log')) {
                $prefix = DbHelper::prefix();
                $sql = "CREATE TABLE IF NOT EXISTS `{$prefix}mcp_log` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `uid` int(11) unsigned NOT NULL DEFAULT 0,
  `username` varchar(64) DEFAULT NULL,
  `ip` varchar(45) DEFAULT NULL,
  `method` varchar(40) NOT NULL,
  `tool` varchar(64) DEFAULT NULL,
  `action` varchar(64) DEFAULT NULL,
  `is_write` tinyint(1) NOT NULL DEFAULT 0,
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `duration` int(11) unsigned NOT NULL DEFAULT 0,
  `request` text DEFAULT NULL,
  `response` text DEFAULT NULL,
  `addtime` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `uid` (`uid`),
  KEY `tool` (`tool`),
  KEY `status` (`status`),
  KEY `is_write` (`is_write`),
  KEY `addtime` (`addtime`)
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
     * 记录一条 MCP 审计日志（写入失败静默降级，不影响主请求）
     */
    public static function record(array $entry): void
    {
        try {
            $isWrite = !empty($entry['is_write']) ? 1 : 0;
            $status = isset($entry['status']) ? (intval($entry['status']) ? 1 : 0) : 1;

            // 若关闭只读审计，仅记录写操作与失败/异常调用
            if (config_get('mcp_audit_read', '1') == '0' && $isWrite === 0 && $status === 1) {
                return;
            }

            if (!self::ensureTable()) {
                return;
            }

            $user = request()->user ?? [];
            $uid = isset($entry['uid']) ? intval($entry['uid']) : intval($user['id'] ?? 0);
            $username = $entry['username'] ?? ($user['username'] ?? null);
            $ip = $entry['ip'] ?? self::clientIp();

            $requestStr = null;
            if (isset($entry['request'])) {
                $sanitized = self::sanitize($entry['request']);
                $encoded = is_string($sanitized)
                    ? $sanitized
                    : json_encode($sanitized, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
                $requestStr = self::truncate((string)$encoded, 4000);
            }

            $responseStr = null;
            if (isset($entry['response'])) {
                $sanitizedResp = self::sanitize($entry['response']);
                $encodedResp = is_string($sanitizedResp)
                    ? $sanitizedResp
                    : json_encode($sanitizedResp, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
                $responseStr = self::truncate((string)$encodedResp, 2000);
            }

            Db::name('mcp_log')->insert([
                'uid' => $uid,
                'username' => $username !== null ? self::truncate((string)$username, 64) : null,
                'ip' => $ip !== null ? self::truncate((string)$ip, 45) : null,
                'method' => self::truncate((string)($entry['method'] ?? 'unknown'), 40),
                'tool' => isset($entry['tool']) && $entry['tool'] !== '' ? self::truncate((string)$entry['tool'], 64) : null,
                'action' => isset($entry['action']) && $entry['action'] !== '' ? self::truncate((string)$entry['action'], 64) : null,
                'is_write' => $isWrite,
                'status' => $status,
                'duration' => max(0, intval($entry['duration'] ?? 0)),
                'request' => $requestStr,
                'response' => $responseStr,
                'addtime' => date('Y-m-d H:i:s'),
            ]);

            self::maybeSendAlert([
                'uid' => $uid,
                'username' => $username,
                'ip' => $ip,
                'method' => (string)($entry['method'] ?? 'unknown'),
                'tool' => (string)($entry['tool'] ?? ''),
                'action' => (string)($entry['action'] ?? ''),
                'is_write' => $isWrite,
                'status' => $status,
                'request' => $requestStr,
                'response' => $responseStr,
            ]);
        } catch (\Throwable $e) {
            // 审计日志降级，不中断正常 MCP 调用
        }
    }

    /**
     * 按策略触发 MCP 写操作/异常实时通知（内置 60s 异常告警去重防止刷屏）
     */
    private static function maybeSendAlert(array $ctx): void
    {
        try {
            $shouldAlertWrite = ($ctx['is_write'] === 1 && $ctx['status'] === 1 && config_get('mcp_alert_write', '0') == '1');
            $shouldAlertFail = ($ctx['status'] === 0 && config_get('mcp_alert_fail', '0') == '1');
            if (!$shouldAlertWrite && !$shouldAlertFail) {
                return;
            }

            if ($shouldAlertFail) {
                $dedupKey = 'mcp_alert_dedup_' . md5($ctx['method'] . '|' . $ctx['tool'] . '|' . ($ctx['ip'] ?? ''));
                if (function_exists('cache')) {
                    if (cache($dedupKey)) {
                        return;
                    }
                    cache($dedupKey, 1, 60);
                }
            }

            $actor = ($ctx['username'] ? $ctx['username'] . ' ' : '') . '(UID:' . $ctx['uid'] . ')';
            $target = $ctx['tool'] !== '' ? ($ctx['tool'] . ($ctx['action'] !== '' ? '/' . $ctx['action'] : '')) : $ctx['method'];
            if ($shouldAlertWrite) {
                $title = 'MCP 写操作通知 - ' . $target;
                $summary = 'AI 客户端通过 MCP 执行了一次变更操作。';
            } else {
                $title = 'MCP 异常/拦截告警 - ' . $target;
                $summary = 'MCP 接口发生一次鉴权失败、保护拦截或执行异常。';
            }

            $html = $summary
                . '<br/><b>调用用户：</b>' . htmlspecialchars($actor, ENT_QUOTES, 'UTF-8')
                . '<br/><b>来源 IP：</b>' . htmlspecialchars((string)($ctx['ip'] ?? '-'), ENT_QUOTES, 'UTF-8')
                . '<br/><b>调用目标：</b>' . htmlspecialchars($target, ENT_QUOTES, 'UTF-8')
                . '<br/><b>参数摘要：</b>' . htmlspecialchars(self::truncate((string)($ctx['request'] ?? '无'), 300), ENT_QUOTES, 'UTF-8')
                . '<br/><b>返回摘要：</b>' . htmlspecialchars(self::truncate((string)($ctx['response'] ?? '无'), 300), ENT_QUOTES, 'UTF-8');

            \app\utils\MsgNotice::mcp_alert_send($title, $html);
        } catch (\Throwable $e) {
            // 通知异常绝不影响主业务
        }
    }

    /**
     * 递归脱敏敏感参数与超长文本
     */
    public static function sanitize($value, int $depth = 0)
    {
        if ($depth > 8) {
            return '[MAX_DEPTH]';
        }
        if (is_array($value)) {
            $out = [];
            foreach ($value as $k => $v) {
                if (is_string($k) && self::isSensitiveKey($k)) {
                    $out[$k] = self::maskValue($v);
                } else {
                    $out[$k] = self::sanitize($v, $depth + 1);
                }
            }
            return $out;
        }
        if (is_string($value)) {
            // 脱敏 Bearer Token 与 PEM 私钥片段
            if (stripos($value, 'BEGIN PRIVATE KEY') !== false || stripos($value, 'BEGIN RSA PRIVATE KEY') !== false || stripos($value, 'BEGIN EC PRIVATE KEY') !== false) {
                return '[REDACTED_PRIVATE_KEY]';
            }
            if (mb_strlen($value) > 512) {
                return mb_substr($value, 0, 512) . '...(' . mb_strlen($value) . ' chars)';
            }
            return $value;
        }
        return $value;
    }

    private static function isSensitiveKey(string $key): bool
    {
        $lower = strtolower($key);
        foreach (self::SENSITIVE_KEYS as $needle) {
            if (str_contains($lower, $needle)) {
                return true;
            }
        }
        return false;
    }

    private static function maskValue($val): string
    {
        if (!is_scalar($val) || (string)$val === '') {
            return '******';
        }
        $str = (string)$val;
        $len = strlen($str);
        if ($len <= 6) {
            return '******';
        }
        return substr($str, 0, 2) . '****' . substr($str, -2);
    }

    private static function truncate(string $text, int $maxLen): string
    {
        if (mb_strlen($text) <= $maxLen) {
            return $text;
        }
        return mb_substr($text, 0, $maxLen - 15) . '...(truncated)';
    }

    private static function clientIp(): string
    {
        if (function_exists('real_ip')) {
            return (string)real_ip();
        }
        return (string)request()->ip();
    }
}
