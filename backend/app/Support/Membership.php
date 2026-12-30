<?php

namespace App\Support;

use App\Models\Order;

class Membership
{
    public const VALUE = 500;

    public static function summary(int $id): array
    {
        $row = Order::where('user_id', $id)->where('status', '!=', 'cancelled')->selectRaw('sum(points_earned) as earned, sum(points_used) as spent')->first();
        $earned = (int) $row->earned;
        $tier = 'Thành viên';
        $next = null;
        foreach ([50 => 'Bạc', 150 => 'Vàng', 300 => 'Kim cương'] as $threshold => $name) {
            if ($earned < $threshold) {
                $next = compact('name', 'threshold');
                break;
            }
            $tier = $name;
        }

        return ['balance' => $earned - (int) $row->spent, 'earned' => $earned, 'tier' => $tier, 'next' => $next, 'value' => self::VALUE];
    }
}
