<?php
declare(strict_types=1);

/*
 * Activity log: one row per change to a tracked app_state document, written in
 * the same transaction as the change. Each row keeps the document as it was
 * before the change (deflated + base64), so the Activity page can put a section
 * back the way it was. Rapid edits from one device to one section within
 * ACTIVITY_MERGE_MS collapse into a single row that keeps the earliest "before".
 */

const ACTIVITY_MERGE_MS = 90_000;
const ACTIVITY_KEEP_MS = 60 * 86_400_000;
const ACTIVITY_MAX_ROWS = 3000;
const ACTIVITY_REF = "\0activity-ref";

/** Tracked documents and the section each belongs to. Themes are noise and are left out. */
function activity_sections(): array
{
    return [
        'edi_focus_v1' => 'focus',
        'daramd_v1' => 'finance', 'daramd_periods_v1' => 'finance', 'daramd_active_period_v1' => 'finance', 'edi_obligations_v1' => 'finance',
        'kanban_boards_v1' => 'kanban',
        'edi_goals_v1' => 'goals', 'edi_goals_drafts_v1' => 'goals',
        'edi_notes_v1' => 'notes',
        'edi_notepad_v1' => 'notepad',
        'edi_todos_v1' => 'todo',
        'edi_growth_v1' => 'growth',
        'edi_calendar_v1' => 'calendar',
        'edi_currency_v1' => 'settings', 'edi_language_v1' => 'settings', 'edi_shortcuts_v1' => 'settings', 'edi_nav_v1' => 'settings', 'edi_clock_v1' => 'settings',
    ];
}

/**
 * Sections where a misclick or a wrong "done" is likely keep undo. The rest
 * (written content and preferences, easy to fix by hand) are logged as text only.
 */
function activity_log_only(string $section): bool
{
    return in_array($section, ['notes', 'notepad', 'growth', 'calendar', 'settings'], true);
}

/** Section of a document key or a Habittify entity key (habit:…, habitcat:…). */
function activity_section_of(string $key): ?string
{
    if (preg_match('/^habit(cat)?:\d+(:\d{4}-\d{2}-\d{2})?$/D', $key)) return 'habits';
    return activity_sections()[$key] ?? null;
}

/** Every section name the log can hold. */
function activity_section_names(): array
{
    return array_values(array_unique([...array_values(activity_sections()), 'habits']));
}

/** The next write is a restore of entry $id (set by activity.php, cleared after use). */
function activity_set_context(?array $context): void
{
    $GLOBALS['life_os_activity_context'] = $context;
}

function activity_now_ms(): int
{
    return (int) floor(microtime(true) * 1000);
}

