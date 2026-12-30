<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    public const ROLE_USER = 1;
    public const ROLE_ADMIN = 2;

    protected $attributes = ['role' => self::ROLE_USER];

    protected $fillable = ['name', 'email', 'password', 'phone', 'address'];

    protected $hidden = ['password', 'remember_token', 'google_subject'];

    protected function casts(): array
    {
        return ['role' => 'integer', 'password' => 'hashed', 'is_blocked' => 'boolean'];
    }

    public function accessBlocked(): bool
    {
        return $this->is_blocked || (config('auth.block_demo_accounts') &&
            in_array(strtolower($this->email), ['admin@zentea.local', 'khach@zentea.local'], true));
    }

    public function orders()
    {
        return $this->hasMany(Order::class);
    }

    public function chatConversations()
    {
        return $this->hasMany(ChatConversation::class);
    }
}
