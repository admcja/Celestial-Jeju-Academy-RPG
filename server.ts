import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { initializeApp as initAdminApp, getApps as getAdminApps, applicationDefault } from 'firebase-admin/app';
import { getFirestore as getAdminFirestore } from 'firebase-admin/firestore';
import {
  INITIAL_ACADEMY_CONFIG,
  INITIAL_CHARACTERS,
  INITIAL_COURSES,
  INITIAL_ROOM_ADJUSTMENTS,
} from './src/data/seedData.ts';
import type {
  AcademyClass,
  AcademyConfig,
  Character,
  Course,
  RoomAdjustment,
  RoomCode,
} from './src/types/academy.ts';

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const isProduction = process.env.NODE_ENV === 'production';

// Keep server-side auth & state strictly in a gitignored directory
const DATA_DIR = path.resolve(process.cwd(), '.data');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');
const AUTH_STATE_FILE = path.join(DATA_DIR, 'academy-access.json');
const ACADEMY_STATE_FILE = path.join(DATA_DIR, 'academy-state.json');
const MAX_BACKUPS = 20;
const AUTO_BACKUP_MIN_INTERVAL_MS = 60_000; // 1 min throttle for auto snapshots

// Session signing secret from env, or ephemeral CSPRNG key in memory
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const RATE_WINDOW_MS = 1000 * 60 * 5; // 5 minutes
const RATE_MAX_ATTEMPTS = 12;

const ALLOWED_CLASSES: AcademyClass[] = ['SOLAR', 'GLOOM', 'FABBLE', 'MIRELING'];
const ROOM_BY_CLASS: Record<AcademyClass, RoomCode[]> = {
  SOLAR: ['SA01', 'SB01', 'SC01'],
  GLOOM: ['GA02', 'GB02', 'GC02'],
  FABBLE: ['FA03', 'FB03', 'FC03'],
  MIRELING: ['MA04', 'MB04', 'MC04'],
};

interface ClaimedAuthState {
  salt: string;
  hash: string;
  createdAt: string;
}

interface AcademyState {
  version: number;
  updatedAt: string;
  config: AcademyConfig;
  characters: Character[];
  courses: Course[];
  roomAdjustments: Partial<Record<RoomCode, RoomAdjustment>>;
}

interface BackupMeta {
  id: string;
  version: number;
  createdAt: string;
  characterCount: number;
  courseCount: number;
  source: 'auto' | 'manual' | 'cloud';
}

type AcademyAction =
  | { type: 'config:update'; config: AcademyConfig }
  | { type: 'character:create'; character: Character }
  | { type: 'character:update'; character: Character }
  | { type: 'character:delete'; characterId: string }
  | { type: 'course:upsert'; course: Course }
  | { type: 'course:delete'; courseId: string }
  | { type: 'room:update'; adjustment: RoomAdjustment };

interface AuthenticatedSocket {
  ws: WebSocket;
  clientId: string;
  authenticated: boolean;
  authTimer: NodeJS.Timeout | null;
}

// =========================================================================
// Auth Helpers
// =========================================================================

const attemptLog = new Map<string, number[]>();

