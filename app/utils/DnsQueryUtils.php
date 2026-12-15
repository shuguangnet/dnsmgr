<?php

namespace app\utils;

use Exception;

class DnsQueryUtils
{
    private static $doh_servers = ['https://dns.alidns.com/resolve', 'https://doh.pub/resolve', 'https://doh.360.cn/resolve'];

    private const DNS_TYPE_MAP = [
        'A' => 1,
        'NS' => 2,
        'CNAME' => 5,
        'SOA' => 6,
        'PTR' => 12,
        'MX' => 15,
        'TXT' => 16,
        'AAAA' => 28,
        'SRV' => 33,
        'CAA' => 257,
    ];

    /**
     * 全球与国内公共 DoH 探测节点
     */
    private const MULTI_DOH_NODES = [
        ['id' => 'cloudflare', 'name' => 'Cloudflare', 'ip' => '1.1.1.1', 'region' => '全球', 'url' => 'https://cloudflare-dns.com/dns-query'],
        ['id' => 'google', 'name' => 'Google DNS', 'ip' => '8.8.8.8', 'region' => '全球', 'url' => 'https://dns.google/resolve'],
        ['id' => 'alidns', 'name' => '阿里 DNS', 'ip' => '223.5.5.5', 'region' => '中国内地', 'url' => 'https://dns.alidns.com/resolve'],
        ['id' => 'dnspod', 'name' => '腾讯 DNSPod', 'ip' => '119.29.29.29', 'region' => '中国内地', 'url' => 'https://doh.pub/resolve'],
        ['id' => 'quad9', 'name' => 'Quad9', 'ip' => '9.9.9.9', 'region' => '全球', 'url' => 'https://dns.quad9.net:5053/dns-query'],
    ];

    /**
     * 权威 NS 域名关键词 -> 系统服务商类型映射
     */
    private const NS_PROVIDER_RULES = [
        'cloudflare' => ['ns.cloudflare.com'],
        'aliyun' => ['alidns.com', 'hichina.com', 'aliyundns.com'],
        'dnspod' => ['dnspod.net', 'dnspod.com', 'dnsv1.com', 'dnsv2.com', 'dnsv3.com', 'dnsv4.com', 'dnsv5.com'],
        'huawei' => ['hwclouds-dns.com', 'hwclouds-dns.net', 'huaweicloud-dns.com', 'huaweicloud-dns.net'],
        'aws' => ['awsdns-'],
        'dynadot' => ['dyna-ns.net', 'dynadot.com'],
        'namesilo' => ['dnsowl.com', 'namesilo.com'],
        'spaceship' => ['launch1.spaceship.net', 'launch2.spaceship.net', 'spaceship.net'],
        'porkbun' => ['porkbun.com'],
        'bunny' => ['bunny.net'],
        'hetzner' => ['hetzner.com', 'hetzner.de', 'your-server.de'],
        'digitalocean' => ['digitalocean.com'],
        'dnsla' => ['dnsla.net', 'dns.com', 'myhostadmin.net'],
        'west' => ['myhostadmin.net', 'west263.net'],
        'huoshan' => ['volcengine.com', 'bytefcdn.com', 'volcdns.com'],
        'baidu' => ['bdydns.cn', 'bdydns.com', 'baidubce.com'],
        'jdcloud' => ['jdgslb.com', 'jcloud-cdn.com', 'jdcloud.com'],
        'henet' => ['he.net'],
        'dynv6' => ['dynv6.com'],
    ];

