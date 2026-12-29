import type {
  AcademyConfig,
  Character,
  Course,
  RoomAdjustment,
  RoomCode,
} from '../types/academy';

export interface AcademySharedState {
  version: number;
  updatedAt: string;
  config: AcademyConfig;
  characters: Character[];
  courses: Course[];
  roomAdjustments: Partial<Record<RoomCode, RoomAdjustment>>;
}

export interface BackupMeta {
  id: string;
  version: number;
  createdAt: string;
  characterCount: number;
  courseCount: number;
  source: 'auto' | 'manual' | 'cloud';
}

export interface BackupsResponse {
  backups: BackupMeta[];
  currentVersion: number;
  updatedAt: string;
  activeCount: number;
  cloudBackupEnabled: boolean;
  lastCloudBackupAt: string;
}

export type AcademySyncAction =
  | { type: 'config:update'; config: AcademyConfig }
  | { type: 'character:create'; character: Character }
  | { type: 'character:update'; character: Character }
  | { type: 'character:delete'; characterId: string }
  | { type: 'course:upsert'; course: Course }
  | { type: 'course:delete'; courseId: string }
  | { type: 'room:update'; adjustment: RoomAdjustment };

interface SyncCallbacks {
  onInit: (state: AcademySharedState, activeCount: number, summary?: string) => void;
  onEvent: (
    action: AcademySyncAction,
    version: number,
    updatedAt: string,
    isRemote: boolean,
    summary?: string
  ) => void;
  onPresence: (activeCount: number) => void;
  onError?: (message: string) => void;
}

export class AcademyRealtimeClient {
  private ws: WebSocket | null = null;
  private token: string;
  private clientId: string;
  private callbacks: SyncCallbacks;
  private closed = false;
  private reconnectDelay = 1000;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(token: string, callbacks: SyncCallbacks) {
    this.token = token;
    this.clientId = `cli_${Math.random().toString(36).slice(2, 10)}`;
    this.callbacks = callbacks;
    this.connect();
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  private connect(): void {
    if (this.closed) return;
    try {
      const ws = new WebSocket(this.getWsUrl());
      this.ws = ws;

      ws.onopen = () => {
        this.reconnectDelay = 1000;
        ws.send(
          JSON.stringify({
            type: 'auth',
            token: this.token,
            clientId: this.clientId,
          })
        );
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(String(evt.data)) as {
            type?: string;
            state?: AcademySharedState;
            action?: AcademySyncAction;
            version?: number;
            updatedAt?: string;
            actorId?: string;
            activeCount?: number;
            summary?: string;
            error?: string;
          };

          if (msg.type === 'state:init' && msg.state) {
            this.callbacks.onInit(msg.state, msg.activeCount ?? 1, msg.summary);
          } else if (msg.type === 'event' && msg.action && typeof msg.version === 'number') {
            const isRemote = msg.actorId !== this.clientId;
            this.callbacks.onEvent(
              msg.action,
              msg.version,
              msg.updatedAt || new Date().toISOString(),
              isRemote,
              msg.summary
            );
          } else if (msg.type === 'presence:update' && typeof msg.activeCount === 'number') {
            this.callbacks.onPresence(msg.activeCount);
          } else if (msg.type === 'error' && msg.error) {
            this.callbacks.onError?.(msg.error);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        this.ws = null;
        if (!this.closed) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        // close event will handle reconnection
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.closed || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.reconnectDelay = Math.min(15_000, this.reconnectDelay * 1.8);
      this.connect();
    }, this.reconnectDelay);
  }

  public async sendAction(action: AcademySyncAction): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'action', action }));
      return;
    }

    // Fallback to HTTP POST if socket is temporarily reconnecting
    const res = await fetch('/api/academy/action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.token}`,
      },
      body: JSON.stringify({ action, actorId: this.clientId }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(err.error || 'Falha ao sincronizar alteração.');
    }
  }

  public disconnect(): void {
    this.closed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}

export async function fetchBackups(token: string): Promise<BackupsResponse> {
  const res = await fetch('/api/academy/backups', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Não foi possível carregar os backups.');
  return (await res.json()) as BackupsResponse;
}

export async function createManualBackup(token: string): Promise<{ backups: BackupMeta[]; cloudSynced: boolean }> {
  const res = await fetch('/api/academy/backups', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Não foi possível criar o backup agora.');
  return (await res.json()) as { backups: BackupMeta[]; cloudSynced: boolean };
}

export async function restoreBackupById(token: string, backupId: string): Promise<BackupsResponse> {
  const res = await fetch(`/api/academy/backups/${encodeURIComponent(backupId)}/restore`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Falha ao restaurar backup.');
  }
  return (await res.json()) as BackupsResponse;
}

export async function importBackupJson(token: string, payload: unknown): Promise<void> {
  const res = await fetch('/api/academy/import', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || 'Arquivo de backup inválido.');
  }
}

export async function downloadBackupExport(token: string): Promise<void> {
  const res = await fetch('/api/academy/export', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error('Não foi possível exportar os dados.');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `celestial-jeju-backup.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