/** "Firefox · Linux", "Safari · iPhone", "API" … from the request headers. */
function activity_device(): array
{
    $agent = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
    $bearer = (string) ($_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    $client = (string) ($_SERVER['HTTP_X_CLIENT_ID'] ?? '');
    if (!preg_match('/^[a-z0-9]{16,40}$/D', $client)) $client = '';
    if (PHP_SAPI === 'cli') return ['source' => 'cli', 'label' => 'Server script', 'key' => 'cli'];
    if (stripos($bearer, 'Bearer ') === 0) return ['source' => 'api', 'label' => 'API / MCP', 'key' => 'api'];
    $browser = match (true) {
        str_contains($agent, 'Edg/') => 'Edge',
        str_contains($agent, 'OPR/') => 'Opera',
        str_contains($agent, 'Firefox/') => 'Firefox',
        str_contains($agent, 'Chrome/') || str_contains($agent, 'CriOS/') => 'Chrome',
        str_contains($agent, 'Safari/') => 'Safari',
        default => 'Browser',
    };
    $os = match (true) {
        str_contains($agent, 'iPhone') => 'iPhone',
        str_contains($agent, 'iPad') => 'iPad',
        str_contains($agent, 'Android') => 'Android',
        str_contains($agent, 'Windows') => 'Windows',
        str_contains($agent, 'Mac OS X') || str_contains($agent, 'Macintosh') => 'Mac',
        str_contains($agent, 'CrOS') => 'ChromeOS',
        str_contains($agent, 'Linux') => 'Linux',
        default => '',
    };
    $label = $os === '' ? $browser : "$browser · $os";
    return ['source' => 'browser', 'label' => $label, 'key' => $client !== '' ? 'c:' . $client : 'ua:' . substr(hash('sha256', $agent), 0, 24)];
}

function activity_pack(?string $value): ?string
{
    return $value === null ? null : base64_encode(gzdeflate($value, 6));
}

function activity_unpack(?string $packed): ?string
{
    if ($packed === null) return null;
    $raw = gzinflate((string) base64_decode($packed, true));
    if ($raw === false) throw new RuntimeException('Stored activity snapshot is unreadable.');
    return $raw;
}

/**
 * Index every object with an id anywhere in a document. The signature of an
 * object leaves out the id objects nested in it, so adding or editing a card
 * counts as a card change, not also as a change to its board.
 */
function activity_index(mixed $node, array &$out, int $depth = 0): mixed
{
    if (!is_array($node) || $depth > 40) return $node;
    $own = [];
    foreach ($node as $key => $item) {
        $child = activity_index($item, $out, $depth + 1);
        if ($child !== ACTIVITY_REF) $own[$key] = $child;
    }
    $id = $node['id'] ?? null;
    if ((!is_string($id) || $id === '') && !is_int($id)) return $own;
    $label = '';
    foreach (['title', 'name', 'text', 'label'] as $field) {
        if (is_string($node[$field] ?? null) && trim($node[$field]) !== '') { $label = trim($node[$field]); break; }
    }
    // Secret notes stay secret, even in the log.
    if (!empty($node['secret']) || !empty($node['private'])) $label = '';
    $out[(string) $id] = ['label' => mb_substr($label, 0, 80), 'sig' => hash('sha256', json_encode($own, JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR) ?: '')];
    return ACTIVITY_REF;
}

/** What changed between two versions: counts plus a few item names. */
function activity_summarize(?string $before, string $after): array
{
    $old = []; $new = [];
    $oldDoc = $before === null ? null : json_decode($before, true);
    $newDoc = json_decode($after, true);
    activity_index($oldDoc, $old);
    activity_index($newDoc, $new);
    $pick = static function (array $ids, array $index): array {
        $names = [];
        foreach ($ids as $id) if ($index[$id]['label'] !== '') { $names[] = $index[$id]['label']; if (count($names) === 3) break; }
        return $names;
    };
    $added = array_keys(array_diff_key($new, $old));
    $removed = array_keys(array_diff_key($old, $new));
    $changed = [];
    foreach (array_intersect_key($new, $old) as $id => $item) if ($item['sig'] !== $old[$id]['sig']) $changed[] = $id;
    // Anything else (settings, ordering, top-level fields) counts as one tweak.
    $tweaked = !$added && !$removed && !$changed && $before !== $after;
    return [
        'added' => count($added), 'removed' => count($removed), 'changed' => count($changed), 'tweaked' => $tweaked,
        'names' => ['added' => $pick($added, $new), 'removed' => $pick($removed, $old), 'changed' => $pick($changed, $new)],
    ];
}

/** Called inside the StateStore transaction for every write (and by lib/habit_activity.php with its own summary). */
function activity_record(PDO $db, string $key, ?string $before, string $after, ?array $summary = null): void
{
    $section = activity_section_of($key);
    if ($section === null || $before === $after) return;
    $context = $GLOBALS['life_os_activity_context'] ?? null;
    $action = is_array($context) ? 'restore' : 'edit';
    $restoredFrom = is_array($context) ? (int) $context['entry'] : null;
    $user = life_os_user_id();
    $device = activity_device();
    $now = activity_now_ms();
    try {
        if ($action === 'edit') {
            $last = $db->prepare('SELECT id, action, device_key, last_ms, before_value FROM activity_log WHERE user_id = ? AND state_key = ? ORDER BY id DESC LIMIT 1');
            $last->execute([$user, $key]);
            $row = $last->fetch(PDO::FETCH_ASSOC);
            if ($row && $row['action'] === 'edit' && $row['device_key'] === $device['key'] && $now - (int) $row['last_ms'] <= ACTIVITY_MERGE_MS) {
                $original = activity_unpack($row['before_value']);
                if ($original === $after) {
                    // The burst ended where it started: nothing to show or undo.
                    $db->prepare('DELETE FROM activity_log WHERE id = ?')->execute([$row['id']]);
                    return;
                }
                // A Habittify burst that began by creating something still reads as "added".
                if ($summary !== null && $original === 'null' && $summary['changed'] === 1) {
                    $summary['added'] = 1; $summary['changed'] = 0;
                    $summary['names']['added'] = $summary['names']['changed']; $summary['names']['changed'] = [];
                }
                $db->prepare('UPDATE activity_log SET last_ms = ?, edit_count = edit_count + 1, after_hash = ?, summary = ? WHERE id = ?')
                    ->execute([$now, hash('sha256', $after), json_encode($summary ?? activity_summarize($original, $after), JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE), $row['id']]);
                return;
            }
        }
        // Log-only sections keep an old copy just for the newest entry, so a burst
        // of saves still merges into one accurate summary; older copies are dropped.
        if (activity_log_only($section)) $db->prepare('UPDATE activity_log SET before_value = NULL WHERE user_id = ? AND state_key = ? AND before_value IS NOT NULL')->execute([$user, $key]);
        $db->prepare('INSERT INTO activity_log (user_id, state_key, section, action, restored_from, source, device_label, device_key, created_ms, last_ms, edit_count, before_hash, after_hash, before_value, summary) VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?,?,?)')
            ->execute([$user, $key, $section, $action, $restoredFrom, $device['source'], $device['label'], $device['key'], $now, $now,
                $before === null ? null : hash('sha256', $before), hash('sha256', $after), activity_pack($before),
                json_encode($summary ?? activity_summarize($before, $after), JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE)]);
        // Keep the log bounded: 60 days, and at most ACTIVITY_MAX_ROWS per account.
        if (random_int(1, 25) === 1) {
            $db->prepare('DELETE FROM activity_log WHERE user_id = ? AND created_ms < ?')->execute([$user, $now - ACTIVITY_KEEP_MS]);
            $edge = $db->prepare('SELECT id FROM activity_log WHERE user_id = ? ORDER BY id DESC LIMIT 1 OFFSET ' . ACTIVITY_MAX_ROWS);
            $edge->execute([$user]);
            $cut = $edge->fetchColumn();
            if ($cut !== false) $db->prepare('DELETE FROM activity_log WHERE user_id = ? AND id <= ?')->execute([$user, $cut]);
        }
    } catch (Throwable $error) {
        // The log must never cost the user a save. Fixtures without the table
        // (unit tests, a half-migrated database) skip it quietly.
        // A deadlock rolls back the whole transaction, so the save must fail too.
        if ($error instanceof PDOException && in_array((int) ($error->errorInfo[1] ?? 0), [1205, 1213], true)) throw $error;
        $missing = $error instanceof PDOException && (str_contains($error->getMessage(), 'no such table') || (int) ($error->errorInfo[1] ?? 0) === 1146);
        if (!$missing) error_log('Activity log skipped: ' . get_class($error));
    }
}

/** Light rows for the timeline (no snapshots). */
function activity_list(PDO $db, int $user, ?int $before, int $limit, ?string $section): array
{
    $sql = 'SELECT id, state_key, section, action, restored_from, source, device_label, device_key, created_ms, last_ms, edit_count, before_hash, summary, (before_value IS NOT NULL) AS restorable FROM activity_log WHERE user_id = ?';
    $args = [$user];
    if ($before !== null) { $sql .= ' AND id < ?'; $args[] = $before; }
    if ($section !== null) { $sql .= ' AND section = ?'; $args[] = $section; }
    $sql .= ' ORDER BY id DESC LIMIT ' . max(1, min(100, $limit));
    $query = $db->prepare($sql);
    $query->execute($args);
    $rows = [];
    foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $rows[] = [
            'id' => (int) $row['id'], 'key' => $row['state_key'], 'section' => $row['section'], 'action' => $row['action'],
            'restoredFrom' => $row['restored_from'] === null ? null : (int) $row['restored_from'],
            'source' => $row['source'], 'device' => $row['device_label'], 'deviceKey' => hash('sha256', (string) $row['device_key']),
            'at' => (int) $row['created_ms'], 'lastAt' => (int) $row['last_ms'], 'edits' => (int) $row['edit_count'],
            'restorable' => (bool) $row['restorable'] && !activity_log_only($row['section']), 'logOnly' => activity_log_only($row['section']), 'summary' => json_decode((string) $row['summary'], true),
        ];
    }
    return $rows;
}

