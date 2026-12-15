<?php

namespace app\lib\dns;

use app\lib\DnsHelper;
use app\lib\DnsInterface;
use Exception;

/**
 * Porkbun DNS 驱动（API v3）
 * @see https://porkbun.com/api/json/v3/documentation
 */
class porkbun implements DnsInterface
{
    private string $apikey;
    private string $secretapikey;
    private string $baseUrl = 'https://api.porkbun.com/api/json/v3';
    private ?string $error = null;
    private string $domain;
    private bool $proxy;

    public function __construct($config)
    {
        $this->apikey = trim((string)($config['apikey'] ?? ''));
        $this->secretapikey = trim((string)($config['secretapikey'] ?? ''));
        $this->domain = trim((string)($config['domain'] ?? ''));
        $this->proxy = isset($config['proxy']) ? ($config['proxy'] == 1) : false;
    }

    public function getError()
    {
        return $this->error;
    }

    public function check()
    {
        $data = $this->request('/ping');
        return $data !== false;
    }

    public function getDomainList($KeyWord = null, $PageNumber = 1, $PageSize = 20)
    {
        $data = $this->request('/domain/listAll');
        if ($data === false) return false;

        $list = [];
        foreach (($data['domains'] ?? []) as $row) {
            $name = trim((string)($row['domain'] ?? ''));
            if ($name === '') continue;
            if (!isNullOrEmpty($KeyWord) && stripos($name, (string)$KeyWord) === false) continue;
            $list[] = [
                'DomainId' => $name,
                'Domain' => $name,
                'RecordCount' => 0,
            ];
        }
        $total = count($list);
        $list = array_slice($list, (max(1, intval($PageNumber)) - 1) * max(1, intval($PageSize)), max(1, intval($PageSize)));
        return ['total' => $total, 'list' => $list];
    }

    public function getDomainDates()
    {
        $data = $this->request('/domain/listAll');
        if ($data === false) return false;
        foreach (($data['domains'] ?? []) as $row) {
            if (strcasecmp((string)($row['domain'] ?? ''), $this->domain) === 0 && !empty($row['expireDate'])) {
                $expTs = strtotime((string)$row['expireDate']);
                $regTs = !empty($row['createDate']) ? strtotime((string)$row['createDate']) : false;
                if ($expTs !== false) {
                    return [
                        'regtime' => $regTs !== false ? date('Y-m-d H:i:s', $regTs) : null,
                        'expiretime' => date('Y-m-d H:i:s', $expTs),
                    ];
                }
            }
        }
        return false;
    }

