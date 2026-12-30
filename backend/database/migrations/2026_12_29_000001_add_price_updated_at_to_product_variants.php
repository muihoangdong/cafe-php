<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Trước đây updated_at còn đổi khi bán hàng, không dùng để suy ra ngày sửa giá.
        Schema::table('product_variants', function (Blueprint $table) {
            $table->timestamp('price_updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropColumn('price_updated_at');
        });
    }
};