/** Totals for the scoreboard, over everything still in the log. */
function activity_stats(PDO $db, int $user): array
{
    $query = $db->prepare('SELECT section, action, device_key, created_ms, edit_count FROM activity_log WHERE user_id = ?');
    $query->execute([$user]);
    $stats = ['entries' => 0, 'edits' => 0, 'restores' => 0, 'xp' => 0, 'sections' => [], 'devices' => 0, 'days' => [], 'firstAt' => null];
    $devices = [];
    foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $stats['entries']++;
        $stats['edits'] += (int) $row['edit_count'];
        if ($row['action'] === 'restore') $stats['restores']++;
        // Same scoring as the Activity page: 10 a change (+1 per merged save, up to 10), 25 a rescue.
        $stats['xp'] += $row['action'] === 'restore' ? 25 : 10 + min((int) $row['edit_count'] - 1, 10);
        $stats['sections'][$row['section']] = ($stats['sections'][$row['section']] ?? 0) + 1;
        $devices[$row['device_key']] = true;
        $at = (int) $row['created_ms'];
        $stats['firstAt'] = $stats['firstAt'] === null ? $at : min($stats['firstAt'], $at);
        $stats['days'][] = $at;
    }
    $stats['devices'] = count($devices);
    // The browser buckets timestamps into its own local days.
    $stats['sections'] = (object) $stats['sections'];
    return $stats;
}

/** The stored "before" of one entry, for a restore. */
function activity_snapshot(PDO $db, int $user, int $id): array
{
    $query = $db->prepare('SELECT state_key, section, before_value FROM activity_log WHERE user_id = ? AND id = ?');
    $query->execute([$user, $id]);
    $row = $query->fetch(PDO::FETCH_ASSOC);
    if (!$row) throw new ApiException(404, 'not_found', 'That activity is no longer in the log.');
    if (activity_log_only($row['section'])) throw new ApiException(422, 'not_restorable', 'This section is logged without undo.');
    if ($row['before_value'] === null) throw new ApiException(422, 'not_restorable', 'This section did not exist before this change.');
    return ['key' => $row['state_key'], 'value' => activity_unpack($row['before_value'])];
}