function getClientIp(req: express.Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (attemptLog.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  attemptLog.set(ip, recent);
  return recent.length >= RATE_MAX_ATTEMPTS;
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const recent = (attemptLog.get(ip) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  recent.push(now);
  attemptLog.set(ip, recent);
}

function clearAttempts(ip: string): void {
  attemptLog.delete(ip);
}

function getEnvPasscode(): string {
  const raw = process.env.ACADEMY_PASSCODE;
  return typeof raw === 'string' ? raw.trim() : '';
}

function readClaimedState(): ClaimedAuthState | null {
  try {
    if (!fs.existsSync(AUTH_STATE_FILE)) return null;
    const raw = fs.readFileSync(AUTH_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ClaimedAuthState>;
    if (
      typeof parsed.salt === 'string' &&
      parsed.salt.length >= 16 &&
      typeof parsed.hash === 'string' &&
      parsed.hash.length >= 32
    ) {
      return {
        salt: parsed.salt,
        hash: parsed.hash,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

function hashPasscodeScrypt(passcode: string, saltHex: string): Promise<string> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(passcode, saltHex, 64, (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(derivedKey.toString('hex'));
    });
  });
}

function safeEqualText(a: string, b: string): boolean {
  const digestA = crypto.createHash('sha256').update(a, 'utf8').digest();
  const digestB = crypto.createHash('sha256').update(b, 'utf8').digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function createSessionToken(): string {
  const payload = JSON.stringify({
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS,
    nonce: crypto.randomBytes(12).toString('hex'),
  });
  const encodedPayload = Buffer.from(payload, 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifyRawToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encodedPayload, providedSig] = parts;
  if (!encodedPayload || !providedSig) return false;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  if (!safeEqualText(providedSig, expectedSig)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as { exp?: number };
    return typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

function verifySessionHeader(authHeader: string | undefined): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  return verifyRawToken(authHeader.slice(7).trim());
}

function requireAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  if (!verifySessionHeader(req.headers.authorization)) {
    res.status(401).json({ error: 'Sessão inválida ou expirada. Digite a senha novamente.' });
    return;
  }
  next();
}

function getAuthSource(): 'env' | 'claimed' | 'unconfigured' {
  if (getEnvPasscode().length > 0) return 'env';
  if (readClaimedState() !== null) return 'claimed';
  return 'unconfigured';
}

function writeClaimedStateAtomically(state: ClaimedAuthState): boolean {
  fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const resolved = path.resolve(AUTH_STATE_FILE);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid auth state path');
  }
  try {
    const fd = fs.openSync(
      resolved,
      fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL,
      0o600
    );
    try {
      fs.writeFileSync(fd, JSON.stringify(state), 'utf8');
    } finally {
      fs.closeSync(fd);
    }
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'EEXIST') {
      return false;
    }
    throw err;
  }
}

// =========================================================================
// Sanitization & Validation Helpers
// =========================================================================

function clampStr(val: unknown, maxLen: number): string {
  return typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
}

function sanitizeSafeUrl(val: unknown, maxLen = 500): string {
  const s = clampStr(val, maxLen);
  if (!s) return '';
  if (s.startsWith('/src/assets/images/')) return s;
  if (s.startsWith('https://')) return s;
  return '';
}

function sanitizeId(val: unknown): string {
  const s = clampStr(val, 128);
  return /^[a-zA-Z0-9_-]+$/.test(s) ? s : '';
}

function sanitizeConfig(raw: unknown): AcademyConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const term = clampStr(obj.academicTerm, 60) || 'Semestre I · 2026';
  return {
    bannerUrl: sanitizeSafeUrl(obj.bannerUrl) || INITIAL_ACADEMY_CONFIG.bannerUrl,
    bannerCaption: clampStr(obj.bannerCaption, 160),
    academicTerm: term,
    visibility: 'public',
  };
}

function sanitizeCharacter(raw: unknown): Character | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = sanitizeId(obj.id);
  const name = clampStr(obj.name, 80);
  const playerName = clampStr(obj.playerName, 60);
  if (!id || !name || !playerName) return null;

  const academyClass: AcademyClass =
    typeof obj.academyClass === 'string' && ALLOWED_CLASSES.includes(obj.academyClass as AcademyClass)
      ? (obj.academyClass as AcademyClass)
      : 'SOLAR';
  const validRooms = ROOM_BY_CLASS[academyClass];
  const room: RoomCode =
    typeof obj.room === 'string' && validRooms.includes(obj.room as RoomCode)
      ? (obj.room as RoomCode)
      : validRooms[0];

  const it = (obj.itinerary && typeof obj.itinerary === 'object'
    ? obj.itinerary
    : {}) as Record<string, unknown>;
  const monday = clampStr(it.monday, 100);
  const tuesday = clampStr(it.tuesday, 100);
  let fridayExtra = clampStr(it.fridayExtra, 100);
  // Enforce double-load rule server-side
  if (monday && tuesday && monday.toLowerCase() === tuesday.toLowerCase() && fridayExtra.toLowerCase() === monday.toLowerCase()) {
    fridayExtra = '';
  }

  const mediaType =
    obj.mediaType === 'image' || obj.mediaType === 'video' || obj.mediaType === 'none'
      ? obj.mediaType
      : 'none';

  return {
    id,
    name,
    age: clampStr(obj.age, 40),
    shape: clampStr(obj.shape, 120),
    height: clampStr(obj.height, 40),
    sexuality: clampStr(obj.sexuality, 80),
    additionals: clampStr(obj.additionals, 1500),
    species: clampStr(obj.species, 80),
    kinship: clampStr(obj.kinship, 200),
    academyClass,
    room,
    destiny: clampStr(obj.destiny, 600),
    backstory: clampStr(obj.backstory, 4000),
    playerName,
    playerPronouns: clampStr(obj.playerPronouns, 40),
    playerAge: clampStr(obj.playerAge, 40),
    playerAvailability: clampStr(obj.playerAvailability, 240),
    avatarUrl: sanitizeSafeUrl(obj.avatarUrl),
    mediaUrl: sanitizeSafeUrl(obj.mediaUrl),
    videoUrl: sanitizeSafeUrl(obj.videoUrl),
    mediaType,
    itinerary: {
      mandatory: clampStr(it.mandatory, 100),
      monday,
      tuesday,
      fridayExtra,
      sports: clampStr(it.sports, 100),
    },
    visibility: obj.visibility === 'private' ? 'private' : 'public',
    ownerId: sanitizeId(obj.ownerId) || 'shared_member',
  };
}

function sanitizeCourse(raw: unknown): Course | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = sanitizeId(obj.id);
  const name = clampStr(obj.name, 100);
  if (!id || !name) return null;

  const category =
    obj.category === 'mandatory' || obj.category === 'elective' || obj.category === 'sport'
      ? obj.category
      : 'elective';
  const academyClass =
    obj.academyClass === 'ALL' ||
    (typeof obj.academyClass === 'string' && ALLOWED_CLASSES.includes(obj.academyClass as AcademyClass))
      ? (obj.academyClass as AcademyClass | 'ALL')
      : category === 'mandatory'
      ? 'SOLAR'
      : 'ALL';

  return {
    id,
    name,
    category,
    academyClass,
    daySlot: clampStr(obj.daySlot, 60),
    description: clampStr(obj.description, 400),
    visibility: 'public',
    ownerId: sanitizeId(obj.ownerId) || 'shared_member',
  };
}

