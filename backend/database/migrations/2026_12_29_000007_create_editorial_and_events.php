<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('cafe_posts', function (Blueprint $table) {
            $table->id();
            $table->string('kind', 10);
            $table->string('title', 180);
            $table->string('summary', 300);
            $table->text('body');
            $table->string('image')->nullable();
            $table->string('location', 160)->nullable();
            $table->string('employment', 80)->nullable();
            $table->timestamp('published_at')->nullable();
            $table->timestamps();
            $table->index(['kind', 'published_at']);
        });
        Schema::create('event_requests', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('title', 150);
            $table->string('contact_name', 100);
            $table->string('phone', 30);
            $table->timestamp('starts_at');
            $table->unsignedSmallInteger('guests');
            $table->unsignedSmallInteger('duration_minutes');
            $table->text('description');
            $table->string('status', 12)->default('pending')->index();
            $table->text('reply')->nullable();
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamps();
            $table->index(['user_id', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('event_requests');
        Schema::dropIfExists('cafe_posts');
    }
};
