<?php
declare(strict_types=1);

/*
 * Habittify keeps habits, check-ins and categories in their own tables, not in
 * app_state documents. Each change is logged as an "entity" in activity_log:
 *
 *   habit:<id>              the habit row (and, when it is deleted, its check-ins)
 *   habit:<id>:<YYYY-MM-DD> one day's check-in
 *   habitcat:<id>           a category and the habits filed under it
 *
 * before_value holds the entity's JSON before the change ("null" if it did not
 * exist), so a rewind can put just that entity back. A rewind captures the
 * current state first and is logged too, so it can be rewound in turn.
 */

require_once __DIR__ . '/activity_log.php';
require_once __DIR__ . '/api_response.php';

function habit_activity_json(?array $snapshot): string
{
    return json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
}

/** The habit row, or null. With $logs, also every day it was checked off. */
function habit_activity_habit(PDO $db, int $id, bool $logs = false): ?array
{
    $query = $db->prepare('SELECT id, name, category, color, icon, created_at, archived FROM habits WHERE user_id = ' . life_os_user_id() . ' AND id = ?');
    $query->execute([$id]);
    $row = $query->fetch(PDO::FETCH_ASSOC);
    if (!$row) return null;
    $row['id'] = (int) $row['id'];
    $row['archived'] = (int) $row['archived'];
    if ($logs) {
        $days = $db->prepare('SELECT log_date FROM habit_logs WHERE user_id = ' . life_os_user_id() . ' AND habit_id = ? AND done = 1 ORDER BY log_date');
        $days->execute([$id]);
        $row['logs'] = array_map('strval', $days->fetchAll(PDO::FETCH_COLUMN));
    }
    return $row;
}

function habit_activity_category(PDO $db, int $id): ?array
{
    $query = $db->prepare('SELECT id, name, created_at FROM categories WHERE user_id = ' . life_os_user_id() . ' AND id = ?');
    $query->execute([$id]);
    $row = $query->fetch(PDO::FETCH_ASSOC);
    if (!$row) return null;
    $habits = $db->prepare('SELECT id FROM habits WHERE user_id = ' . life_os_user_id() . ' AND category = ? ORDER BY id');
    $habits->execute([$row['name']]);
    return ['id' => (int) $row['id'], 'name' => (string) $row['name'], 'created_at' => (string) $row['created_at'], 'habits' => array_map('intval', $habits->fetchAll(PDO::FETCH_COLUMN))];
}

function habit_activity_checkin(PDO $db, int $habit, string $date): array
{
    $query = $db->prepare('SELECT 1 FROM habit_logs WHERE user_id = ' . life_os_user_id() . ' AND habit_id = ? AND log_date = ? AND done = 1');
    $query->execute([$habit, $date]);
    return ['done' => $query->fetchColumn() !== false];
}

/** Log a habit or category change. $before/$after are snapshots (null = absent). */
function habit_activity_record(PDO $db, string $key, ?array $before, ?array $after): void
{
    $name = (string) (($after ?? $before)['name'] ?? '');
    $summary = ['added' => 0, 'removed' => 0, 'changed' => 0, 'tweaked' => false, 'names' => ['added' => [], 'removed' => [], 'changed' => []]];
    $kind = $before === null ? 'added' : ($after === null ? 'removed' : 'changed');
    $summary[$kind] = 1;
    if ($name !== '') $summary['names'][$kind] = [mb_substr($name, 0, 80)];
    if (str_starts_with($key, 'habitcat:')) $summary['category'] = true;
    activity_record($db, $key, habit_activity_json($before), habit_activity_json($after), $summary);
}

/** Log a check-in. */
function habit_activity_record_checkin(PDO $db, int $habit, string $date, bool $wasDone, bool $done): void
{
    if ($wasDone === $done) return;
    $query = $db->prepare('SELECT name FROM habits WHERE user_id = ' . life_os_user_id() . ' AND id = ?');
    $query->execute([$habit]);
    $summary = ['added' => 0, 'removed' => 0, 'changed' => 0, 'tweaked' => false, 'names' => ['added' => [], 'removed' => [], 'changed' => []],
        'checkin' => ['habit' => mb_substr((string) $query->fetchColumn(), 0, 80), 'date' => $date, 'done' => $done]];
    activity_record($db, "habit:$habit:$date", habit_activity_json(['done' => $wasDone]), habit_activity_json(['done' => $done]), $summary);
}

