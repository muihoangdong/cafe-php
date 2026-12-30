<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('product_price_changes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('product_id')->constrained()->restrictOnDelete();
            $table->string('size', 10);
            $table->unsignedInteger('old_price');
            $table->unsignedInteger('new_price');
            $table->timestamp('changed_at');
            $table->foreignId('changed_by')->nullable()->constrained('users')->nullOnDelete();
            // Giữ tên tại thời điểm đổi giá dù sau này tài khoản đổi tên hoặc bị xóa.
            $table->string('changed_by_name');
            $table->index(['product_id', 'changed_at', 'id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('product_price_changes');
    }
};
