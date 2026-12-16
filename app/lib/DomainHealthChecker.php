<?php

declare(strict_types=1);

namespace app\lib;

use app\utils\DnsQueryUtils;
use think\facade\Db;

/**
 * 域名健康度体检引擎（DNS Health Check）
 *
 * 覆盖 5 大安全与运维维度：
 * 1. 权威 NS 归属一致性（25 分）
 * 2. 悬空 CNAME / 子域名接管风险检测（30 分）
 * 3. SPF / DMARC / DKIM 邮件安全策略检测（15 分）
 * 4. SSL 证书状态与临期检测（托管订单 + 公网 443 实测）（15 分）
 * 5. 域名到期时间检测（15 分）
 */
class DomainHealthChecker
{
    private static bool $tableChecked = false;

    /**
     * 常见高危子域名接管服务商指纹
     */
    private const TAKEOVER_FINGERPRINTS = [
        'github.io' => 'GitHub Pages',
        'vercel-dns.com' => 'Vercel',
        'vercel.app' => 'Vercel',
        'pages.dev' => 'Cloudflare Pages',
        'netlify.app' => 'Netlify',
        'netlify.com' => 'Netlify',
        'herokuapp.com' => 'Heroku',
        'herokudns.com' => 'Heroku',
        's3.amazonaws.com' => 'AWS S3',
        's3-website' => 'AWS S3 Website',
        'elasticbeanstalk.com' => 'AWS Elastic Beanstalk',
        'azurewebsites.net' => 'Azure App Service',
        'cloudapp.azure.com' => 'Azure CloudApp',
        'myshopify.com' => 'Shopify',
        'fastly.net' => 'Fastly',
        'pantheonsite.io' => 'Pantheon',
        'surge.sh' => 'Surge.sh',
        'ghost.io' => 'Ghost',
        'bitbucket.io' => 'Bitbucket',
        'fly.dev' => 'Fly.io',
        'onrender.com' => 'Render',
        'readthedocs.io' => 'ReadTheDocs',
        'wordpress.com' => 'WordPress.com',
        'zendesk.com' => 'Zendesk',
    ];

    /**
     * 合法验证用途 CNAME 前缀或目标后缀（忽略悬空告警，避免误报）
     */
    private const BENIGN_CNAME_HOST_PREFIXES = [
        '_acme-challenge',
        '_dmarc',
        '_mta-sts',
        '_domainconnect',
    ];

    private const BENIGN_CNAME_TARGET_PATTERNS = [
        'acm-validations.aws',
        'dcv.digicert.com',
        'comodoca.com',
        'sectigo.com',
        'verify.bing.com',
        'domainkey.',
        'dkim.',
        'sendgrid.net',
        'amazonses.com',
        'mailgun.org',
        'mailchimp.com',
    ];