    public function getDomainRecords($PageNumber = 1, $PageSize = 20, $KeyWord = null, $SubDomain = null, $Value = null, $Type = null, $Line = null, $Status = null)
    {
        $data = $this->request('/dns/retrieve/' . rawurlencode($this->domain));
        if ($data === false) return false;

        $list = [];
        foreach (($data['records'] ?? []) as $row) {
            $name = $this->fromFqdn((string)($row['name'] ?? ''));
            $type = strtoupper((string)($row['type'] ?? ''));
            $list[] = [
                'RecordId' => (string)($row['id'] ?? ''),
                'Domain' => $this->domain,
                'Name' => $name,
                'Type' => $type,
                'Value' => (string)($row['content'] ?? ''),
                'Line' => 'default',
                'TTL' => intval($row['ttl'] ?? 600),
                'MX' => ($type === 'MX' || $type === 'SRV') && isset($row['prio']) ? intval($row['prio']) : null,
                'Status' => '1',
                'Weight' => null,
                'Remark' => isset($row['notes']) && $row['notes'] !== '' ? (string)$row['notes'] : null,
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
        $data = $this->request('/dns/retrieve/' . rawurlencode($this->domain) . '/' . $RecordId);
        if ($data === false || empty($data['records'][0])) return false;
        $row = $data['records'][0];
        $type = strtoupper((string)($row['type'] ?? ''));
        return [
            'RecordId' => (string)$row['id'],
            'Domain' => $this->domain,
            'Name' => $this->fromFqdn((string)($row['name'] ?? '')),
            'Type' => $type,
            'Value' => (string)($row['content'] ?? ''),
            'Line' => 'default',
            'TTL' => intval($row['ttl'] ?? 600),
            'MX' => $type === 'MX' ? intval($row['prio'] ?? 0) : null,
            'Status' => '1',
            'Weight' => null,
            'Remark' => $row['notes'] ?? null,
            'UpdateTime' => null,
        ];
    }

    public function addDomainRecord($Name, $Type, $Value, $Line = 'default', $TTL = 600, $MX = 1, $Weight = null, $Remark = null)
    {
        $payload = $this->buildRecordPayload($Name, $Type, $Value, $TTL, $MX, $Remark);
        $data = $this->request('/dns/create/' . rawurlencode($this->domain), $payload);
        if ($data === false) return false;
        return isset($data['id']) ? (string)$data['id'] : true;
    }

    public function updateDomainRecord($RecordId, $Name, $Type, $Value, $Line = 'default', $TTL = 600, $MX = 1, $Weight = null, $Remark = null)
    {
        if (!$this->validateRecordId($RecordId)) return false;
        $payload = $this->buildRecordPayload($Name, $Type, $Value, $TTL, $MX, $Remark);
        $data = $this->request('/dns/edit/' . rawurlencode($this->domain) . '/' . $RecordId, $payload);
        return $data !== false;
    }

    public function updateDomainRecordRemark($RecordId, $Remark)
    {
        return false;
    }

    public function deleteDomainRecord($RecordId)
    {
        if (!$this->validateRecordId($RecordId)) return false;
        $data = $this->request('/dns/delete/' . rawurlencode($this->domain) . '/' . $RecordId);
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
        return 600;
    }

    public function addDomain($Domain)
    {
        return false;
    }

    private function buildRecordPayload($Name, $Type, $Value, $TTL, $MX, $Remark): array
    {
        $name = trim((string)$Name);
        if ($name === '@') $name = '';
        $type = strtoupper(trim((string)$Type));
        $payload = [
            'name' => $name,
            'type' => $type,
            'content' => trim((string)$Value),
            'ttl' => (string)max(600, intval($TTL)),
        ];
        if ($type === 'MX' || $type === 'SRV') {
            $payload['prio'] = (string)max(0, intval($MX));
        }
        if ($Remark !== null && $Remark !== '') {
            $payload['notes'] = (string)$Remark;
        }
        return $payload;
    }

    private function fromFqdn(string $fqdn): string
    {
        $fqdn = rtrim($fqdn, '.');
        $domain = rtrim($this->domain, '.');
        if ($fqdn === '' || strcasecmp($fqdn, $domain) === 0) return '@';
        $suffix = '.' . $domain;
        if (strlen($fqdn) > strlen($suffix) && strcasecmp(substr($fqdn, -strlen($suffix)), $suffix) === 0) {
            return substr($fqdn, 0, -strlen($suffix));
        }
        return $fqdn;
    }

    private function validateRecordId($RecordId): bool
    {
        if (DnsHelper::isSafeRecordId($RecordId)) return true;
        $this->error = '记录ID格式错误';
        return false;
    }

    protected function request(string $path, array $body = [])
    {
        $payload = array_merge([
            'apikey' => $this->apikey,
            'secretapikey' => $this->secretapikey,
        ], $body);

        try {
            $response = http_request(
                $this->baseUrl . $path,
                json_encode($payload, JSON_UNESCAPED_UNICODE),
                null,
                null,
                ['Content-Type' => 'application/json'],
                $this->proxy,
                'POST',
                30
            );
        } catch (Exception $e) {
            $this->error = $e->getMessage();
            return false;
        }

        $arr = json_decode((string)($response['body'] ?? ''), true);
        if (!is_array($arr)) {
            $this->error = '响应解析失败 (HTTP ' . ($response['code'] ?? 0) . ')';
            return false;
        }
        if (strtoupper((string)($arr['status'] ?? '')) === 'SUCCESS') {
            return $arr;
        }
        $this->error = (string)($arr['message'] ?? ('Porkbun API 错误 (HTTP ' . ($response['code'] ?? 0) . ')'));
        return false;
    }
}
