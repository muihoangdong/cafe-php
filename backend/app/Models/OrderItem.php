<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class OrderItem extends Model
{
    protected $hidden = ['unit_cost', 'net_amount'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['toppings' => 'array'];
    }

    public function order()
    {
        return $this->belongsTo(Order::class);
    }
}
