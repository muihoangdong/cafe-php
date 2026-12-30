<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('persisted_uploads', function (Blueprint $table) {
            $table->string('path')->primary();
            $table->string('mime', 100);
            $table->longText('contents');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('persisted_uploads');
    }
};
