<?php

namespace App\Http\Middleware;

use App\Models\User;
use Illuminate\Support\Facades\DB;

class EnsureAdmin
{
    public function handle($request, \Closure $next)
    {
        $user = $request->user();
        $method = $request->route()->getActionMethod();
        abort_unless($user->role === User::ROLE_ADMIN, 403, 'Bạn không có quyền thực hiện thao tác này.');
        if ($request->isMethodSafe()) {
            return $next($request);
        }

        return DB::transaction(function () use ($next, $user, $request, $method) {
            $target = $request->path();
            $response = $next($request);
            if ($response->isSuccessful()) {
                $object = $response->getOriginalContent();
                $id = data_get($object, 'id');
                $label = match ($request->method()) {
                    'POST' => 'Tạo','DELETE' => 'Xóa',default => 'Cập nhật'
                };
                $detail = match ($method) {
                    'status','moderate' => $request->input('status'),
                    'ready' => 'Đã pha xong',
                    'review' => $request->input('status') === 'approved' ? 'Duyệt hồ sơ ứng tuyển' : 'Từ chối hồ sơ ứng tuyển',
                    'reviewEvent' => $request->input('status') === 'approved' ? 'Duyệt sự kiện' : 'Từ chối sự kiện',
                    'savePost' => mb_substr((string) $request->input('title'), 0, 150),
                    'block' => $request->boolean('is_blocked') ? 'Khóa' : 'Mở khóa',
                    'expense' => $request->input('category').' · '.$request->input('amount').' đ',
                    default => mb_substr((string) $request->input('name', ''), 0, 150)
                };
                DB::table('staff_log')->insert(['actor' => $user->name, 'actor_id' => $user->id, 'action' => $label, 'target' => substr($target, 10).($id && $request->isMethod('post') ? ' #'.$id : ''), 'detail' => $detail, 'created_at' => now()]);
            }

            return $response;
        });
    }
}
