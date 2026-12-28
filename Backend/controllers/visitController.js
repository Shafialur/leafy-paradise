/**
 * Visitor counting for the admin's Visitors page.
 *
 * The shop's pages call POST /api/visits a few times during a visit. Each call
 * carries two random codes (one for the visit, one for the browser), the time
 * spent so far and the number of pages opened. Nothing personal is stored: no
 * name, no phone number, no IP address.
 *
 * Counting must never get in a shopper's way, so this file answers before it
 * touches the database and swallows every error.
 */
const env = require('../config/env');
const { query } = require('../config/db');
const { istDate, istDayStart } = require('../utils/ist');

const HEX_ID = /^[0-9a-f]{32}$/;
const MAX_VISIT_SECONDS = 4 * 60 * 60;
// A first call can arrive late (the free server may have been waking up), so it may already carry some time.
const MAX_FIRST_SECONDS = 300;
const MIN_GAP_MS = 2000;
// A ceiling far above real traffic. It keeps a flood of made-up visits from eating the free database quota.
const MAX_NEW_VISITS_PER_HOUR = 1500;

// Programs that load pages by themselves. "Cubot" is a phone brand, not a bot.
const BOT =
  /(?<!cu)bot(?![a-z])|crawl|spider|slurp|headless|lighthouse|pagespeed|pingdom|uptime|facebookexternalhit|bingpreview|inspectiontool|screenshot|python-requests|curl\/|wget\/|node-fetch|axios\//i;

// Short names a link can carry as ?from=instagram (or ?utm_source=...).
const TAGS = {
  instagram: 'Instagram',
  insta: 'Instagram',
  ig: 'Instagram',
  whatsapp: 'WhatsApp',
  wa: 'WhatsApp',
  facebook: 'Facebook',
  fb: 'Facebook',
  google: 'Google',
  youtube: 'YouTube',
  yt: 'YouTube',
  qr: 'QR code',
};

const ownHosts = env.frontendUrls.map((url) => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
});

/** Where the visit came from, in words the owner knows. */
function sourceOf(referrer, tag, userAgent) {
  const key = String(tag || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 30);
  if (TAGS[key]) return TAGS[key];

  let host = '';
  try {
    host = new URL(String(referrer || '')).hostname.toLowerCase().replace(/^www\./, '');
  } catch {
    host = '';
  }

  if (/(^|\.)instagram\.com$/.test(host) || /Instagram/.test(userAgent)) return 'Instagram';
  if (/(^|\.)whatsapp\.(com|net)$|^wa\.me$/.test(host)) return 'WhatsApp';
  if (/(^|\.)facebook\.com$|^fb\.(com|me)$/.test(host) || /FBAN|FBAV/.test(userAgent)) return 'Facebook';
  if (/(^|\.)google\.[a-z.]+$/.test(host)) return 'Google';
  if (/(^|\.)youtube\.com$|^youtu\.be$/.test(host)) return 'YouTube';
  if (/(^|\.)(bing|duckduckgo|yahoo)\.[a-z.]+$/.test(host)) return 'Other search';
  if (key) return key;
  if (!host || ownHosts.includes(host)) return 'Direct';
  return host.slice(0, 30);
}

function deviceOf(userAgent) {
  if (/iPad|Tablet|PlayBook|Silk/i.test(userAgent) || (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent))) return 'Tablet';
  if (/Mobi|Android|iPhone|iPod/i.test(userAgent)) return 'Phone';
  return 'Computer';
}

function wholeNumber(value, min, max) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

// Visits this server has heard from, and when. Kept in memory: losing it on a restart only loosens the two limits below.
const lastHeard = new Map();
let hourBucket = 0;
let newThisHour = 0;

