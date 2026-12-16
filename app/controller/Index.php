<?php

namespace app\controller;

use app\BaseController;
use app\lib\DbHelper;
use Exception;
use think\facade\Db;
use think\facade\View;
use think\facade\Cache;

class Index extends BaseController
{
    public function index()
    {
        if ($this->request->user['type'] == 'domain') {
            return redirect('/record/' . $this->request->user['id']);
        }
        if ($this->request->isAjax()) {
            if (input('post.do') == 'stat') {
                return json($this->buildStat());
            }
            return json(['code' => -3]);
        }

        if (config('app.dbversion') && config_get('version') != config('app.dbversion')) {
            $this->db_update();
        }

        $mysqlVersion = DbHelper::version();
        $info = [
            'framework_version' => app()->version(),
            'php_version' => PHP_VERSION,
            'mysql_version' => $mysqlVersion,
            'software' => $_SERVER['SERVER_SOFTWARE'] ?? '未知',
            'os' => php_uname(),
            'date' => date("Y-m-d H:i:s"),
        ];
        View::assign('info', $info);
        View::assign('initialStat', $this->buildStat());
        View::assign('checkupdate', '//auth.cccyun.cc/app/dnsmgr.php?ver=' . config('app.version'));
        return view();
    }

    private function buildStat(): array
    {
        $stat = [];
        if ($this->request->user['level'] == 2) {
            $stat['domains'] = (int)Db::name('domain')->count();
        } else {
            $stat['domains'] = (int)Db::name('domain')->where('name', 'in', $this->request->user['permission'])->count();
        }

        $now = date('Y-m-d H:i:s');
        $in7d = date('Y-m-d H:i:s', time() + 86400 * 7);

        $certRow = Db::name('cert_order')->fieldRaw(
            "COUNT(*) AS total,
            SUM(CASE WHEN status = 3 THEN 1 ELSE 0 END) AS s3,
            SUM(CASE WHEN status < 0 THEN 1 ELSE 0 END) AS s5,
            SUM(CASE WHEN expiretime IS NOT NULL AND expiretime < ? AND expiretime >= ? THEN 1 ELSE 0 END) AS s6,
            SUM(CASE WHEN expiretime IS NOT NULL AND expiretime < ? THEN 1 ELSE 0 END) AS s7",
            [$in7d, $now, $now]
        )->find() ?: [];
        $stat['certs'] = (int)($certRow['total'] ?? 0);
        $stat['certorder_status_3'] = (int)($certRow['s3'] ?? 0);
        $stat['certorder_status_5'] = (int)($certRow['s5'] ?? 0);
        $stat['certorder_status_6'] = (int)($certRow['s6'] ?? 0);
        $stat['certorder_status_7'] = (int)($certRow['s7'] ?? 0);

        $depRow = Db::name('cert_deploy')->fieldRaw(
            "COUNT(*) AS total,
            SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS s0,
            SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS s1,
            SUM(CASE WHEN status = -1 THEN 1 ELSE 0 END) AS s2"
        )->find() ?: [];
        $stat['deploys'] = (int)($depRow['total'] ?? 0);
        $stat['certdeploy_status_0'] = (int)($depRow['s0'] ?? 0);
        $stat['certdeploy_status_1'] = (int)($depRow['s1'] ?? 0);
        $stat['certdeploy_status_2'] = (int)($depRow['s2'] ?? 0);

        if (!DbHelper::isSqlite()) {
            $dmRow = Db::name('dmtask')->fieldRaw(
                "COUNT(*) AS total,
                SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS act,
                SUM(CASE WHEN status = 0 THEN 1 ELSE 0 END) AS s0,
                SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS s1"
            )->find() ?: [];
            $stat['tasks'] = (int)($dmRow['total'] ?? 0);
            $run_time = config_get('run_time', null, true);
            $stat['dmonitor_state'] = $run_time ? (time() - strtotime($run_time) > 10 ? 0 : 1) : 0;
            $stat['dmonitor_active'] = (int)($dmRow['act'] ?? 0);
            $stat['dmonitor_status_0'] = (int)($dmRow['s0'] ?? 0);
            $stat['dmonitor_status_1'] = (int)($dmRow['s1'] ?? 0);
        }

        $opRow = Db::name('optimizeip')->fieldRaw(
            "SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS act,
            SUM(CASE WHEN status = 1 THEN 1 ELSE 0 END) AS s1,
            SUM(CASE WHEN status = 2 THEN 1 ELSE 0 END) AS s2"
        )->find() ?: [];
        $stat['optimizeip_active'] = (int)($opRow['act'] ?? 0);
        $stat['optimizeip_status_1'] = (int)($opRow['s1'] ?? 0);
        $stat['optimizeip_status_2'] = (int)($opRow['s2'] ?? 0);

        return $stat;
    }

    private function db_update()
    {
        $sqls = DbHelper::loadSqlFile(app()->getAppPath() . 'sql/update.sql', DbHelper::prefix(), DbHelper::isSqlite());
        foreach ($sqls as $value) {
            try {
                Db::execute($value);
            } catch (Exception $e) {
            }
        }
        config_set('version', config('app.dbversion'));
        Cache::clear();
        if(Db::name('account')->count() > 0 && Db::name('account')->whereNotNull('config')->count() == 0) {
            $accounts = Db::name('account')->select();
            foreach ($accounts as $account) {
                if (!empty($account['config']) || !isset(\app\lib\DnsHelper::$dns_config[$account['type']])) continue;
                $config = [];
                $account_fields = ['name', 'sk', 'ext'];
                $i = 0;
                foreach(\app\lib\DnsHelper::$dns_config[$account['type']]['config'] as $field => $item) {
                    if ($field == 'proxy') {
                        $config[$field] = $account['proxy'];
                        break;
                    }
                    if ($i >= 3) break;
                    $account_field = $account_fields[$i++];
                    $config[$field] = isset($account[$account_field]) ? $account[$account_field] : '';
                }
                Db::name('account')->where('id', $account['id'])->update(['config' => json_encode($config)]);
            }
        }
    }

