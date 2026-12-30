<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('orders', function (Blueprint $t) {
            $t->string('fulfillment')->default('delivery');
            $t->timestamp('scheduled_at')->nullable();
            $t->unsignedInteger('shipping_fee')->default(0);
            $t->bigInteger('deal_discount')->default(0);
            $t->string('deal_name')->nullable();
        });
        Schema::table('order_items', function (Blueprint $t) {
            $t->bigInteger('unit_cost')->nullable();
            $t->bigInteger('net_amount')->nullable();
        });
        Schema::table('reviews', fn (Blueprint $t) => $t->string('image')->nullable());
        Schema::create('addresses', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('label');
            $t->string('recipient');
            $t->string('phone');
            $t->string('address', 500);
            $t->boolean('is_default')->default(false);
        });
        Schema::create('store_settings', function (Blueprint $t) {
            $t->integer('id')->primary();
            $t->boolean('accepting');
            $t->string('opens');
            $t->string('closes');
            $t->integer('fee');
        });
        Schema::create('customer_feedback', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('subject');
            $t->text('message');
            $t->text('reply')->nullable();
            $t->timestamps();
        });
        Schema::create('drink_recipes', function (Blueprint $t) {
            $t->foreignId('variant_id')->primary()->constrained('product_variants')->cascadeOnDelete();
            $t->json('parts');
            $t->bigInteger('cost');
        });
        Schema::create('deals', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->foreignId('first_id')->constrained('product_variants')->cascadeOnDelete();
            $t->foreignId('second_id')->nullable()->constrained('product_variants')->cascadeOnDelete();
            $t->integer('percent');
            $t->timestamp('starts_at');
            $t->timestamp('ends_at');
        });
    }

    public function down(): void
    {
        foreach (['deals', 'drink_recipes', 'customer_feedback', 'store_settings', 'addresses'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('reviews', fn (Blueprint $t) => $t->dropColumn('image'));
        Schema::table('order_items', fn (Blueprint $t) => $t->dropColumn(['unit_cost', 'net_amount']));
        Schema::table('orders', fn (Blueprint $t) => $t->dropColumn(['fulfillment', 'scheduled_at', 'shipping_fee', 'deal_discount', 'deal_name']));
    }
};