/** False when this visit is calling too often, or when too many new visits have started this hour. */
function mayWrite(sessionId, now) {
  const hour = Math.floor(now / 3600000);
  if (hour !== hourBucket) {
    hourBucket = hour;
    newThisHour = 0;
    for (const [id, at] of lastHeard) if (now - at > 3600000) lastHeard.delete(id);
  }

  const previous = lastHeard.get(sessionId);
  if (previous === undefined) {
    if (newThisHour >= MAX_NEW_VISITS_PER_HOUR) return false;
    newThisHour += 1;
  } else if (now - previous < MIN_GAP_MS) {
    return false;
  }
  lastHeard.set(sessionId, now);
  return true;
}

let lastErrorLog = 0;

/** POST /api/visits (public). Always answers 204, whatever was sent. */
async function recordVisit(req, res) {
  res.status(204).end();

  try {
    // Only pages of the shop itself are counted; browsers always send Origin on this request.
    const origin = String(req.get('origin') || '').replace(/\/+$/, '');
    if (!env.frontendUrls.includes(origin)) return;

    const userAgent = String(req.get('user-agent') || '').slice(0, 400);
    if (!userAgent || BOT.test(userAgent)) return;

    // Sent as plain text so the browser needs no permission round-trip first.
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        return;
      }
    }
    if (!body || typeof body !== 'object') return;

    const sessionId = body.s;
    const visitorId = body.v;
    if (typeof sessionId !== 'string' || typeof visitorId !== 'string') return;
    if (!HEX_ID.test(sessionId) || !HEX_ID.test(visitorId)) return;
    if (!mayWrite(sessionId, Date.now())) return;

    const seconds = wholeNumber(body.t, 0, MAX_VISIT_SECONDS);
    const firstSeconds = Math.min(seconds, MAX_FIRST_SECONDS);
    const pages = wholeNumber(body.p, 1, 500);
    const path = (typeof body.path === 'string' && body.path.startsWith('/') ? body.path : '/').slice(0, 120);

    // On a repeat call, time only grows, and never beyond the clock time since the visit began.
    await query(
      `INSERT INTO site_visits
         (session_id, visitor_id, started_at, last_seen_at, active_seconds, page_views, landing_path, source, device, is_returning)
       VALUES (?, ?, TIMESTAMPADD(SECOND, ?, CURRENT_TIMESTAMP), CURRENT_TIMESTAMP, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         active_seconds = LEAST(GREATEST(active_seconds, ?), TIMESTAMPDIFF(SECOND, started_at, CURRENT_TIMESTAMP) + 15),
         page_views = GREATEST(page_views, ?),
         last_seen_at = CURRENT_TIMESTAMP`,
      [
        sessionId,
        visitorId,
        -firstSeconds,
        firstSeconds,
        pages,
        path,
        sourceOf(body.ref, body.from, userAgent),
        deviceOf(userAgent),
        body.back ? 1 : 0,
        seconds,
        pages,
      ]
    );
  } catch (err) {
    // At most one line a minute in the log, so a database hiccup cannot flood it.
    if (Date.now() - lastErrorLog > 60000) {
      lastErrorLog = Date.now();
      console.error('Visit not counted:', err.message);
    }
  }
}

const DAY_MS = 24 * 60 * 60 * 1000;
const CHART_DAYS = 14;

function average(seconds, visits) {
  return visits > 0 ? Math.round(Number(seconds) / Number(visits)) : 0;
}

/** Visitors, visits, time and orders between two instants. */
async function periodTotals(from, to) {
  const [row] = await query(
    `SELECT COUNT(*) AS visits,
            COUNT(DISTINCT visitor_id) AS visitors,
            COUNT(DISTINCT CASE WHEN is_returning = 0 THEN visitor_id END) AS first_time,
            COALESCE(SUM(active_seconds), 0) AS seconds,
            (SELECT COUNT(*) FROM orders WHERE created_at >= ? AND created_at < ? AND status <> 'Cancelled') AS orders
       FROM site_visits
      WHERE started_at >= ? AND started_at < ?`,
    [from, to, from, to]
  );
  return {
    visitors: Number(row.visitors),
    visits: Number(row.visits),
    first_time: Number(row.first_time),
    avg_seconds: average(row.seconds, row.visits),
    orders: Number(row.orders),
  };
}