function sanitizeRoomAdjustment(raw: unknown): RoomAdjustment | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const academyClass =
    typeof obj.academyClass === 'string' && ALLOWED_CLASSES.includes(obj.academyClass as AcademyClass)
      ? (obj.academyClass as AcademyClass)
      : null;
  if (!academyClass) return null;
  const validRooms = ROOM_BY_CLASS[academyClass];
  const roomId =
    typeof obj.roomId === 'string' && validRooms.includes(obj.roomId as RoomCode)
      ? (obj.roomId as RoomCode)
      : null;
  if (!roomId) return null;

  const rawNames = Array.isArray(obj.extraNames) ? obj.extraNames : [];
  const extraNames = rawNames
    .map((n) => clampStr(n, 60))
    .filter(Boolean)
    .slice(0, 40);
  const rawCount = typeof obj.extraCount === 'number' && Number.isFinite(obj.extraCount) ? obj.extraCount : 0;
  const extraCount = Math.max(extraNames.length, Math.min(200, Math.floor(rawCount)));

  return {
    roomId,
    academyClass,
    extraCount,
    extraNames,
    visibility: 'public',
  };
}

function sanitizeFullState(raw: unknown, nextVersion: number): AcademyState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const config = sanitizeConfig(obj.config) ?? INITIAL_ACADEMY_CONFIG;
  const rawChars = Array.isArray(obj.characters) ? obj.characters : [];
  const characters = rawChars.map(sanitizeCharacter).filter((c): c is Character => c !== null);
  const rawCourses = Array.isArray(obj.courses) ? obj.courses : [];
  const courses = rawCourses.map(sanitizeCourse).filter((c): c is Course => c !== null);
  const rawRooms =
    obj.roomAdjustments && typeof obj.roomAdjustments === 'object'
      ? (obj.roomAdjustments as Record<string, unknown>)
      : {};
  const roomAdjustments: Partial<Record<RoomCode, RoomAdjustment>> = {};
  for (const [, val] of Object.entries(rawRooms)) {
    const clean = sanitizeRoomAdjustment(val);
    if (clean) roomAdjustments[clean.roomId] = clean;
  }

  return {
    version: nextVersion,
    updatedAt: new Date().toISOString(),
    config,
    characters: characters.slice(0, 300),
    courses: courses.slice(0, 150),
    roomAdjustments,
  };
}

// =========================================================================
// Optional Cloud Firestore Admin Backup Mirror
// =========================================================================

let cloudDb: ReturnType<typeof getAdminFirestore> | null = null;
let cloudBackupActive = false;
let cloudSyncTimer: NodeJS.Timeout | null = null;
let lastCloudBackupAt = '';