    public static function get_dns_records($domain, $type)
    {
        $dns_type = ['A' => DNS_A, 'AAAA' => DNS_AAAA, 'CNAME' => DNS_CNAME, 'MX' => DNS_MX, 'TXT' => DNS_TXT, 'NS' => DNS_NS];
        if (!array_key_exists($type, $dns_type)) return false;
        try {
            $list = @dns_get_record($domain, $dns_type[$type]);
        } catch (Exception $e) {
            return false;
        }
        if (!$list || empty($list)) return false;
        $result = [];
        foreach ($list as $row) {
            if ($row['type'] == 'A') {
                $result[] = $row['ip'];
            } elseif ($row['type'] == 'AAAA') {
                $result[] = $row['ipv6'];
            } elseif ($row['type'] == 'CNAME') {
                $result[] = $row['target'];
            } elseif ($row['type'] == 'MX') {
                $result[] = $row['target'];
            } elseif ($row['type'] == 'TXT') {
                $result[] = $row['txt'];
            } elseif ($row['type'] == 'NS') {
                $result[] = $row['target'];
            }
        }
        return $result;
    }

    public static function query_dns_doh($domain, $type)
    {
        $type = strtoupper((string)$type);
        if (!array_key_exists($type, self::DNS_TYPE_MAP)) return false;
        $id = array_rand(self::$doh_servers);
        $url = self::$doh_servers[$id] . '?name=' . urlencode($domain) . '&type=' . self::DNS_TYPE_MAP[$type];
        $data = get_curl($url);
        if (!$data) return false;
        $arr = json_decode($data, true);
        if (!$arr) {
            unset(self::$doh_servers[$id]);
            if (empty(self::$doh_servers)) return false;
            $id = array_rand(self::$doh_servers);
            $url = self::$doh_servers[$id] . '?name=' . urlencode($domain) . '&type=' . self::DNS_TYPE_MAP[$type];
            $data = get_curl($url);
            if (!$data) return false;
            $arr = json_decode($data, true);
            if (!$arr) return false;
        }
        return self::parseDohAnswers($arr, self::DNS_TYPE_MAP[$type]);
    }

    /**
     * 并发查询多节点全球/国内 DoH 解析生效状态
     *
     * @return array<int, array{id:string,name:string,ip:string,region:string,ok:bool,latency_ms:int,records:array<int,string>,error:?string}>
     */
    public static function query_multi_doh(string $domain, string $type, int $timeout = 4): array
    {
        $typeUpper = strtoupper(trim($type));
        $typeCode = self::DNS_TYPE_MAP[$typeUpper] ?? null;
        if ($typeCode === null) {
            return [];
        }

        $mh = curl_multi_init();
        $handles = [];
        $startTimes = [];

        foreach (self::MULTI_DOH_NODES as $idx => $node) {
            $url = $node['url'] . '?name=' . rawurlencode($domain) . '&type=' . $typeCode;
            $ch = curl_init($url);
            curl_setopt_array($ch, [
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_TIMEOUT => $timeout,
                CURLOPT_CONNECTTIMEOUT => min(3, $timeout),
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_SSL_VERIFYPEER => false,
                CURLOPT_HTTPHEADER => [
                    'Accept: application/dns-json',
                    'User-Agent: dnsmgr-probe/1.0',
                ],
            ]);
            curl_multi_add_handle($mh, $ch);
            $handles[$idx] = $ch;
            $startTimes[$idx] = microtime(true);
        }

        $running = null;
        do {
            $status = curl_multi_exec($mh, $running);
            if ($running && $status === CURLM_OK) {
                curl_multi_select($mh, 0.2);
            }
        } while ($running > 0 && $status === CURLM_OK);

        $results = [];
        foreach (self::MULTI_DOH_NODES as $idx => $node) {
            $ch = $handles[$idx];
            $body = curl_multi_getcontent($ch);
            $err = curl_error($ch);
            $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
            $totalTime = (float)curl_getinfo($ch, CURLINFO_TOTAL_TIME);
            $latencyMs = $totalTime > 0 ? (int)round($totalTime * 1000) : (int)round((microtime(true) - $startTimes[$idx]) * 1000);

            curl_multi_remove_handle($mh, $ch);
            curl_close($ch);

            if ($err !== '' || $httpCode !== 200 || !is_string($body) || $body === '') {
                $results[] = [
                    'id' => $node['id'],
                    'name' => $node['name'],
                    'ip' => $node['ip'],
                    'region' => $node['region'],
                    'ok' => false,
                    'latency_ms' => $latencyMs,
                    'records' => [],
                    'error' => $err !== '' ? $err : ('HTTP ' . $httpCode),
                ];
                continue;
            }

            $arr = json_decode($body, true);
            if (!is_array($arr)) {
                $results[] = [
                    'id' => $node['id'],
                    'name' => $node['name'],
                    'ip' => $node['ip'],
                    'region' => $node['region'],
                    'ok' => false,
                    'latency_ms' => $latencyMs,
                    'records' => [],
                    'error' => '响应非 JSON',
                ];
                continue;
            }

            $records = self::parseDohAnswers($arr, $typeCode);
            $results[] = [
                'id' => $node['id'],
                'name' => $node['name'],
                'ip' => $node['ip'],
                'region' => $node['region'],
                'ok' => true,
                'latency_ms' => $latencyMs,
                'records' => $records,
                'error' => null,
            ];
        }

        curl_multi_close($mh);
        return $results;
    }

