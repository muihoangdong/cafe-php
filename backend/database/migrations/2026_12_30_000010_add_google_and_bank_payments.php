<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('google_subject')->nullable()->unique();
        });
        Schema::table('orders', function (Blueprint $table) {
            $table->json('bank_payment')->nullable();
        });
        Schema::create('bank_receipts', function (Blueprint $table) {
            $table->unsignedBigInteger('id')->primary();
            $table->foreignId('order_id')->constrained();
            $table->unsignedBigInteger('amount');
            $table->string('result', 24);
            $table->timestamp('created_at');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('bank_receipts');
        Schema::table('orders', fn (Blueprint $table) => $table->dropColumn('bank_payment'));
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['google_subject']);
            $table->dropColumn('google_subject');
        });
    }
};