function tryInitCloudBackup(): void {
  return;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return;
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    if (!cfg.projectId) return;
    const app =
      getAdminApps().length > 0
        ? getAdminApps()[0]
        : initAdminApp({
            credential: applicationDefault(),
            projectId: cfg.projectId,
          });
    cloudDb = cfg.firestoreDatabaseId
      ? getAdminFirestore(app, cfg.firestoreDatabaseId)
      : getAdminFirestore(app);
    cloudBackupActive = true;
  } catch {
    cloudDb = null;
    cloudBackupActive = false;
  }
}

async function loadCloudLiveState(): Promise<AcademyState | null> {
  if (!cloudDb) return null;
  try {
    const snap = await cloudDb.doc('academySync/live').get();
    if (!snap.exists) return null;
    const data = snap.data() as { payload?: string; version?: number; updatedAt?: string } | undefined;
    if (!data?.payload) return null;
    const parsed = JSON.parse(data.payload) as AcademyState;
    if (!parsed || !Array.isArray(parsed.characters) || !Array.isArray(parsed.courses)) {
      return null;
    }
    return {
      ...parsed,
      version: typeof data.version === 'number' ? data.version : parsed.version || 1,
      updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString(),
    };
  } catch {
    cloudBackupActive = false;
    return null;
  }
}

async function pushCloudBackup(state: AcademyState, snapshotId?: string): Promise<boolean> {
  if (!cloudDb) return false;
  try {
    const serialized = JSON.stringify(state);
    // Guard Firestore 1MB document limit cleanly
    if (Buffer.byteLength(serialized, 'utf8') > 850_000) {
      return false;
    }
    await cloudDb.doc('academySync/live').set({
      version: state.version,
      updatedAt: state.updatedAt,
      characterCount: state.characters.length,
      courseCount: state.courses.length,
      payload: serialized,
    });
    if (snapshotId) {
      await cloudDb.doc(`academySyncBackups/${snapshotId}`).set({
        id: snapshotId,
        version: state.version,
        createdAt: state.updatedAt,
        characterCount: state.characters.length,
        courseCount: state.courses.length,
        source: 'cloud',
        payload: serialized,
      });
    }
    lastCloudBackupAt = new Date().toISOString();
    cloudBackupActive = true;
    return true;
  } catch {
    cloudBackupActive = false;
    return false;
  }
}

function scheduleCloudSync(state: AcademyState): void {
  if (!cloudDb) return;
  if (cloudSyncTimer) clearTimeout(cloudSyncTimer);
  cloudSyncTimer = setTimeout(() => {
    void pushCloudBackup(state);
  }, 1200);
}

// =========================================================================
// Durable Local Disk State & Rolling Backups
// =========================================================================

function defaultSeedState(): AcademyState {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    config: { ...INITIAL_ACADEMY_CONFIG },
    characters: INITIAL_CHARACTERS.map((c) => ({ ...c, itinerary: { ...c.itinerary } })),
    courses: INITIAL_COURSES.map((c) => ({ ...c })),
    roomAdjustments: { ...INITIAL_ROOM_ADJUSTMENTS },
  };
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid state path');
  }
  const tmpPath = `${resolved}.tmp.${crypto.randomBytes(6).toString('hex')}`;
  fs.writeFileSync(tmpPath, JSON.stringify(data), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, resolved);
}

function readLocalState(): AcademyState | null {
  try {
    if (!fs.existsSync(ACADEMY_STATE_FILE)) return null;
    const raw = fs.readFileSync(ACADEMY_STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as AcademyState;
    if (!parsed || !Array.isArray(parsed.characters) || !Array.isArray(parsed.courses)) {
      return null;
    }
    return sanitizeFullState(parsed, typeof parsed.version === 'number' ? parsed.version : 1);
  } catch {
    return null;
  }
}

let lastAutoBackupMs = 0;

function pruneOldBackups(): void {
  try {
    if (!fs.existsSync(BACKUPS_DIR)) return;
    const files = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.endsWith('.json') && /^bkp_[a-zA-Z0-9_-]+\.json$/.test(f))
      .sort()
      .reverse();
    for (const file of files.slice(MAX_BACKUPS)) {
      const target = path.resolve(BACKUPS_DIR, file);
      if (target.startsWith(BACKUPS_DIR + path.sep)) {
        fs.unlinkSync(target);
      }
    }
  } catch {
    // non-fatal
  }
}

