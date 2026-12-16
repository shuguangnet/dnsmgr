<?php

declare (strict_types=1);

namespace app\middleware;

use think\facade\View;

class ViewOutput
{
    /**
     * 处理请求
     *
     * @param \think\Request $request
     * @param \Closure $next
     * @return Response
     */
    public function handle($request, \Closure $next)
    {
        View::assign('islogin', $request->islogin);
        View::assign('user', $request->user);
        View::assign('skin', getAdminSkin());
        $response = $next($request);
        if ($request->header('X-SPA-Data') === '1') {
            $content = $response->getContent();
            if (is_string($content) && str_starts_with($content, '{"page":')) {
                $response->contentType('application/json');
                $response->header(['X-SPA-Response' => '1']);
            }
        }
        return $response;
    }
}
