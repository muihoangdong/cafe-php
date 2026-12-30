<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('categories', fn (Blueprint $table) => $table->boolean('archived')->default(false));
        Schema::table('products', function (Blueprint $table) {
            $table->foreignId('merged_into_id')->nullable()->constrained('products')->nullOnDelete();
        });
        Schema::table('product_variants', function (Blueprint $table) {
            $table->foreignId('category_id')->nullable()->constrained()->nullOnDelete();
            $table->string('image')->nullable();
            $table->unsignedSmallInteger('volume_ml')->nullable();
            $table->string('source_name')->nullable()->unique();
            $table->text('description')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('product_variants', function (Blueprint $table) {
            $table->dropConstrainedForeignId('category_id');
            $table->dropUnique(['source_name']);
            $table->dropColumn(['image', 'volume_ml', 'source_name', 'description']);
        });
        Schema::table('products', fn (Blueprint $table) => $table->dropConstrainedForeignId('merged_into_id'));
        Schema::table('categories', fn (Blueprint $table) => $table->dropColumn('archived'));
    }
};
