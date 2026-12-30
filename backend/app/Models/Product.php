<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['featured' => 'boolean', 'active' => 'boolean'];
    }

    public function category()
    {
        return $this->belongsTo(Category::class);
    }

    public function variants()
    {
        return $this->hasMany(ProductVariant::class);
    }

    public function mergedSources()
    {
        return $this->hasMany(self::class, 'merged_into_id');
    }

    public function scopeInCatalogCategory($query, int $categoryId)
    {
        return $query->where(function ($query) use ($categoryId) {
            $query->where('category_id', $categoryId)
                ->orWhereHas('variants', fn ($variant) => $variant->where('category_id', $categoryId));
        });
    }

    public function priceChanges()
    {
        return $this->hasMany(ProductPriceChange::class);
    }

    public function reviews()
    {
        return $this->hasMany(Review::class);
    }
}
