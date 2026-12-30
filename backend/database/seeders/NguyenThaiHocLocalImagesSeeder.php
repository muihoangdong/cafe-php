<?php

namespace Database\Seeders;

use RuntimeException;

class NguyenThaiHocLocalImagesSeeder extends NguyenThaiHocMenuMediaSeeder
{
    protected function productAttributes(array $media): array
    {
        if (! preg_match('~^/product-images/nguyen-thai-hoc/vn-111345[a-z0-9-]+\.(jpg|png|webp)$~', $media['image'])) {
            throw new RuntimeException('Ảnh thực đơn chưa được lưu trong ZenTea.');
        }

        return ['image' => $media['image']];
    }
}
