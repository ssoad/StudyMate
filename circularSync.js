// Hourly job-circular sync.
//
// Source: the ARBS Academy board API (open access, per ARBS):
//   GET https://api.arbsacademy.com/api/board/?page=N           -> list of posts, 20 per page
//   GET https://api.arbsacademy.com/api/board/<circular>/<post>/ -> one post's full details
//
// Rules:
// - At most one run per hour. The last start time is kept in prep_sync_state, so
//   restarts and deploys never cause an extra fetch.
// - Each run reads every list page, then fetches details only for circulars that are new,
//   changed, or whose details are over a day old.
// - Notice PDFs are downloaded once into storage and served from our own server.
// - Everything lands in prep_job_circulars; the apps only ever read that table.
// - If the source fails or looks wrong, nothing is changed and the last good copy stays.

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

const SOURCE = 'arbs_board';
const BOARD_URL = process.env.CIRCULAR_SOURCE_URL || 'https://api.arbsacademy.com/api/board/';
const USER_AGENT = 'StudyMate-circular-sync/1.0 (+https://studymate.armorclub.org)';
const HOUR = 60 * 60 * 1000;
const DETAIL_MAX_AGE = 24 * HOUR;
const FIRST_RUN_DELAY = 60 * 1000;
const RETRY_DB_DELAY = 5 * 60 * 1000;
const REQUEST_GAP = 400; // ms between requests to the source
const MAX_PAGES = 30;
const MAX_PDF_BYTES = 25 * 1024 * 1024;
const MAX_PDFS_PER_RUN = 40;
const PDF_DIR_REL = 'prep/circulars/pdfs';

const BUCKET_RANK = { apply: 0, admit: 1, exam: 2, viva: 3, result: 4 };

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const arr = (v) => (Array.isArray(v) ? v : []);
const text = (v) => (v === null || v === undefined ? '' : String(v).replace(/\u0000/g, '').trim());
const isoOrNull = (v) => (v && !Number.isNaN(Date.parse(v)) ? v : null);

