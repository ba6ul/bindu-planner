<?php
declare(strict_types=1);

// Activity page backend. GET lists the log (newest first) and the scoreboard
// totals; POST {entry, expectedRevision} puts that entry's section back to the
// version it had before the change. The restore is itself logged, so it can be
// undone the same way.
require_once __DIR__ . '/auth.php';
require_once __DIR__ . '/lib/state_store.php';
require_once __DIR__ . '/lib/habits.php';
require_once __DIR__ . '/lib/habit_activity.php';
life_os_require_auth();
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
try {
    $db = life_os_db();
    $user = life_os_user_id();
    $method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if ($method === 'GET') {
        $before = ctype_digit((string) ($_GET['before'] ?? '')) ? (int) $_GET['before'] : null;
        $section = (string) ($_GET['section'] ?? '');
        $section = in_array($section, activity_section_names(), true) ? $section : null;
        $payload = ['entries' => activity_list($db, $user, $before, 40, $section)];
        if ($before === null) $payload['stats'] = activity_stats($db, $user);
        life_os_json_reply($payload);
    }
    if ($method !== 'POST') { header('Allow: GET, POST'); throw new ApiException(405, 'method_not_allowed', 'Method not allowed.'); }
    life_os_require_csrf(fn () => life_os_json_reply(['error' => 'Invalid request token'], 403));
    $raw = (string) file_get_contents('php://input');
    if (strlen($raw) > 4096) throw new ApiException(413, 'too_large', 'Request too large.');
    $body = json_decode($raw, true, 8, JSON_THROW_ON_ERROR);
    $entry = $body['entry'] ?? null;
    if (!is_int($entry) || $entry < 1) throw new ApiException(400, 'invalid_entry', 'Pick an activity to restore.');
    $expected = $body['expectedRevision'] ?? null;
    if ($expected !== null && (!is_string($expected) || !preg_match('/^[a-f0-9]{64}$/D', $expected))) throw new ApiException(409, 'state_conflict', 'Reload before restoring.');
    $snapshot = activity_snapshot($db, $user, $entry);
    if (activity_section_of($snapshot['key']) === 'habits') {
        // Habittify rows are not app_state documents: no revision, the browser reloads Habittify.
        habit_activity_restore($db, $snapshot['key'], json_decode($snapshot['value'], true, 16, JSON_THROW_ON_ERROR), $entry);
        life_os_json_reply(['ok' => true, 'key' => $snapshot['key'], 'habits' => true]);
    }
    activity_set_context(['entry' => $entry]);
    try {
        $revision = (new StateStore($db))->compareAndSwap($snapshot['key'], $snapshot['value'], $expected);
    } finally {
        activity_set_context(null);
    }
    life_os_json_reply(['ok' => true, 'key' => $snapshot['key'], 'value' => $snapshot['value'], 'revision' => $revision]);
} catch (ApiException $error) {
    life_os_json_reply(['error' => $error->getMessage(), 'code' => $error->errorCode], $error->status);
} catch (Throwable $error) {
    error_log('Activity: ' . get_class($error));
    life_os_json_reply(['error' => 'Unable to read the activity log.'], 503);
}
