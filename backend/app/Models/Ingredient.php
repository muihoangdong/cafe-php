<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Ingredient extends Model
{
    protected $fillable = ['name', 'unit', 'active'];

    protected $hidden = ['stock', 'min_stock'];

    protected function casts(): array
    {
        return ['active' => 'boolean'];
    }

    public function importItems()
    {
        return $this->hasMany(IngredientImportItem::class);
    }
}
