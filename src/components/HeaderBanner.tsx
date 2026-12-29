import { useRef, useState, type ChangeEvent } from 'react';
import { Cloud, ImagePlus, RotateCcw, X, Lock, Menu } from 'lucide-react';
import type { AcademyConfig, ActiveTab } from '../types/academy';
import { DEFAULT_BANNER_URL } from '../data/seedData';
import { NouveauCorner } from './ArtNouveauOrnaments';
import { sanitizeHttpsUrl } from '../utils/academyRules';

interface HeaderBannerProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  config: AcademyConfig;
  resolvedBannerUrl: string;
  onSaveBannerFile: (file: File) => Promise<void>;
  onSaveBannerMeta: (next: AcademyConfig) => Promise<void>;
  onResetBanner: () => Promise<void>;
  onOpenBackup: () => void;
  onLock: () => void;
  showBanner?: boolean;
  onGoHome: () => void;
}

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'personagens', label: 'Personagens' },
  { id: 'salas', label: 'Salas' },
  { id: 'itinerarios', label: 'Itinerários' },
];

export function HeaderBanner({
  activeTab,
  onSelectTab,
  config,
  resolvedBannerUrl,
  onSaveBannerFile,
  onSaveBannerMeta,
  onResetBanner,
  onOpenBackup,
  onLock,
  showBanner = true,
  onGoHome,
}: HeaderBannerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [urlInput, setUrlInput] = useState(config.bannerUrl);
  const [captionInput, setCaptionInput] = useState(config.bannerCaption);
  const [termInput, setTermInput] = useState(config.academicTerm);
  const [bannerError, setBannerError] = useState('');
  const [imageFailed, setImageFailed] = useState(false);

  const openEditor = () => {
    setUrlInput(config.bannerUrl);
    setCaptionInput(config.bannerCaption);
    setTermInput(config.academicTerm);
    setBannerError('');
    setEditorOpen(true);
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setBannerError('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).');
      return;
    }
    setBannerError('');
    setImageFailed(false);
    await onSaveBannerFile(file);
    e.target.value = '';
    setEditorOpen(false);
  };

  const handleApplyUrl = async () => {
    const trimmed = urlInput.trim();
    if (trimmed && !sanitizeHttpsUrl(trimmed)) {
      setBannerError('Use um link HTTPS válido ou envie uma imagem pelo computador.');
      return;
    }
    setBannerError('');
    setImageFailed(false);
    await onSaveBannerMeta({
      ...config,
      bannerUrl: trimmed || DEFAULT_BANNER_URL,
      bannerCaption: captionInput.trim(),
      academicTerm: termInput.trim() || 'Semestre I · 2026',
    });
    setEditorOpen(false);
  };

  const handleReset = async () => {
    setBannerError('');
    setImageFailed(false);
    await onResetBanner();
    setEditorOpen(false);
  };

  const displayUrl = imageFailed ? DEFAULT_BANNER_URL : resolvedBannerUrl || DEFAULT_BANNER_URL;

  return (
    <>
      <header className="sticky top-0 z-30 bg-parchment/95 backdrop-blur-sm border-b border-hairline">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 sm:gap-6 md:gap-8">
          {/* Zone 1: Academy logo and wordmark */}
          <button
            type="button"
            onClick={onGoHome}
            className="inline-flex items-center gap-2 sm:gap-2.5 font-display text-lg sm:text-2xl font-semibold tracking-tight text-ink hover:text-gold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <img
              src="https://img.notionusercontent.com/s3/prod-files-secure%2F1beaab14-5e08-4e88-9c5a-f7cc138c9ccd%2F07991398-6a39-4b01-a3dd-bf4bdd107a13%2FPhotoroom_20251129_152353.png/size/w=250?tok=eyJhbGciOiJFUzI1NiIsImtpZCI6IlI3dzVrRnREIiwidHlwIjoiSldUIn0.eyJzcGFjZUlkIjoiMWJlYWFiMTQtNWUwOC00ZTg4LTljNWEtZjdjYzEzOGM5Y2NkIiwiZmlsZUlkIjoiMDc5OTEzOTgtNmEzOS00YjAxLWEzZGQtYmY0YmRkMTA3YTEzIiwicmVjb3JkIjoiYmxvY2s6MTFmYmM0NGEtMzRjYS04MDU0LWJmOTQtY2QxYmJkMjhmMjYxIiwiZXhwIjoxNzk4NjU3MTc3fQ.JkyHAK-tUjkBZm-cJsm1jvMJIZccCRxfJEiZ_FPqOxDaRltH4rw-A92X5pA4FyT_lck8vYHBUJi6ZNI2UAKx4Q&imgBuildSrc=createSecureFileAccessTokenImageUrl&mtd=so"
              alt="Logo Celestial Jeju Academy"
              referrerPolicy="no-referrer"
              className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0"
            />
            <span>Celestial Jeju Academy</span>
          </button>

          {/* Zone 2: Clean single-line text navigation links */}
          <nav
            aria-label="Navegação principal"
            className="hidden md:flex items-center gap-8 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b ${
                    isActive
                      ? 'text-ink border-gold font-semibold'
                      : 'text-sepia border-transparent hover:text-ink hover:border-hairline'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Backup & lock actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenBackup}
              aria-label="Backup e sincronização"
              title="Backup e sincronização"
              className="p-2 sm:px-3 sm:py-2 text-xs font-medium text-ink bg-ivory border border-hairline hover:border-gold rounded-sm transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
              <span className="hidden sm:inline">Backup</span>
            </button>
            <button
              type="button"
              onClick={onLock}
              aria-label="Sair e bloquear acesso"
              title="Sair e bloquear acesso"
              className="p-2 sm:px-3.5 sm:py-2 text-xs font-medium text-ink bg-ivory border border-hairline hover:border-gold rounded-sm transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
              <span className="hidden sm:inline">Sair</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden p-2 text-ink hover:bg-sand rounded-sm transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Navegação móvel"
            className="md:hidden border-t border-hairline bg-ivory px-4 py-3 flex items-center justify-around gap-2"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex-1 py-2.5 px-2 text-sm font-medium rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-sand text-ink font-semibold'
                      : 'text-sepia hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        )}
      </header>

      {showBanner && (
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
          <div className="relative overflow-hidden rounded-t-[1.75rem] rounded-b-sm border border-hairline bg-ink min-h-[220px] sm:min-h-[300px] md:min-h-[330px] flex flex-col justify-end">
            {/* Banner background image */}
            <img
              src={displayUrl}
              alt="Banner da Celestial Jeju Academy"
              referrerPolicy="no-referrer"
              onError={() => setImageFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            {/* Measured espresso scrim for WCAG contrast over any user image */}
            <div
              className="absolute inset-0 bg-gradient-to-t from-[#1f1812]/88 via-[#261d16]/45 to-[#1f1812]/25"
              aria-hidden="true"
            />

            {/* Delicate Art Nouveau gilded corners */}
            <NouveauCorner position="tl" className="w-8 h-8 text-[#e5cfa1]/80 absolute top-3 left-3" />
            <NouveauCorner position="tr" className="w-8 h-8 text-[#e5cfa1]/80 absolute top-3 right-3" />

            {/* Edit Banner icon-only button — tucked in bottom-right corner */}
            <div className="absolute bottom-3 right-3 sm:bottom-4 sm:right-4 z-20">
              <button
                type="button"
                onClick={openEditor}
                aria-label="Editar banner"
                title="Editar banner"
                className="p-2 text-[#fdfbf6] bg-[#241c16]/72 hover:bg-[#241c16]/92 backdrop-blur-sm border border-[#e5cfa1]/50 rounded-sm transition-colors flex items-center justify-center cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Banner Title */}
            <div className="relative z-10 p-6 pr-16 sm:p-10 sm:pr-20 md:p-12 md:pr-24 max-w-3xl">
              <p className="text-xs sm:text-sm font-medium text-[#ebd8b0] tracking-wide mb-2">
                {config.academicTerm}
              </p>
              <h1
                className="font-display text-3xl sm:text-5xl md:text-[3.5rem] font-semibold tracking-tight text-[#fdfbf6] leading-[1.06]"
                style={{ textWrap: 'balance' }}
              >
                CELESTIAL JEJU ACADEMY
              </h1>
              <p className="mt-2.5 text-sm sm:text-base text-[#f0e5d2] max-w-xl leading-relaxed">
                {config.bannerCaption}
              </p>
            </div>
          </div>

          {/* Primary section tabs right beneath banner */}
          <div
            role="tablist"
            aria-label="Guias da academia"
            className="mt-5 flex items-center gap-1 sm:gap-2 p-1 bg-sand border border-hairline rounded-sm overflow-x-auto"
          >
            {NAV_ITEMS.map((item, idx) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => onSelectTab(item.id)}
                  className={`flex-1 min-w-[105px] py-2.5 px-3 sm:px-5 text-xs sm:text-sm font-medium rounded-sm transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-ivory text-ink border border-hairline/80 shadow-xs font-semibold'
                      : 'text-sepia hover:text-ink border border-transparent'
                  }`}
                >
                  <span className="font-mono text-[11px] opacity-75 mr-1.5 tabular-nums">
                    {idx + 1}.
                  </span>
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Editable Banner Modal */}
      {editorOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="banner-editor-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1d1611]/55 backdrop-blur-[2px]"
          onClick={() => setEditorOpen(false)}
        >
          <div
            className="nouveau-frame w-full max-w-lg rounded-sm p-6 sm:p-7 relative"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2
                  id="banner-editor-title"
                  className="font-display text-2xl sm:text-3xl font-semibold text-ink"
                >
                  Personalizar Banner
                </h2>
                <p className="text-xs sm:text-sm text-sepia mt-1">
                  Envie uma imagem do dispositivo ou informe um link HTTPS.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Fechar editor de banner"
                className="p-1.5 text-sepia hover:text-ink hover:bg-sand rounded-sm cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                  id="banner-file-upload"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 px-4 border border-dashed border-gold/70 bg-sand/55 hover:bg-sand text-sm font-medium text-ink rounded-sm transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ImagePlus className="w-4 h-4 text-gold" aria-hidden="true" />
                  <span>Escolher imagem do computador ou celular</span>
                </button>
                <p className="text-[11px] text-sepia mt-1.5">
                  Arquivos locais ficam salvos neste navegador para carregamento imediato.
                </p>
              </div>

              <div>
                <label htmlFor="banner-url-input" className="block text-xs font-semibold text-ink mb-1.5">
                  Ou link HTTPS da imagem
                </label>
                <input
                  id="banner-url-input"
                  type="url"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2.5 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="banner-term-input" className="block text-xs font-semibold text-ink mb-1.5">
                    Período letivo
                  </label>
                  <input
                    id="banner-term-input"
                    type="text"
                    maxLength={60}
                    value={termInput}
                    onChange={(e) => setTermInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="banner-caption-input" className="block text-xs font-semibold text-ink mb-1.5">
                    Subtítulo
                  </label>
                  <input
                    id="banner-caption-input"
                    type="text"
                    maxLength={160}
                    value={captionInput}
                    onChange={(e) => setCaptionInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink"
                  />
                </div>
              </div>

              {bannerError && (
                <p role="alert" className="text-xs font-medium text-[#8f2f2f]">
                  {bannerError}
                </p>
              )}

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-hairline">
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-3 py-2 text-xs font-medium text-sepia hover:text-ink flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Restaurar padrão</span>
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditorOpen(false)}
                    className="px-4 py-2 text-xs font-medium text-ink bg-sand hover:bg-sand-deep rounded-sm transition-colors cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleApplyUrl}
                    className="px-5 py-2 text-xs font-medium text-ivory bg-gold hover:bg-gold-dark rounded-sm transition-colors cursor-pointer"
                  >
                    Salvar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
