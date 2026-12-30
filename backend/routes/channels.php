<?php
use App\Models\User;

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('user.{id}', fn ($user, $id) => ! $user->is_blocked && (int) $user->id === (int) $id);
Broadcast::channel('admin.{area}', fn ($user, $area) => ! $user->is_blocked && $user->role === User::ROLE_ADMIN && in_array($area, ['orders', 'reviews', 'customers', 'stats']));

Broadcast::channel('store.staff', fn ($user) => ! $user->is_blocked && $user->role === User::ROLE_ADMIN ? ['id' => $user->id, 'name' => $user->name] : false);

Broadcast::channel('kitchen', fn ($user) => ! $user->is_blocked && $user->role === User::ROLE_ADMIN);
