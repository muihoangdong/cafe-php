<?php

namespace App\Notifications;

use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Notifications\Messages\MailMessage;
use Illuminate\Notifications\Notification;

class OrderReceived extends Notification implements ShouldQueue
{
    use Queueable;

    public function __construct(
        public int $orderId,
        public string $code,
        public int $total,
        public bool $pickup,
    ) {
        $this->afterCommit();
    }

    public function via(object $recipient): array
    {
        return ['mail'];
    }

    public function toMail(object $recipient): MailMessage
    {
        return (new MailMessage)
            ->subject('ZenTea đã nhận đơn #'.$this->code)
            ->greeting('ZenTea đã nhận đơn của bạn')
            ->line('Mã đơn #'.$this->code.' · '.($this->pickup ? 'Nhận tại quán' : 'Giao tận nơi'))
            ->line('Tổng cộng '.number_format($this->total, 0, ',', '.').' đ')
            ->action('Theo dõi đơn', rtrim(config('app.frontend_url'), '/').'/orders/'.$this->orderId);
    }
}
