<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $t) {
            $t->json('timeline')->nullable();
            $t->unsignedInteger('points_used')->default(0);
            $t->unsignedInteger('points_earned')->default(0);
            $t->timestamp('ready_at')->nullable();
        });
        Schema::create('shop_notices', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->foreignId('order_id')->constrained()->cascadeOnDelete();
            $t->string('message');
            $t->timestamp('created_at');
            $t->timestamp('read_at')->nullable();
            $t->index(['user_id', 'read_at']);
        });
        Schema::create('staff_log', function (Blueprint $t) {
            $t->id();
            $t->string('actor');
            $t->unsignedBigInteger('actor_id')->index();
            $t->string('action');
            $t->string('target');
            $t->string('detail')->nullable();
            $t->timestamp('created_at')->index();
        });
        Schema::create('expenses', function (Blueprint $t) {
            $t->id();
            $t->date('spent_on')->index();
            $t->string('category');
            $t->bigInteger('amount');
            $t->string('note')->nullable();
            $t->string('author');
        });
        Schema::create('shop_content', function (Blueprint $t) {
            $t->integer('id')->primary();
            $t->json('body');
        });
    }

    public function down(): void
    {
        foreach (['shop_content', 'expenses', 'staff_log', 'shop_notices'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('orders', fn (Blueprint $t) => $t->dropColumn(['timeline', 'points_used', 'points_earned', 'ready_at']));
    }
};
