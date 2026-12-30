<?php

namespace App\Http\Controllers;

use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;
use Throwable;

class JobApplicationController extends Controller
{
    public function submit(Request $request, int $post)
    {
        $details = $request->validate([
            'name' => 'required|string|max:100',
            'email' => 'required|email:rfc|max:255',
            'phone' => 'required|regex:/^[0-9+ ()-]{9,20}$/',
            'introduction' => 'required|string|min:10|max:4000',
            'cv' => 'nullable|file|mimetypes:application/pdf|extensions:pdf|max:4096',
        ]);
        if ($request->hasFile('cv') && file_get_contents($request->file('cv')->getPathname(), false, null, 0, 5) !== '%PDF-') {
            throw ValidationException::withMessages(['cv' => 'CV phải là tệp PDF hợp lệ.']);
        }
        $cvPath = null;

        try {
            $id = DB::transaction(function () use ($request, $details, $post, &$cvPath) {
                $vacancy = DB::table('cafe_posts')->where('kind', 'careers')->where('published_at', '<=', now())->lockForUpdate()->find($post);
                abort_unless($vacancy, 404, 'Vị trí này hiện không nhận hồ sơ.');
                $userId = $request->user()->id;
                abort_if(DB::table('job_applications')->where('user_id', $userId)->where('post_id', $post)->exists(), 422, 'Bạn đã gửi hồ sơ cho vị trí này.');
                if ($request->hasFile('cv')) {
                    $cvPath = $request->file('cv')->store('applications', 'local');
                    abort_unless($cvPath, 500, 'Chưa lưu được CV. Vui lòng thử lại.');
                }

                return DB::table('job_applications')->insertGetId([
                    'user_id' => $userId,
                    'post_id' => $post,
                    'position' => $vacancy->title,
                    'name' => $details['name'],
                    'email' => $details['email'],
                    'phone' => $details['phone'],
                    'introduction' => $details['introduction'],
                    'cv_path' => $cvPath,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            });
        } catch (Throwable $error) {
            if ($cvPath) {
                Storage::disk('local')->delete($cvPath);
            }
            if ($error instanceof UniqueConstraintViolationException) {
                abort(422, 'Bạn đã gửi hồ sơ cho vị trí này.');
            }
            throw $error;
        }

        return response()->json(['id' => $id], 201);
    }

    public function mine(Request $request)
    {
        return $this->entries()->where('user_id', $request->user()->id)->orderByDesc('id')->paginate(12);
    }

    public function index(Request $request)
    {
        $filters = $request->validate(['status' => 'nullable|in:pending,approved,rejected']);

        return $this->entries()
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('status', $status))
            ->orderByRaw("CASE WHEN status = 'pending' THEN 0 ELSE 1 END")->orderByDesc('id')->paginate(15);
    }

    private function entries()
    {
        return DB::table('job_applications')
            ->select(['id', 'post_id', 'position', 'name', 'email', 'phone', 'introduction', 'status', 'reply', 'created_at', 'reviewed_at'])
            ->selectRaw('CASE WHEN cv_path IS NULL THEN 0 ELSE 1 END AS has_cv');
    }

    public function download(Request $request, int $id)
    {
        $application = DB::table('job_applications')->find($id);
        abort_unless(
            $application && ($application->user_id === $request->user()->id || $request->user()->role === User::ROLE_ADMIN),
            404
        );
        abort_unless($application->cv_path && Storage::disk('local')->exists($application->cv_path), 404);

        return Storage::disk('local')->download($application->cv_path, 'CV-ZenTea-'.$id.'.pdf', [
            'Content-Type' => 'application/pdf',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function review(Request $request, int $id)
    {
        $data = $request->validate([
            'status' => 'required|in:approved,rejected',
            'reply' => 'required|string|max:2000',
        ]);
        $application = DB::table('job_applications')->where('id', $id);
        abort_unless((clone $application)->exists(), 404);
        abort_unless($application->where('status', 'pending')->update($data + [
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
            'updated_at' => now(),
        ]), 422, 'Hồ sơ này đã được xử lý.');

        return response()->noContent();
    }
}