async function fetchJson(url) {
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) {
    const err = new Error(`${res.status} from ${url}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

// The post that represents a circular: open ones first, then by stage, then the soonest deadline.
function pickPrimary(posts) {
  const now = Date.now();
  const score = (p) => {
    const end = Date.parse(obj(p.now).end || '');
    const future = Number.isFinite(end) && end >= now ? end : Number.MAX_SAFE_INTEGER;
    return [p.open ? 0 : 1, BUCKET_RANK[p.bucket] ?? 5, future];
  };
  return [...posts].sort((a, b) => {
    const sa = score(a), sb = score(b);
    for (let i = 0; i < sa.length; i++) if (sa[i] !== sb[i]) return sa[i] - sb[i];
    return 0;
  })[0];
}

// Board API path for a post: its href is /jobs/<circular>[/<post>], which maps to /api/board/<same>/.
function detailUrl(href, circularSlug, postSlug) {
  const rest = typeof href === 'string' && href.startsWith('/jobs/') ? href.slice('/jobs/'.length) : '';
  const parts = (rest || `${circularSlug}/${postSlug}`).split('/').filter(Boolean).map(encodeURIComponent);
  return `${BOARD_URL}${parts.join('/')}/`;
}

// Fetch a post's details, following one redirect. Throws unless it looks like real details.
async function fetchDetail(post) {
  let d = await fetchJson(detailUrl(post.href, post.circular_slug, post.slug));
  if (d && typeof d.redirect === 'string') {
    await sleep(REQUEST_GAP);
    d = await fetchJson(detailUrl(d.redirect, post.circular_slug, post.slug));
  }
  if (!d || typeof d !== 'object' || !text(d.title) || !text(d.circular_slug)) {
    throw new Error('details missing or in an unexpected format');
  }
  return d;
}

function hashPosts(posts) {
  const stable = posts.map(({ following, ...rest }) => rest);
  return crypto.createHash('sha256').update(JSON.stringify(stable)).digest('hex');
}

function postSummary(p) {
  const now = obj(p.now);
  return {
    slug: text(p.slug),
    title: text(p.title),
    grade: text(p.grade),
    bucket: text(p.bucket),
    is_open: Boolean(p.open),
    finished: Boolean(p.finished),
    status_title: text(now.title),
    status_tone: text(now.tone) || 'idle',
    deadline_at: isoOrNull(now.end),
    steps: arr(p.strip),
  };
}

export function startCircularSync({ query, storageDir, log = console }) {
  if ((process.env.CIRCULAR_SYNC || '').toLowerCase() === 'off') {
    log.log('[circulars] sync disabled (CIRCULAR_SYNC=off)');
    return;
  }
  const pdfDir = path.join(storageDir, PDF_DIR_REL);
  let running = false;

  async function db(apiPath, method = 'GET', body = null, headers = {}) {
    const r = await query(apiPath, method, body, headers);
    if (r.status >= 300) {
      throw new Error(`DB ${method} ${apiPath.split('?')[0]} -> ${r.status} ${JSON.stringify(r.data).slice(0, 200)}`);
    }
    return r.data;
  }

  async function getState() {
    const rows = await db(`/prep_sync_state?source=eq.${SOURCE}&select=*`);
    return rows?.[0] || null;
  }

  async function saveState(patch) {
    await db('/prep_sync_state', 'POST', { source: SOURCE, ...patch }, {
      Prefer: 'resolution=merge-duplicates,return=minimal',
    });
  }

  // Keep a local copy of a notice PDF. Returns the local URL, or null if it can't be saved.
  async function cachePdf(circularSlug, sourceUrl, budget) {
    let u;
    try { u = new URL(sourceUrl); } catch { return null; }
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const name = `${circularSlug}__${crypto.createHash('sha1').update(u.href.split('#')[0]).digest('hex').slice(0, 16)}.pdf`;
    const filePath = path.join(pdfDir, name);
    const localUrl = `/api/storage/files/${PDF_DIR_REL}/${name}`;
    if (fs.existsSync(filePath)) return localUrl;
    if (budget.pdfs <= 0) return null;
    budget.pdfs -= 1;
    try {
      await sleep(REQUEST_GAP);
      const res = await fetch(u.href.split('#')[0], {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(60_000),
      });
      if (!res.ok) return null;
      const len = Number(res.headers.get('content-length') || 0);
      if (len > MAX_PDF_BYTES) return null;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length === 0 || buf.length > MAX_PDF_BYTES || buf.subarray(0, 4).toString() !== '%PDF') return null;
      fs.mkdirSync(pdfDir, { recursive: true });
      const tmp = `${filePath}.part`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, filePath);
      budget.saved += 1;
      return localUrl;
    } catch {
      return null;
    }
  }

  async function buildRow(circularSlug, posts, primarySlug, detail, budget) {
    const d = obj(detail);
    const org = obj(d.org);
    const post = obj(d.post);
    const now = obj(d.now);
    const status = obj(d.status);
    const meta = obj(d.meta);

    const pdfFiles = [];
    const seen = new Set();
    const timeline = [];
    for (const step of arr(d.timeline)) {
      const files = [];
      for (const f of arr(obj(step).files)) {
        const source = text(f.source) || text(f.url);
        if (!/^https?:\/\//i.test(source)) continue;
        const local = await cachePdf(circularSlug, source, budget);
        const entry = { label: text(f.label) || 'Notice PDF', url: local || source, source, is_local: Boolean(local) };
        files.push(entry);
        if (!seen.has(source)) { seen.add(source); pdfFiles.push(entry); }
      }
      timeline.push({ ...step, files });
    }

    const vac = post.vacancies;
    return {
      slug: circularSlug,
      title: text(d.title) || circularSlug,
      org_name: text(org.name),
      org_full_name: text(org.full_name),
      org_sector: text(org.sector) || 'govt',
      org_initials: text(org.initials),
      grade: text(d.grade) || text(post.grade),
      bucket: text(d.bucket),
      vacancies: vac !== null && vac !== undefined ? String(vac) : text(post.split),
      is_open: Boolean(d.open),
      status_title: text(now.title) || text(status.headline),
      status_tone: text(now.tone) || text(status.tone) || 'idle',
      deadline_at: isoOrNull(now.end) || isoOrNull(status.big_end),
      published_at: isoOrNull(meta.published),
      summary: text(d.summary),
      facts: arr(d.facts),
      eligibility: obj(d.eligibility),
      apply_info: obj(d.apply),
      timeline,
      pdf_files: pdfFiles,
      posts: posts.map(postSummary),
      source_post_slug: text(primarySlug),
      source_hash: hashPosts(posts),
      on_board: true,
      detail_synced_at: new Date().toISOString(),
      synced_at: new Date().toISOString(),
    };
  }

  async function runOnce() {
    const startedAt = new Date().toISOString();
    // Record the start first: if this write fails, nothing is fetched.
    await saveState({ last_started_at: startedAt });

    const stats = { pages: 0, posts: 0, circulars: 0, details: 0, updated: 0, unchanged: 0, removed: 0, pdfs_saved: 0, failed: [] };
    const budget = { pdfs: MAX_PDFS_PER_RUN, saved: 0 };

    // 1. Every list page.
    const items = [];
    let pages = 1;
    for (let page = 1; page <= Math.min(pages, MAX_PAGES); page++) {
      if (page > 1) await sleep(REQUEST_GAP);
      const data = await fetchJson(`${BOARD_URL}?page=${page}`);
      if (!Array.isArray(data?.items)) throw new Error(`Unexpected list format on page ${page}`);
      pages = Number(data.pages) || 1;
      items.push(...data.items.filter((i) => i && i.circular_slug && i.slug));
      stats.pages += 1;
    }
    if (items.length === 0) throw new Error('Source returned no circulars; keeping the current copy');
    stats.posts = items.length;

    const groups = new Map();
    for (const it of items) {
      if (!groups.has(it.circular_slug)) groups.set(it.circular_slug, []);
      groups.get(it.circular_slug).push(it);
    }
    stats.circulars = groups.size;

    // 2. What we already have.
    const existing = new Map(
      (await db('/prep_job_circulars?select=slug,source_hash,source_post_slug,detail_synced_at,on_board,is_open'))
        .map((r) => [r.slug, r]),
    );

    // 3. Details for new or changed circulars, or ones not refreshed in a day.
    const rows = [];
    for (const [circularSlug, posts] of groups) {
      const primary = pickPrimary(posts);
      const old = existing.get(circularSlug);
      const age = old?.detail_synced_at ? Date.now() - Date.parse(old.detail_synced_at) : Infinity;
      const fresh = old && old.source_hash === hashPosts(posts) && old.source_post_slug === primary.slug
        && age < DETAIL_MAX_AGE && old.on_board;
      if (fresh) { stats.unchanged += 1; continue; }
      try {
        await sleep(REQUEST_GAP);
        const detail = await fetchDetail(primary);
        stats.details += 1;
        rows.push(await buildRow(circularSlug, posts, primary.slug, detail, budget));
      } catch (err) {
        stats.failed.push(`${circularSlug}: ${err.message}`.slice(0, 200));
      }
    }

    // 4. Save in batches (all rows have the same columns).
    for (let i = 0; i < rows.length; i += 25) {
      await db('/prep_job_circulars', 'POST', rows.slice(i, i + 25), {
        Prefer: 'resolution=merge-duplicates,return=minimal',
      });
    }
    stats.updated = rows.length;

    // 5. Circulars that left the board (the source hides finished ones): keep them, mark closed.
    for (const [slug, old] of existing) {
      if (groups.has(slug) || (!old.on_board && !old.is_open)) continue;
      await db(`/prep_job_circulars?slug=eq.${encodeURIComponent(slug)}`, 'PATCH', {
        on_board: false, is_open: false, synced_at: new Date().toISOString(),
      }, { Prefer: 'return=minimal' });
      stats.removed += 1;
    }

    stats.pdfs_saved = budget.saved;
    stats.failed = stats.failed.slice(0, 20);
    await saveState({
      last_finished_at: new Date().toISOString(),
      last_ok_at: new Date().toISOString(),
      last_error: stats.failed.length ? `${stats.failed.length} circular(s) failed` : '',
      stats,
    });
    log.log(`[circulars] synced: ${stats.circulars} circulars, ${stats.details} fetched, ${stats.updated} updated, `
      + `${stats.unchanged} unchanged, ${stats.removed} closed, ${stats.pdfs_saved} PDFs saved`
      + (stats.failed.length ? `, ${stats.failed.length} failed` : ''));
  }

  async function tick() {
    if (running) return;
    running = true;
    try {
      await runOnce();
    } catch (err) {
      log.error(`[circulars] sync failed, keeping the current copy: ${err.message}`);
      try {
        await saveState({ last_finished_at: new Date().toISOString(), last_error: String(err.message).slice(0, 500) });
      } catch { /* the DB is down; nothing else to record */ }
    } finally {
      running = false;
      scheduleNext();
    }
  }

  async function scheduleNext() {
    let wait;
    try {
      const state = await getState();
      const last = state?.last_started_at ? Date.parse(state.last_started_at) : 0;
      wait = Math.max(FIRST_RUN_DELAY, last + HOUR - Date.now());
    } catch (err) {
      log.error(`[circulars] can't read sync state, retrying later: ${err.message}`);
      wait = RETRY_DB_DELAY;
      setTimeout(scheduleNext, wait).unref();
      return;
    }
    setTimeout(tick, wait).unref();
  }

  scheduleNext();
}