    public static function ensureTable(): bool
    {
        if (self::$tableChecked) {
            return true;
        }
        try {
            $prefix = DbHelper::prefix();
            $table = $prefix . 'domain_health';
            if (DbHelper::isSqlite()) {
                Db::execute("CREATE TABLE IF NOT EXISTS `{$table}` (
                    `id` INTEGER PRIMARY KEY AUTOINCREMENT,
                    `did` INTEGER NOT NULL UNIQUE,
                    `domain` TEXT NOT NULL,
                    `score` INTEGER NOT NULL DEFAULT 0,
                    `grade` TEXT NOT NULL DEFAULT 'D',
                    `ns_status` TEXT NOT NULL DEFAULT 'unknown',
                    `ns_detail` TEXT DEFAULT NULL,
                    `dangling_count` INTEGER NOT NULL DEFAULT 0,
                    `dangling_detail` TEXT DEFAULT NULL,
                    `mail_status` TEXT NOT NULL DEFAULT 'unknown',
                    `mail_detail` TEXT DEFAULT NULL,
                    `ssl_status` TEXT NOT NULL DEFAULT 'none',
                    `ssl_detail` TEXT DEFAULT NULL,
                    `expire_status` TEXT NOT NULL DEFAULT 'unknown',
                    `expire_detail` TEXT DEFAULT NULL,
                    `issues` TEXT DEFAULT NULL,
                    `checked_at` TEXT NOT NULL
                )");
            } else {
                Db::execute("CREATE TABLE IF NOT EXISTS `{$table}` (
                    `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
                    `did` int(11) unsigned NOT NULL,
                    `domain` varchar(255) NOT NULL,
                    `score` tinyint(3) unsigned NOT NULL DEFAULT '0',
                    `grade` char(2) NOT NULL DEFAULT 'D',
                    `ns_status` varchar(20) NOT NULL DEFAULT 'unknown',
                    `ns_detail` text DEFAULT NULL,
                    `dangling_count` int(11) unsigned NOT NULL DEFAULT '0',
                    `dangling_detail` mediumtext DEFAULT NULL,
                    `mail_status` varchar(20) NOT NULL DEFAULT 'unknown',
                    `mail_detail` text DEFAULT NULL,
                    `ssl_status` varchar(20) NOT NULL DEFAULT 'none',
                    `ssl_detail` text DEFAULT NULL,
                    `expire_status` varchar(20) NOT NULL DEFAULT 'unknown',
                    `expire_detail` text DEFAULT NULL,
                    `issues` mediumtext DEFAULT NULL,
                    `checked_at` datetime NOT NULL,
                    PRIMARY KEY (`id`),
                    UNIQUE KEY `uniq_did` (`did`),
                    KEY `idx_score` (`score`)
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
            }
            self::$tableChecked = true;
            return true;
        } catch (\Throwable $e) {
            return false;
        }
    }

    /**
     * 对单个域名执行 5 大维度深度体检并持久化报告
     */
    public static function checkDomain(array $drow): array
    {
        self::ensureTable();

        $did = (int)$drow['id'];
        $domain = strtolower(rtrim(trim((string)$drow['name']), '.'));
        $expectedType = (string)($drow['type'] ?? '');
        $expectedName = DnsHelper::$dns_config[$expectedType]['name'] ?? ($expectedType ?: '未知');

        $score = 100;
        $issues = [];

        // 1. 权威 NS 归属一致性检测（25 分）
        $nsResult = DnsQueryUtils::detect_ns_provider($domain);
        $nsServers = $nsResult['ns'] ?? [];
        $detectedType = $nsResult['detected_type'] ?? null;
        $detectedName = $nsResult['detected_name'] ?? '未知';
        $nsMatched = ($detectedType !== null && $expectedType !== '' && strcasecmp($detectedType, $expectedType) === 0);

        if (empty($nsServers)) {
            $nsStatus = 'error';
            $score -= 10;
            $issues[] = [
                'level' => 'warning',
                'category' => 'ns',
                'title' => '未能查询到公网权威 NS 记录',
                'suggestion' => '请确认域名是否已注册生效或检查注册商 NS 配置。',
            ];
        } elseif ($nsMatched) {
            $nsStatus = 'ok';
        } else {
            $nsStatus = 'mismatch';
            $score -= 25;
            $issues[] = [
                'level' => 'critical',
                'category' => 'ns',
                'title' => "权威 NS 归属与绑定账户不一致（系统：{$expectedName}，公网：{$detectedName}）",
                'suggestion' => '当前在此面板修改解析不会生效，请到域名注册商修改 NS 或将域名迁移至正确的解析商账户。',
            ];
        }
        $nsDetail = [
            'expected_type' => $expectedType,
            'expected_name' => $expectedName,
            'detected_type' => $detectedType,
            'detected_name' => $detectedName,
            'matched' => $nsMatched,
            'ns_servers' => $nsServers,
        ];

        // 拉取云商侧全量解析记录（复用于悬空 CNAME 检测与邮件安全检测）
        $records = RecordSnapshot::fetchAllRecords($drow);
        $recordsOk = is_array($records);
        $recordsList = $recordsOk ? $records : [];

        // 2. 悬空 CNAME / 子域名接管风险检测（30 分）
        $danglingItems = self::detectDanglingCnames($domain, $recordsList);
        $danglingCount = count($danglingItems);
        if ($danglingCount > 0) {
            $deduct = 0;
            foreach ($danglingItems as $item) {
                $isHigh = !empty($item['takeover_provider']);
                $deduct += $isHigh ? 20 : 10;
                $fqdn = $item['host'];
                $target = $item['target'];
                $issues[] = [
                    'level' => $isHigh ? 'critical' : 'warning',
                    'category' => 'dangling',
                    'title' => $isHigh
                        ? "高危子域名接管风险：{$fqdn} → {$target}（{$item['takeover_provider']}，{$item['reason']}）"
                        : "悬空 CNAME 记录：{$fqdn} → {$target}（{$item['reason']}）",
                    'suggestion' => $isHigh
                        ? '目标第三方托管资源已不存在，攻击者可重新注册该资源接管子域名！请立即删除该 CNAME 或重新认领目标服务。'
                        : '目标域名无法解析，建议清理废弃 CNAME 记录以消除隐患。',
                ];
            }
            $score -= min(30, $deduct);
        }
        $danglingDetail = [
            'records_fetched' => $recordsOk,
            'total_records' => count($recordsList),
            'items' => $danglingItems,
        ];

        // 3. SPF / DMARC / DKIM 邮件安全策略检测（15 分）
        $mail = self::checkMailSecurity($domain, $recordsList);
        $hasMx = $mail['has_mx'];
        $mailMissing = [];
        if (!$mail['spf']['present']) {
            $mailMissing[] = 'SPF';
            $score -= $hasMx ? 7 : 4;
            $issues[] = [
                'level' => $hasMx ? 'warning' : 'info',
                'category' => 'mail',
                'title' => $hasMx ? '已配置 MX 邮件服务但缺少 SPF 记录' : '未配置根域 SPF 防伪造记录',
                'suggestion' => $hasMx
                    ? '请添加根域 TXT 记录（如 v=spf1 include:你的邮局SPF ~all）防止发信被拒或被伪造。'
                    : '如该域名不用于发信，建议添加根域 TXT 记录 "v=spf1 -all" 防止域名被冒用发送垃圾邮件。',
            ];
        } elseif ($mail['spf']['weak']) {
            $score -= 2;
            $issues[] = [
                'level' => 'warning',
                'category' => 'mail',
                'title' => 'SPF 策略过于宽松（包含 +all）',
                'suggestion' => '请将 SPF 中的 +all 修改为 ~all 或 -all，避免任何主机都可冒用本域名发信。',
            ];
        }
        if (!$mail['dmarc']['present']) {
            $mailMissing[] = 'DMARC';
            $score -= $hasMx ? 5 : 3;
            $issues[] = [
                'level' => $hasMx ? 'warning' : 'info',
                'category' => 'mail',
                'title' => '缺少 DMARC 邮件防欺诈策略（_dmarc）',
                'suggestion' => '建议添加主机记录 _dmarc 的 TXT 记录，例如 "v=DMARC1; p=quarantine; adkim=r; aspf=r"。',
            ];
        }
        if ($hasMx && !$mail['dkim']['present']) {
            $mailMissing[] = 'DKIM';
            $score -= 3;
            $issues[] = [
                'level' => 'info',
                'category' => 'mail',
                'title' => '已配置 MX 但未检测到 DKIM 签名记录（._domainkey）',
                'suggestion' => '建议在邮件服务商后台开启 DKIM 签名并添加对应的 _domainkey TXT/CNAME 记录。',
            ];
        }

        if (empty($mailMissing) && !$mail['spf']['weak']) {
            $mailStatus = 'ok';
        } elseif (!$mail['spf']['present'] && !$mail['dmarc']['present']) {
            $mailStatus = 'missing';
        } else {
            $mailStatus = 'partial';
        }

        // 4. SSL 证书状态与临期检测（15 分）
        $ssl = self::checkSsl($domain, $did);
        $sslStatus = $ssl['status'];
        if ($sslStatus === 'expired') {
            $score -= 15;
            $issues[] = [
                'level' => 'critical',
                'category' => 'ssl',
                'title' => "SSL 证书已过期（{$ssl['expire_time']}，来源：{$ssl['source_label']}）",
                'suggestion' => '请立即续签并重新部署 SSL 证书，避免浏览器阻断访问。',
            ];
        } elseif ($sslStatus === 'warning') {
            $days = (int)($ssl['days_left'] ?? 0);
            $score -= $days <= 7 ? 10 : 5;
            $issues[] = [
                'level' => $days <= 7 ? 'critical' : 'warning',
                'category' => 'ssl',
                'title' => "SSL 证书即将过期（剩余 {$days} 天，到期：{$ssl['expire_time']}）",
                'suggestion' => '请检查自动续签与自动部署任务是否正常运行。',
            ];
        }

        // 5. 域名临期检测（15 分）
        $expire = self::checkExpire($drow);
        $expireStatus = $expire['status'];
        if ($expireStatus === 'expired') {
            $score -= 15;
            $issues[] = [
                'level' => 'critical',
                'category' => 'expire',
                'title' => "域名已过期（到期日：{$expire['expire_time']}）",
                'suggestion' => '请立即前往注册商续费，避免进入赎回期或域名丢失！',
            ];
        } elseif ($expireStatus === 'warning') {
            $days = (int)($expire['days_left'] ?? 0);
            $score -= $days <= 7 ? 12 : 6;
            $issues[] = [
                'level' => $days <= 7 ? 'critical' : 'warning',
                'category' => 'expire',
                'title' => "域名即将到期（剩余 {$days} 天，到期日：{$expire['expire_time']}）",
                'suggestion' => '请提前续费并确认已开启到期提醒通知。',
            ];
        } elseif ($expireStatus === 'unknown') {
            $score -= 2;
            $issues[] = [
                'level' => 'info',
                'category' => 'expire',
                'title' => '尚未同步域名到期时间',
                'suggestion' => '可在域名管理页面点击同步到期时间，以便及时收到临期告警。',
            ];
        }

        $score = max(0, min(100, $score));
        $grade = $score >= 90 ? 'A' : ($score >= 75 ? 'B' : ($score >= 60 ? 'C' : 'D'));
        $checkedAt = date('Y-m-d H:i:s');

        $record = [
            'did' => $did,
            'domain' => $domain,
            'score' => $score,
            'grade' => $grade,
            'ns_status' => $nsStatus,
            'ns_detail' => json_encode($nsDetail, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'dangling_count' => $danglingCount,
            'dangling_detail' => json_encode($danglingDetail, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'mail_status' => $mailStatus,
            'mail_detail' => json_encode($mail, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'ssl_status' => $sslStatus,
            'ssl_detail' => json_encode($ssl, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'expire_status' => $expireStatus,
            'expire_detail' => json_encode($expire, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'issues' => json_encode($issues, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES),
            'checked_at' => $checkedAt,
        ];

        $exists = Db::name('domain_health')->where('did', $did)->value('id');
        if ($exists) {
            Db::name('domain_health')->where('did', $did)->update($record);
        } else {
            Db::name('domain_health')->insert($record);
        }

        return self::formatReportRow($record, $drow);
    }

    /**
     * 汇总全站或当前用户可见域名的最新体检报告与统计仪表盘数据
     */
    public static function getDashboardData(array $domainRows): array
    {
        self::ensureTable();
        $dids = array_map(fn($r) => (int)$r['id'], $domainRows);
        $healthMap = [];
        if (!empty($dids)) {
            $saved = Db::name('domain_health')->whereIn('did', $dids)->select()->toArray();
            foreach ($saved as $row) {
                $healthMap[(int)$row['did']] = $row;
            }
        }

        $items = [];
        $scannedCount = 0;
        $scoreSum = 0;
        $nsBad = 0;
        $danglingDomains = 0;
        $danglingTotal = 0;
        $mailBad = 0;
        $sslBad = 0;
        $expireBad = 0;
        $criticalDomains = 0;

        foreach ($domainRows as $drow) {
            $did = (int)$drow['id'];
            if (isset($healthMap[$did])) {
                $item = self::formatReportRow($healthMap[$did], $drow);
                $scannedCount++;
                $scoreSum += (int)$item['score'];
                if ($item['ns_status'] !== 'ok') $nsBad++;
                if ($item['dangling_count'] > 0) {
                    $danglingDomains++;
                    $danglingTotal += (int)$item['dangling_count'];
                }
                if ($item['mail_status'] !== 'ok') $mailBad++;
                if ($item['ssl_status'] === 'expired' || $item['ssl_status'] === 'warning') $sslBad++;
                if ($item['expire_status'] === 'expired' || $item['expire_status'] === 'warning') $expireBad++;
                foreach ($item['issues'] as $iss) {
                    if (($iss['level'] ?? '') === 'critical') {
                        $criticalDomains++;
                        break;
                    }
                }
            } else {
                $type = (string)($drow['type'] ?? '');
                $cfg = DnsHelper::$dns_config[$type] ?? null;
                $item = [
                    'did' => $did,
                    'domain' => (string)$drow['name'],
                    'type' => $type,
                    'typename' => $cfg['name'] ?? ($type ?: '未知'),
                    'icon' => $cfg['icon'] ?? '',
                    'remark' => (string)($drow['remark'] ?? ''),
                    'scanned' => false,
                    'score' => null,
                    'grade' => null,
                    'ns_status' => 'pending',
                    'ns_detail' => null,
                    'dangling_count' => 0,
                    'dangling_detail' => null,
                    'mail_status' => 'pending',
                    'mail_detail' => null,
                    'ssl_status' => 'pending',
                    'ssl_detail' => null,
                    'expire_status' => 'pending',
                    'expire_detail' => null,
                    'issues' => [],
                    'checked_at' => null,
                ];
            }
            $items[] = $item;
        }

        // 风险高的排前面，未体检放最后
        usort($items, function ($a, $b) {
            if ($a['scanned'] !== $b['scanned']) {
                return $a['scanned'] ? -1 : 1;
            }
            if ($a['scanned'] && $b['scanned']) {
                return ($a['score'] ?? 100) <=> ($b['score'] ?? 100);
            }
            return $a['did'] <=> $b['did'];
        });

        $avgScore = $scannedCount > 0 ? (int)round($scoreSum / $scannedCount) : null;
        $avgGrade = $avgScore === null ? '-' : ($avgScore >= 90 ? 'A' : ($avgScore >= 75 ? 'B' : ($avgScore >= 60 ? 'C' : 'D')));

        return [
            'summary' => [
                'total_domains' => count($domainRows),
                'scanned_domains' => $scannedCount,
                'avg_score' => $avgScore,
                'avg_grade' => $avgGrade,
                'critical_domains' => $criticalDomains,
                'ns_issues' => $nsBad,
                'dangling_domains' => $danglingDomains,
                'dangling_records' => $danglingTotal,
                'mail_issues' => $mailBad,
                'ssl_issues' => $sslBad,
                'expire_issues' => $expireBad,
            ],
            'items' => $items,
        ];
    }

    private static function formatReportRow(array $row, array $drow): array
    {
        $type = (string)($drow['type'] ?? '');
        $cfg = DnsHelper::$dns_config[$type] ?? null;
        return [
            'did' => (int)$row['did'],
            'domain' => (string)$row['domain'],
            'type' => $type,
            'typename' => $cfg['name'] ?? ($type ?: '未知'),
            'icon' => $cfg['icon'] ?? '',
            'remark' => (string)($drow['remark'] ?? ''),
            'scanned' => true,
            'score' => (int)$row['score'],
            'grade' => (string)$row['grade'],
            'ns_status' => (string)$row['ns_status'],
            'ns_detail' => is_string($row['ns_detail']) ? (json_decode($row['ns_detail'], true) ?: null) : $row['ns_detail'],
            'dangling_count' => (int)$row['dangling_count'],
            'dangling_detail' => is_string($row['dangling_detail']) ? (json_decode($row['dangling_detail'], true) ?: null) : $row['dangling_detail'],
            'mail_status' => (string)$row['mail_status'],
            'mail_detail' => is_string($row['mail_detail']) ? (json_decode($row['mail_detail'], true) ?: null) : $row['mail_detail'],
            'ssl_status' => (string)$row['ssl_status'],
            'ssl_detail' => is_string($row['ssl_detail']) ? (json_decode($row['ssl_detail'], true) ?: null) : $row['ssl_detail'],
            'expire_status' => (string)$row['expire_status'],
            'expire_detail' => is_string($row['expire_detail']) ? (json_decode($row['expire_detail'], true) ?: null) : $row['expire_detail'],
            'issues' => is_string($row['issues']) ? (json_decode($row['issues'], true) ?: []) : (is_array($row['issues']) ? $row['issues'] : []),
            'checked_at' => (string)$row['checked_at'],
        ];
    }

    /**
     * 并发检测悬空 CNAME 记录
     */
    private static function detectDanglingCnames(string $domain, array $records): array
    {
        $candidates = [];
        $uniqueTargets = [];

        foreach ($records as $rec) {
            if (strtoupper((string)($rec['Type'] ?? '')) !== 'CNAME') {
                continue;
            }
            // 暂停中的记录跳过
            if (isset($rec['Status']) && (string)$rec['Status'] === '0') {
                continue;
            }
            $rr = strtolower(trim((string)($rec['Name'] ?? '')));
            $rawVal = is_array($rec['Value'] ?? null) ? (string)($rec['Value'][0] ?? '') : (string)($rec['Value'] ?? '');
            $target = strtolower(rtrim(trim($rawVal), '.'));
            if ($target === '' || !str_contains($target, '.')) {
                continue;
            }
            // 排除合法证书/邮件验证 CNAME
            $skip = false;
            foreach (self::BENIGN_CNAME_HOST_PREFIXES as $pref) {
                if (str_starts_with($rr, $pref) || str_contains($rr, '._domainkey')) {
                    $skip = true;
                    break;
                }
            }
            if (!$skip) {
                foreach (self::BENIGN_CNAME_TARGET_PATTERNS as $pat) {
                    if (str_contains($target, $pat)) {
                        $skip = true;
                        break;
                    }
                }
            }
            if ($skip) {
                continue;
            }

            $host = ($rr === '' || $rr === '@') ? $domain : (str_ends_with($rr, '.' . $domain) ? $rr : $rr . '.' . $domain);
            $candidates[] = ['rr' => $rr, 'host' => $host, 'target' => $target];
            $uniqueTargets[$target] = true;
            if (count($uniqueTargets) >= 25) {
                break;
            }
        }

        if (empty($candidates)) {
            return [];
        }

        $probeResults = self::batchDohProbe(array_keys($uniqueTargets));
        $dangling = [];

        foreach ($candidates as $c) {
            $t = $c['target'];
            $res = $probeResults[$t] ?? null;
            if (!$res || !$res['ok']) {
                continue;
            }
            $rcode = (int)$res['rcode'];
            $hasAnswer = !empty($res['has_answer']);

            // 识别高危第三方 SaaS 指纹
            $takeoverProvider = null;
            foreach (self::TAKEOVER_FINGERPRINTS as $suffix => $providerName) {
                if (str_contains($t, $suffix)) {
                    $takeoverProvider = $providerName;
                    break;
                }
            }

            if ($rcode === 3) {
                $dangling[] = [
                    'rr' => $c['rr'],
                    'host' => $c['host'],
                    'target' => $t,
                    'rcode' => $rcode,
                    'reason' => 'NXDOMAIN（目标域名不存在）',
                    'takeover_provider' => $takeoverProvider,
                ];
            } elseif ($rcode === 0 && !$hasAnswer && $takeoverProvider !== null) {
                $dangling[] = [
                    'rr' => $c['rr'],
                    'host' => $c['host'],
                    'target' => $t,
                    'rcode' => $rcode,
                    'reason' => '无有效 A/AAAA/CNAME 解析（疑似资源已释放）',
                    'takeover_provider' => $takeoverProvider,
                ];
            }
        }

        return $dangling;
    }

    /**
     * 通过 Cloudflare DoH 并发探测多个目标域名是否存在（支持 A 记录及状态码）
     */
    private static function batchDohProbe(array $targets): array
    {
        $mh = curl_multi_init();
        $handles = [];
        foreach ($targets as $target) {
            $url = 'https://1.1.1.1/dns-query?name=' . rawurlencode($target) . '&type=A';
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => 4,
                CURLOPT_CONNECTTIMEOUT => 2,
                CURLOPT_SSL_VERIFYPEER => false,
                CURLOPT_SSL_VERIFYHOST => false,
                CURLOPT_HTTPHEADER => ['Accept: application/dns-json'],
            ]);
            curl_multi_add_handle($mh, $ch);
            $handles[$target] = $ch;
        }

        $running = null;
        do {
            $status = curl_multi_exec($mh, $running);
            if ($running && $status === CURLM_OK) {
                curl_multi_select($mh, 0.2);
            }
        } while ($running > 0 && $status === CURLM_OK);

        $out = [];
        foreach ($handles as $target => $ch) {
            $body = curl_multi_getcontent($ch);
            $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            curl_multi_remove_handle($mh, $ch);
            curl_close($ch);

            if ($httpCode !== 200 || !is_string($body)) {
                $out[$target] = ['ok' => false, 'rcode' => -1, 'has_answer' => false];
                continue;
            }
            $json = json_decode($body, true);
            if (!is_array($json) || !isset($json['Status'])) {
                $out[$target] = ['ok' => false, 'rcode' => -1, 'has_answer' => false];
                continue;
            }
            $hasAnswer = !empty($json['Answer']) && is_array($json['Answer']);
            $out[$target] = [
                'ok' => true,
                'rcode' => (int)$json['Status'],
                'has_answer' => $hasAnswer,
            ];
        }
        curl_multi_close($mh);
        return $out;
    }

    /**
     * 检查邮件安全记录（SPF / DMARC / DKIM）
     */
    private static function checkMailSecurity(string $domain, array $records): array
    {
        $hasMx = false;
        $spfValue = null;
        $dmarcValue = null;
        $dkimSelectors = [];

        foreach ($records as $rec) {
            if (isset($rec['Status']) && (string)$rec['Status'] === '0') {
                continue;
            }
            $type = strtoupper((string)($rec['Type'] ?? ''));
            $name = strtolower(rtrim(trim((string)($rec['Name'] ?? '')), '.'));
            $val = is_array($rec['Value'] ?? null) ? implode(' ', $rec['Value']) : trim((string)($rec['Value'] ?? ''));
            $unquoted = trim($val, "\"' \t\r\n");

            if ($type === 'MX') {
                $hasMx = true;
            }
            if ($type === 'TXT' && ($name === '@' || $name === '' || $name === $domain)) {
                if (stripos($unquoted, 'v=spf1') === 0) {
                    $spfValue = $unquoted;
                }
            }
            if ($type === 'TXT' && ($name === '_dmarc' || $name === '_dmarc.' . $domain)) {
                if (stripos($unquoted, 'v=dmarc1') === 0) {
                    $dmarcValue = $unquoted;
                }
            }
            if (($type === 'TXT' || $type === 'CNAME') && str_contains($name, '._domainkey')) {
                $dkimSelectors[] = $name;
            }
        }

        // 如果云商记录中未拉到（如 NS 不一致或拉取失败），尝试公网 DoH 兜底查询 SPF/DMARC
        if (empty($records)) {
            $txtRoot = DnsQueryUtils::get_dns_records($domain, 'TXT');
            if (is_array($txtRoot)) {
                foreach ($txtRoot as $v) {
                    $u = trim((string)$v, "\"' ");
                    if (stripos($u, 'v=spf1') === 0) {
                        $spfValue = $u;
                        break;
                    }
                }
            }
            $mxRoot = DnsQueryUtils::get_dns_records($domain, 'MX');
            if (is_array($mxRoot) && !empty($mxRoot)) {
                $hasMx = true;
            }
        }
        if ($dmarcValue === null) {
            $txtDmarc = DnsQueryUtils::get_dns_records('_dmarc.' . $domain, 'TXT');
            if (is_array($txtDmarc)) {
                foreach ($txtDmarc as $v) {
                    $u = trim((string)$v, "\"' ");
                    if (stripos($u, 'v=dmarc1') === 0) {
                        $dmarcValue = $u;
                        break;
                    }
                }
            }
        }

        $spfWeak = $spfValue !== null && (bool)preg_match('/\s\+all(\s|$)/i', $spfValue);

        return [
            'has_mx' => $hasMx,
            'spf' => [
                'present' => $spfValue !== null,
                'value' => $spfValue,
                'weak' => $spfWeak,
            ],
            'dmarc' => [
                'present' => $dmarcValue !== null,
                'value' => $dmarcValue,
            ],
            'dkim' => [
                'present' => !empty($dkimSelectors),
                'selectors' => array_values(array_unique($dkimSelectors)),
            ],
        ];
    }

    /**
     * 检查 SSL 证书状态（优先匹配系统 SSL 订单，其次实时探测公网 443 端口 TLS 证书）
     */
    private static function checkSsl(string $domain, int $did): array
    {
        // 1. 查询系统托管的 SSL 证书订单（精确匹配根域或泛域名 *.domain）
        try {
            $oids = Db::name('cert_domain')
                ->whereIn('domain', [$domain, '*.' . $domain, 'www.' . $domain])
                ->column('oid');
            if (!empty($oids)) {
                $order = Db::name('cert_order')
                    ->whereIn('id', $oids)
                    ->where('status', 3)
                    ->whereNotNull('expiretime')
                    ->order('expiretime', 'desc')
                    ->find();
                if ($order && !empty($order['expiretime'])) {
                    $ts = strtotime((string)$order['expiretime']);
                    $daysLeft = (int)ceil(($ts - time()) / 86400);
                    $status = $daysLeft <= 0 ? 'expired' : ($daysLeft <= 14 ? 'warning' : 'ok');
                    return [
                        'status' => $status,
                        'source' => 'managed',
                        'source_label' => '系统托管订单 #' . $order['id'],
                        'order_id' => (int)$order['id'],
                        'expire_time' => (string)$order['expiretime'],
                        'days_left' => $daysLeft,
                        'issuer' => null,
                    ];
                }
            }
        } catch (\Throwable $e) {
            // ignore
        }

        // 2. 轻量探测公网 TLS 证书（2.5s 超时，探测 domain:443）
        $probe = self::probeLiveTlsCert($domain);
        if ($probe !== null) {
            $daysLeft = (int)$probe['days_left'];
            $status = $daysLeft <= 0 ? 'expired' : ($daysLeft <= 14 ? 'warning' : 'ok');
            return [
                'status' => $status,
                'source' => 'live',
                'source_label' => '公网 HTTPS 实测',
                'order_id' => null,
                'expire_time' => $probe['expire_time'],
                'days_left' => $daysLeft,
                'issuer' => $probe['issuer'],
            ];
        }

        return [
            'status' => 'none',
            'source' => 'none',
            'source_label' => '未检测到公网 HTTPS 或托管证书',
            'order_id' => null,
            'expire_time' => null,
            'days_left' => null,
            'issuer' => null,
        ];
    }

    private static function probeLiveTlsCert(string $domain): ?array
    {
        if (!function_exists('openssl_x509_parse')) {
            return null;
        }
        $ctx = stream_context_create([
            'ssl' => [
                'capture_peer_cert' => true,
                'verify_peer' => false,
                'verify_peer_name' => false,
                'SNI_enabled' => true,
                'peer_name' => $domain,
            ],
        ]);
        $errno = 0;
        $errstr = '';
        $fp = @stream_socket_client(
            "ssl://{$domain}:443",
            $errno,
            $errstr,
            2.5,
            STREAM_CLIENT_CONNECT,
            $ctx
        );
        if (!$fp) {
            return null;
        }
        $params = stream_context_get_params($fp);
        @fclose($fp);

        $certRes = $params['options']['ssl']['peer_certificate'] ?? null;
        if (!$certRes) {
            return null;
        }
        $parsed = @openssl_x509_parse($certRes);
        if (!is_array($parsed) || empty($parsed['validTo_time_t'])) {
            return null;
        }
        $validTo = (int)$parsed['validTo_time_t'];
        $daysLeft = (int)ceil(($validTo - time()) / 86400);
        $issuer = (string)($parsed['issuer']['O'] ?? ($parsed['issuer']['CN'] ?? 'Unknown CA'));
        return [
            'expire_time' => date('Y-m-d H:i:s', $validTo),
            'days_left' => $daysLeft,
            'issuer' => $issuer,
        ];
    }

    /**
     * 检查域名到期时间
     */
    private static function checkExpire(array $drow): array
    {
        $expireTime = trim((string)($drow['expiretime'] ?? ''));
        if ($expireTime === '') {
            return [
                'status' => 'unknown',
                'expire_time' => null,
                'days_left' => null,
            ];
        }
        $ts = strtotime($expireTime);
        if ($ts === false) {
            return [
                'status' => 'unknown',
                'expire_time' => $expireTime,
                'days_left' => null,
            ];
        }
        $daysLeft = (int)ceil(($ts - time()) / 86400);
        $status = $daysLeft <= 0 ? 'expired' : ($daysLeft <= 30 ? 'warning' : 'ok');
        return [
            'status' => $status,
            'expire_time' => $expireTime,
            'days_left' => $daysLeft,
        ];
    }
}
