<?php
declare(strict_types=1);

// Rename a category through the real Habittify endpoint and check the activity log
// keeps the old name, so the rename can be rewound. No config.php is loaded.
$fixture = sys_get_temp_dir() . '/lifeos_category_activity_' . bin2hex(random_bytes(6));
mkdir($fixture . '/public_html/habittify', 0700, true);
mkdir($fixture . '/lib');
foreach (['api_response.php', 'runtime_config.php', 'habits.php', 'habit_activity.php', 'activity_log.php', 'user_context.php'] as $file) copy(dirname(__DIR__) . '/lib/' . $file, $fixture . '/lib/' . $file);
copy(dirname(__DIR__) . '/public_html/habittify/api.php', $fixture . '/public_html/habittify/api.php');
file_put_contents($fixture . '/auth.php', '<?php function life_os_require_auth(): void {} function life_os_require_csrf(): void {} function life_os_db(): PDO { return $GLOBALS["db"]; }');
file_put_contents($fixture . '/request.php', <<<'PHP'
<?php
ini_set('error_log', __DIR__ . '/errors.log');
// The CLI has no request body, so serve php://input from the fixture.
final class FixtureInput
{
    public $context;
    private int $at = 0;
    public function stream_open(string $path, string $mode, int $options, ?string &$opened): bool { return $path === 'php://input'; }
    public function stream_read(int $count): string|false { $chunk = substr($GLOBALS['fixture_body'], $this->at, $count); $this->at += strlen($chunk); return $chunk; }
    public function stream_eof(): bool { return $this->at >= strlen($GLOBALS['fixture_body']); }
    public function stream_stat(): array { return []; }
}
$GLOBALS['fixture_body'] = '{"name":"Wellbeing"}';
stream_wrapper_unregister('php');
stream_wrapper_register('php', FixtureInput::class);
$db = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$db->exec('CREATE TABLE categories (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL DEFAULT 1, name TEXT, created_at TEXT)');
$db->exec('CREATE TABLE habits (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL DEFAULT 1, category TEXT)');
$db->exec('CREATE TABLE activity_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, state_key TEXT NOT NULL, section TEXT NOT NULL, action TEXT NOT NULL, restored_from INTEGER NULL, source TEXT NOT NULL, device_label TEXT NOT NULL, device_key TEXT NOT NULL, created_ms INTEGER NOT NULL, last_ms INTEGER NOT NULL, edit_count INTEGER NOT NULL DEFAULT 1, before_hash TEXT NULL, after_hash TEXT NOT NULL, before_value TEXT NULL, summary TEXT NOT NULL)');
$db->exec("INSERT INTO categories (id, name, created_at) VALUES (1, 'Health', 'now')");
$db->exec("INSERT INTO habits (id, category) VALUES (7, 'Health')");
$_GET = ['route' => 'categories/1']; $_SERVER['REQUEST_METHOD'] = 'PUT';
register_shutdown_function(function () use ($db) {
    $row = $db->query("SELECT state_key, before_value FROM activity_log WHERE state_key = 'habitcat:1'")->fetch();
    fwrite(STDERR, json_encode([
        'status' => http_response_code(),
        'category' => $db->query('SELECT name FROM categories WHERE id = 1')->fetchColumn(),
        'habit' => $db->query('SELECT category FROM habits WHERE id = 7')->fetchColumn(),
        'before' => $row ? json_decode(gzinflate(base64_decode($row['before_value'])), true) : null,
    ]));
});
require __DIR__ . '/public_html/habittify/api.php';
PHP);
try {
    $process = proc_open([PHP_BINARY, $fixture . '/request.php'], [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pipes);
    fclose($pipes[0]);
    stream_get_contents($pipes[1]); fclose($pipes[1]);
    $meta = json_decode(stream_get_contents($pipes[2]), true); fclose($pipes[2]);
    if (proc_close($process) !== 0 || !is_array($meta)) throw new RuntimeException('Fixture failed');
    if ($meta['status'] !== 200 || $meta['category'] !== 'Wellbeing' || $meta['habit'] !== 'Wellbeing') throw new RuntimeException('Category rename did not apply');
    if (($meta['before']['name'] ?? null) !== 'Health' || ($meta['before']['habits'] ?? null) !== [7]) throw new RuntimeException('Category rename was not logged with its old name and habits');
    echo "Passed category rename activity checks\n";
} finally {
    foreach (glob($fixture . '/public_html/habittify/*') as $file) unlink($file);
    rmdir($fixture . '/public_html/habittify'); rmdir($fixture . '/public_html');
    foreach (glob($fixture . '/lib/*') as $file) unlink($file);
    rmdir($fixture . '/lib');
    foreach (glob($fixture . '/*') as $file) unlink($file);
    rmdir($fixture);
}
