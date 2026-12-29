import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { startCircularSync } from './circularSync.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = parseInt(process.env.PORT || '5173', 10);
const STORAGE_DIR = process.env.STORAGE_DIR || path.join(__dirname, 'storage');
const DIST_DIR = path.join(__dirname, 'dist');
const POSTGREST_URL = process.env.POSTGREST_URL || 'http://postgrest:3000';
const JWT_SECRET = process.env.JWT_SECRET || '';
const KNOWN_PUBLIC_SECRETS = new Set(['super-secret-jwt-token-with-at-least-32-characters-long']);
if (JWT_SECRET.length < 32 || KNOWN_PUBLIC_SECRETS.has(JWT_SECRET)) {
  console.error('[Startup] JWT_SECRET must be set to a private random value of at least 32 characters (e.g. `openssl rand -hex 32`). Refusing to start.');
  process.exit(1);
}
// Comma-separated list of emails that receive the admin role in their access token.
const ADMIN_EMAILS = new Set(
  (process.env.ADMIN_EMAILS || 'admin@studymate.org')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
);
const MAX_UPLOAD_BYTES = parseInt(process.env.MAX_UPLOAD_MB || '200', 10) * 1024 * 1024;
const TOKEN_TTL_SECONDS = 86400 * 30;

// Ensure storage directory exists
if (!fs.existsSync(STORAGE_DIR)) {
  fs.mkdirSync(STORAGE_DIR, { recursive: true });
}

// MIME Types
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.epub': 'application/epub+zip',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
  '.mp4': 'video/mp4',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
};

// Uploads: only ordinary document/media types. Anything a browser could execute
// (html, svg, js, ...) is refused so a user upload can never run as a page on this domain.
const UPLOAD_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.csv', '.txt', '.md', '.epub',
  '.mp4', '.webm', '.mp3', '.m4a', '.wav', '.ogg', '.zip', '.vtt', '.srt',
]);
// Served stored files: only these open inline; everything else is a download.
const INLINE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf', '.mp4', '.webm', '.mp3', '.m4a', '.wav', '.ogg']);
Object.assign(MIME_TYPES, {
  '.webp': 'image/webp', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4',
  '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.csv': 'text/csv; charset=utf-8', '.md': 'text/plain; charset=utf-8',
  '.vtt': 'text/vtt; charset=utf-8', '.srt': 'text/plain; charset=utf-8',
});

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------------------------------------------------------------------------
// JWT & Password Authentication Helpers
// ---------------------------------------------------------------------------
function signJwt(payload, secret = JWT_SECRET) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const signature = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${signature}`;
}

function verifyJwt(token, secret = JWT_SECRET) {
  try {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, signature] = parts;
    const headerJson = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'));
    if (headerJson.alg !== 'HS256') return null;
    const expected = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (payload.exp && Date.now() / 1000 > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha256').toString('hex');
  return `${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  if (!stored || !password) return false;
  const parts = stored.split('$');
  if (parts.length !== 2) return false;
  const [salt, expectedHash] = parts;
  const hash = crypto.pbkdf2Sync(password, salt, 10000, 64, 'sha256').toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// In-memory rate limiter for failed login attempts (IP -> { count, lastAttempt })
const authFailedAttempts = new Map();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

function recordFailedAttempt(ip) {
  const current = authFailedAttempts.get(ip) || { count: 0, lastAttempt: Date.now() };
  authFailedAttempts.set(ip, {
    count: current.count + 1,
    lastAttempt: Date.now(),
  });
}

const ANON_TOKEN = signJwt({
  role: 'web_anon',
  iss: 'studymate-local',
  iat: 1700000000,
  exp: 2500000000,
});

// Server-internal token. service_role has BYPASSRLS and can read password hashes;
// it is never sent to clients.
const SERVICE_TOKEN = signJwt({
  role: 'service_role',
  iss: 'studymate-server',
  iat: Math.floor(Date.now() / 1000),
});

function isAdminEmail(email) {
  return ADMIN_EMAILS.has(String(email || '').trim().toLowerCase());
}

// ---------- Google sign-in (Firebase Authentication) ----------
// Clients sign in with Google through Firebase and send the Firebase ID token.
// The server checks Google's signature itself (public keys, no secret needed).
const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'niyognest';
// The Android app signs in with Google directly (Credential Manager), so it sends a
// Google ID token issued for this Web client ID instead of a Firebase token.
const GOOGLE_WEB_CLIENT_ID = process.env.GOOGLE_WEB_CLIENT_ID || '134528739418-7oa5et188apoqe42qhvuia02pjnjndfq.apps.googleusercontent.com';
const FIREBASE_CERTS_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const GOOGLE_CERTS_URL = 'https://www.googleapis.com/oauth2/v1/certs';
const certCache = new Map(); // url -> { keys, expires }

async function getCerts(url, force = false) {
  const cached = certCache.get(url);
  if (!force && cached && Date.now() < cached.expires) return cached.keys;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Google keys HTTP ${resp.status}`);
  const maxAge = Number((resp.headers.get('cache-control') || '').match(/max-age=(\d+)/)?.[1] || 3600);
  const keys = await resp.json();
  certCache.set(url, { keys, expires: Date.now() + maxAge * 1000 });
  return keys;
}

// Accepts a Firebase ID token (web) or a Google ID token for our Web client ID
// (Android). Returns the verified claims, or throws.
async function verifyGoogleSignInToken(idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) throw new Error('Malformed token');
  const [h, p, sig] = parts;
  const header = JSON.parse(Buffer.from(h, 'base64url').toString('utf8'));
  const claims = JSON.parse(Buffer.from(p, 'base64url').toString('utf8'));
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Unexpected token header');
  const isFirebase = claims.iss === `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
  const isGoogle = claims.iss === 'https://accounts.google.com' || claims.iss === 'accounts.google.com';
  if (!isFirebase && !isGoogle) throw new Error('Wrong issuer');
  const url = isFirebase ? FIREBASE_CERTS_URL : GOOGLE_CERTS_URL;
  let certs = await getCerts(url);
  if (!certs[header.kid]) certs = await getCerts(url, true); // keys rotated: refetch once
  const cert = certs[header.kid];
  if (!cert) throw new Error('Unknown signing key');
  const ok = crypto.createVerify('RSA-SHA256').update(`${h}.${p}`).verify(cert, Buffer.from(sig, 'base64url'));
  if (!ok) throw new Error('Bad signature');
  const now = Math.floor(Date.now() / 1000);
  if (claims.aud !== (isFirebase ? FIREBASE_PROJECT_ID : GOOGLE_WEB_CLIENT_ID)) throw new Error('Wrong audience');
  if (!claims.sub || typeof claims.exp !== 'number' || claims.exp < now - 60 || (claims.iat || 0) > now + 300) throw new Error('Token expired or not yet valid');
  if (isFirebase && claims.firebase?.sign_in_provider !== 'google.com') throw new Error('Not a Google sign-in');
  if (!claims.email || claims.email_verified !== true) throw new Error('Google email not verified');
  return claims;
}

function signUserToken(id, email) {
  const isAdmin = isAdminEmail(email);
  return {
    isAdmin,
    token: signJwt({
      sub: id,
      email,
      role: 'authenticated',
      aud: 'authenticated',
      app_role: isAdmin ? 'admin' : 'student',
      exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
    }),
  };
}

// Returns the verified JWT payload of a signed-in user, or null.
function getRequestUser(req) {
  const token = String(req.headers['authorization'] || '').replace(/^Bearer\s+/i, '');
  const payload = verifyJwt(token);
  if (!payload || payload.role !== 'authenticated' || !payload.sub) return null;
  return payload;
}

function sendJson(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

function getClientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (forwarded) {
    return forwarded.split(',')[0].trim().replace('::ffff:', '');
  }
  return (req.socket.remoteAddress || '127.0.0.1').replace('::ffff:', '');
}

function readBodyJson(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
  });
}

