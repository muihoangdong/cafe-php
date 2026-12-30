<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Order extends Model
{
    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['cod_collected_at' => 'datetime', 'scheduled_at' => 'datetime', 'timeline' => 'array', 'bank_payment' => 'array', 'ready_at' => 'datetime', 'total' => 'integer', 'subtotal' => 'integer', 'discount' => 'integer'];
    }

    public function items()
    {
        return $this->hasMany(OrderItem::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }
}
