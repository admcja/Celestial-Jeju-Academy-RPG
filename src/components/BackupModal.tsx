import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Cloud, Download, History, RotateCcw, Upload, Users, X } from 'lucide-react';
import {
  createManualBackup,
  downloadBackupExport,
  fetchBackups,
  importBackupJson,
  restoreBackupById,
  type BackupMeta,
} from '../lib/realtimeClient';

interface BackupModalProps {
  token: string;
  activeCount: number;
  currentVersion: number;
  onClose: () => void;
  onNotice: (msg: string) => void;
}

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function BackupModal({
  token,
  activeCount,
  currentVersion,
  onClose,
  onNotice,
}: BackupModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [backups, setBackups] = useState<BackupMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [cloudEnabled, setCloudEnabled] = useState(false);
  const [lastUpdated, setLastUpdated] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void fetchBackups(token)
      .then((res) => {
        if (!active) return;
        setBackups(res.backups);
        setCloudEnabled(res.cloudBackupEnabled);
        setLastUpdated(res.updatedAt);
      })
      .catch(() => {
        if (active) setError('Não foi possível carregar o histórico de backups.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const handleCreate = async () => {
    setBusy(true);
    setError('');
    try {
      const res = await createManualBackup(token);
      setBackups(res.backups);
      if (res.cloudSynced) setCloudEnabled(true);
      onNotice(
        res.cloudSynced
          ? 'Backup salvo no servidor e na nuvem.'
          : 'Backup salvo com sucesso no servidor.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (id: string, version: number) => {
    setBusy(true);
    setError('');
    try {
      const res = await restoreBackupById(token, id);
      setBackups(res.backups);
      onNotice(`Versão #${version} restaurada e atualizada para todos.`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao restaurar backup.');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    setBusy(true);
    setError('');
    try {
      await downloadBackupExport(token);
      onNotice('Arquivo JSON de backup baixado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao exportar.');
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as unknown;
      await importBackupJson(token, parsed);
      onNotice('Backup importado e sincronizado para todos.');
      onClose();
    } catch {
      setError('Arquivo inválido. Selecione um backup JSON exportado por este site.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="backup-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1d1611]/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="nouveau-frame w-full max-w-xl rounded-sm overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-sand/65 border-b border-hairline px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-gold shrink-0" aria-hidden="true" />
            <h2
              id="backup-modal-title"
              className="font-display text-2xl sm:text-3xl font-semibold text-ink leading-tight"
            >
              Backup e Sincronização
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar backup"
            className="p-1.5 text-sepia hover:text-ink hover:bg-sand rounded-sm cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-5">
          {/* Calm single-row summary */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-hairline text-xs text-sepia">
            <div className="flex items-center gap-2">
              <Users className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
              <span>
                <strong className="font-mono text-ink tabular-nums">{activeCount}</strong>{' '}
                {activeCount === 1 ? 'pessoa conectada' : 'pessoas conectadas'} agora
              </span>
            </div>
            <span className="font-mono tabular-nums">
              Revisão #{currentVersion}
              {lastUpdated ? ` · ${formatDateTime(lastUpdated)}` : ''}
            </span>
          </div>

          <p className="text-xs text-sepia leading-relaxed">
            Toda edição feita por qualquer usuário é transmitida imediatamente em tempo real para todos que estiverem visualizando o site e salva automaticamente
            {cloudEnabled ? ' no servidor e no backup em nuvem.' : ' no servidor com pontos de restauração.'}
          </p>

          {/* Actions bar */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={busy}
              onClick={handleCreate}
              className="px-4 py-2 text-xs font-medium text-ivory bg-gold hover:bg-gold-dark disabled:opacity-50 rounded-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Criar backup agora</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={handleExport}
              className="px-3.5 py-2 text-xs font-medium text-ink bg-sand hover:bg-sand-deep border border-hairline disabled:opacity-50 rounded-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
              <span>Exportar JSON</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="sr-only"
              id="backup-import-input"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="px-3.5 py-2 text-xs font-medium text-ink bg-sand hover:bg-sand-deep border border-hairline disabled:opacity-50 rounded-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
              <span>Importar JSON</span>
            </button>
          </div>

          {error && (
            <p
              role="alert"
              className="text-xs font-medium text-[#7a2323] bg-[#f9ecec] border border-[#c98f8f] rounded-sm px-3 py-2"
            >
              {error}
            </p>
          )}

          {/* Snapshots List */}
          <div>
            <h3 className="text-xs font-semibold text-ink flex items-center gap-1.5 pb-2 border-b border-hairline">
              <History className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
              <span>Pontos de restauração recentes</span>
            </h3>

            {loading ? (
              <p className="py-5 text-xs text-sepia text-center">Carregando histórico...</p>
            ) : backups.length === 0 ? (
              <p className="py-5 text-xs text-sepia text-center italic">
                Nenhum ponto de restauração salvo ainda.
              </p>
            ) : (
              <ul className="divide-y divide-hairline max-h-[260px] overflow-y-auto">
                {backups.map((b) => (
                  <li
                    key={b.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-ink tabular-nums">
                        Revisão #{b.version}{' '}
                        <span className="font-normal text-sepia">
                          · {b.source === 'manual' ? 'Manual' : 'Automático'}
                        </span>
                      </p>
                      <p className="text-[11px] text-sepia tabular-nums">
                        {formatDateTime(b.createdAt)} · {b.characterCount} fichas · {b.courseCount}{' '}
                        disciplinas
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRestore(b.id, b.version)}
                      className="px-3 py-1.5 text-[11px] font-medium text-ink bg-parchment hover:bg-sand border border-hairline hover:border-gold disabled:opacity-45 rounded-sm transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3 h-3 text-gold" aria-hidden="true" />
                      <span>Restaurar</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