    /**
     * 查询域名权威 NS 记录并识别实际托管的 DNS 服务商
     *
     * @return array{ns:array<int,string>,detected_type:?string,detected_name:string}
     */
    public static function detect_ns_provider(string $domain): array
    {
        $domain = rtrim(strtolower(trim($domain)), '.');
        $nsList = [];

        $dohNodes = self::query_multi_doh($domain, 'NS', 4);
        foreach ($dohNodes as $node) {
            if ($node['ok'] && !empty($node['records'])) {
                $nsList = $node['records'];
                break;
            }
        }
        if (empty($nsList)) {
            $fallback = self::get_dns_records($domain, 'NS');
            if (is_array($fallback)) {
                $nsList = $fallback;
            }
        }

        $nsList = array_values(array_unique(array_map(function ($s) {
            return strtolower(rtrim(trim((string)$s), '.'));
        }, $nsList)));

        $detectedType = null;
        foreach ($nsList as $ns) {
            foreach (self::NS_PROVIDER_RULES as $provider => $patterns) {
                foreach ($patterns as $pat) {
                    if (str_contains($ns, $pat)) {
                        $detectedType = $provider;
                        break 3;
                    }
                }
            }
        }

        $detectedName = '未知 / 自建 NS';
        if ($detectedType !== null) {
            $detectedName = \app\lib\DnsHelper::$dns_config[$detectedType]['name'] ?? strtoupper($detectedType);
        } elseif (empty($nsList)) {
            $detectedName = '未查询到 NS';
        }

        return [
            'ns' => $nsList,
            'detected_type' => $detectedType,
            'detected_name' => $detectedName,
        ];
    }

    private static function parseDohAnswers(array $arr, int $expectedTypeCode): array
    {
        $result = [];
        if (isset($arr['Answer']) && is_array($arr['Answer'])) {
            foreach ($arr['Answer'] as $row) {
                $rowType = intval($row['type'] ?? 0);
                // 若查询 A/AAAA 时返回了 CNAME 链，保留匹配类型的结果（或无匹配时保留）
                if ($expectedTypeCode !== 0 && $rowType !== $expectedTypeCode && $expectedTypeCode !== 5) {
                    continue;
                }
                $value = (string)($row['data'] ?? '');
                if (in_array($rowType, [2, 5, 12], true)) {
                    $value = rtrim(trim($value), '.');
                } elseif ($rowType === 16) {
                    $value = trim($value, '"');
                }
                if ($value !== '') {
                    $result[] = $value;
                }
            }
            // 若全被过滤（例如目标实际是 CNAME 别名），回退返回所有 Answer
            if (empty($result)) {
                foreach ($arr['Answer'] as $row) {
                    $value = (string)($row['data'] ?? '');
                    if (in_array(intval($row['type'] ?? 0), [2, 5, 12], true)) {
                        $value = rtrim(trim($value), '.');
                    } elseif (intval($row['type'] ?? 0) === 16) {
                        $value = trim($value, '"');
                    }
                    if ($value !== '') {
                        $result[] = $value;
                    }
                }
            }
        }
        return $result;
    }
}
