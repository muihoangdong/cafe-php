<?php

namespace App\Support;

use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

class Uploads
{
    public static function store(UploadedFile $file, string $folder, string $disk): string
    {
        if (! config('filesystems.uploads_in_database')) {
            $path = $file->store($folder, $disk);
            abort_unless($path, 500, 'Không lưu được file.');

            return $path;
        }

        $path = $folder.'/'.$file->hashName();
        DB::table('persisted_uploads')->insert([
            'path' => $path,
            'mime' => $file->getMimeType() ?: 'application/octet-stream',
            'contents' => base64_encode($file->get()),
        ]);

        return $path;
    }

    public static function publicImage(string $folder, string $name): Response
    {
        abort_unless(config('filesystems.uploads_in_database'), 404);
        $file = DB::table('persisted_uploads')->where('path', $folder.'/'.$name)->first();
        abort_unless($file && in_array($file->mime, ['image/jpeg', 'image/png', 'image/webp'], true), 404);

        return response(base64_decode($file->contents), 200, [
            'Content-Type' => $file->mime,
            'Cache-Control' => 'public, max-age=31536000, immutable',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public static function downloadCv(string $path, int $id): Response
    {
        $headers = [
            'Content-Type' => 'application/pdf',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ];
        $name = 'CV-ZenTea-'.$id.'.pdf';
        if (config('filesystems.uploads_in_database')) {
            $file = DB::table('persisted_uploads')->where('path', $path)->where('mime', 'application/pdf')->first();
            abort_unless($file, 404);
            $headers['Content-Disposition'] = 'attachment; filename="'.$name.'"';

            return response(base64_decode($file->contents), 200, $headers);
        }
        abort_unless(Storage::disk('local')->exists($path), 404);

        return Storage::disk('local')->download($path, $name, $headers);
    }

    public static function removeFailedCv(string $path): void
    {
        if (config('filesystems.uploads_in_database')) {
            // The upload is already rolled back with the application transaction.
            return;
        }
        Storage::disk('local')->delete($path);
    }
}
