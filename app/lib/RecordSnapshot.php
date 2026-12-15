<?php

namespace app\lib;

use think\facade\Db;

/**
 * 域名解析记录快照、Diff 对比与一键回滚服务
 */
class RecordSnapshot
{
    private const MAX_SNAPSHOTS_PER_DOMAIN = 50;
    private static bool $tableChecked = false;

    public static function ensureTable(): bool
    {
        if (self::$tableChecked) {
            return true;
        }
        try {
            if (!DbHelper::tableExists('record_snapshot')) {
                $prefix = DbHelper::prefix();
                $sql = "CREATE TABLE IF NOT EXISTS `{$prefix}record_snapshot` (
  `id` int(11) unsigned NOT NULL AUTO_INCREMENT,
  `did` int(11) unsigned NOT NULL,
  `domain` varchar(255) NOT NULL,
  `uid` int(11) unsigned NOT NULL DEFAULT 0,
  `username` varchar(64) DEFAULT NULL,
  `source` varchar(20) NOT NULL DEFAULT 'web',
  `action` varchar(64) NOT NULL,
  `record_count` int(11) unsigned NOT NULL DEFAULT 0,
  `records` mediumtext DEFAULT NULL,
  `remark` varchar(200) DEFAULT NULL,
  `addtime` datetime NOT NULL,
  PRIMARY KEY (`id`),
  KEY `did` (`did`),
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
     * 拉取指定域名的全部解析记录（自动处理服务端分页）
     *
     * @return array<int, array<string, mixed>>|false
     */
    public static function fetchAllRecords(array $drow)
    {
        $dns = DnsHelper::getModel($drow['aid'], $drow['name'], $drow['thirdid']);
        if (!$dns) {
            return false;
        }
        $dnstype = Db::name('account')->where('id', $drow['aid'])->value('type');
        $isClientPage = !empty(DnsHelper::$dns_config[$dnstype]['page']);

        $all = [];
        $page = 1;
        $pageSize = 100;
        $maxPages = 20;

        while ($page <= $maxPages) {
            $res = $dns->getDomainRecords($page, $pageSize);
            if ($res === false || !is_array($res)) {
                return $page === 1 ? false : $all;
            }
            $list = $res['list'] ?? [];
            foreach ($list as $row) {
                $all[] = self::normalizeRecord($row);
            }
            $total = intval($res['total'] ?? count($all));
            if ($isClientPage || count($list) < $pageSize || count($all) >= $total) {
                break;
            }
            $page++;
        }

        return $all;
    }

    /**
     * 为域名拍摄一份解析记录快照（异常静默，避免阻断主写操作）
     *
     * @return int|false 快照 ID
     */
    public static function capture(array $drow, string $action, ?string $source = null, ?string $remark = null, ?array $records = null)
    {
        try {
            if (!self::ensureTable()) {
                return false;
            }
            if ($records === null) {
                $records = self::fetchAllRecords($drow);
                if ($records === false) {
                    return false;
                }
            } else {
                $records = array_map([self::class, 'normalizeRecord'], $records);
            }

            if ($source === null) {
                $source = !empty(request()->isApi) ? 'mcp' : 'web';
            }

            $user = request()->user ?? [];
            $id = Db::name('record_snapshot')->insertGetId([
                'did' => intval($drow['id']),
                'domain' => (string)$drow['name'],
                'uid' => intval($user['id'] ?? 0),
                'username' => isset($user['username']) ? (string)$user['username'] : null,
                'source' => $source,
                'action' => mb_substr($action, 0, 64),
                'record_count' => count($records),
                'records' => json_encode($records, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE),
                'remark' => $remark !== null ? mb_substr($remark, 0, 200) : null,
                'addtime' => date('Y-m-d H:i:s'),
            ]);

            self::pruneOldSnapshots(intval($drow['id']));
            return intval($id);
        } catch (\Throwable $e) {
            return false;
        }
    }

    /**
     * 计算目标快照相对当前线上记录的差异（回滚到快照所需操作）
     */
    public static function diff(array $targetRecords, array $currentRecords): array
    {
        $targetFiltered = array_values(array_filter(array_map([self::class, 'normalizeRecord'], $targetRecords), [self::class, 'isManageable']));
        $currentFiltered = array_values(array_filter(array_map([self::class, 'normalizeRecord'], $currentRecords), [self::class, 'isManageable']));

        $currentMap = [];
        foreach ($currentFiltered as $idx => $rec) {
            $fp = self::fingerprint($rec);
            $currentMap[$fp][] = $idx;
        }

        $matchedCurrentIdx = [];
        $toAdd = [];
        $unchanged = [];

        foreach ($targetFiltered as $rec) {
            $fp = self::fingerprint($rec);
            if (!empty($currentMap[$fp])) {
                $idx = array_shift($currentMap[$fp]);
                $matchedCurrentIdx[$idx] = true;
                $unchanged[] = $rec;
            } else {
                $toAdd[] = $rec;
            }
        }

        $toDelete = [];
        foreach ($currentFiltered as $idx => $rec) {
            if (!isset($matchedCurrentIdx[$idx])) {
                $toDelete[] = $rec;
            }
        }

        return [
            'to_add' => $toAdd,
            'to_delete' => $toDelete,
            'unchanged_count' => count($unchanged),
            'target_count' => count($targetFiltered),
            'current_count' => count($currentFiltered),
        ];
    }

    /**
     * 回滚域名解析到指定快照
     */
    public static function rollback(array $drow, int $snapshotId, bool $dryRun = false): array
    {
        if (!self::ensureTable()) {
            return ['code' => -1, 'msg' => '快照表初始化失败'];
        }
        $snap = Db::name('record_snapshot')
            ->where('id', $snapshotId)
            ->where('did', intval($drow['id']))
            ->find();
        if (!$snap) {
            return ['code' => -1, 'msg' => '快照不存在'];
        }

        $targetRecords = json_decode((string)$snap['records'], true);
        if (!is_array($targetRecords)) {
            return ['code' => -1, 'msg' => '快照数据损坏'];
        }

        $currentRecords = self::fetchAllRecords($drow);
        if ($currentRecords === false) {
            return ['code' => -1, 'msg' => '拉取当前线上解析记录失败'];
        }

        $diff = self::diff($targetRecords, $currentRecords);
        if ($dryRun) {
            return [
                'code' => 0,
                'data' => [
                    'snapshot' => [
                        'id' => intval($snap['id']),
                        'action' => $snap['action'],
                        'source' => $snap['source'],
                        'record_count' => intval($snap['record_count']),
                        'remark' => $snap['remark'],
                        'addtime' => $snap['addtime'],
                    ],
                    'diff' => $diff,
                ],
            ];
        }

        if (empty($diff['to_add']) && empty($diff['to_delete'])) {
            return ['code' => 0, 'msg' => '当前线上记录已与该快照完全一致，无需回滚', 'data' => ['added' => 0, 'deleted' => 0, 'failed' => 0, 'errors' => []]];
        }

        // 回滚前先自动备份当前现场
        self::capture($drow, '回滚前自动备份', !empty(request()->isApi) ? 'mcp' : 'web', '回滚至快照 #' . $snapshotId . ' 前自动保存', $currentRecords);

        $dns = DnsHelper::getModel($drow['aid'], $drow['name'], $drow['thirdid']);
        if (!$dns) {
            return ['code' => -1, 'msg' => 'DNS 模块不存在'];
        }
        $dnstype = Db::name('account')->where('id', $drow['aid'])->value('type');
        $defaultLine = DnsHelper::$line_name[$dnstype]['DEF'] ?? 'default';

        $added = 0;
        $deleted = 0;
        $failed = 0;
        $errors = [];

        // 先删除差异记录中与待恢复记录主机名冲突的（避免 CNAME 与 A/AAAA 互斥报错）
        $addHosts = [];
        foreach ($diff['to_add'] as $rec) {
            $addHosts[strtolower($rec['Name'])] = true;
        }

        $deferredDelete = [];
        foreach ($diff['to_delete'] as $rec) {
            if (isset($addHosts[strtolower($rec['Name'])]) && !empty($rec['RecordId'])) {
                if ($dns->deleteDomainRecord($rec['RecordId'])) {
                    $deleted++;
                } else {
                    $failed++;
                    $errors[] = '删除 ' . $rec['Name'] . ' [' . $rec['Type'] . '] 失败：' . $dns->getError();
                }
            } else {
                $deferredDelete[] = $rec;
            }
        }

        foreach ($diff['to_add'] as $rec) {
            $line = ($rec['Line'] !== '' && $rec['Line'] !== null) ? $rec['Line'] : $defaultLine;
            $ttl = intval($rec['TTL'] ?: 600);
            $mx = $rec['MX'] !== null ? intval($rec['MX']) : 1;
            $res = $dns->addDomainRecord($rec['Name'], $rec['Type'], $rec['Value'], $line, $ttl, $mx, $rec['Weight'] ?? null, $rec['Remark'] ?? null);
            if ($res) {
                $added++;
            } else {
                $failed++;
                $errors[] = '恢复 ' . $rec['Name'] . ' [' . $rec['Type'] . '] ' . $rec['Value'] . ' 失败：' . $dns->getError();
            }
        }

        foreach ($deferredDelete as $rec) {
            if (empty($rec['RecordId'])) {
                continue;
            }
            if ($dns->deleteDomainRecord($rec['RecordId'])) {
                $deleted++;
            } else {
                $failed++;
                $errors[] = '删除 ' . $rec['Name'] . ' [' . $rec['Type'] . '] 失败：' . $dns->getError();
            }
        }

        $msg = "回滚完成：恢复 {$added} 条，删除 {$deleted} 条" . ($failed > 0 ? "，失败 {$failed} 条" : '');
        return [
            'code' => $failed > 0 && $added === 0 && $deleted === 0 ? -1 : 0,
            'msg' => $msg,
            'data' => [
                'added' => $added,
                'deleted' => $deleted,
                'failed' => $failed,
                'errors' => array_slice($errors, 0, 20),
            ],
        ];
    }

    public static function normalizeRecord(array $row): array
    {
        $val = $row['Value'] ?? '';
        if (is_array($val)) {
            $val = implode(',', $val);
        }
        return [
            'RecordId' => isset($row['RecordId']) ? (string)$row['RecordId'] : '',
            'Name' => trim((string)($row['Name'] ?? '@')) ?: '@',
            'Type' => strtoupper(trim((string)($row['Type'] ?? ''))),
            'Value' => trim((string)$val),
            'Line' => (string)($row['Line'] ?? 'default'),
            'TTL' => intval($row['TTL'] ?? 600),
            'MX' => isset($row['MX']) && $row['MX'] !== '' && $row['MX'] !== null ? intval($row['MX']) : null,
            'Weight' => $row['Weight'] ?? null,
            'Remark' => $row['Remark'] ?? null,
            'Status' => (string)($row['Status'] ?? '1'),
        ];
    }

    public static function isManageable(array $rec): bool
    {
        if ($rec['Type'] === '') {
            return false;
        }
        if ($rec['Name'] === '@' && in_array($rec['Type'], ['NS', 'SOA'], true)) {
            return false;
        }
        return true;
    }

    public static function fingerprint(array $rec): string
    {
        return strtolower($rec['Name']) . '|' . strtoupper($rec['Type']) . '|' . rtrim($rec['Value'], '.') . '|' . $rec['Line'] . '|' . ($rec['MX'] ?? '');
    }

    private static function pruneOldSnapshots(int $did): void
    {
        $ids = Db::name('record_snapshot')
            ->where('did', $did)
            ->order('id', 'desc')
            ->limit(self::MAX_SNAPSHOTS_PER_DOMAIN, 200)
            ->column('id');
        if (!empty($ids)) {
            Db::name('record_snapshot')->whereIn('id', $ids)->delete();
        }
    }
}