function createBackupSnapshot(state: AcademyState, source: 'auto' | 'manual'): BackupMeta | null {
  try {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true, mode: 0o700 });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const id = `bkp_${stamp}_v${state.version}`;
    const filePath = path.resolve(BACKUPS_DIR, `${id}.json`);
    if (!filePath.startsWith(BACKUPS_DIR + path.sep)) return null;

    const meta: BackupMeta = {
      id,
      version: state.version,
      createdAt: new Date().toISOString(),
      characterCount: state.characters.length,
      courseCount: state.courses.length,
      source,
    };
    writeJsonAtomic(filePath, { meta, state });
    pruneOldBackups();
    if (source === 'manual') {
      void pushCloudBackup(state, id);
    }
    return meta;
  } catch {
    return null;
  }
}

function listLocalBackups(): BackupMeta[] {
  try {
    if (!fs.existsSync(BACKUPS_DIR)) return [];
    const files = fs
      .readdirSync(BACKUPS_DIR)
      .filter((f) => f.endsWith('.json') && /^bkp_[a-zA-Z0-9_-]+\.json$/.test(f))
      .sort()
      .reverse();
    const list: BackupMeta[] = [];
    for (const file of files.slice(0, MAX_BACKUPS)) {
      try {
        const target = path.resolve(BACKUPS_DIR, file);
        if (!target.startsWith(BACKUPS_DIR + path.sep)) continue;
        const parsed = JSON.parse(fs.readFileSync(target, 'utf8')) as { meta?: BackupMeta };
        if (parsed.meta) list.push(parsed.meta);
      } catch {
        // skip corrupted snapshot
      }
    }
    return list;
  } catch {
    return [];
  }
}

function loadBackupById(id: string): AcademyState | null {
  const safeId = sanitizeId(id);
  if (!safeId || !safeId.startsWith('bkp_')) return null;
  const target = path.resolve(BACKUPS_DIR, `${safeId}.json`);
  if (!target.startsWith(BACKUPS_DIR + path.sep)) return null;
  try {
    if (!fs.existsSync(target)) return null;
    const parsed = JSON.parse(fs.readFileSync(target, 'utf8')) as { state?: unknown };
    return parsed.state ? (parsed.state as AcademyState) : null;
  } catch {
    return null;
  }
}

// =========================================================================
// Authoritative Server State & WebSocket Hub
// =========================================================================

let academyState: AcademyState = defaultSeedState();
const clients = new Set<AuthenticatedSocket>();

function countActiveUsers(): number {
  let n = 0;
  for (const c of clients) {
    if (c.authenticated && c.ws.readyState === WebSocket.OPEN) n += 1;
  }
  return n;
}

function broadcastJson(payload: unknown): void {
  const serialized = JSON.stringify(payload);
  for (const c of clients) {
    if (c.authenticated && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(serialized);
    }
  }
}

function broadcastPresence(): void {
  broadcastJson({
    type: 'presence:update',
    activeCount: countActiveUsers(),
  });
}

function persistAndBackup(state: AcademyState): void {
  writeJsonAtomic(ACADEMY_STATE_FILE, state);
  const now = Date.now();
  if (now - lastAutoBackupMs >= AUTO_BACKUP_MIN_INTERVAL_MS) {
    lastAutoBackupMs = now;
    createBackupSnapshot(state, 'auto');
  }
  scheduleCloudSync(state);
}