/** GET /api/admin/visitors */
async function getVisitorStats(req, res) {
  const today = istDate();
  const todayStart = istDayStart(today);
  const tomorrowStart = new Date(todayStart.getTime() + DAY_MS);
  const daysAgo = (n) => new Date(todayStart.getTime() - n * DAY_MS);
  const monthStart = daysAgo(29);

  const [todayTotals, yesterdayTotals, weekTotals, monthTotals, nowRows, dailyRows, sources, devices, landings, recent, firstRows] =
    await Promise.all([
      periodTotals(todayStart, tomorrowStart),
      periodTotals(daysAgo(1), todayStart),
      periodTotals(daysAgo(6), tomorrowStart),
      periodTotals(monthStart, tomorrowStart),
      query(
        'SELECT COUNT(DISTINCT visitor_id) AS n FROM site_visits WHERE last_seen_at >= TIMESTAMPADD(MINUTE, -5, CURRENT_TIMESTAMP)'
      ),
      // 330 minutes turns a UTC time into Indian time, so each row is an Indian calendar day.
      query(
        `SELECT DATE_FORMAT(DATE_ADD(started_at, INTERVAL 330 MINUTE), '%Y-%m-%d') AS day,
                COUNT(*) AS visits,
                COUNT(DISTINCT visitor_id) AS visitors,
                COALESCE(SUM(active_seconds), 0) AS seconds
           FROM site_visits
          WHERE started_at >= ?
          GROUP BY day
          ORDER BY day`,
        [daysAgo(CHART_DAYS - 1)]
      ),
      query(
        `SELECT source, COUNT(*) AS visits FROM site_visits
          WHERE started_at >= ? GROUP BY source ORDER BY visits DESC, source LIMIT 8`,
        [monthStart]
      ),
      query(
        `SELECT device, COUNT(*) AS visits FROM site_visits
          WHERE started_at >= ? GROUP BY device ORDER BY visits DESC, device`,
        [monthStart]
      ),
      query(
        `SELECT landing_path AS path, COUNT(*) AS visits FROM site_visits
          WHERE started_at >= ? GROUP BY landing_path ORDER BY visits DESC, landing_path LIMIT 6`,
        [monthStart]
      ),
      query(
        `SELECT started_at, active_seconds, page_views, landing_path, source, device, is_returning
           FROM site_visits ORDER BY started_at DESC, id DESC LIMIT 12`
      ),
      query('SELECT MIN(started_at) AS first_at FROM site_visits'),
    ]);

  const byDay = new Map(dailyRows.map((row) => [row.day, row]));
  const daily = [];
  for (let n = CHART_DAYS - 1; n >= 0; n -= 1) {
    const day = istDate(daysAgo(n));
    const row = byDay.get(day);
    daily.push({
      day,
      visitors: row ? Number(row.visitors) : 0,
      visits: row ? Number(row.visits) : 0,
      avg_seconds: row ? average(row.seconds, row.visits) : 0,
    });
  }

  const counted = (rows, key) => rows.map((row) => ({ [key]: row[key], visits: Number(row.visits) }));

  res.json({
    on_site_now: Number(nowRows[0].n),
    counting_since: firstRows[0].first_at,
    periods: [
      { key: 'today', label: 'Today', ...todayTotals },
      { key: 'yesterday', label: 'Yesterday', ...yesterdayTotals },
      { key: 'week', label: 'Last 7 days', ...weekTotals },
      { key: 'month', label: 'Last 30 days', ...monthTotals },
    ],
    daily,
    sources: counted(sources, 'source'),
    devices: counted(devices, 'device'),
    landings: counted(landings, 'path'),
    recent: recent.map((row) => ({
      started_at: row.started_at,
      seconds: Number(row.active_seconds),
      pages: Number(row.page_views),
      path: row.landing_path,
      source: row.source,
      device: row.device,
      returning: Boolean(row.is_returning),
    })),
  });
}

module.exports = { recordVisit, getVisitorStats };
