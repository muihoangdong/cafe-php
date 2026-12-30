<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProductPriceChange extends Model
{
    public $timestamps = false;

    protected $fillable = ['size', 'old_price', 'new_price', 'changed_at', 'changed_by', 'changed_by_name'];

    protected function casts(): array
    {
        return ['old_price' => 'integer', 'new_price' => 'integer', 'changed_at' => 'datetime'];
    }
}
