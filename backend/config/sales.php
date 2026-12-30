<?php

return [
    'demo_payments' => env('SALES_DEMO_PAYMENTS', false),
    'restrict_delivery' => env('SALES_RESTRICT_DELIVERY', true),
    'order_emails' => env('SALES_ORDER_EMAILS', false),
    'checkout_enabled' => env('SALES_CHECKOUT_ENABLED', true),
];
