<?php
/**
 * Loco's one server-side piece: a shared "meters driven" counter, like an old
 * visitor counter. GET returns the total; POST {"m": n} adds a batch of meters.
 *
 * Stored in a JSON file outside the web root (it survives deploys and can't be
 * downloaded). No accounts, no cookies, nothing about the player is kept except
 * a salted hash of their IP address for up to an hour, to stop one visitor from
 * inflating the total: posts closer than MIN_GAP seconds are refused, and each
 * batch is capped at what the fastest engine could cover since the last one.
 */
declare(strict_types=1);

const MAX_SPEED = 80;      // m/s, a little above the fastest engine (70 m/s)
const MIN_GAP = 15;        // seconds between posts from one visitor
const FIRST_CAP = 3000;    // meters, a visitor's first post this hour
const MAX_POST = 6000;     // meters, any one post
const KEEP = 3600;         // seconds a visitor's hash is remembered

header('Content-Type: application/json');
header('Cache-Control: no-store, max-age=0');
header('X-LiteSpeed-Cache-Control: no-cache');

$dir = dirname(__DIR__, 3) . '/loco-data';
if (!is_dir($dir) && !@mkdir($dir, 0750, true)) fail(503, 'storage');
$file = $dir . '/meters.json';

function fail(int $code, string $why): void {
  http_response_code($code);
  echo json_encode(['error' => $why]);
  exit;
}

function load(string $file): array {
  $raw = @file_get_contents($file);
  $d = $raw ? json_decode($raw, true) : null;
  if (!is_array($d)) $d = [];
  return [
    'total' => isset($d['total']) && is_numeric($d['total']) ? (float)$d['total'] : 0.0,
    'posts' => isset($d['posts']) && is_int($d['posts']) ? $d['posts'] : 0,
    'salt' => isset($d['salt']) && is_string($d['salt']) ? $d['salt'] : bin2hex(random_bytes(16)),
    'seen' => isset($d['seen']) && is_array($d['seen']) ? $d['seen'] : [],
  ];
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
  $d = load($file);
  echo json_encode(['total' => (int)floor($d['total'])]);
  exit;
}
if ($method !== 'POST') fail(405, 'method');

// Same-site posts only (browsers send Origin on POST).
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && preg_replace('#^https?://#', '', $origin) !== ($_SERVER['HTTP_HOST'] ?? '')) fail(403, 'origin');

$body = file_get_contents('php://input', false, null, 0, 256);
$in = json_decode($body ?: '', true);
$m = is_array($in) && isset($in['m']) && is_numeric($in['m']) ? (float)$in['m'] : -1.0;
if (!is_finite($m) || $m <= 0 || $m > MAX_POST) fail(400, 'meters');

$lock = fopen($dir . '/meters.lock', 'c');
if (!$lock || !flock($lock, LOCK_EX)) fail(503, 'lock');
$d = load($file);
$now = time();
foreach ($d['seen'] as $k => $t) if (!is_int($t) || $now - $t > KEEP) unset($d['seen'][$k]);
$key = substr(hash('sha256', $d['salt'] . '|' . ($_SERVER['REMOTE_ADDR'] ?? '')), 0, 20);
$last = $d['seen'][$key] ?? null;
if ($last !== null && $now - $last < MIN_GAP) {
  flock($lock, LOCK_UN);
  http_response_code(429);
  echo json_encode(['error' => 'slow down', 'retry' => MIN_GAP - ($now - $last), 'total' => (int)floor($d['total'])]);
  exit;
}
$cap = $last === null ? FIRST_CAP : min(MAX_POST, MAX_SPEED * ($now - $last));
$add = min($m, $cap);
$d['total'] += $add;
$d['posts'] += 1;
$d['seen'][$key] = $now;
$tmp = $file . '.tmp';
if (@file_put_contents($tmp, json_encode($d)) === false || !@rename($tmp, $file)) {
  flock($lock, LOCK_UN);
  fail(503, 'write');
}
flock($lock, LOCK_UN);
echo json_encode(['total' => (int)floor($d['total']), 'added' => (int)round($add)]);
