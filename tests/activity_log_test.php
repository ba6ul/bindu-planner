<?php

declare(strict_types=1);

require_once dirname(__DIR__) . '/lib/state_store.php';
require_once dirname(__DIR__) . '/lib/habits.php';

// Activity log against an in-memory SQLite fixture; no config.php is loaded.
$db = new PDO('sqlite::memory:', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
$db->exec('CREATE TABLE app_state (user_id INTEGER NOT NULL DEFAULT 1, state_key TEXT NOT NULL, state_value TEXT NOT NULL, PRIMARY KEY (user_id, state_key))');
$checks = 0;
function check(bool $condition, string $label): void { global $checks; if (!$condition) throw new RuntimeException('FAIL: ' . $label); $checks++; }

$store = new StateStore($db);
// Without the table, saving still works (older fixtures, half-migrated databases).
$store->compareAndSwap('kanban_boards_v1', '{"boards":[]}', null);
check($store->raw('kanban_boards_v1') === '{"boards":[]}', 'Saves work before the activity table exists');

$db->exec('CREATE TABLE activity_log (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, state_key TEXT NOT NULL, section TEXT NOT NULL, action TEXT NOT NULL, restored_from INTEGER NULL, source TEXT NOT NULL, device_label TEXT NOT NULL, device_key TEXT NOT NULL, created_ms INTEGER NOT NULL, last_ms INTEGER NOT NULL, edit_count INTEGER NOT NULL DEFAULT 1, before_hash TEXT NULL, after_hash TEXT NOT NULL, before_value TEXT NULL, summary TEXT NOT NULL)');
$db->exec('DELETE FROM app_state');
$store = new StateStore($db);
$rev = fn (string $key) => ($raw = $store->raw($key)) === null ? null : hash('sha256', $raw);
$rows = fn () => $db->query('SELECT * FROM activity_log ORDER BY id')->fetchAll();
$age = fn () => $db->exec('UPDATE activity_log SET last_ms = last_ms - 600000, created_ms = created_ms - 600000');

$v1 = '{"boards":[{"id":"b1","title":"Life","cards":[{"id":"c1","title":"Taxes"}]}]}';
$store->compareAndSwap('kanban_boards_v1', $v1, null);
check(count($rows()) === 1 && $rows()[0]['before_value'] === null, 'A new document is logged without an old version');
check($rows()[0]['section'] === 'kanban' && $rows()[0]['action'] === 'edit', 'Section comes from the document key');

$store->compareAndSwap('edi_os_theme', 'dark', null);
check(count($rows()) === 1, 'Theme keys are not logged');

$age();
$v2 = '{"boards":[{"id":"b1","title":"Life","cards":[{"id":"c1","title":"Taxes done"},{"id":"c2","title":"Gym"}]}]}';
$store->compareAndSwap('kanban_boards_v1', $v2, $rev('kanban_boards_v1'));
$entry = $rows()[1];
$summary = json_decode($entry['summary'], true);
check($summary['added'] === 1 && $summary['changed'] === 1 && $summary['removed'] === 0, 'Summary counts the card that changed and the one added, not the board');
check($summary['names']['added'] === ['Gym'] && $summary['names']['changed'] === ['Taxes done'], 'Summary names the items');
check(activity_unpack($entry['before_value']) === $v1, 'The old version is kept exactly');

// Rapid saves from the same device merge and keep the earliest old version.
$v3 = '{"boards":[{"id":"b1","title":"Life","cards":[{"id":"c2","title":"Gym"}]}]}';
$store->compareAndSwap('kanban_boards_v1', $v3, $rev('kanban_boards_v1'));
check(count($rows()) === 2, 'A save within the merge window joins the previous entry');
check((int) $rows()[1]['edit_count'] === 2 && activity_unpack($rows()[1]['before_value']) === $v1, 'Merged entry counts saves and keeps the first old version');
$summary = json_decode($rows()[1]['summary'], true);
check($summary['removed'] === 1 && $summary['names']['removed'] === ['Taxes'], 'Merged summary compares against the first old version');

// A burst that ends where it started leaves no entry.
$store->compareAndSwap('kanban_boards_v1', $v1, $rev('kanban_boards_v1'));
check(count($rows()) === 1, 'A burst that returns to the start is dropped');

// Restore: put the section back, logged as a restore of that entry.
$age();
$store->compareAndSwap('kanban_boards_v1', $v2, $rev('kanban_boards_v1'));
$target = (int) $rows()[1]['id'];
$snapshot = activity_snapshot($db, 1, $target);
check($snapshot['key'] === 'kanban_boards_v1' && $snapshot['value'] === $v1, 'Snapshot returns the version before the change');
activity_set_context(['entry' => $target]);
$store->compareAndSwap($snapshot['key'], $snapshot['value'], $rev('kanban_boards_v1'));
activity_set_context(null);
check($store->raw('kanban_boards_v1') === $v1, 'Restore writes the old version');
$last = $rows()[2];
check($last['action'] === 'restore' && (int) $last['restored_from'] === $target && activity_unpack($last['before_value']) === $v2, 'The restore is logged and can itself be undone');

// A restore never merges with the next edit.
$store->compareAndSwap('kanban_boards_v1', $v3, $rev('kanban_boards_v1'));
check(count($rows()) === 4, 'An edit after a restore starts a new entry');

// Secret notes keep their titles out of the log.
$store->compareAndSwap('edi_notes_v1', '{"notes":[{"id":"n1","title":"Bank PIN","secret":true}]}', null);
$summary = json_decode($rows()[4]['summary'], true);
check($summary['added'] === 1 && $summary['names']['added'] === [], 'Secret items are counted but not named');

// Listing, stats and account isolation.
$list = activity_list($db, 1, null, 40, null);
check(count($list) === 5 && $list[0]['section'] === 'notes', 'List is newest first');
check(count(activity_list($db, 1, null, 40, 'kanban')) === 4, 'List filters by section');
check(!array_key_exists('before_value', $list[0]) && $list[0]['restorable'] === false, 'List omits snapshots');
$stats = activity_stats($db, 1);
check($stats['restores'] === 1 && $stats['entries'] === 5 && $stats['xp'] === 4 * 10 + 25, 'Stats count changes, rescues and XP');
check(activity_list($db, 2, null, 40, null) === [], 'Another account sees nothing');
try { activity_snapshot($db, 2, $target); check(false, 'Other accounts cannot restore'); } catch (ApiException $error) { check($error->status === 404, 'Other accounts cannot restore'); }
try { activity_snapshot($db, 1, (int) $rows()[0]['id']); check(false, 'New documents cannot be restored'); } catch (ApiException $error) { check($error->status === 422, 'A change that created a section has nothing to restore'); }

// Notes are log-only: the text stays, the old copy does not, and there is no undo.
$age();
$store->compareAndSwap('edi_notes_v1', '{"notes":[{"id":"n1","title":"Bank PIN","secret":true},{"id":"n2","title":"Shopping"}]}', $rev('edi_notes_v1'));
$age();
$store->compareAndSwap('edi_notes_v1', '{"notes":[{"id":"n2","title":"Shopping"}]}', $rev('edi_notes_v1'));
$notes = $db->query("SELECT * FROM activity_log WHERE state_key = 'edi_notes_v1' ORDER BY id")->fetchAll();
check(count($notes) === 3 && $notes[1]['before_value'] === null && $notes[2]['before_value'] !== null, 'Log-only sections keep an old copy only on the newest entry');
check(json_decode($notes[1]['summary'], true)['names']['added'] === ['Shopping'], 'Log-only entries still name what changed');
$listed = activity_list($db, 1, null, 1, 'notes')[0];
check($listed['logOnly'] === true && $listed['restorable'] === false, 'Log-only entries offer no undo');
try { activity_snapshot($db, 1, (int) $notes[2]['id']); check(false, 'Notes cannot be rewound'); } catch (ApiException $error) { check($error->status === 422, 'Notes cannot be rewound'); }
check(activity_list($db, 1, null, 1, 'kanban')[0]['logOnly'] === false, 'Kanban keeps undo');

// Multi-document mutate() logs each changed document with its exact old bytes.
$before = $store->raw('kanban_boards_v1');
$store->mutate(['kanban_boards_v1' => ['boards' => []], 'edi_goals_v1' => ['goals' => []]], function (array &$docs): void {
    $docs['edi_goals_v1']['goals'][] = ['id' => 'g1', 'title' => 'Run 10k'];
});
$goal = $db->query("SELECT * FROM activity_log WHERE state_key = 'edi_goals_v1'")->fetch();
check($goal && $goal['before_value'] === null && json_decode($goal['summary'], true)['names']['added'] === ['Run 10k'], 'mutate() logs the new goal');
check($store->raw('kanban_boards_v1') === $before && count(activity_list($db, 1, null, 40, 'kanban')) === 4, 'Unchanged documents in mutate() are not logged');

// Habittify: check-ins, habits and categories live in their own tables.
$db->exec("CREATE TABLE categories (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL DEFAULT 1, name TEXT NOT NULL UNIQUE, created_at TEXT NOT NULL)");
$db->exec("CREATE TABLE habits (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL DEFAULT 1, name TEXT NOT NULL, category TEXT NOT NULL DEFAULT '', color TEXT NOT NULL DEFAULT '#64748b', icon TEXT NOT NULL DEFAULT 'x', created_at TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0)");
$db->exec("CREATE TABLE habit_logs (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL DEFAULT 1, habit_id INTEGER NOT NULL, log_date TEXT NOT NULL, done INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, UNIQUE (habit_id, log_date))");
$db->exec("INSERT INTO categories (id, name, created_at) VALUES (1, 'Health', 'now')");
$db->exec("INSERT INTO habits (id, name, category, created_at) VALUES (7, 'Read', 'Health', 'now')");
$habitRows = fn (string $key) => $db->query("SELECT * FROM activity_log WHERE state_key = " . $db->quote($key) . " ORDER BY id")->fetchAll();
$lastRow = function (string $key) use ($habitRows): ?array { $found = $habitRows($key); return $found ? $found[count($found) - 1] : null; };

habits_set_completion($db, 7, '2026-12-10', true);
$checkin = $habitRows('habit:7:2026-12-10');
check(count($checkin) === 1 && $checkin[0]['section'] === 'habits', 'A check-in is logged under Habits');
check(json_decode($checkin[0]['summary'], true)['checkin'] === ['habit' => 'Read', 'date' => '2026-12-10', 'done' => true], 'The check-in names the habit and day');
habits_set_completion($db, 7, '2026-12-10', true);
check(count($habitRows('habit:7:2026-12-10')) === 1, 'Checking off an already-done day logs nothing');
habits_set_completion($db, 7, '2026-12-10', false);
check($habitRows('habit:7:2026-12-10') === [], 'Ticking and unticking within the merge window cancels out');

habits_set_completion($db, 7, '2026-12-11', true);
$db->exec('UPDATE activity_log SET last_ms = last_ms - 600000');
$tick = (int) $habitRows('habit:7:2026-12-11')[0]['id'];
habit_activity_restore($db, 'habit:7:2026-12-11', json_decode(activity_snapshot($db, 1, $tick)['value'], true), $tick);
check(habit_activity_checkin($db, 7, '2026-12-11')['done'] === false, 'Undo unchecks the day');
check($lastRow('habit:7:2026-12-11')['action'] === 'restore', 'The undo is logged as a rescue');

// Deleting a habit, then rewinding it, brings back its check-ins.
habits_set_completion($db, 7, '2026-12-09', true);
$before = habit_activity_habit($db, 7, true);
$db->exec('DELETE FROM habit_logs WHERE habit_id = 7');
$db->exec('DELETE FROM habits WHERE id = 7');
habit_activity_record($db, 'habit:7', $before, null);
$deleted = $lastRow('habit:7');
check(json_decode($deleted['summary'], true)['names']['removed'] === ['Read'], 'Removing a habit is named in the log');
habit_activity_restore($db, 'habit:7', json_decode(activity_snapshot($db, 1, (int) $deleted['id'])['value'], true), (int) $deleted['id']);
check(habit_activity_habit($db, 7)['name'] === 'Read' && habit_activity_checkin($db, 7, '2026-12-09')['done'], 'Rewind restores the habit with its check-ins');
check(activity_unpack($lastRow('habit:7')['before_value']) === 'null', 'Rewinding the rewind would remove it again');

// Category rename, then rewind: habits follow the old name back.
$catBefore = habit_activity_category($db, 1);
$db->exec("UPDATE categories SET name = 'Body' WHERE id = 1");
$db->exec("UPDATE habits SET category = 'Body' WHERE category = 'Health'");
habit_activity_record($db, 'habitcat:1', $catBefore, habit_activity_category($db, 1));
$rename = $lastRow('habitcat:1');
habit_activity_restore($db, 'habitcat:1', json_decode(activity_snapshot($db, 1, (int) $rename['id'])['value'], true), (int) $rename['id']);
check(habit_activity_category($db, 1)['name'] === 'Health' && habit_activity_habit($db, 7)['category'] === 'Health', 'Rewinding a rename moves its habits back');
check(in_array('habits', array_keys((array) activity_stats($db, 1)['sections']), true), 'Habits appear in the section totals');

echo "activity log: $checks checks passed\n";
