<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->smallInteger('role_code')->default(1));
        DB::table('users')->where('role', 'admin')->update(['role_code' => 2]);
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('role'));
        Schema::table('users', fn (Blueprint $t) => $t->renameColumn('role_code', 'role'));
        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN (1, 2))');
        }
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $t) => $t->string('role_name')->default('customer'));
        DB::table('users')->where('role', 2)->update(['role_name' => 'admin']);
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn('role'));
        Schema::table('users', fn (Blueprint $t) => $t->renameColumn('role_name', 'role'));
    }
};