/** Put one Habittify entity back to $snapshot. Logged as a restore of entry $entry. */
function habit_activity_restore(PDO $db, string $key, ?array $snapshot, int $entry): void
{
    $user = life_os_user_id();
    if (preg_match('/^habit:(\d+):(\d{4}-\d{2}-\d{2})$/D', $key, $m)) {
        if (habit_activity_habit($db, (int) $m[1]) === null) throw new ApiException(404, 'not_found', 'That habit no longer exists. Rewind its removal first.');
        activity_set_context(['entry' => $entry]);
        try { habits_set_completion($db, (int) $m[1], $m[2], (bool) ($snapshot['done'] ?? false)); }
        finally { activity_set_context(null); }
        return;
    }
    $db->beginTransaction();
    activity_set_context(['entry' => $entry]);
    try {
        if (preg_match('/^habit:(\d+)$/D', $key, $m)) {
            $id = (int) $m[1];
            $current = habit_activity_habit($db, $id, true);
            if ($snapshot === null) {
                $db->prepare("DELETE FROM habits WHERE user_id = $user AND id = ?")->execute([$id]);
            } elseif ($current !== null) {
                $db->prepare("UPDATE habits SET name = ?, category = ?, color = ?, icon = ?, archived = ? WHERE user_id = $user AND id = ?")
                    ->execute([$snapshot['name'], $snapshot['category'], $snapshot['color'], $snapshot['icon'], (int) $snapshot['archived'], $id]);
            } else {
                // Bring a deleted habit back under its old id, with its check-ins.
                $db->prepare("INSERT INTO habits (id, user_id, name, category, color, icon, created_at, archived) VALUES (?, $user, ?, ?, ?, ?, ?, ?)")
                    ->execute([$id, $snapshot['name'], $snapshot['category'], $snapshot['color'], $snapshot['icon'], $snapshot['created_at'], (int) $snapshot['archived']]);
                $log = $db->prepare("INSERT INTO habit_logs (user_id, habit_id, log_date, done, created_at) VALUES ($user, ?, ?, 1, ?)");
                foreach (($snapshot['logs'] ?? []) as $day) $log->execute([$id, (string) $day, gmdate('Y-m-d\TH:i:s\Z')]);
            }
            $after = habit_activity_habit($db, $id);
            // Keep the deleted habit's check-ins in the log so this rewind can be rewound too.
            habit_activity_record($db, $key, $current, $after);
        } elseif (preg_match('/^habitcat:(\d+)$/D', $key, $m)) {
            $id = (int) $m[1];
            $current = habit_activity_category($db, $id);
            if ($current !== null) {
                // Habits filed under the current name follow the category.
                $target = $snapshot['name'] ?? '';
                $db->prepare("UPDATE habits SET category = ? WHERE user_id = $user AND category = ?")->execute([$target, $current['name']]);
                if ($snapshot === null) $db->prepare("DELETE FROM categories WHERE user_id = $user AND id = ?")->execute([$id]);
                else $db->prepare("UPDATE categories SET name = ? WHERE user_id = $user AND id = ?")->execute([$snapshot['name'], $id]);
            } elseif ($snapshot !== null) {
                $db->prepare("INSERT INTO categories (id, user_id, name, created_at) VALUES (?, $user, ?, ?)")->execute([$id, $snapshot['name'], $snapshot['created_at']]);
            }
            if ($snapshot !== null && $snapshot['habits']) {
                $ids = array_map('intval', $snapshot['habits']);
                $db->prepare("UPDATE habits SET category = ? WHERE user_id = $user AND id IN (" . implode(',', array_fill(0, count($ids), '?')) . ')')->execute([$snapshot['name'], ...$ids]);
            }
            habit_activity_record($db, $key, $current, habit_activity_category($db, $id));
        } else {
            throw new ApiException(422, 'not_restorable', 'This activity cannot be rewound.');
        }
        $db->commit();
    } catch (PDOException $error) {
        if ($db->inTransaction()) $db->rollBack();
        if ((string) $error->getCode() === '23000') throw new ApiException(409, 'state_conflict', 'Another habit or category is in the way. Rename it, then try again.');
        throw $error;
    } catch (Throwable $error) {
        if ($db->inTransaction()) $db->rollBack();
        throw $error;
    } finally {
        activity_set_context(null);
    }
}