function applyAcademyAction(
  rawAction: unknown,
  actorId: string
): { ok: true; event: Record<string, unknown>; state: AcademyState } | { ok: false; error: string } {
  if (!rawAction || typeof rawAction !== 'object') {
    return { ok: false, error: 'Ação inválida.' };
  }
  const action = rawAction as Partial<AcademyAction>;

  switch (action.type) {
    case 'config:update': {
      const config = sanitizeConfig(action.config);
      if (!config) return { ok: false, error: 'Configuração de banner inválida.' };
      academyState = {
        ...academyState,
        version: academyState.version + 1,
        updatedAt: new Date().toISOString(),
        config,
      };
      persistAndBackup(academyState);
      const event = {
        type: 'event',
        action: { type: 'config:update', config },
        version: academyState.version,
        updatedAt: academyState.updatedAt,
        actorId,
        summary: 'Banner da academia atualizado.',
      };
      broadcastJson(event);
      return { ok: true, event, state: academyState };
    }

    case 'character:create': {
      const character = sanitizeCharacter(action.character);
      if (!character) return { ok: false, error: 'Dados do personagem inválidos.' };
      // Idempotent guard: skip duplicate creation if ID already exists
      if (!academyState.characters.some((c) => c.id === character.id)) {
        academyState = {
          ...academyState,
          version: academyState.version + 1,
          updatedAt: new Date().toISOString(),
          characters: [...academyState.characters, character],
        };
        persistAndBackup(academyState);
      }
      const event = {
        type: 'event',
        action: { type: 'character:create', character },
        version: academyState.version,
        updatedAt: academyState.updatedAt,
        actorId,
        summary: `Nova ficha criada: ${character.name}.`,
      };
      broadcastJson(event);
      return { ok: true, event, state: academyState };
    }

    case 'character:update': {
      const character = sanitizeCharacter(action.character);
      if (!character) return { ok: false, error: 'Dados do personagem inválidos.' };
      const exists = academyState.characters.some((c) => c.id === character.id);
      const nextCharacters = exists
        ? academyState.characters.map((c) => (c.id === character.id ? character : c))
        : [...academyState.characters, character];
      academyState = {
        ...academyState,
        version: academyState.version + 1,
        updatedAt: new Date().toISOString(),
        characters: nextCharacters,
      };
      persistAndBackup(academyState);
      const event = {
        type: 'event',
        action: { type: 'character:update', character },
        version: academyState.version,
        updatedAt: academyState.updatedAt,
        actorId,
        summary: `Ficha atualizada: ${character.name}.`,
      };
      broadcastJson(event);
      return { ok: true, event, state: academyState };
    }

    case 'character:delete': {
      const characterId = sanitizeId(action.characterId);
      if (!characterId) return { ok: false, error: 'ID de personagem inválido.' };
      const removed = academyState.characters.find((c) => c.id === characterId);
      academyState = {
        ...academyState,
        version: academyState.version + 1,
        updatedAt: new Date().toISOString(),
        characters: academyState.characters.filter((c) => c.id !== characterId),
      };
      persistAndBackup(academyState);
      const event = {
        type: 'event',
        action: { type: 'character:delete', characterId },
        version: academyState.version,
        updatedAt: academyState.updatedAt,
        actorId,
        summary: removed ? `Ficha removida: ${removed.name}.` : 'Ficha removida.',
      };
      broadcastJson(event);
      return { ok: true, event, state: academyState };
    }

    case 'course:upsert': {
      const course = sanitizeCourse(action.course);
      if (!course) return { ok: false, error: 'Disciplina inválida.' };
      const exists = academyState.courses.some((c) => c.id === course.id);
      const nextCourses = exists
        ? academyState.courses.map((c) => (c.id === course.id ? course : c))
        : [...academyState.courses, course];
      academyState = {
        ...academyState,
        version: academyState.version + 1,
        updatedAt: new Date().toISOString(),
        courses: nextCourses,
      };
      persistAndBackup(academyState);
      const event = {
        type: 'event',
        action: { type: 'course:upsert', course },
        version: academyState.version,
        updatedAt: academyState.updatedAt,
        actorId,
        summary: `Disciplina salva: ${course.name}.`,
      };
      broadcastJson(event);
      return { ok: true, event, state: academyState };
    }

    case 'course:delete': {
      const courseId = sanitizeId(action.courseId);
      if (!courseId) return { ok: false, error: 'ID de disciplina inválido.' };
      const removed = academyState.courses.find((c) => c.id === courseId);
      academyState = {
        ...academyState,
        version: academyState.version + 1,
        updatedAt: new Date().toISOString(),
        courses: academyState.courses.filter((c) => c.id !== courseId),
      };
      persistAndBackup(academyState);
      const event = {
        type: 'event',
        action: { type: 'course:delete', courseId },
        version: academyState.version,
        updatedAt: academyState.updatedAt,
        actorId,
        summary: removed ? `Disciplina removida: ${removed.name}.` : 'Disciplina removida.',
      };
      broadcastJson(event);
      return { ok: true, event, state: academyState };
    }

    case 'room:update': {
      const adjustment = sanitizeRoomAdjustment(action.adjustment);
      if (!adjustment) return { ok: false, error: 'Ajuste de sala inválido.' };
      academyState = {
        ...academyState,
        version: academyState.version + 1,
        updatedAt: new Date().toISOString(),
        roomAdjustments: {
          ...academyState.roomAdjustments,
          [adjustment.roomId]: adjustment,
        },
      };
      persistAndBackup(academyState);
      const event = {
        type: 'event',
        action: { type: 'room:update', adjustment },
        version: academyState.version,
        updatedAt: academyState.updatedAt,
        actorId,
        summary: `Sala ${adjustment.roomId} atualizada.`,
      };
      broadcastJson(event);
      return { ok: true, event, state: academyState };
    }

    default:
      return { ok: false, error: 'Tipo de ação desconhecido.' };
  }
}