// Helper to query PostgREST internally
function queryPostgREST(apiPath, method = 'GET', body = null, extraHeaders = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(apiPath, POSTGREST_URL);
    const headers = {
      'Accept': 'application/json',
      'Authorization': `Bearer ${SERVICE_TOKEN}`,
      ...extraHeaders,
    };

    let bodyData = null;
    if (body) {
      bodyData = JSON.stringify(body);
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(bodyData);
    }

    const options = {
      hostname: url.hostname,
      port: url.port || 3000,
      path: url.pathname + url.search,
      method: method,
      headers: headers,
    };

    const req = http.request(options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const raw = Buffer.concat(chunks).toString('utf8');
        try {
          resolve({ status: res.statusCode, data: raw ? JSON.parse(raw) : null, headers: res.headers });
        } catch {
          resolve({ status: res.statusCode, data: raw, headers: res.headers });
        }
      });
    });

    req.on('error', (err) => reject(err));
    if (bodyData) req.write(bodyData);
    req.end();
  });
}

// ---------------------------------------------------------------------------
// Machine ASR Speech Recognition & Language Detection Engine
// ---------------------------------------------------------------------------
const YOUTUBE_ID_REGEX = /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i;
const INNERTUBE_CLIENT_VERSION = '20.10.38';

function decodeHtmlEntities(str) {
  return (str || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function extractYouTubeVideoId(urlOrId) {
  if (!urlOrId) return null;
  const trimmed = urlOrId.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const match = trimmed.match(YOUTUBE_ID_REGEX);
  return match ? match[1] : null;
}

/**
 * YouTube Speech Recognition Engine via Android Innertube protocol
 */
async function fetchYouTubeAsrTranscript(videoId, requestedLang = 'auto') {
  try {
    const resp = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': `com.google.android.youtube/${INNERTUBE_CLIENT_VERSION} (Linux; U; Android 14)`,
      },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'ANDROID',
            clientVersion: INNERTUBE_CLIENT_VERSION,
          },
        },
        videoId,
      }),
    });

    if (!resp.ok) {
      console.warn(`[YouTube ASR] Innertube HTTP error ${resp.status} for video ${videoId}`);
      return null;
    }

    const data = await resp.json();
    const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
    if (!tracks || tracks.length === 0) {
      console.log(`[YouTube ASR] No caption tracks found on YouTube for video ${videoId}`);
      return null;
    }

    const availableLanguages = tracks.map((t) => ({
      code: t.languageCode,
      name: t.name?.runs?.[0]?.text || t.name?.simpleText || t.languageCode,
      isAsr: t.kind === 'asr',
    }));

    // Auto-detect or select requested language
    let selectedTrack = null;
    if (requestedLang && requestedLang !== 'auto') {
      selectedTrack = tracks.find((t) => t.languageCode === requestedLang || t.languageCode.startsWith(requestedLang));
    }
    if (!selectedTrack) {
      // Pick native ASR track (machine auto speech recognition)
      selectedTrack = tracks.find((t) => t.kind === 'asr') || tracks[0];
    }

    const trackResp = await fetch(selectedTrack.baseUrl);
    if (!trackResp.ok) {
      console.warn(`[YouTube ASR] Subtitle endpoint HTTP error ${trackResp.status}`);
      return null;
    }

    const xml = await trackResp.text();
    const cues = [];

    // Parse format 1: <p t="ms" d="ms">text</p>
    if (xml.includes('<p ')) {
      const pRegex = /<p\s+t="(\d+)"\s+d="(\d+)"[^>]*>([\s\S]*?)<\/p>/g;
      let m;
      while ((m = pRegex.exec(xml)) !== null) {
        const startSec = Math.round(parseInt(m[1], 10) / 1000);
        const durSec = Math.round(parseInt(m[2], 10) / 1000);
        const text = decodeHtmlEntities(m[3]);
        if (text) {
          cues.push({
            id: `cue-${cues.length}`,
            start: startSec,
            end: Math.max(startSec + 1, startSec + durSec),
            text,
          });
        }
      }
    } else {
      // Parse format 2: <text start="s" dur="s">text</text>
      const textRegex = /<text\s+start="([0-9.]+)"\s+dur="([0-9.]+)"[^>]*>([\s\S]*?)<\/text>/g;
      let m;
      while ((m = textRegex.exec(xml)) !== null) {
        const startSec = Math.round(parseFloat(m[1]));
        const durSec = Math.round(parseFloat(m[2]));
        const text = decodeHtmlEntities(m[3]);
        if (text) {
          cues.push({
            id: `cue-${cues.length}`,
            start: startSec,
            end: Math.max(startSec + 1, startSec + durSec),
            text,
          });
        }
      }
    }

    if (cues.length === 0) {
      return null;
    }

    const detectedLangCode = selectedTrack.languageCode || 'en';
    const langName = selectedTrack.name?.runs?.[0]?.text || selectedTrack.name?.simpleText || (detectedLangCode === 'bn' ? 'বাংলা (Bengali)' : 'English');

    return {
      isMachineGenerated: true,
      engine: 'youtube-asr',
      detectedLanguage: detectedLangCode,
      languageName: langName,
      availableLanguages,
      cues,
      generatedAt: new Date().toISOString(),
    };
  } catch (err) {
    console.warn(`[YouTube ASR] Error fetching transcript for ${videoId}:`, err.message);
    return null;
  }
}

