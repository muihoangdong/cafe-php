<?php

namespace Tests\Feature;

use App\Models\Ingredient;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class IngredientTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_manages_ingredients_without_inventory(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $tea = $this->postJson('/api/admin/ingredients', ['name' => 'Trà đen', 'unit' => 'kg'])->assertCreated()
            ->assertJsonMissingPath('stock')->assertJsonMissingPath('min_stock')->assertJsonMissingPath('low')->json('id');
        $this->postJson('/api/admin/ingredients', ['name' => 'Trà đen', 'unit' => 'kg'])->assertUnprocessable();
        $this->postJson('/api/admin/ingredients', ['name' => 'Sữa', 'unit' => 'thùng'])->assertUnprocessable();
        $this->postJson('/api/admin/ingredients', ['name' => 'Sữa tươi', 'unit' => 'l'])->assertCreated();

        $this->getJson('/api/admin/ingredients')->assertOk()->assertJsonCount(2, 'data')->assertJsonMissingPath('summary.low')->assertJsonMissingPath('data.0.stock');
        $this->putJson('/api/admin/ingredients/'.$tea, ['name' => 'Trà lài', 'unit' => 'kg'])->assertOk()->assertJsonPath('name', 'Trà lài');
    }

    public function test_import_records_cost_and_quantities(): void
    {
        $admin = User::factory()->create(['role' => User::ROLE_ADMIN]);
        $tea = Ingredient::create(['name' => 'Trà đen', 'unit' => 'kg']);
        $milk = Ingredient::create(['name' => 'Sữa tươi', 'unit' => 'l']);
        Sanctum::actingAs($admin);

        $res = $this->postJson('/api/admin/ingredient-imports', ['supplier' => 'Công ty Trà Việt', 'items' => [
            ['ingredient_id' => $tea->id, 'quantity' => 2.25, 'unit_price' => 180000],
            ['ingredient_id' => $milk->id, 'quantity' => 12, 'unit_price' => 32000],
        ]])->assertCreated()->assertJsonPath('total', 405000 + 384000)->assertJsonPath('user.id', $admin->id)->assertJsonCount(2, 'items');
        $this->assertStringStartsWith('PN', $res->json('code'));
        $res->assertJsonPath('items.0.quantity', 2.25)->assertJsonMissingPath('items.0.ingredient.stock');
        $this->assertDatabaseHas('ingredients', ['id' => $tea->id, 'stock' => 0]);

        $this->getJson('/api/admin/ingredient-imports')->assertOk()->assertJsonPath('total', 1)->assertJsonPath('data.0.items.0.ingredient.name', 'Trà đen');
        $this->getJson('/api/admin/ingredient-imports?search=trà việt')->assertJsonPath('total', 1);
        $this->getJson('/api/admin/ingredients')->assertJsonPath('summary.month_cost', 789000)->assertJsonPath('summary.month_imports', 1);
    }

    public function test_import_rejects_bad_rows_without_creating_receipts(): void
    {
        $tea = Ingredient::create(['name' => 'Trà đen', 'unit' => 'kg']);
        $old = Ingredient::create(['name' => 'Bột cũ', 'unit' => 'kg', 'active' => false]);
        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $row = fn ($id, $qty = 1) => ['ingredient_id' => $id, 'quantity' => $qty, 'unit_price' => 1000];

        $this->postJson('/api/admin/ingredient-imports', ['items' => []])->assertUnprocessable();
        $this->postJson('/api/admin/ingredient-imports', ['items' => [$row($tea->id), $row($tea->id)]])->assertJsonValidationErrors('items.1.ingredient_id');
        $this->postJson('/api/admin/ingredient-imports', ['items' => [$row($old->id)]])->assertJsonValidationErrors('items.0.ingredient_id');
        $this->postJson('/api/admin/ingredient-imports', ['items' => [$row($tea->id, 0)]])->assertJsonValidationErrors('items.0.quantity');
        $this->postJson('/api/admin/ingredient-imports', ['imported_at' => now()->addDay()->toDateString(), 'items' => [$row($tea->id)]])->assertJsonValidationErrors('imported_at');
        $this->assertDatabaseCount('ingredient_imports', 0);
    }

    public function test_used_ingredient_is_deactivated_not_deleted_and_customers_are_blocked(): void
    {
        $tea = Ingredient::create(['name' => 'Trà đen', 'unit' => 'kg']);
        $sugar = Ingredient::create(['name' => 'Đường', 'unit' => 'kg']);
        Sanctum::actingAs(User::factory()->create(['role' => User::ROLE_ADMIN]));
        $this->postJson('/api/admin/ingredient-imports', ['items' => [['ingredient_id' => $tea->id, 'quantity' => 1, 'unit_price' => 1000]]])->assertCreated();

        $this->deleteJson('/api/admin/ingredients/'.$tea->id)->assertNoContent();
        $this->assertFalse($tea->fresh()->active);
        $this->deleteJson('/api/admin/ingredients/'.$sugar->id)->assertNoContent();
        $this->assertNull($sugar->fresh());

        Sanctum::actingAs(User::factory()->create());
        $this->getJson('/api/admin/ingredients')->assertForbidden();
        $this->postJson('/api/admin/ingredient-imports', [])->assertForbidden();
    }
}
