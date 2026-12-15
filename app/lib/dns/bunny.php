<?php

namespace app\lib\dns;

use app\lib\DnsHelper;
use app\lib\DnsInterface;
use Exception;

/**
 * Bunny DNS 驱动
 * @see https://docs.bunny.net/reference/dnszonepublic_index
 */
class bunny implements DnsInterface
{
    private string $apikey;
    private string $baseUrl = 'https://api.bunny.net';
    private ?string $error = null;
    private string $domain;
    private string $domainid;
    private bool $proxy;

    private const TYPE_TO_INT = [
        'A' => 0,
        'AAAA' => 1,
        'CNAME' => 2,
        'TXT' => 3,
        'MX' => 4,
        'REDIRECT_URL' => 5,
        'ALIAS' => 6,
        'SRV' => 8,
        'CAA' => 9,
        'PTR' => 10,
        'NS' => 12,
    ];

    private const INT_TO_TYPE = [
        0 => 'A',
        1 => 'AAAA',
        2 => 'CNAME',
        3 => 'TXT',
        4 => 'MX',
        5 => 'REDIRECT_URL',
        6 => 'ALIAS',
        8 => 'SRV',
        9 => 'CAA',
        10 => 'PTR',
        12 => 'NS',
    ];

    public function __construct($config)
    {
        $this->apikey = trim((string)($config['apikey'] ?? ''));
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
        $query = ['page' => max(1, intval($PageNumber)), 'perPage' => min(1000, max(1, intval($PageSize)))];
        if (!isNullOrEmpty($KeyWord)) {
            $query['search'] = (string)$KeyWord;
        }
        $data = $this->request('GET', '/dnszone', $query);
        if ($data === false) return false;

        $list = [];
        foreach (($data['Items'] ?? []) as $row) {
            $list[] = [
                'DomainId' => (string)($row['Id'] ?? ''),
                'Domain' => (string)($row['Domain'] ?? ''),
                'RecordCount' => intval($row['RecordsCount'] ?? 0),
            ];
        }
        return ['total' => intval($data['TotalItems'] ?? count($list)), 'list' => $list];
    }

