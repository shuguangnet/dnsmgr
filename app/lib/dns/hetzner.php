<?php

namespace app\lib\dns;

use app\lib\DnsHelper;
use app\lib\DnsInterface;
use Exception;

/**
 * Hetzner DNS 驱动
 * @see https://dns.hetzner.com/api-docs
 */
class hetzner implements DnsInterface
{
    private string $token;
    private string $baseUrl = 'https://dns.hetzner.com/api/v1';
    private ?string $error = null;
    private string $domain;
    private string $domainid;
    private bool $proxy;

    public function __construct($config)
    {
        $this->token = trim((string)($config['token'] ?? ''));
        $this->domain = trim((string)($config['domain'] ?? ''));
        $this->domainid = trim((string)($config['domainid'] ?? ''));
        $this->proxy = isset($config['proxy']) ? ($config['proxy'] == 1) : false;
    }

    public function getError()
    {
        return $this->error;
    }

    public function check()
    {
        return $this->getDomainList(null, 1, 1) !== false;
    }

    public function getDomainList($KeyWord = null, $PageNumber = 1, $PageSize = 20)
    {
        $query = ['page' => max(1, intval($PageNumber)), 'per_page' => min(100, max(1, intval($PageSize)))];
        if (!isNullOrEmpty($KeyWord)) {
            $query['search_name'] = (string)$KeyWord;
        }
        $data = $this->request('GET', '/zones', $query);
        if ($data === false) return false;

        $list = [];
        foreach (($data['zones'] ?? []) as $row) {
            $list[] = [
                'DomainId' => (string)($row['id'] ?? ''),
                'Domain' => (string)($row['name'] ?? ''),
                'RecordCount' => intval($row['records_count'] ?? 0),
            ];
        }
        $total = intval($data['meta']['pagination']['total_entries'] ?? count($list));
        return ['total' => $total, 'list' => $list];
    }

    public function getDomainRecords($PageNumber = 1, $PageSize = 20, $KeyWord = null, $SubDomain = null, $Value = null, $Type = null, $Line = null, $Status = null)
    {
        $zoneId = $this->resolveZoneId();
        if (!$zoneId) return false;

        $data = $this->request('GET', '/records', ['zone_id' => $zoneId, 'per_page' => 500]);
        if ($data === false) return false;

        $list = [];
        foreach (($data['records'] ?? []) as $row) {
            $type = strtoupper((string)($row['type'] ?? ''));
            $val = (string)($row['value'] ?? '');
            $mx = null;
            if ($type === 'MX') {
                $parts = preg_split('/\s+/', trim($val), 2);
                if (count($parts) === 2 && is_numeric($parts[0])) {
                    $mx = intval($parts[0]);
                    $val = rtrim($parts[1], '.');
                }
            }
            $list[] = [
                'RecordId' => (string)($row['id'] ?? ''),
                'Domain' => $this->domain,
                'Name' => (string)($row['name'] ?? '@'),
                'Type' => $type,
                'Value' => $val,
                'Line' => 'default',
                'TTL' => intval($row['ttl'] ?? 600),
                'MX' => $mx,
                'Status' => '1',
                'Weight' => null,
                'Remark' => null,
                'UpdateTime' => isset($row['modified']) ? substr((string)$row['modified'], 0, 19) : null,
            ];
        }

        if (!isNullOrEmpty($SubDomain)) {
            $list = array_values(array_filter($list, fn($v) => strcasecmp($v['Name'], (string)$SubDomain) === 0));
        } else {
            if (!isNullOrEmpty($KeyWord)) {
                $list = array_values(array_filter($list, fn($v) => stripos($v['Name'], (string)$KeyWord) !== false || stripos($v['Value'], (string)$KeyWord) !== false));
            }
            if (!isNullOrEmpty($Value)) {
                $list = array_values(array_filter($list, fn($v) => $v['Value'] == $Value));
            }
        }
        if (!isNullOrEmpty($Type)) {
            $list = array_values(array_filter($list, fn($v) => strcasecmp($v['Type'], (string)$Type) === 0));
        }

        return ['total' => count($list), 'list' => $list];
    }

    public function getSubDomainRecords($SubDomain, $PageNumber = 1, $PageSize = 20, $Type = null, $Line = null)
    {
        if ($SubDomain === '' || $SubDomain === null) $SubDomain = '@';
        return $this->getDomainRecords($PageNumber, $PageSize, null, $SubDomain, null, $Type, $Line);
    }

    public function getDomainRecordInfo($RecordId)
    {
        if (!$this->validateRecordId($RecordId)) return false;
        $data = $this->request('GET', '/records/' . $RecordId);
        if ($data === false || empty($data['record'])) return false;
        $row = $data['record'];
        return [
            'RecordId' => (string)$row['id'],
            'Domain' => $this->domain,
            'Name' => (string)($row['name'] ?? '@'),
            'Type' => strtoupper((string)($row['type'] ?? '')),
            'Value' => (string)($row['value'] ?? ''),
            'Line' => 'default',
            'TTL' => intval($row['ttl'] ?? 600),
            'MX' => null,
            'Status' => '1',
            'Weight' => null,
            'Remark' => null,
            'UpdateTime' => null,
        ];
    }