// =========================================================================
// Server Boot
// =========================================================================

async function startServer() {
  tryInitCloudBackup();

  // Bootstrap authoritative state: Cloud live > Local disk > Seed
  const cloudState = await loadCloudLiveState();
  const localState = readLocalState();
  if (cloudState && (!localState || cloudState.version >= localState.version)) {
    academyState = cloudState;
    writeJsonAtomic(ACADEMY_STATE_FILE, academyState);
  } else if (localState) {
    academyState = localState;
  } else {
    academyState = defaultSeedState();
    writeJsonAtomic(ACADEMY_STATE_FILE, academyState);
    createBackupSnapshot(academyState, 'auto');
    scheduleCloudSync(academyState);
  }

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // ---- Access Passcode Routes ----
  app.get('/api/access/status', (req, res) => {
    const source = getAuthSource();
    res.json({
      configured: source !== 'unconfigured',
      source,
      authenticated: verifySessionHeader(req.headers.authorization),
    });
  });

  app.post('/api/access/claim', async (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
      return;
    }

    if (getAuthSource() !== 'unconfigured') {
      res.status(409).json({ error: 'A senha de acesso já está configurada.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    const confirmPasscode =
      typeof req.body?.confirmPasscode === 'string' ? req.body.confirmPasscode.trim() : '';

    if (passcode.length < 4 || passcode.length > 64) {
      res.status(400).json({ error: 'A senha deve ter entre 4 e 64 caracteres.' });
      return;
    }
    if (passcode !== confirmPasscode) {
      res.status(400).json({ error: 'As senhas não coincidem.' });
      return;
    }

    try {
      const salt = crypto.randomBytes(16).toString('hex');
      const hash = await hashPasscodeScrypt(passcode, salt);
      const written = writeClaimedStateAtomically({
        salt,
        hash,
        createdAt: new Date().toISOString(),
      });
      if (!written) {
        res.status(409).json({ error: 'A senha de acesso já foi configurada.' });
        return;
      }
      clearAttempts(ip);
      res.status(201).json({ token: createSessionToken() });
    } catch {
      res.status(500).json({ error: 'Não foi possível salvar a senha agora.' });
    }
  });

  app.post('/api/access/verify', async (req, res) => {
    const ip = getClientIp(req);
    if (isRateLimited(ip)) {
      res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
      return;
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode || passcode.length > 64) {
      res.status(400).json({ error: 'Informe a senha de acesso.' });
      return;
    }

    const envPasscode = getEnvPasscode();
    let matched = false;

    if (envPasscode.length > 0) {
      matched = safeEqualText(passcode, envPasscode);
    } else {
      const claimed = readClaimedState();
      if (!claimed) {
        res.status(409).json({ error: 'Configure a senha de acesso primeiro.' });
        return;
      }
      const candidateHash = await hashPasscodeScrypt(passcode, claimed.salt);
      matched = safeEqualText(candidateHash, claimed.hash);
    }

    if (!matched) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Senha incorreta. Tente novamente.' });
      return;
    }

    clearAttempts(ip);
    res.json({ token: createSessionToken() });
  });

  app.post('/api/access/logout', (_req, res) => {
    res.json({ ok: true });
  });

  // ---- Shared Academy State & Real-Time Backup Routes ----
  app.get('/api/academy/state', requireAuth, (_req, res) => {
    res.json({
      state: academyState,
      activeCount: countActiveUsers(),
      cloudBackupEnabled: cloudBackupActive,
      lastCloudBackupAt,
    });
  });

  app.post('/api/academy/action', requireAuth, (req, res) => {
    const actorId = sanitizeId(req.body?.actorId) || 'rest_client';
    const result = applyAcademyAction(req.body?.action, actorId);
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({
      ok: true,
      version: result.state.version,
      updatedAt: result.state.updatedAt,
    });
  });

  app.get('/api/academy/backups', requireAuth, (_req, res) => {
    res.json({
      backups: listLocalBackups(),
      currentVersion: academyState.version,
      updatedAt: academyState.updatedAt,
      activeCount: countActiveUsers(),
      cloudBackupEnabled: cloudBackupActive,
      lastCloudBackupAt,
    });
  });

  app.post('/api/academy/backups', requireAuth, async (_req, res) => {
    const meta = createBackupSnapshot(academyState, 'manual');
    const cloudSynced = meta ? await pushCloudBackup(academyState, meta.id) : false;
    res.status(201).json({
      meta,
      cloudSynced,
      backups: listLocalBackups(),
    });
  });

  app.post('/api/academy/backups/:id/restore', requireAuth, async (req, res) => {
    const snapshot = loadBackupById(req.params.id);
    if (!snapshot) {
      res.status(404).json({ error: 'Backup não encontrado.' });
      return;
    }
    const clean = sanitizeFullState(snapshot, academyState.version + 1);
    if (!clean) {
      res.status(400).json({ error: 'Backup inválido ou corrompido.' });
      return;
    }
    academyState = clean;
    writeJsonAtomic(ACADEMY_STATE_FILE, academyState);
    createBackupSnapshot(academyState, 'auto');
    void pushCloudBackup(academyState);

    broadcastJson({
      type: 'state:init',
      state: academyState,
      activeCount: countActiveUsers(),
      summary: `Backup restaurado (versão #${academyState.version}).`,
    });

    res.json({
      ok: true,
      state: academyState,
      backups: listLocalBackups(),
    });
  });

  app.post('/api/academy/import', requireAuth, async (req, res) => {
    const clean = sanitizeFullState(req.body?.state ?? req.body, academyState.version + 1);
    if (!clean || clean.characters.length === 0) {
      res.status(400).json({ error: 'Arquivo de backup inválido.' });
      return;
    }
    // Preserve snapshot before overwriting
    createBackupSnapshot(academyState, 'auto');
    academyState = clean;
    writeJsonAtomic(ACADEMY_STATE_FILE, academyState);
    createBackupSnapshot(academyState, 'manual');
    void pushCloudBackup(academyState);

    broadcastJson({
      type: 'state:init',
      state: academyState,
      activeCount: countActiveUsers(),
      summary: 'Dados importados e sincronizados para todos.',
    });

    res.json({
      ok: true,
      state: academyState,
      backups: listLocalBackups(),
    });
  });

  app.get('/api/academy/export', requireAuth, (_req, res) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="celestial-jeju-backup-v${academyState.version}.json"`
    );
    res.send(JSON.stringify(academyState, null, 2));
  });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // ---- HTTP + WebSocket Server on Same Port ----
  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws' });

  wss.on('connection', (ws) => {
    const client: AuthenticatedSocket = {
      ws,
      clientId: '',
      authenticated: false,
      authTimer: setTimeout(() => {
        if (!client.authenticated) {
          ws.close(4001, 'Auth timeout');
        }
      }, 6000),
    };
    clients.add(client);

    ws.on('message', (rawData) => {
      try {
        const text = typeof rawData === 'string' ? rawData : rawData.toString('utf8');
        if (text.length > 512_000) {
          ws.close(1009, 'Message too large');
          return;
        }
        const msg = JSON.parse(text) as {
          type?: string;
          token?: string;
          clientId?: string;
          action?: unknown;
        };

        if (msg.type === 'auth') {
          if (typeof msg.token !== 'string' || !verifyRawToken(msg.token)) {
            ws.send(JSON.stringify({ type: 'auth:error', error: 'Unauthorized' }));
            ws.close(4003, 'Unauthorized');
            return;
          }
          if (client.authTimer) {
            clearTimeout(client.authTimer);
            client.authTimer = null;
          }
          client.authenticated = true;
          client.clientId = sanitizeId(msg.clientId) || crypto.randomBytes(6).toString('hex');

          ws.send(
            JSON.stringify({
              type: 'state:init',
              state: academyState,
              activeCount: countActiveUsers(),
              cloudBackupEnabled: cloudBackupActive,
            })
          );
          broadcastPresence();
          return;
        }

        if (!client.authenticated) {
          ws.close(4003, 'Unauthorized');
          return;
        }

        if (msg.type === 'action') {
          const result = applyAcademyAction(msg.action, client.clientId);
          if (!result.ok) {
            ws.send(JSON.stringify({ type: 'error', error: result.error }));
          }
        }
      } catch {
        // ignore malformed frames
      }
    });

    ws.on('close', () => {
      if (client.authTimer) clearTimeout(client.authTimer);
      clients.delete(client);
      if (client.authenticated) {
        broadcastPresence();
      }
    });
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(
      `Celestial Jeju Academy server listening on http://${HOST}:${PORT} (cloudBackup=${cloudBackupActive})`
    );
  });
}

void startServer();
