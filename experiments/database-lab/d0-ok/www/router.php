<?php
// Router สำหรับ PHP built-in server:
// - /health : ตรวจว่า MySQL พร้อมรับการเชื่อมต่อบน 127.0.0.1:3306 แล้วหรือยัง
// - เส้นทางอื่น : ส่งต่อไปยัง index.php (Adminer wrapper)

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);

if ($path === '/health') {
    header('Content-Type: application/json');
    $fp = @fsockopen('127.0.0.1', 3306, $errno, $errstr, 1);
    if ($fp) {
        fclose($fp);
        http_response_code(200);
        echo json_encode(['status' => 'ok', 'mysql' => 'ready']);
    } else {
        http_response_code(503);
        echo json_encode(['status' => 'starting', 'mysql' => 'initializing']);
    }
    exit;
}

// ไม่อนุญาตให้เข้าถึงไฟล์ adminer.php โดยตรง (ต้องผ่าน index.php ที่มีตัวล็อก Server เสมอ)
if (basename($path) === 'adminer.php') {
    http_response_code(403);
    exit('Forbidden');
}

require __DIR__ . '/index.php';