    public function changeskin()
    {
        $skin = input('post.skin');
        if ($this->request->user['level'] == 2) {
            if (cookie('admin_skin')) {
                cookie('admin_skin', null);
            }
            config_set('admin_skin', $skin);
            Cache::delete('configs');
        } else {
            cookie('admin_skin', $skin);
        }
        return json(['code' => 0, 'msg' => 'succ']);
    }

    public function cleancache()
    {
        if (!checkPermission(1)) return $this->alert('error', '无权限');
        Cache::clear();
        clearDirectory(app()->getRuntimePath().'cache/');
        clearDirectory(app()->getRuntimePath().'temp/');
        return json(['code' => 0, 'msg' => 'succ']);
    }

    public function doc()
    {
        if (!checkPermission(1)) return $this->alert('error', '无权限');
        View::assign('siteurl', $this->request->root(true));
        return view();
    }

    public function setpwd()
    {
        if (!checkPermission(1)) return $this->alert('error', '无权限');
        if ($this->request->isPost()) {
            $oldpwd = input('post.oldpwd');
            $newpwd = input('post.newpwd');
            $newpwd2 = input('post.newpwd2');
            if (empty($oldpwd) || empty($newpwd) || empty($newpwd2)) {
                return json(['code' => -1, 'msg' => '密码不能为空']);
            }
            if ($newpwd != $newpwd2) {
                return json(['code' => -1, 'msg' => '两次输入的密码不一致']);
            }
            if (!password_verify($oldpwd, $this->request->user['password'])) {
                return json(['code' => -1, 'msg' => '原密码错误']);
            }
            Db::name('user')->where('id', $this->request->user['id'])->update(['password' => password_hash($newpwd, PASSWORD_DEFAULT)]);
            return json(['code' => 0, 'msg' => 'succ']);
        }
        View::assign('user', $this->request->user);
        return view();
    }

    public function totp()
    {
        if (!checkPermission(1)) return $this->alert('error', '无权限');
        $action = input('param.action');
        if ($action == 'generate') {
            try {
                $totp = \app\lib\TOTP::create();
                $totp->setLabel($this->request->user['username']);
                $totp->setIssuer('DNS Manager');
                return json(['code' => 0, 'data' => ['secret' => $totp->getSecret(), 'qrcode' => $totp->getProvisioningUri()]]);
            } catch (Exception $e) {
                return json(['code' => -1, 'msg' => $e->getMessage()]);
            }
        } elseif ($action == 'bind') {
            $secret = input('post.secret');
            $code = input('post.code');
            if (empty($secret)) return json(['code' => -1, 'msg' => '密钥不能为空']);
            if (empty($code)) return json(['code' => -1, 'msg' => '请输入动态口令']);
            try {
                $totp = \app\lib\TOTP::create($secret);
                if (!$totp->verify($code)) {
                    return json(['code' => -1, 'msg' => '动态口令错误']);
                }
            } catch (Exception $e) {
                return json(['code' => -1, 'msg' => $e->getMessage()]);
            }
            Db::name('user')->where('id', $this->request->user['id'])->update(['totp_open' => 1, 'totp_secret' => $secret]);
            return json(['code' => 0, 'msg' => 'succ']);
        } elseif ($action == 'close') {
            Db::name('user')->where('id', $this->request->user['id'])->update(['totp_open' => 0, 'totp_secret' => null]);
            return json(['code' => 0, 'msg' => 'succ']);
        }
    }

    public function quick_search()
    {
        if (!checkPermission(1)) return json(['code' => -1, 'data' => ['domains' => [], 'accounts' => []]]);
        $kw = trim((string)input('post.kw', ''));
        $isAdmin = intval($this->request->user['level'] ?? 0) === 2;

        $domainQuery = Db::name('domain')->alias('A')
            ->leftJoin('account B', 'A.aid = B.id')
            ->field('A.id,A.name,A.remark,B.type');
        if (!$isAdmin) {
            $domainQuery->where('A.is_hide', 0)->where('A.name', 'in', $this->request->user['permission'] ?? []);
        }
        if ($kw !== '') {
            $domainQuery->whereLike('A.name|A.remark', '%' . $kw . '%');
        }
        $domains = $domainQuery->order('A.id', 'desc')->limit(10)->select()->toArray();
        foreach ($domains as &$d) {
            $d['typename'] = \app\lib\DnsHelper::$dns_config[$d['type']]['name'] ?? ($d['type'] ?: '未知');
            $d['url'] = '/record/' . $d['id'];
        }

        $accounts = [];
        if ($isAdmin) {
            $accQuery = Db::name('account')->field('id,type,name,remark');
            if ($kw !== '') {
                $accQuery->whereLike('name|remark|type', '%' . $kw . '%');
            }
            $accounts = $accQuery->order('id', 'desc')->limit(6)->select()->toArray();
            foreach ($accounts as &$a) {
                $a['typename'] = \app\lib\DnsHelper::$dns_config[$a['type']]['name'] ?? ($a['type'] ?: '未知');
                $a['url'] = '/account?kw=' . rawurlencode((string)$a['name']);
            }
        }

        return json(['code' => 0, 'data' => ['domains' => $domains, 'accounts' => $accounts]]);
    }

    public function test()
    {

    }
}
