import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Lock } from 'lucide-react';
import { NouveauCorner, NouveauDivider } from './ArtNouveauOrnaments';

interface AccessGateProps {
  mode: 'loading' | 'setup' | 'unlock';
  onUnlock: (token: string) => void;
}

const ACADEMY_LOGO_URL =
  'https://img.notionusercontent.com/s3/prod-files-secure%2F1beaab14-5e08-4e88-9c5a-f7cc138c9ccd%2F07991398-6a39-4b01-a3dd-bf4bdd107a13%2FPhotoroom_20251129_152353.png/size/w=250?tok=eyJhbGciOiJFUzI1NiIsImtpZCI6IlI3dzVrRnREIiwidHlwIjoiSldUIn0.eyJzcGFjZUlkIjoiMWJlYWFiMTQtNWUwOC00ZTg4LTljNWEtZjdjYzEzOGM5Y2NkIiwiZmlsZUlkIjoiMDc5OTEzOTgtNmEzOS00YjAxLWEzZGQtYmY0YmRkMTA3YTEzIiwicmVjb3JkIjoiYmxvY2s6MTFmYmM0NGEtMzRjYS04MDU0LWJmOTQtY2QxYmJkMjhmMjYxIiwiZXhwIjoxNzk4NjU3MTc3fQ.JkyHAK-tUjkBZm-cJsm1jvMJIZccCRxfJEiZ_FPqOxDaRltH4rw-A92X5pA4FyT_lck8vYHBUJi6ZNI2UAKx4Q&imgBuildSrc=createSecureFileAccessTokenImageUrl&mtd=so';

export function AccessGate({ mode, onUnlock }: AccessGateProps) {
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [logoFailed, setLogoFailed] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const trimmed = passcode.trim();
    if (!trimmed) {
      setError('Digite a senha de acesso.');
      return;
    }

    if (mode === 'setup') {
      if (trimmed.length < 4) {
        setError('A senha deve ter pelo menos 4 caracteres.');
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setError('As senhas não coincidem.');
        return;
      }
    }

    setBusy(true);
    try {
      const endpoint = mode === 'setup' ? '/api/access/claim' : '/api/access/verify';
      const body =
        mode === 'setup'
          ? { passcode: trimmed, confirmPasscode: confirmPasscode.trim() }
          : { passcode: trimmed };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = (await res.json().catch(() => ({}))) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        setError(data.error || 'Não foi possível validar a senha agora.');
        return;
      }

      onUnlock(data.token);
    } catch {
      setError('Erro de conexão ao verificar a senha. Tente novamente.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-parchment text-ink flex items-center justify-center p-4 sm:p-6">
      <div className="nouveau-frame rounded-t-[1.5rem] rounded-b-sm w-full max-w-md p-7 sm:p-9 relative">
        <NouveauCorner position="tl" className="w-7 h-7 text-gold/65 absolute top-2.5 left-2.5" />
        <NouveauCorner position="tr" className="w-7 h-7 text-gold/65 absolute top-2.5 right-2.5" />
        <NouveauCorner position="bl" className="w-7 h-7 text-gold/65 absolute bottom-2.5 left-2.5" />
        <NouveauCorner position="br" className="w-7 h-7 text-gold/65 absolute bottom-2.5 right-2.5" />

        <div className="text-center">
          {!logoFailed ? (
            <img
              src={ACADEMY_LOGO_URL}
              alt="Logo Celestial Jeju Academy"
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="w-14 h-14 object-contain mx-auto mb-3"
            />
          ) : (
            <div className="w-12 h-12 rounded-sm bg-sand border border-hairline flex items-center justify-center mx-auto mb-3">
              <KeyRound className="w-5 h-5 text-gold" aria-hidden="true" />
            </div>
          )}

          <h1 className="font-display text-3xl sm:text-[2.1rem] font-semibold tracking-tight text-ink leading-tight">
            CELESTIAL JEJU ACADEMY
          </h1>
          <p className="mt-1.5 text-xs text-sepia">
            {mode === 'loading'
              ? 'Verificando acesso...'
              : mode === 'setup'
              ? 'Primeiro acesso — defina a senha compartilhada da academia'
              : 'Digite a senha da academia para entrar e editar'}
          </p>
        </div>

        <NouveauDivider className="my-6" />

        {mode === 'loading' ? (
          <div className="py-6 text-center text-xs text-sepia">
            Carregando...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="academy-passcode" className="block text-xs font-semibold text-ink mb-1.5">
                {mode === 'setup' ? 'Definir senha de acesso' : 'Senha de acesso'}
              </label>
              <div className="relative">
                <input
                  id="academy-passcode"
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
                  autoFocus
                  maxLength={64}
                  value={passcode}
                  onChange={(e) => {
                    setPasscode(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Digite a senha..."
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink placeholder:text-sepia/70"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  aria-label={showPasscode ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-sepia hover:text-ink cursor-pointer"
                >
                  {showPasscode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'setup' && (
              <div>
                <label
                  htmlFor="academy-passcode-confirm"
                  className="block text-xs font-semibold text-ink mb-1.5"
                >
                  Confirmar senha
                </label>
                <input
                  id="academy-passcode-confirm"
                  type={showPasscode ? 'text' : 'password'}
                  autoComplete="new-password"
                  maxLength={64}
                  value={confirmPasscode}
                  onChange={(e) => {
                    setConfirmPasscode(e.target.value);
                    if (error) setError('');
                  }}
                  placeholder="Repita a senha..."
                  className="w-full px-3.5 py-2.5 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink placeholder:text-sepia/70"
                />
                <p className="mt-2 text-[11px] text-sepia leading-relaxed">
                  A senha é salva com criptografia no servidor. Você também pode defini-la pela variável{' '}
                  <span className="font-mono text-ink">ACADEMY_PASSCODE</span> em Settings → Secrets.
                </p>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="text-xs font-medium text-[#7a2323] bg-[#f9ecec] border border-[#c98f8f] rounded-sm px-3 py-2"
              >
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 text-xs font-semibold tracking-wide text-ivory bg-gold hover:bg-gold-dark disabled:opacity-55 rounded-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {busy
                  ? 'Verificando...'
                  : mode === 'setup'
                  ? 'Salvar senha e entrar'
                  : 'Entrar na academia'}
              </span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
