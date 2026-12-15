<?php

namespace app\lib\dns;

use app\lib\DnsHelper;
use app\lib\DnsInterface;
use Exception;

/**
 * DigitalOcean DNS 驱动（API v2）
 * @see https://docs.digitalocean.com/reference/api/api-reference/#tag/Domain-Records
 */
class digitalocean implements DnsInterface
{
    private string $token;
    private string $baseUrl = 'https://api.digitalocean.com/v2';
    private ?string $error = null;
    private string $domain;
    private bool $proxy;

    public function __construct($config)
    {
        $this->token = trim((string)($config['token'] ?? ''));
        $this->domain = trim((string)($config['domain'] ?? ''));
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
        $data = $this->request('GET', '/domains', [
            'page' => max(1, intval($PageNumber)),
            'per_page' => min(200, max(1, intval($PageSize))),
        ]);
        if ($data === false) return false;

        $list = [];
        foreach (($data['domains'] ?? []) as $row) {
            $name = (string)($row['name'] ?? '');
            if ($name === '') continue;
            if (!isNullOrEmpty($KeyWord) && stripos($name, (string)$KeyWord) === false) continue;
            $list[] = [
                'DomainId' => $name,
                'Domain' => $name,
                'RecordCount' => 0,
            ];
        }
        $total = !isNullOrEmpty($KeyWord) ? count($list) : intval($data['meta']['total'] ?? count($list));
        return ['total' => $total, 'list' => $list];
    }

    public function getDomainRecords($PageNumber = 1, $PageSize = 20, $KeyWord = null, $SubDomain = null, $Value = null, $Type = null, $Line = null, $Status = null)
    {
        $query = ['page' => 1, 'per_page' => 200];
        if (!isNullOrEmpty($Type)) {
            $query['type'] = strtoupper((string)$Type);
        }
        $data = $this->request('GET', '/domains/' . rawurlencode($this->domain) . '/records', $query);
        if ($data === false) return false;

        $list = [];
        foreach (($data['domain_records'] ?? []) as $row) {
            $type = strtoupper((string)($row['type'] ?? ''));
            if ($type === 'SOA') continue;

            $val = (string)($row['data'] ?? '');
            if ($type === 'SRV') {
                $val = intval($row['priority'] ?? 0) . ' ' . intval($row['weight'] ?? 0) . ' ' . intval($row['port'] ?? 0) . ' ' . rtrim($val, '.');
            } elseif ($type === 'CAA') {
                $val = intval($row['flags'] ?? 0) . ' ' . (string)($row['tag'] ?? 'issue') . ' "' . trim($val, '"') . '"';
            } elseif (in_array($type, ['CNAME', 'MX', 'NS'], true)) {
                $val = rtrim($val, '.');
            }

            $list[] = [
                'RecordId' => (string)($row['id'] ?? ''),
                'Domain' => $this->domain,
                'Name' => (string)($row['name'] ?? '@'),
                'Type' => $type,
                'Value' => $val,
                'Line' => 'default',
                'TTL' => intval($row['ttl'] ?? 1800),
                'MX' => $type === 'MX' ? intval($row['priority'] ?? 0) : null,
                'Status' => '1',
                'Weight' => null,
                'Remark' => null,
                'UpdateTime' => null,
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
        $data = $this->request('GET', '/domains/' . rawurlencode($this->domain) . '/records/' . $RecordId);
        if ($data === false || empty($data['domain_record'])) return false;
        $row = $data['domain_record'];
        $type = strtoupper((string)($row['type'] ?? ''));
        return [
            'RecordId' => (string)$row['id'],
            'Domain' => $this->domain,
            'Name' => (string)($row['name'] ?? '@'),
            'Type' => $type,
            'Value' => (string)($row['data'] ?? ''),
            'Line' => 'default',
            'TTL' => intval($row['ttl'] ?? 1800),
            'MX' => $type === 'MX' ? intval($row['priority'] ?? 0) : null,
            'Status' => '1',
            'Weight' => null,
            'Remark' => null,
            'UpdateTime' => null,
        ];
    }

    public function addDomainRecord($Name, $Type, $Value, $Line = 'default', $TTL = 600, $MX = 1, $Weight = null, $Remark = null)
    {
        $payload = $this->buildPayload($Name, $Type, $Value, $TTL, $MX);
        $data = $this->request('POST', '/domains/' . rawurlencode($this->domain) . '/records', $payload);
        if ($data === false) return false;
        return isset($data['domain_record']['id']) ? (string)$data['domain_record']['id'] : true;
    }

    public function updateDomainRecord($RecordId, $Name, $Type, $Value, $Line = 'default', $TTL = 600, $MX = 1, $Weight = null, $Remark = null)
    {
        if (!$this->validateRecordId($RecordId)) return false;
        $payload = $this->buildPayload($Name, $Type, $Value, $TTL, $MX);
        $data = $this->request('PUT', '/domains/' . rawurlencode($this->domain) . '/records/' . $RecordId, $payload);
        return $data !== false;
    }

    public function updateDomainRecordRemark($RecordId, $Remark)
    {
        return false;
    }

    public function deleteDomainRecord($RecordId)
    {
        if (!$this->validateRecordId($RecordId)) return false;
        $data = $this->request('DELETE', '/domains/' . rawurlencode($this->domain) . '/records/' . $RecordId);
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
        return 30;
    }

    public function addDomain($Domain)
    {
        $data = $this->request('POST', '/domains', ['name' => trim((string)$Domain)]);
        if ($data && isset($data['domain']['name'])) {
            return ['id' => (string)$data['domain']['name'], 'name' => (string)$data['domain']['name']];
        }
        return false;
    }

    private function buildPayload($Name, $Type, $Value, $TTL, $MX): array
    {
        $type = strtoupper(trim((string)$Type));
        $val = trim((string)$Value);
        $payload = [
            'type' => $type,
            'name' => trim((string)$Name) ?: '@',
            'data' => $val,
            'ttl' => max(30, intval($TTL)),
        ];

        if (in_array($type, ['CNAME', 'MX', 'NS'], true) && $val !== '@' && !str_ends_with($val, '.')) {
            $payload['data'] = $val . '.';
        }
        if ($type === 'MX') {
            $payload['priority'] = max(0, intval($MX));
        } elseif ($type === 'SRV') {
            $parts = preg_split('/\s+/', $val, 4);
            if (count($parts) >= 4) {
                $payload['priority'] = intval($parts[0]);
                $payload['weight'] = intval($parts[1]);
                $payload['port'] = intval($parts[2]);
                $payload['data'] = rtrim($parts[3], '.') . '.';
            }
        } elseif ($type === 'CAA') {
            $parts = preg_split('/\s+/', $val, 3);
            if (count($parts) >= 3) {
                $payload['flags'] = intval($parts[0]);
                $payload['tag'] = $parts[1];
                $payload['data'] = trim($parts[2], '"');
            }
        }
        return $payload;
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
            'Authorization' => 'Bearer ' . $this->token,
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
        $this->error = (string)($arr['message'] ?? ('DigitalOcean API 错误 (HTTP ' . $code . ')'));
        return false;
    }
}