// Fake transcript generator removed


// ---------------------------------------------------------------------------
// HTTP Server
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  // Security Headers
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (req.headers['x-forwarded-proto'] === 'https' || req.headers['cf-visitor']?.includes('https')) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }

  // Dynamic CORS Headers
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
  } else {
    res.setHeader('Access-Control-Allow-Origin', '*');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS, HEAD');
  res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Accept, Range, x-filename, Prefer, apikey, x-client-info');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range, Range-Unit, Preference-Applied, Location, Content-Length');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(parsedUrl.pathname);
  const clientIp = getClientIp(req);

  // 1. Health check
  // Permanently delete the signed-in user's account and all their data (Google Play requirement).
  // Every table that references profiles either cascades or clears its link.
  if (pathname === '/api/account/delete' && req.method === 'POST') {
    const user = getRequestUser(req);
    if (!user) return sendJson(res, 401, { error: 'Please sign in again to delete your account.' });
    const body = await readBodyJson(req);
    if (body?.confirm !== 'DELETE') return sendJson(res, 400, { error: 'Type DELETE to confirm.' });
    try {
      const found = await queryPostgREST(`/profiles?id=eq.${encodeURIComponent(user.sub)}&select=id,email`);
      const profile = Array.isArray(found.data) ? found.data[0] : null;
      if (!profile) return sendJson(res, 200, { deleted: true });
      if (isAdminEmail(profile.email)) {
        return sendJson(res, 403, { error: 'Admin accounts can’t be deleted from the app.' });
      }
      const del = await queryPostgREST(`/profiles?id=eq.${encodeURIComponent(user.sub)}`, 'DELETE', null, { Prefer: 'return=minimal' });
      if (del.status >= 300) throw new Error(`delete failed (${del.status})`);
      console.log(`[account] deleted account ${user.sub}`);
      return sendJson(res, 200, { deleted: true });
    } catch (err) {
      console.error('[account] delete failed:', err.message);
      return sendJson(res, 500, { error: 'Couldn’t delete your account. Please try again.' });
    }
  }

  if (pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'ok',
        storageDir: STORAGE_DIR,
        postgrestUrl: POSTGREST_URL,
        uptime: process.uptime(),
      })
    );
    return;
  }

  // 2. Storage Upload
  if (pathname === '/api/storage/upload' && req.method === 'POST') {
    if (!getRequestUser(req)) {
      sendJson(res, 401, { error: 'Sign in to upload files' });
      return;
    }
    const declaredLength = parseInt(req.headers['content-length'] || '0', 10);
    if (declaredLength > MAX_UPLOAD_BYTES) {
      sendJson(res, 413, { error: `File too large (max ${Math.round(MAX_UPLOAD_BYTES / 1048576)} MB)` });
      req.destroy();
      return;
    }
    const rawFilename = req.headers['x-filename']
      ? decodeURIComponent(req.headers['x-filename'])
      : `file_${Date.now()}`;

    const ext = path.extname(rawFilename).toLowerCase() || '.bin';
    if (!UPLOAD_EXTENSIONS.has(ext)) {
      sendJson(res, 415, { error: `File type ${ext} is not allowed` });
      req.destroy();
      return;
    }
    const base = path.basename(rawFilename, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeFilename = `${Date.now()}_${base}${ext}`;

    const chunks = [];
    let received = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      received += chunk.length;
      if (received > MAX_UPLOAD_BYTES) {
        aborted = true;
        sendJson(res, 413, { error: `File too large (max ${Math.round(MAX_UPLOAD_BYTES / 1048576)} MB)` });
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (aborted) return;
      const buffer = Buffer.concat(chunks);
      const contentType = req.headers['content-type'] || '';
      let finalData = buffer;
      let finalName = safeFilename;

      if (contentType.includes('multipart/form-data')) {
        const boundaryMatch = contentType.match(/boundary=(?:["']?)([^"';]+)/i);
        if (boundaryMatch) {
          const boundary = Buffer.from(`--${boundaryMatch[1]}`);
          const startIndex = buffer.indexOf(boundary);
          if (startIndex !== -1) {
            const nextBoundary = buffer.indexOf(boundary, startIndex + boundary.length);
            if (nextBoundary !== -1) {
              const part = buffer.subarray(startIndex + boundary.length, nextBoundary);
              const headerEnd = part.indexOf('\r\n\r\n');
              if (headerEnd !== -1) {
                const headerText = part.subarray(0, headerEnd).toString('utf-8');
                const fileMatch = headerText.match(/filename=["']?([^"';\r\n]+)["']?/i);
                if (fileMatch) {
                  const orig = path.basename(fileMatch[1]);
                  let origExt = path.extname(orig).toLowerCase() || ext;
                  if (!UPLOAD_EXTENSIONS.has(origExt)) origExt = ext;
                  const origBase = path.basename(orig, origExt).replace(/[^a-zA-Z0-9_-]/g, '_');
                  finalName = `${Date.now()}_${origBase}${origExt}`;
                }
                finalData = part.subarray(headerEnd + 4);
                if (finalData.subarray(finalData.length - 2).toString() === '\r\n') {
                  finalData = finalData.subarray(0, finalData.length - 2);
                }
              }
            }
          }
        }
      }

      const savePath = path.join(STORAGE_DIR, finalName);
      fs.writeFile(savePath, finalData, (err) => {
        if (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Failed to write file to disk' }));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            success: true,
            url: `/api/storage/files/${finalName}`,
            filename: finalName,
            size: formatFileSize(finalData.length),
          })
        );
      });
    });
    return;
  }

  // App downloads: /downloads/studymate.apk and /downloads/android.json (version info).
  // Files live in STORAGE_DIR/downloads (a persistent volume, not part of the web build).
  if (pathname === '/downloads/studymate.apk' || pathname === '/downloads/android.json') {
    const name = path.basename(pathname);
    const filePath = path.join(STORAGE_DIR, 'downloads', name);
    if (!fs.existsSync(filePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Not available yet');
      return;
    }
    const stat = fs.statSync(filePath);
    const isApk = name.endsWith('.apk');
    res.writeHead(200, {
      'Content-Type': isApk ? 'application/vnd.android.package-archive' : 'application/json',
      'Content-Length': stat.size,
      ...(isApk ? { 'Content-Disposition': 'attachment; filename="NiyogNest.apk"' } : {}),
      // Version info must stay fresh; the APK URL is stable, so revalidate it too.
      'Cache-Control': 'no-cache',
      'Last-Modified': stat.mtime.toUTCString(),
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  // 3. Serve uploaded & local files: /api/storage/files/*
  if (pathname.startsWith('/api/storage/files/')) {
    const rawRel = pathname.replace('/api/storage/files/', '');
    const cleanRel = path.normalize(rawRel).replace(/^(\.\.[\/\\])+/, '');
    const filePath = path.join(STORAGE_DIR, cleanRel);

    if (!filePath.startsWith(STORAGE_DIR)) {
      res.writeHead(403);
      res.end('Access Denied');
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('File not found');
      return;
    }

    const stat = fs.statSync(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const inline = INLINE_EXTENSIONS.has(ext);
    // Files uploaded before the type allowlist may include html/svg: never render those as pages.
    const contentType = inline ? (MIME_TYPES[ext] || 'application/octet-stream') : (
      ['.html', '.htm', '.svg', '.js', '.mjs', '.xml', '.xhtml'].includes(ext) ? 'application/octet-stream' : (MIME_TYPES[ext] || 'application/octet-stream')
    );
    // Sandbox everything except PDFs (Chrome's PDF viewer refuses sandboxed documents;
    // PDFs can't run page scripts on this origin anyway).
    const safetyHeaders = ext === '.pdf'
      ? { 'X-Content-Type-Options': 'nosniff' }
      : {
          'X-Content-Type-Options': 'nosniff',
          'Content-Security-Policy': "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'",
        };

    // Support HTTP Range Requests (Essential for Video Scrubbing & Streaming)
    const range = req.headers.range;
    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;

      if (start >= stat.size || end >= stat.size) {
        res.writeHead(416, {
          'Content-Range': `bytes */${stat.size}`,
        });
        res.end();
        return;
      }

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=86400',
        ...safetyHeaders,
      });
      if (req.method === 'HEAD') {
        res.end();
        return;
      }
      const fileStream = fs.createReadStream(filePath, { start, end });
      fileStream.pipe(res);
      return;
    }

    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(path.basename(filePath))}"`,
      'Cache-Control': 'public, max-age=86400',
      ...safetyHeaders,
    });

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    fs.createReadStream(filePath).pipe(res);
    return;
  }

  // 3.5 Transcript Engine: /api/transcripts/*
  if (pathname === '/api/transcripts/generate' && req.method === 'POST') {
    try {
      const body = await readBodyJson(req);
      const { lessonId, videoId, videoUrl, language = 'auto' } = body;

      const ytId = extractYouTubeVideoId(videoId || videoUrl);
      let result = null;

      if (ytId) {
        console.log(`[Transcript Engine] Attempting YouTube captions for: ${ytId} (Language: ${language})`);
        result = await fetchYouTubeAsrTranscript(ytId, language);
      }

      if (!result || !result.cues || result.cues.length === 0) {
        // Honest response: do NOT generate fake mock sentences!
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            success: false,
            cues: [],
            message: 'No online captions found for this video. You can create or upload manual transcripts.',
          })
        );
        return;
      }

      // Persist verified online transcript to PostgreSQL via PostgREST if lessonId provided
      if (lessonId) {
        try {
          const serialized = JSON.stringify(result);
          await queryPostgREST(`/course_lessons?id=eq.${encodeURIComponent(lessonId)}`, 'PATCH', {
            transcript: serialized,
          });
          console.log(`[Transcript Engine] Persisted transcript to lesson ${lessonId} (${result.cues.length} cues, detected: ${result.detectedLanguage})`);
        } catch (dbErr) {
          console.warn(`[Transcript Engine] PostgREST update warning:`, dbErr.message);
        }
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          success: true,
          ...result,
          rawTranscript: JSON.stringify(result),
        })
      );
      return;
    } catch (err) {
      console.error(`[Transcript Engine] Error checking transcript:`, err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to fetch transcript', details: err.message }));
      return;
    }
  }

  // 3.6 Manual Transcript Save / Delete Endpoints
  if (pathname === '/api/transcripts/save' && req.method === 'POST') {
    if (getRequestUser(req)?.app_role !== 'admin') {
      sendJson(res, 403, { error: 'Admin access required' });
      return;
    }
    try {
      const body = await readBodyJson(req);
      const { lessonId, transcript } = body;

      if (!lessonId) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'lessonId is required' }));
        return;
      }

      await queryPostgREST(`/course_lessons?id=eq.${encodeURIComponent(lessonId)}`, 'PATCH', {
        transcript: transcript && transcript.trim().length > 0 ? transcript.trim() : null,
      });

      console.log(`[Transcript Engine] Saved manual transcript for lesson ${lessonId} (length: ${(transcript || '').length})`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
      return;
    } catch (err) {
      console.error(`[Transcript Engine] Error saving transcript:`, err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to save transcript', details: err.message }));
      return;
    }
  }

  if (pathname === '/api/transcripts/delete' && req.method === 'POST') {
    if (getRequestUser(req)?.app_role !== 'admin') {
      sendJson(res, 403, { error: 'Admin access required' });
      return;
    }
    try {
      const body = await readBodyJson(req);
      const { lessonId } = body;

      if (!lessonId) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'lessonId is required' }));
        return;
      }

      await queryPostgREST(`/course_lessons?id=eq.${encodeURIComponent(lessonId)}`, 'PATCH', {
        transcript: null,
      });

      console.log(`[Transcript Engine] Cleared transcript for lesson ${lessonId}`);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
      return;
    } catch (err) {
      console.error(`[Transcript Engine] Error clearing transcript:`, err);
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Failed to clear transcript', details: err.message }));
      return;
    }
  }

  if (pathname === '/api/transcripts/languages' && req.method === 'GET') {
    const ytId = extractYouTubeVideoId(parsedUrl.searchParams.get('videoId') || parsedUrl.searchParams.get('videoUrl'));
    if (!ytId) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          availableLanguages: [
            { code: 'bn', name: 'বাংলা (Bengali)', isAsr: true },
            { code: 'en', name: 'English', isAsr: true },
          ],
        })
      );
      return;
    }

    try {
      const resp = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': `com.google.android.youtube/${INNERTUBE_CLIENT_VERSION} (Linux; U; Android 14)`,
        },
        body: JSON.stringify({
          context: { client: { clientName: 'ANDROID', clientVersion: INNERTUBE_CLIENT_VERSION } },
          videoId: ytId,
        }),
      });

      const data = await resp.json();
      const tracks = data?.captions?.playerCaptionsTracklistRenderer?.captionTracks || [];
      const availableLanguages = tracks.map((t) => ({
        code: t.languageCode,
        name: t.name?.runs?.[0]?.text || t.name?.simpleText || t.languageCode,
        isAsr: t.kind === 'asr',
      }));

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ availableLanguages }));
      return;
    } catch {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          availableLanguages: [
            { code: 'bn', name: 'বাংলা (Bengali)', isAsr: true },
            { code: 'en', name: 'English', isAsr: true },
          ],
        })
      );
      return;
    }
  }

  // 4. Supabase GoTrue Auth Emulator: /auth/v1/*
  if (pathname.startsWith('/auth/v1/')) {
    const authEndpoint = pathname.replace('/auth/v1/', '');

    // 4a. Token (Sign In & Refresh)
    if (authEndpoint === 'token' && req.method === 'POST') {
      const body = await readBodyJson(req);
      const grantType = parsedUrl.searchParams.get('grant_type') || body.grant_type || 'password';

      if (grantType === 'password') {
        // IP Rate Limiting Check
        const failedInfo = authFailedAttempts.get(clientIp);
        if (failedInfo && failedInfo.count >= MAX_FAILED_ATTEMPTS && Date.now() - failedInfo.lastAttempt < LOCKOUT_WINDOW_MS) {
          const waitMinutes = Math.ceil((LOCKOUT_WINDOW_MS - (Date.now() - failedInfo.lastAttempt)) / 60000);
          console.warn(`[Auth Rate Limit] IP ${clientIp} exceeded maximum failed login attempts.`);
          res.writeHead(429, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({
            error: 'too_many_requests',
            error_description: `Too many failed login attempts. Please try again in ${waitMinutes} minutes.`,
            message: `Too many failed login attempts. Please try again in ${waitMinutes} minutes.`,
          }));
          return;
        }

        const { password } = body;
        const cleanEmail = (body.email || '').trim().toLowerCase();

        if (!cleanEmail || !password) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid_grant', error_description: 'Email and password are required', message: 'Email and password are required' }));
          return;
        }

        console.log(`[Auth] Sign-in attempt for: "${cleanEmail}" from IP: ${clientIp}`);

        try {
          const resp = await queryPostgREST(`/profiles?email=eq.${encodeURIComponent(cleanEmail)}`);
          const userProfile = Array.isArray(resp.data) && resp.data.length > 0 ? resp.data[0] : null;

          if (!userProfile || !userProfile.password_hash) {
            console.warn(`[Auth] User not found or no password hash: "${cleanEmail}"`);
            recordFailedAttempt(clientIp);
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials', message: 'Invalid login credentials' }));
            return;
          }

          const isMatch = verifyPassword(password, userProfile.password_hash);
          if (!isMatch) {
            console.warn(`[Auth] Password mismatch for: "${cleanEmail}"`);
            recordFailedAttempt(clientIp);
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid login credentials', message: 'Invalid login credentials' }));
            return;
          }

          // Clear rate limiter upon successful login
          authFailedAttempts.delete(clientIp);

          // Update last accessed info (never alter password_hash on login)
          await queryPostgREST(`/profiles?id=eq.${userProfile.id}`, 'PATCH', {
            last_accessed_at: new Date().toISOString(),
            last_accessed_ip: clientIp,
          });

          console.log(`[Auth] Login SUCCESS for: "${cleanEmail}" (ID: ${userProfile.id})`);

          const { isAdmin, token } = signUserToken(userProfile.id, userProfile.email);

          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              access_token: token,
              token_type: 'bearer',
              expires_in: 2592000,
              refresh_token: token,
              user: {
                id: userProfile.id,
                aud: 'authenticated',
                role: 'authenticated',
                email: userProfile.email,
                app_metadata: { provider: 'email', providers: ['email'], role: isAdmin ? 'admin' : 'student' },
                user_metadata: { full_name: userProfile.full_name, avatar_url: userProfile.avatar_url, role: isAdmin ? 'admin' : 'student' },
                created_at: userProfile.created_at,
                updated_at: new Date().toISOString(),
              },
            })
          );
          return;
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'server_error', error_description: err.message }));
          return;
        }
      }

      // Google sign-in: { provider: 'google', id_token: <Firebase ID token> }
      // (supabase-js signInWithIdToken posts here). A Google email that matches an
      // existing account signs into that account; otherwise a new account is created.
      if (grantType === 'id_token') {
        let claims;
        try {
          claims = await verifyGoogleSignInToken(body.id_token);
        } catch (err) {
          console.warn(`[Auth] Google sign-in rejected from IP ${clientIp}: ${err.message}`);
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'Google sign-in failed. Please try again.', message: 'Google sign-in failed. Please try again.' });
          return;
        }
        const email = String(claims.email).trim().toLowerCase();
        try {
          const resp = await queryPostgREST(`/profiles?email=eq.${encodeURIComponent(email)}`);
          let userProfile = Array.isArray(resp.data) && resp.data.length > 0 ? resp.data[0] : null;
          if (!userProfile) {
            const insertResp = await queryPostgREST('/profiles', 'POST', {
              id: crypto.randomUUID(),
              email,
              full_name: String(claims.name || '').trim().slice(0, 120) || email.split('@')[0],
              avatar_url: claims.picture || null,
              points: 0,
              last_accessed_ip: clientIp,
            }, { 'Prefer': 'return=representation' });
            userProfile = Array.isArray(insertResp.data) ? insertResp.data[0] : insertResp.data;
            if (!userProfile?.id) throw new Error('Could not create account');
            console.log(`[Auth] Google sign-up: "${email}" (ID: ${userProfile.id})`);
          } else {
            const patch = { last_accessed_at: new Date().toISOString(), last_accessed_ip: clientIp };
            if (!userProfile.avatar_url && claims.picture) patch.avatar_url = claims.picture;
            await queryPostgREST(`/profiles?id=eq.${userProfile.id}`, 'PATCH', patch);
            console.log(`[Auth] Google sign-in: "${email}" (ID: ${userProfile.id})`);
          }

          const { isAdmin, token } = signUserToken(userProfile.id, userProfile.email);
          sendJson(res, 200, {
            access_token: token,
            token_type: 'bearer',
            expires_in: 2592000,
            refresh_token: token,
            user: {
              id: userProfile.id,
              aud: 'authenticated',
              role: 'authenticated',
              email: userProfile.email,
              app_metadata: { provider: 'google', providers: ['google'], role: isAdmin ? 'admin' : 'student' },
              user_metadata: { full_name: userProfile.full_name, avatar_url: userProfile.avatar_url || claims.picture || null, role: isAdmin ? 'admin' : 'student' },
              created_at: userProfile.created_at,
              updated_at: new Date().toISOString(),
            },
          });
        } catch (err) {
          console.error('[Auth] Google sign-in error:', err.message);
          sendJson(res, 500, { error: 'server_error', error_description: 'Could not sign in with Google' });
        }
        return;
      }

      if (grantType === 'refresh_token') {
        const token = body.refresh_token;
        const payload = verifyJwt(token);
        if (!payload) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'invalid_grant', error_description: 'Invalid refresh token' }));
          return;
        }

        if (payload.role !== 'authenticated' || !payload.sub) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'Invalid refresh token' });
          return;
        }
        // A deleted account can't renew its login.
        const stillThere = await queryPostgREST(`/profiles?id=eq.${encodeURIComponent(payload.sub)}&select=id`);
        if (stillThere.status === 200 && Array.isArray(stillThere.data) && stillThere.data.length === 0) {
          sendJson(res, 400, { error: 'invalid_grant', error_description: 'This account no longer exists' });
          return;
        }
        const { isAdmin, token: newToken } = signUserToken(payload.sub, payload.email);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            access_token: newToken,
            token_type: 'bearer',
            expires_in: 2592000,
            refresh_token: newToken,
            user: {
              id: payload.sub,
              aud: 'authenticated',
              role: 'authenticated',
              email: payload.email,
              app_metadata: { provider: 'email', role: isAdmin ? 'admin' : 'student' },
              user_metadata: { role: isAdmin ? 'admin' : 'student' },
            },
          })
        );
        return;
      }
    }

    // 4b. Sign Up
    if (authEndpoint === 'signup' && req.method === 'POST') {
      const body = await readBodyJson(req);
      const { password, data } = body;
      const email = String(body.email || '').trim().toLowerCase();

      if (!email || !password) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ msg: 'Email and password are required' }));
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || String(password).length < 8) {
        sendJson(res, 400, { msg: 'Enter a valid email and a password of at least 8 characters' });
        return;
      }

      try {
        const checkResp = await queryPostgREST(`/profiles?email=eq.${encodeURIComponent(email)}`);
        if (Array.isArray(checkResp.data) && checkResp.data.length > 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ msg: 'User already registered' }));
          return;
        }

        const newId = crypto.randomUUID();
        const insertResp = await queryPostgREST('/profiles', 'POST', {
          id: newId,
          email: email,
          password_hash: hashPassword(password),
          full_name: data?.full_name || email.split('@')[0],
          points: 0,
          last_accessed_ip: clientIp,
        }, { 'Prefer': 'return=representation' });

        const userProfile = Array.isArray(insertResp.data) ? insertResp.data[0] : insertResp.data;

        const { token } = signUserToken(newId, email);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            access_token: token,
            token_type: 'bearer',
            expires_in: 2592000,
            refresh_token: token,
            user: {
              id: newId,
              aud: 'authenticated',
              role: 'authenticated',
              email: email,
              app_metadata: { provider: 'email' },
              user_metadata: { full_name: userProfile?.full_name || data?.full_name },
              created_at: new Date().toISOString(),
            },
          })
        );
        return;
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ msg: err.message }));
        return;
      }
    }

    // 4c. Current User
    if (authEndpoint === 'user' && req.method === 'GET') {
      const authHeader = req.headers['authorization'] || '';
      const token = authHeader.replace(/^Bearer\s+/i, '');
      const payload = verifyJwt(token);

      if (!payload || payload.role !== 'authenticated') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ msg: 'Unauthorized' }));
        return;
      }
      const userRole = payload.app_role === 'admin' ? 'admin' : 'student';

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          id: payload.sub,
          aud: 'authenticated',
          role: 'authenticated',
          email: payload.email,
          app_metadata: { provider: 'email', role: userRole },
          user_metadata: { role: userRole },
        })
      );
      return;
    }

    // 4d. Logout
    if (authEndpoint === 'logout' && req.method === 'POST') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({}));
      return;
    }

    // 4e. Recover / Other auth routes
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({}));
    return;
  }

  // 5. PostgREST Proxy: /rest/v1/*
  if (pathname.startsWith('/rest/v1')) {
    const postgrestPath = pathname.replace('/rest/v1', '') || '/';

    // Intercept update_last_access RPC to record user IP
    if (postgrestPath === '/rpc/update_last_access') {
      const authHeader = req.headers['authorization'] || '';
      const token = authHeader.replace(/^Bearer\s+/i, '');
      const user = verifyJwt(token);

      try {
        if (user?.sub) {
          await queryPostgREST(`/profiles?id=eq.${user.sub}`, 'PATCH', {
            last_accessed_at: new Date().toISOString(),
            last_accessed_ip: clientIp,
          });
        }
      } catch {}

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true }));
      return;
    }

    // Forward to PostgREST
    const targetUrl = new URL(`${postgrestPath}${parsedUrl.search}`, POSTGREST_URL);
    const headers = {};

    for (const [key, val] of Object.entries(req.headers)) {
      if (['host', 'connection'].includes(key.toLowerCase())) continue;
      headers[key] = val;
    }

    // Only a signed-in user's token or the anon token may reach PostgREST.
    // Anything else (missing, expired, forged, or a service token) is downgraded to anon.
    headers['apikey'] = ANON_TOKEN;
    const proxiedUser = getRequestUser(req);
    headers['authorization'] = proxiedUser
      ? String(req.headers['authorization'])
      : `Bearer ${ANON_TOKEN}`;

    const options = {
      hostname: targetUrl.hostname,
      port: targetUrl.port || 3000,
      path: targetUrl.pathname + targetUrl.search,
      method: req.method,
      headers: headers,
    };

    const proxyReq = http.request(options, (proxyRes) => {
      const respHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS, HEAD',
        'Access-Control-Allow-Headers': '*',
        'Access-Control-Expose-Headers': 'Content-Range, Range-Unit, Preference-Applied, Location',
      };

      for (const [k, v] of Object.entries(proxyRes.headers)) {
        respHeaders[k] = v;
      }

      res.writeHead(proxyRes.statusCode || 200, respHeaders);
      proxyRes.pipe(res);
    });

    proxyReq.on('error', (err) => {
      console.error('PostgREST connection error:', err.message);
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'PostgREST service unavailable', details: err.message }));
    });

    req.pipe(proxyReq);
    return;
  }

  // 6. Static frontend files
  let safePath = path.normalize(path.join(DIST_DIR, pathname));
  if (!safePath.startsWith(DIST_DIR)) {
    safePath = path.join(DIST_DIR, 'index.html');
  }

  if (fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
    const stat = fs.statSync(safePath);
    const ext = path.extname(safePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const isNoCacheStatic = ext === '.html' || pathname === '/sw.js' || pathname === '/manifest.json';
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Cache-Control': isNoCacheStatic ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(safePath).pipe(res);
    return;
  }

  // 7. SPA Fallback: serve index.html for all frontend routes
  const indexPath = path.join(DIST_DIR, 'index.html');
  if (fs.existsSync(indexPath)) {
    const stat = fs.statSync(indexPath);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': stat.size,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(indexPath).pipe(res);
    return;
  }

  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not Found');
});

// Configure Keep-Alive timeouts for Cloudflare Tunnel / reverse-proxy compatibility
// Cloudflare edge holds persistent connections for up to 60s; server must exceed it
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;

server.listen(PORT, '0.0.0.0', () => {
  startCircularSync({ query: queryPostgREST, storageDir: STORAGE_DIR });
  console.log(`🚀 StudyMate All-in-One Server running on http://0.0.0.0:${PORT}`);
  console.log(`📁 Local Storage Volume: ${STORAGE_DIR}`);
  console.log(`🔗 PostgREST Backend: ${POSTGREST_URL}`);
  console.log(`⏱️ Keep-Alive Timeout: ${server.keepAliveTimeout}ms, Headers Timeout: ${server.headersTimeout}ms`);
});