    public function addDomainRecord($Name, $Type, $Value, $Line = 'default', $TTL = 600, $MX = 1, $Weight = null, $Remark = null)
    {
        $zoneId = $this->resolveZoneId();
        if (!$zoneId) return false;
        $payload = $this->buildPayload($zoneId, $Name, $Type, $Value, $TTL, $MX);
        $data = $this->request('POST', '/records', $payload);
        if ($data === false) return false;
        return isset($data['record']['id']) ? (string)$data['record']['id'] : true;
    }

    public function updateDomainRecord($RecordId, $Name, $Type, $Value, $Line = 'default', $TTL = 600, $MX = 1, $Weight = null, $Remark = null)
    {
        if (!$this->validateRecordId($RecordId)) return false;
        $zoneId = $this->resolveZoneId();
        if (!$zoneId) return false;
        $payload = $this->buildPayload($zoneId, $Name, $Type, $Value, $TTL, $MX);
        $data = $this->request('PUT', '/records/' . $RecordId, $payload);
        return $data !== false;
    }

    public function updateDomainRecordRemark($RecordId, $Remark)
    {
        return false;
    }

    public function deleteDomainRecord($RecordId)
    {
        if (!$this->validateRecordId($RecordId)) return false;
        $data = $this->request('DELETE', '/records/' . $RecordId);
        return $data !== false;
    }

    public function setDomainRecordStatus($RecordId, $Status)
    {
        return false;
    }

    public function getDomainRecordLog($PageNumber = 1, $PageSize = 20, $KeyWord = null, $StartDate = null, $endDate = null)
    {
        return false;
    }

    public function getRecordLine()
    {
        return ['default' => ['name' => '默认', 'parent' => null]];
    }

    public function getMinTTL()
    {
        return 60;
    }

    public function addDomain($Domain)
    {
        $data = $this->request('POST', '/zones', ['name' => trim((string)$Domain), 'ttl' => 600]);
        if ($data && isset($data['zone']['id'])) {
            return ['id' => (string)$data['zone']['id'], 'name' => (string)($data['zone']['name'] ?? $Domain)];
        }
        return false;
    }

    private function buildPayload(string $zoneId, $Name, $Type, $Value, $TTL, $MX): array
    {
        $type = strtoupper(trim((string)$Type));
        $val = trim((string)$Value);
        if ($type === 'MX') {
            $val = max(0, intval($MX)) . ' ' . rtrim($val, '.') . '.';
        } elseif ($type === 'CNAME' || $type === 'NS') {
            if (str_contains($val, '.') && !str_ends_with($val, '.')) {
                $val .= '.';
            }
        }
        return [
            'zone_id' => $zoneId,
            'type' => $type,
            'name' => trim((string)$Name) ?: '@',
            'value' => $val,
            'ttl' => max(60, intval($TTL)),
        ];
    }

    private function resolveZoneId(): ?string
    {
        if ($this->domainid !== '') return $this->domainid;
        $res = $this->getDomainList($this->domain, 1, 20);
        if ($res && !empty($res['list'])) {
            foreach ($res['list'] as $row) {
                if (strcasecmp($row['Domain'], $this->domain) === 0) {
                    $this->domainid = $row['DomainId'];
                    return $this->domainid;
                }
            }
        }
        $this->error = '未找到对应的 Hetzner Zone ID';
        return null;
    }

    private function validateRecordId($RecordId): bool
    {
        if (DnsHelper::isSafeRecordId($RecordId)) return true;
        $this->error = '记录ID格式错误';
        return false;
    }

    protected function request(string $method, string $path, array $params = [])
    {
        $url = $this->baseUrl . $path;
        $headers = [
            'Auth-API-Token' => $this->token,
            'Accept' => 'application/json',
        ];
        $body = null;
        if ($method === 'GET') {
            if (!empty($params)) $url .= '?' . http_build_query($params);
        } elseif (!empty($params)) {
            $body = json_encode($params, JSON_UNESCAPED_UNICODE);
            $headers['Content-Type'] = 'application/json';
        }

        try {
            $response = http_request($url, $body, null, null, $headers, $this->proxy, $method, 30);
        } catch (Exception $e) {
            $this->error = $e->getMessage();
            return false;
        }

        $code = intval($response['code'] ?? 0);
        $raw = (string)($response['body'] ?? '');
        $arr = $raw !== '' ? json_decode($raw, true) : [];
        if ($code >= 200 && $code < 300) {
            return is_array($arr) ? $arr : [];
        }
        $this->error = (string)($arr['error']['message'] ?? ($arr['message'] ?? ('Hetzner API 错误 (HTTP ' . $code . ')')));
        return false;
    }
}
