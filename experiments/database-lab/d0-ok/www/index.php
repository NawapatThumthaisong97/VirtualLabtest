<?php
/**
 * Adminer Wrapper สำหรับ Virtual Lab (MySQL)
 * - ล็อก Server ไปที่ 127.0.0.1 เท่านั้น (ป้องกัน SSRF จากช่อง Server)
 * - อนุญาตเฉพาะ user ของนักเรียน (ปฏิเสธ root และ user อื่น)
 * - รองรับโหมด auto-login เมื่อกำหนด ADMINER_AUTO_LOGIN=true
 */

$LAB_SERVER   = '127.0.0.1';
$LAB_USER     = getenv('MYSQL_USER') ?: 'student';
$LAB_PASSWORD = getenv('MYSQL_PASSWORD') ?: '';
$LAB_DB       = getenv('MYSQL_DATABASE') ?: 'lab_db';
$AUTO_LOGIN   = strtolower(getenv('ADMINER_AUTO_LOGIN') ?: 'false') === 'true';
$AUTO_TRIGGERED = false;

// บังคับค่า server ใน request ให้เป็น 127.0.0.1 เสมอ
if (isset($_POST['auth']) && is_array($_POST['auth'])) {
    $_POST['auth']['driver'] = 'server';
    $_POST['auth']['server'] = $LAB_SERVER;
    $_POST['auth']['db']     = $LAB_DB;
}
if (isset($_GET['server'])) {
    $_GET['server'] = $LAB_SERVER;
}

// โหมด Auto-Login: เมื่อเปิดหน้าแรก (GET /) ให้สร้าง session ของ student แล้วเข้า lab_db ทันที
if ($AUTO_LOGIN && $_SERVER['REQUEST_METHOD'] === 'GET' && ($_SERVER['QUERY_STRING'] ?? '') === '') {
    $_POST['auth'] = [
        'driver'   => 'server',
        'server'   => $LAB_SERVER,
        'username' => $LAB_USER,
        'password' => $LAB_PASSWORD,
        'db'       => $LAB_DB,
    ];
    $AUTO_TRIGGERED = true;
}

function adminer_object() {
    global $LAB_SERVER, $LAB_USER, $LAB_PASSWORD, $LAB_DB, $AUTO_LOGIN, $AUTO_TRIGGERED;

    class VirtualLabAdminer extends Adminer\Adminer {
        private $labServer;
        private $labUser;
        private $labPassword;
        private $labDb;
        private $autoLogin;
        private $autoTriggered;

        public function __construct($s, $u, $p, $d, $a, $t) {
            $this->labServer     = $s;
            $this->labUser       = $u;
            $this->labPassword   = $p;
            $this->labDb         = $d;
            $this->autoLogin     = $a;
            $this->autoTriggered = $t;
        }

        public function name() {
            return 'Virtual Lab — MySQL';
        }

        public function verifyLoginToken() {
            return !$this->autoTriggered;
        }

        public function credentials() {
            if ($this->autoLogin) {
                return [$this->labServer, $this->labUser, $this->labPassword];
            }
            $creds = parent::credentials();
            return [$this->labServer, $creds[1], $creds[2]];
        }

        public function database() {
            return $this->labDb;
        }

        public function databases($flush = true) {
            return [$this->labDb];
        }

        public function login($login, $password) {
            if ($login !== $this->labUser) {
                return false;
            }
            if ($this->autoLogin) {
                return true;
            }
            return $password !== '';
        }

        public function permanentLogin($create = false) {
            return '';
        }

        public function loginForm() {
            echo '<table class="layout">';
            echo '<tr><th>Server</th><td><code>' . htmlspecialchars($this->labServer, ENT_QUOTES, 'UTF-8') . ' (locked)</code>';
            echo '<input type="hidden" name="auth[driver]" value="server">';
            echo '<input type="hidden" name="auth[server]" value="' . htmlspecialchars($this->labServer, ENT_QUOTES, 'UTF-8') . '"></td></tr>';
            echo '<tr><th>Username</th><td><input name="auth[username]" value="' . htmlspecialchars($this->labUser, ENT_QUOTES, 'UTF-8') . '" autocomplete="username"></td></tr>';
            echo '<tr><th>Password</th><td><input type="password" name="auth[password]" autocomplete="current-password" autofocus></td></tr>';
            echo '<tr><th>Database</th><td><code>' . htmlspecialchars($this->labDb, ENT_QUOTES, 'UTF-8') . '</code>';
            echo '<input type="hidden" name="auth[db]" value="' . htmlspecialchars($this->labDb, ENT_QUOTES, 'UTF-8') . '"></td></tr>';
            echo '</table>';
            echo '<p><input type="submit" value="Login"></p>';
        }
    }

    return new VirtualLabAdminer($LAB_SERVER, $LAB_USER, $LAB_PASSWORD, $LAB_DB, $AUTO_LOGIN, $AUTO_TRIGGERED);
}

require __DIR__ . '/adminer.php';
