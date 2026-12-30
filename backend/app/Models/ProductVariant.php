<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ProductVariant extends Model
{
    protected $fillable = ['size', 'price', 'product_id'];

    protected static function booted(): void
    {
        static::saving(function (ProductVariant $variant) {
            if ($variant->isDirty('price')) {
                $variant->price_updated_at = now();
            }
        });
    }

    protected function casts(): array
    {
        return ['price' => 'integer', 'volume_ml' => 'integer', 'price_updated_at' => 'datetime'];
    }

    public function product()
    {
        return $this->belongsTo(Product::class);
    }
}
