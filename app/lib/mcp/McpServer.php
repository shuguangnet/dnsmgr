<?php

namespace app\lib\mcp;

class McpServer
{
    const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

    private $registry;

    public function __construct()
    {
        $this->registry = new ToolRegistry();
    }

    /**
     * 处理 HTTP 请求体，返回需要输出的数据；返回 null 表示无需响应内容（仅通知）
     */
    public function handleBody(string $body)
    {
        $payload = json_decode($body, true);
        if (!is_array($payload)) {
            return $this->error(null, -32700, 'Parse error');
        }

        if (array_is_list($payload)) {
            if (empty($payload)) {
                return $this->error(null, -32600, 'Invalid Request');
            }
            $responses = [];
            foreach ($payload as $message) {
                $res = $this->handleMessage($message);
                if ($res !== null) {
                    $responses[] = $res;
                }
            }
            return empty($responses) ? null : $responses;
        }

        return $this->handleMessage($payload);
    }

    private function handleMessage($message)
    {
        if (!is_array($message) || ($message['jsonrpc'] ?? null) !== '2.0' || !isset($message['method']) || !is_string($message['method'])) {
            if (is_array($message) && !isset($message['method']) && (isset($message['result']) || isset($message['error']))) {
                return null;
            }
            return $this->error($message['id'] ?? null, -32600, 'Invalid Request');
        }

        $isNotification = !array_key_exists('id', $message);
        $id = $message['id'] ?? null;
        $params = isset($message['params']) && is_array($message['params']) ? $message['params'] : [];
        $startTime = microtime(true);

        try {
            switch ($message['method']) {
                case 'initialize':
                    $result = $this->initialize($params);
                    AuditLogger::record([
                        'method' => 'initialize',
                        'is_write' => 0,
                        'status' => 1,
                        'duration' => $this->elapsedMs($startTime),
                        'request' => [
                            'protocolVersion' => $params['protocolVersion'] ?? '',
                            'clientInfo' => $params['clientInfo'] ?? null,
                        ],
                        'response' => 'connected (' . ($result['protocolVersion'] ?? '') . ')',
                    ]);
                    break;
                case 'ping':
                    $result = new \stdClass();
                    break;
                case 'tools/list':
                    $result = ['tools' => $this->registry->listTools()];
                    break;
                case 'tools/call':
                    $name = $params['name'] ?? null;
                    if (!is_string($name) || $name === '') {
                        AuditLogger::record([
                            'method' => 'tools/call',
                            'is_write' => 0,
                            'status' => 0,
                            'duration' => $this->elapsedMs($startTime),
                            'request' => $params,
                            'response' => 'Invalid params: name is required',
                        ]);
                        return $isNotification ? null : $this->error($id, -32602, 'Invalid params: name is required');
                    }
                    $arguments = $params['arguments'] ?? [];
                    if (!is_array($arguments)) {
                        AuditLogger::record([
                            'method' => 'tools/call',
                            'tool' => $name,
                            'is_write' => 0,
                            'status' => 0,
                            'duration' => $this->elapsedMs($startTime),
                            'request' => $params,
                            'response' => 'Invalid params: arguments must be an object',
                        ]);
                        return $isNotification ? null : $this->error($id, -32602, 'Invalid params: arguments must be an object');
                    }
                    if (!$this->registry->has($name)) {
                        AuditLogger::record([
                            'method' => 'tools/call',
                            'tool' => $name,
                            'is_write' => 0,
                            'status' => 0,
                            'duration' => $this->elapsedMs($startTime),
                            'request' => $arguments,
                            'response' => 'Unknown tool: ' . $name,
                        ]);
                        return $isNotification ? null : $this->error($id, -32602, 'Unknown tool: ' . $name);
                    }

                    $actionName = $this->registry->resolveActionName($name, $arguments);
                    $isWrite = !$this->registry->isReadOnlyTool($name);
                    $tokenPolicy = request()->mcpToken ?? null;

                    if (!TokenManager::isToolVisible($tokenPolicy, $name, $isWrite)) {
                        $denyMsg = !empty($tokenPolicy['readonly']) && $isWrite
                            ? '当前 MCP Token 为只读模式，禁止执行写操作'
                            : '当前 MCP Token 未授权调用工具：' . $name;
                        $result = ControllerInvoker::result(['code' => -1, 'msg' => $denyMsg], true);
                        AuditLogger::record([
                            'method' => 'tools/call',
                            'tool' => $name,
                            'action' => $actionName,
                            'is_write' => $isWrite ? 1 : 0,
                            'status' => 0,
                            'duration' => $this->elapsedMs($startTime),
                            'request' => $arguments,
                            'response' => $denyMsg,
                        ]);
                        break;
                    }

                    if ($isWrite && config_get('mcp_readonly', '0') == '1') {
                        $result = ControllerInvoker::result(['code' => -1, 'msg' => 'MCP 当前已开启全局只读保护，禁止执行写操作'], true);
                        AuditLogger::record([
                            'method' => 'tools/call',
                            'tool' => $name,
                            'action' => $actionName,
                            'is_write' => 1,
                            'status' => 0,
                            'duration' => $this->elapsedMs($startTime),
                            'request' => $arguments,
                            'response' => 'MCP 全局只读保护已拦截写操作',
                        ]);
                        break;
                    }

                    if ($isWrite) {
                        $lockedDomain = $this->findLockedDomain($name, $arguments);
                        if ($lockedDomain !== null) {
                            $lockMsg = '域名 ' . $lockedDomain . ' 已开启 MCP 写保护锁，禁止通过 AI 修改';
                            $result = ControllerInvoker::result(['code' => -1, 'msg' => $lockMsg], true);
                            AuditLogger::record([
                                'method' => 'tools/call',
                                'tool' => $name,
                                'action' => $actionName,
                                'is_write' => 1,
                                'status' => 0,
                                'duration' => $this->elapsedMs($startTime),
                                'request' => $arguments,
                                'response' => $lockMsg,
                            ]);
                            break;
                        }
                    }

                    $result = $this->registry->call($name, $arguments);
                    $isErr = !empty($result['isError']);
                    AuditLogger::record([
                        'method' => 'tools/call',
                        'tool' => $name,
                        'action' => $actionName,
                        'is_write' => $isWrite ? 1 : 0,
                        'status' => $isErr ? 0 : 1,
                        'duration' => $this->elapsedMs($startTime),
                        'request' => $arguments,
                        'response' => $this->summarizeToolResult($result),
                    ]);
                    break;
                default:
                    if ($isNotification) {
                        return null;
                    }
                    return $this->error($id, -32601, 'Method not found: ' . $message['method']);
            }
        } catch (\Throwable $e) {
            AuditLogger::record([
                'method' => (string)$message['method'],
                'tool' => is_string($params['name'] ?? null) ? $params['name'] : null,
                'is_write' => 0,
                'status' => 0,
                'duration' => $this->elapsedMs($startTime),
                'request' => $params,
                'response' => 'Internal error: ' . $e->getMessage(),
            ]);
            return $isNotification ? null : $this->error($id, -32603, 'Internal error: ' . $e->getMessage());
        }

        if ($isNotification) {
            return null;
        }
        return ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result];
    }

    private function elapsedMs(float $startTime): int
    {
        return max(0, (int)round((microtime(true) - $startTime) * 1000));
    }

    private function summarizeToolResult(array $result)
    {
        if (isset($result['structuredContent'])) {
            $content = $result['structuredContent'];
            if (is_array($content)) {
                return $content;
            }
            if ($content instanceof \stdClass) {
                return [];
            }
        }
        return $result['content'][0]['text'] ?? '';
    }

    /**
     * 检查目标写操作涉及的域名是否已开启 MCP 写保护锁
     */
    private function findLockedDomain(string $toolName, array $args): ?string
    {
        try {
            \app\lib\DbHelper::ensureColumn('domain', 'is_mcp_lock', "tinyint(1) NOT NULL DEFAULT '0'");
            $domainIds = [];
            foreach (['domain_id', 'did', 'target_domain_id'] as $k) {
                if (!empty($args[$k]) && is_numeric($args[$k])) {
                    $domainIds[] = intval($args[$k]);
                }
            }
            if ($toolName === 'domain_manage') {
                if (!empty($args['id']) && is_numeric($args['id'])) {
                    $domainIds[] = intval($args['id']);
                }
                if (!empty($args['ids']) && is_array($args['ids'])) {
                    foreach ($args['ids'] as $id) {
                        if (is_numeric($id)) $domainIds[] = intval($id);
                    }
                }
            }
            $domainIds = array_values(array_unique(array_filter($domainIds)));
            if (!empty($domainIds)) {
                $locked = \think\facade\Db::name('domain')
                    ->whereIn('id', $domainIds)
                    ->where('is_mcp_lock', 1)
                    ->value('name');
                if ($locked) {
                    return (string)$locked;
                }
            }
            if (!empty($args['domain']) && is_string($args['domain'])) {
                $locked = \think\facade\Db::name('domain')
                    ->where('name', trim($args['domain']))
                    ->where('is_mcp_lock', 1)
                    ->value('name');
                if ($locked) {
                    return (string)$locked;
                }
            }
        } catch (\Throwable $e) {
            return null;
        }
        return null;
    }

    private function initialize(array $params)
    {
        $requested = $params['protocolVersion'] ?? '';
        $version = in_array($requested, self::SUPPORTED_VERSIONS, true) ? $requested : self::SUPPORTED_VERSIONS[0];
        return [
            'protocolVersion' => $version,
            'capabilities' => [
                'tools' => ['listChanged' => false],
            ],
            'serverInfo' => [
                'name' => 'dnsmgr',
                'title' => '聚合DNS管理系统',
                'version' => (string)config_get('version', '1.0'),
            ],
            'instructions' => '聚合DNS管理系统MCP接口。通常先调用 domain_query(action=list) 获取域名ID，再用 record_query / record_manage 管理解析记录。添加账户或部署任务前可调用 list_provider_types 查看各服务商需要的配置字段。',
        ];
    }

    private function error($id, int $code, string $message)
    {
        return ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $code, 'message' => $message]];
    }
}
