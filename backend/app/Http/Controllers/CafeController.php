<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class CafeController extends Controller
{
    private function postsQuery(string $kind, bool $public = true)
    {
        abort_unless(in_array($kind, ['news', 'careers'], true), 404);

        return DB::table('cafe_posts')->where('kind', $kind)
            ->when($public, fn ($query) => $query->where('published_at', '<=', now()));
    }

    public function posts(string $kind)
    {
        return $this->postsQuery($kind)->orderByDesc('published_at')->orderByDesc('id')
            ->paginate(9, ['id', 'title', 'summary', 'image', 'location', 'employment', 'published_at']);
    }

    public function post(string $kind, int $id)
    {
        return $this->postsQuery($kind)->find($id) ?? abort(404);
    }

    public function adminPosts(string $kind)
    {
        return $this->postsQuery($kind, false)->orderByDesc('id')->paginate(12);
    }

    public function savePost(Request $request, string $kind, ?int $id = null)
    {
        $query = $this->postsQuery($kind, false);
        $data = $request->validate([
            'title' => 'required|string|max:180',
            'summary' => 'required|string|max:300',
            'body' => 'required|string|max:16000',
            'image' => ['nullable', 'string', 'max:255', 'regex:~^/storage/images/[a-zA-Z0-9_-]+\.(jpg|jpeg|webp|png)$~i'],
            'location' => 'nullable|string|max:160',
            'employment' => 'nullable|string|max:80',
            'published' => 'required|boolean',
        ]);

        return DB::transaction(function () use ($query, $data, $kind, $id) {
            $old = $id ? (clone $query)->lockForUpdate()->find($id) ?? abort(404) : null;
            $data['published_at'] = $data['published'] ? ($old?->published_at ?? now()) : null;
            unset($data['published']);
            if ($kind === 'news') {
                $data['location'] = $data['employment'] = null;
            }
            $data['updated_at'] = now();
            if ($id) {
                $query->where('id', $id)->update($data);
            } else {
                $id = DB::table('cafe_posts')->insertGetId($data + ['kind' => $kind, 'created_at' => now()]);
            }

            return ['id' => $id];
        });
    }

    public function removePost(string $kind, int $id)
    {
        abort_unless($this->postsQuery($kind, false)->where('id', $id)->delete(), 404);

        return response()->noContent();
    }

    public function requestEvent(Request $request)
    {
        $data = $request->validate([
            'title' => 'required|string|max:150',
            'contact_name' => 'required|string|max:100',
            'phone' => 'required|regex:/^[0-9+ ()-]{9,20}$/',
            'starts_at' => 'required|date|after:now',
            'guests' => 'required|integer|min:1|max:300',
            'duration_minutes' => 'required|integer|min:30|max:480',
            'description' => 'required|string|min:5|max:3000',
        ]);
        $data['starts_at'] = Carbon::parse($data['starts_at'])->setTimezone(config('app.timezone'))->toDateTimeString();
        $id = DB::table('event_requests')->insertGetId($data + [
            'user_id' => $request->user()->id,
            'created_at' => now(),
            'updated_at' => now(),
        ]);

        return response()->json(['id' => $id], 201);
    }

    public function myEvents(Request $request)
    {
        return DB::table('event_requests')->where('user_id', $request->user()->id)->orderByDesc('id')
            ->paginate(10, ['id', 'title', 'starts_at', 'guests', 'duration_minutes', 'status', 'reply', 'reviewed_at']);
    }

    public function adminEvents(Request $request)
    {
        $filters = $request->validate(['status' => 'nullable|in:pending,approved,rejected']);

        return DB::table('event_requests as e')
            ->join('users as u', 'u.id', '=', 'e.user_id')
            ->select('e.*', 'u.email')
            ->when($filters['status'] ?? null, fn ($query, $status) => $query->where('e.status', $status))
            ->orderByRaw("CASE WHEN e.status = 'pending' THEN 0 ELSE 1 END")->orderByDesc('e.id')
            ->paginate(15);
    }

    public function reviewEvent(Request $request, int $id)
    {
        $data = $request->validate([
            'status' => 'required|in:approved,rejected',
            'reply' => 'required|string|max:2000',
        ]);
        $event = DB::table('event_requests')->where('id', $id);
        abort_unless((clone $event)->exists(), 404);
        if ($data['status'] === 'approved') {
            $event->where('starts_at', '>', now());
        }
        abort_unless($event->where('status', 'pending')->update($data + [
            'reviewed_by' => $request->user()->id,
            'reviewed_at' => now(),
            'updated_at' => now(),
        ]), 422, 'Yêu cầu đã được xử lý hoặc đã qua giờ tổ chức.');

        return response()->noContent();
    }
}