    public function getDomainRecords($PageNumber = 1, $PageSize = 20, $KeyWord = null, $SubDomain = null, $Value = null, $Type = null, $Line = null, $Status = null)
    {
        $zoneId = $this->resolveZoneId();
        if (!$zoneId) return false;

        $data = $this->request('GET', '/dnszone/' . $zoneId);
        if ($data === false) return false;

        $list = [];
        foreach (($data['Records'] ?? []) as $row) {
            $typeInt = intval($row['Type'] ?? -1);
            $typeName = self::INT_TO_TYPE[$typeInt] ?? null;
            if ($typeName === null) continue;

            $name = trim((string)($row['Name'] ?? ''));
            if ($name === '') $name = '@';

            $value = (string)($row['Value'] ?? '');
            if ($typeName === 'SRV') {
                $value = intval($row['Priority'] ?? 0) . ' ' . intval($row['Weight'] ?? 0) . ' ' . intval($row['Port'] ?? 0) . ' ' . $value;
            } elseif ($typeName === 'CAA') {
                $value = intval($row['Flags'] ?? 0) . ' ' . (string)($row['Tag'] ?? 'issue') . ' "' . trim($value, '"') . '"';
            }

            $list[] = [
                'RecordId' => (string)($row['Id'] ?? ''),
                'Domain' => $this->domain,
                'Name' => $name,
                'Type' => $typeName,
                'Value' => $value,
                'Line' => 'default',
                'TTL' => intval($row['Ttl'] ?? 300),
                'MX' => $typeName === 'MX' ? intval($row['Priority'] ?? 0) : null,
                'Status' => !empty($row['Disabled']) ? '0' : '1',
                'Weight' => isset($row['Weight']) && intval($row['Weight']) > 0 ? intval($row['Weight']) : null,
                'Remark' => isset($row['Comment']) && $row['Comment'] !== '' ? (string)$row['Comment'] : null,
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
        if (!isNullOrEmpty($Status)) {
            $list = array_values(array_filter($list, fn($v) => $v['Status'] === (string)$Status));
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
        $recs = $this->getDomainRecords(1, 500);
        if ($recs === false) return false;
        foreach ($recs['list'] as $r) {
            if ($r['RecordId'] === (string)$RecordId) return $r;
        }
        return false;
    }

    public function addDomainRecord($Name, $Type, $Value, $Line = 'default', $TTL = 600, $MX = 1, $Weight = null, $Remark = null)
    {
        $zoneId = $this->resolveZoneId();
        if (!$zoneId) return false;
        $payload = $this->buildPayload($Name, $Type, $Value, $TTL, $MX, $Weight, $Remark);
        if ($payload === false) return false;

        $data = $this->request('PUT', '/dnszone/' . $zoneId . '/records', $payload);
        if ($data === false) return false;
        return isset($data['Id']) ? (string)$data['Id'] : true;
    }

    public function updateDomainRecord($RecordId, $Name, $Type, $Value, $Line = 'default', $TTL = 600, $MX = 1, $Weight = null, $Remark = null)
    {
        if (!$this->validateRecordId($RecordId)) return false;
        $zoneId = $this->resolveZoneId();
        if (!$zoneId) return false;
        $payload = $this->buildPayload($Name, $Type, $Value, $TTL, $MX, $Weight, $Remark);
        if ($payload === false) return false;

        $data = $this->request('POST', '/dnszone/' . $zoneId . '/records/' . $RecordId, $payload);
        return $data !== false;
    }

    public function updateDomainRecordRemark($RecordId, $Remark)
    {
        return false;
    }

    public function deleteDomainRecord($RecordId)
    {
        if (!$this->validateRecordId($RecordId)) return false;
        $zoneId = $this->resolveZoneId();
        if (!$zoneId) return false;
        $data = $this->request('DELETE', '/dnszone/' . $zoneId . '/records/' . $RecordId);
        return $data !== false;
    }

    public function setDomainRecordStatus($RecordId, $Status)
    {
        if (!$this->validateRecordId($RecordId)) return false;
        $zoneId = $this->resolveZoneId();
        if (!$zoneId) return false;
        $data = $this->request('POST', '/dnszone/' . $zoneId . '/records/' . $RecordId, [
            'Disabled' => ($Status == '0' || $Status === false),
        ]);
        return $data !== false;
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
        $data = $this->request('POST', '/dnszone', ['Domain' => trim((string)$Domain)]);
        if ($data && isset($data['Id'])) {
            return ['id' => (string)$data['Id'], 'name' => (string)($data['Domain'] ?? $Domain)];
        }
        return false;
    }

    private function buildPayload($Name, $Type, $Value, $TTL, $MX, $Weight, $Remark)
    {
        $typeUpper = strtoupper(trim((string)$Type));
        if (!isset(self::TYPE_TO_INT[$typeUpper])) {
            $this->error = 'Bunny DNS 暂不支持 ' . $typeUpper . ' 记录类型';
            return false;
        }
        $name = trim((string)$Name);
        if ($name === '@') $name = '';
        $val = trim((string)$Value);

        $payload = [
            'Type' => self::TYPE_TO_INT[$typeUpper],
            'Name' => $name,
            'Value' => $val,
            'Ttl' => max(60, intval($TTL)),
        ];
        if ($typeUpper === 'MX') {
            $payload['Priority'] = max(0, intval($MX));
        } elseif ($typeUpper === 'SRV') {
            $parts = preg_split('/\s+/', $val, 4);
            if (count($parts) >= 4) {
                $payload['Priority'] = intval($parts[0]);
                $payload['Weight'] = intval($parts[1]);
                $payload['Port'] = intval($parts[2]);
                $payload['Value'] = $parts[3];
            }
        } elseif ($typeUpper === 'CAA') {
            $parts = preg_split('/\s+/', $val, 3);
            if (count($parts) >= 3) {
                $payload['Flags'] = intval($parts[0]);
                $payload['Tag'] = $parts[1];
                $payload['Value'] = trim($parts[2], '"');
            }
        }
        if ($Weight !== null && intval($Weight) > 0 && $typeUpper !== 'SRV') {
            $payload['Weight'] = intval($Weight);
        }
        if ($Remark !== null && $Remark !== '') {
            $payload['Comment'] = (string)$Remark;
        }
        return $payload;
    }

    private function resolveZoneId(): ?string
    {
        if ($this->domainid !== '' && ctype_digit($this->domainid)) {
            return $this->domainid;
        }
        $res = $this->getDomainList($this->domain, 1, 50);
        if ($res && !empty($res['list'])) {
            foreach ($res['list'] as $row) {
                if (strcasecmp($row['Domain'], $this->domain) === 0) {
                    $this->domainid = $row['DomainId'];
                    return $this->domainid;
                }
            }
        }
        $this->error = '未找到对应的 Bunny DNS Zone ID';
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
            'AccessKey' => $this->apikey,
            'Accept' => 'application/json',
        ];
        $body = null;
        if ($method === 'GET') {
            if (!empty($params)) {
                $url .= '?' . http_build_query($params);
            }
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
        $this->error = (string)($arr['Message'] ?? ($arr['ErrorKey'] ?? ('Bunny API 错误 (HTTP ' . $code . ')')));
        return false;
    }
}
