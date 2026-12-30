<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('store_settings', fn (Blueprint $t) => $t->json('delivery_zones')->nullable());
        Schema::table('orders', function (Blueprint $t) {
            $t->string('delivery_zone', 120)->nullable();
            $t->timestamp('cod_collected_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('store_settings', fn (Blueprint $t) => $t->dropColumn('delivery_zones'));
        Schema::table('orders', fn (Blueprint $t) => $t->dropColumn(['delivery_zone', 'cod_collected_at']));
    }
};
