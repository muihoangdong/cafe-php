<?php

use Illuminate\Support\Facades\Route;
use App\Support\Uploads;

Route::get('/storage/{folder}/{name}', [Uploads::class, 'publicImage'])
    ->whereIn('folder', ['images', 'reviews'])
    ->where('name', '[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)');

Route::get('/', function () {
    return response()->json(['name' => 'Zentea API', 'version' => '1.0.0', 'frontend' => env('FRONTEND_URL')]);
});
