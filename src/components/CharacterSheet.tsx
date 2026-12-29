import { useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  Edit3,
  Film,
  Save,
  Trash2,
  Upload,
  X,
  Link as LinkIcon,
  Image as ImageIcon,
} from 'lucide-react';
import type {
  AcademyClass,
  Character,
  MediaType,
  RoomCode,
} from '../types/academy';
import {
  CLASS_META,
  CLASS_ORDER,
  getInitials,
  getRoomsForClass,
  sanitizeHttpsUrl,
} from '../utils/academyRules';
import { ClassEmblem, NouveauCorner, NouveauDivider } from './ArtNouveauOrnaments';

interface CharacterSheetProps {
  character: Character;
  resolvedMediaUrl: string;
  resolvedAvatarUrl: string;
  resolvedVideoUrl: string;
  onBack: () => void;
  onSave: (updated: Character) => Promise<void>;
  onDelete: (characterId: string) => Promise<void>;
  onAttachMediaFile: (characterId: string, file: File, mediaType: MediaType) => Promise<void>;
  onClearMedia: (characterId: string) => Promise<void>;
  onAttachVideoFile: (characterId: string, file: File) => Promise<void>;
  onClearVideo: (characterId: string) => Promise<void>;
}

export function CharacterSheet({
  character,
  resolvedMediaUrl,
  resolvedAvatarUrl,
  resolvedVideoUrl,
  onBack,
  onSave,
  onDelete,
  onAttachMediaFile,
  onClearMedia,
  onAttachVideoFile,
  onClearVideo,
}: CharacterSheetProps) {
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<Character>(character);
  const [mediaUrlOpen, setMediaUrlOpen] = useState(false);
  const [mediaUrlInput, setMediaUrlInput] = useState(character.mediaUrl);
  const [mediaError, setMediaError] = useState('');

  const [videoUrlOpen, setVideoUrlOpen] = useState(false);
  const [videoUrlInput, setVideoUrlInput] = useState(character.videoUrl);
  const [videoError, setVideoError] = useState('');

  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [mediaImgFailed, setMediaImgFailed] = useState(false);

  const meta = CLASS_META[editing ? draft.academyClass : character.academyClass];
  const displayMedia = mediaImgFailed
    ? ''
    : resolvedMediaUrl || character.mediaUrl || resolvedAvatarUrl || character.avatarUrl;
  const displayVideo = resolvedVideoUrl || character.videoUrl;

  const startEditing = () => {
    setDraft({
      ...character,
      itinerary: { ...character.itinerary },
    });
    setSaveError('');
    setEditing(true);
  };

  const handleClassChange = (nextClass: AcademyClass) => {
    const validRooms = getRoomsForClass(nextClass);
    const nextRoom: RoomCode = validRooms.includes(draft.room) ? draft.room : validRooms[0];
    setDraft((prev) => ({
      ...prev,
      academyClass: nextClass,
      room: nextRoom,
    }));
  };

  const handleSave = async () => {
    if (!draft.name.trim()) {
      setSaveError('Informe o nome do personagem.');
      return;
    }
    if (!draft.playerName.trim()) {
      setSaveError('Informe o nome do player.');
      return;
    }
    setSaveError('');
    setSaving(true);
    try {
      await onSave(draft);
      setEditing(false);
    } catch {
      setSaveError('Não foi possível salvar as alterações. Tente novamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleImageAttach = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setMediaError('Selecione um arquivo de imagem (JPG, PNG, WebP ou GIF).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setMediaError('A imagem deve ter no máximo 15 MB.');
      return;
    }
    setMediaError('');
    setMediaImgFailed(false);
    await onAttachMediaFile(character.id, file, 'image');
    e.target.value = '';
  };

  const handleSaveMediaUrl = async () => {
    const trimmed = mediaUrlInput.trim();
    if (!trimmed) {
      await onClearMedia(character.id);
      setMediaUrlOpen(false);
      setMediaError('');
      return;
    }
    const safe = sanitizeHttpsUrl(trimmed);
    if (!safe) {
      setMediaError('Informe um link HTTPS válido (ex.: https://...).');
      return;
    }
    setMediaError('');
    setMediaImgFailed(false);
    await onSave({
      ...character,
      mediaUrl: safe,
      mediaType: 'image',
      avatarUrl: safe,
    });
    setMediaUrlOpen(false);
  };

  const handleVideoAttach = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const isMp4 = file.type === 'video/mp4' || /\.mp4$/i.test(file.name);
    if (!isMp4) {
      setVideoError('Selecione um arquivo de vídeo no formato MP4 (.mp4).');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setVideoError('O vídeo MP4 deve ter no máximo 50 MB.');
      return;
    }
    setVideoError('');
    await onAttachVideoFile(character.id, file);
    e.target.value = '';
  };

  const handleSaveVideoUrl = async () => {
    const trimmed = videoUrlInput.trim();
    if (!trimmed) {
      await onClearVideo(character.id);
      setVideoUrlOpen(false);
      setVideoError('');
      return;
    }
    const safe = sanitizeHttpsUrl(trimmed);
    if (!safe) {
      setVideoError('Informe um link HTTPS válido para o vídeo MP4.');
      return;
    }
    setVideoError('');
    await onSave({
      ...character,
      videoUrl: safe,
    });
    setVideoUrlOpen(false);
  };

  return (
    <main className="max-w-5xl mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-20">
      {/* Top action rail */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-sepia hover:text-ink transition-colors py-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Voltar à lista de personagens</span>
        </button>

        <div className="flex items-center gap-2">
          {!editing ? (
            <>
              <button
                type="button"
                onClick={startEditing}
                className="px-4 py-2 text-xs font-medium text-ivory bg-gold hover:bg-gold-dark rounded-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Editar ficha</span>
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Excluir ficha de ${character.name}`}
                className="p-2 text-sepia hover:text-[#8f2f2f] border border-hairline hover:border-[#8f2f2f]/50 bg-ivory rounded-sm transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setSaveError('');
                }}
                className="px-4 py-2 text-xs font-medium text-ink bg-sand hover:bg-sand-deep rounded-sm transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 text-xs font-medium text-ivory bg-gold hover:bg-gold-dark rounded-sm transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{saving ? 'Salvando...' : 'Salvar ficha'}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {saveError && (
        <div
          role="alert"
          className="mb-5 p-3.5 bg-[#f9ecec] border border-[#c98f8f] text-sm text-[#7a2323] rounded-sm"
        >
          {saveError}
        </div>
      )}

      {/* TOP SECTION: Portrait + Dedicated MP4 Video Section + Personagem general fields */}
      <section className="nouveau-frame rounded-t-[1.25rem] rounded-b-sm p-5 sm:p-8 relative">
        <NouveauCorner position="tl" className="w-7 h-7 text-gold/60 absolute top-2.5 left-2.5" />
        <NouveauCorner position="tr" className="w-7 h-7 text-gold/60 absolute top-2.5 right-2.5" />

        <div className="grid grid-cols-1 md:grid-cols-[248px_1fr] gap-6 sm:gap-8 items-start">
          {/* Left column: Image portrait + MP4 video uploader below */}
          <div className="space-y-5 max-w-[260px] mx-auto md:mx-0 w-full">
            {/* Portrait Image */}
            <div className="space-y-2.5">
              <div
                className="aspect-square w-full rounded-sm overflow-hidden border border-hairline flex items-center justify-center relative"
                style={{ backgroundColor: meta.softBg }}
              >
                {displayMedia ? (
                  <img
                    src={displayMedia}
                    alt={`Imagem de ${character.name}`}
                    referrerPolicy="no-referrer"
                    onError={() => setMediaImgFailed(true)}
                    className="w-full h-full object-cover object-top"
                  />
                ) : (
                  <div className="text-center p-4">
                    <ImageIcon
                      className="w-8 h-8 mx-auto mb-2 opacity-50"
                      style={{ color: meta.primaryColor }}
                      aria-hidden="true"
                    />
                    <span
                      className="font-display text-4xl font-semibold block"
                      style={{ color: meta.primaryColor }}
                    >
                      {getInitials(character.name)}
                    </span>
                    <p className="text-[11px] text-sepia mt-2">
                      Sem imagem anexada
                    </p>
                  </div>
                )}
              </div>

              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                onChange={handleImageAttach}
                className="sr-only"
                id="character-image-upload"
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="w-full py-2 px-3 text-xs font-medium text-ink bg-sand hover:bg-sand-deep border border-hairline rounded-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
                <span>Anexar imagem</span>
              </button>

              <div className="flex items-center justify-between gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setMediaUrlInput(character.mediaUrl);
                    setMediaUrlOpen((v) => !v);
                  }}
                  className="text-sepia hover:text-ink underline underline-offset-2 flex items-center gap-1 cursor-pointer"
                >
                  <LinkIcon className="w-3 h-3" aria-hidden="true" />
                  <span>Link HTTPS</span>
                </button>
                {displayMedia && (
                  <button
                    type="button"
                    onClick={() => {
                      setMediaImgFailed(false);
                      void onClearMedia(character.id);
                    }}
                    className="text-[#8f2f2f] hover:underline cursor-pointer"
                  >
                    Remover
                  </button>
                )}
              </div>

              {mediaUrlOpen && (
                <div className="pt-1 space-y-1.5">
                  <input
                    type="url"
                    value={mediaUrlInput}
                    onChange={(e) => setMediaUrlInput(e.target.value)}
                    placeholder="https://exemplo.com/imagem.jpg"
                    aria-label="Link HTTPS da imagem"
                    className="w-full px-2.5 py-1.5 text-xs bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setMediaUrlOpen(false)}
                      className="px-2.5 py-1 text-[11px] text-sepia hover:text-ink cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveMediaUrl}
                      className="px-2.5 py-1 text-[11px] font-medium text-ivory bg-gold hover:bg-gold-dark rounded-sm cursor-pointer"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>
              )}

              {mediaError && (
                <p role="alert" className="text-[11px] text-[#8f2f2f]">
                  {mediaError}
                </p>
              )}
            </div>

            {/* Dedicated MP4 Video Section BELOW the portrait image */}
            <div className="pt-4 border-t border-hairline space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-ink flex items-center gap-1.5">
                  <Film className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
                  <span>Vídeo (MP4)</span>
                </h3>
                {displayVideo && (
                  <button
                    type="button"
                    onClick={() => void onClearVideo(character.id)}
                    className="text-[11px] text-[#8f2f2f] hover:underline cursor-pointer"
                  >
                    Remover
                  </button>
                )}
              </div>

              {displayVideo ? (
                <div className="rounded-sm overflow-hidden border border-hairline bg-[#1d1611]">
                  <video
                    src={displayVideo}
                    controls
                    preload="metadata"
                    className="w-full aspect-video object-contain bg-[#1d1611]"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="w-full py-5 px-3 border border-dashed border-hairline hover:border-gold bg-parchment/75 hover:bg-sand/55 rounded-sm transition-colors flex flex-col items-center justify-center gap-1.5 text-center cursor-pointer"
                >
                  <Film className="w-5 h-5 text-gold/80" aria-hidden="true" />
                  <span className="text-xs font-medium text-ink">Enviar vídeo MP4</span>
                  <span className="text-[10px] text-sepia">Até 50 MB · salvo no navegador</span>
                </button>
              )}

              <input
                ref={videoInputRef}
                type="file"
                accept="video/mp4,.mp4"
                onChange={handleVideoAttach}
                className="sr-only"
                id="character-video-upload"
              />

              {displayVideo && (
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="w-full py-1.5 px-3 text-[11px] font-medium text-ink bg-sand hover:bg-sand-deep border border-hairline rounded-sm transition-colors cursor-pointer"
                >
                  Trocar vídeo MP4
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setVideoUrlInput(character.videoUrl);
                  setVideoUrlOpen((v) => !v);
                }}
                className="text-[11px] text-sepia hover:text-ink underline underline-offset-2 flex items-center gap-1 cursor-pointer"
              >
                <LinkIcon className="w-3 h-3" aria-hidden="true" />
                <span>Ou usar link HTTPS (.mp4)</span>
              </button>

              {videoUrlOpen && (
                <div className="pt-1 space-y-1.5">
                  <input
                    type="url"
                    value={videoUrlInput}
                    onChange={(e) => setVideoUrlInput(e.target.value)}
                    placeholder="https://exemplo.com/video.mp4"
                    aria-label="Link HTTPS do vídeo MP4"
                    className="w-full px-2.5 py-1.5 text-xs bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setVideoUrlOpen(false)}
                      className="px-2.5 py-1 text-[11px] text-sepia hover:text-ink cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveVideoUrl}
                      className="px-2.5 py-1 text-[11px] font-medium text-ivory bg-gold hover:bg-gold-dark rounded-sm cursor-pointer"
                    >
                      Aplicar
                    </button>
                  </div>
                </div>
              )}

              {videoError && (
                <p role="alert" className="text-[11px] text-[#8f2f2f]">
                  {videoError}
                </p>
              )}
            </div>
          </div>

          {/* SECTION 1: Personagem (without Destino — now above História!) */}
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-sepia">
              <ClassEmblem academyClass={editing ? draft.academyClass : character.academyClass} className="w-4 h-4" />
              <span>Personagem</span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-ink">{meta.label}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{editing ? draft.room : character.room}</span>
            </div>

            {!editing && (
              <h1 className="mt-2 font-display text-4xl sm:text-5xl font-semibold text-ink leading-tight">
                {character.name}
              </h1>
            )}

            <div className="mt-6 pt-5 border-t border-hairline">
              <h2 className="font-display text-2xl font-semibold text-ink mb-4">
                Personagem
              </h2>

              {editing ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FieldInput
                    id="char-name"
                    label="Nome"
                    value={draft.name}
                    onChange={(v) => setDraft({ ...draft, name: v })}
                    maxLength={80}
                  />
                  <FieldInput
                    id="char-age"
                    label="Idade"
                    value={draft.age}
                    onChange={(v) => setDraft({ ...draft, age: v })}
                    maxLength={40}
                  />
                  <FieldInput
                    id="char-shape"
                    label="Shape"
                    value={draft.shape}
                    onChange={(v) => setDraft({ ...draft, shape: v })}
                    maxLength={120}
                  />
                  <FieldInput
                    id="char-height"
                    label="Altura"
                    value={draft.height}
                    onChange={(v) => setDraft({ ...draft, height: v })}
                    maxLength={40}
                  />
                  <FieldInput
                    id="char-sexuality"
                    label="Sexualidade"
                    value={draft.sexuality}
                    onChange={(v) => setDraft({ ...draft, sexuality: v })}
                    maxLength={80}
                  />
                  <FieldInput
                    id="char-species"
                    label="Espécie"
                    value={draft.species}
                    onChange={(v) => setDraft({ ...draft, species: v })}
                    maxLength={80}
                  />
                  <FieldInput
                    id="char-kinship"
                    label="Parentesco"
                    value={draft.kinship}
                    onChange={(v) => setDraft({ ...draft, kinship: v })}
                    maxLength={200}
                    className="sm:col-span-2"
                  />
                  <div>
                    <label htmlFor="char-class" className="block text-xs font-semibold text-ink mb-1">
                      Classe
                    </label>
                    <select
                      id="char-class"
                      value={draft.academyClass}
                      onChange={(e) => handleClassChange(e.target.value as AcademyClass)}
                      className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink"
                    >
                      {CLASS_ORDER.map((c) => (
                        <option key={c} value={c}>
                          {CLASS_META[c].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="char-room" className="block text-xs font-semibold text-ink mb-1">
                      Sala
                    </label>
                    <select
                      id="char-room"
                      value={draft.room}
                      onChange={(e) => setDraft({ ...draft, room: e.target.value as RoomCode })}
                      className="w-full px-3 py-2 text-sm font-mono bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink"
                    >
                      {getRoomsForClass(draft.academyClass).map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] text-sepia">
                      Sincronizada automaticamente com os gráficos da guia Salas.
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="char-additionals" className="block text-xs font-semibold text-ink mb-1">
                      Adicionais
                    </label>
                    <textarea
                      id="char-additionals"
                      rows={3}
                      maxLength={1500}
                      value={draft.additionals}
                      onChange={(e) => setDraft({ ...draft, additionals: e.target.value })}
                      className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink resize-y"
                    />
                  </div>
                </div>
              ) : (
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                  <FieldDisplay label="Nome" value={character.name} />
                  <FieldDisplay label="Idade" value={character.age} />
                  <FieldDisplay label="Shape" value={character.shape} />
                  <FieldDisplay label="Altura" value={character.height} />
                  <FieldDisplay label="Sexualidade" value={character.sexuality} />
                  <FieldDisplay label="Espécie" value={character.species} />
                  <FieldDisplay label="Parentesco" value={character.kinship} className="sm:col-span-2" />
                  <FieldDisplay label="Classe" value={meta.label} />
                  <FieldDisplay label="Sala" value={character.room} mono />
                  <FieldDisplay label="Adicionais" value={character.additionals} className="sm:col-span-2" />
                </dl>
              )}
            </div>
          </div>
        </div>
      </section>

      <NouveauDivider className="my-8" />

      {/* Horizontal Destino + História (left 2 cols) + Player - off (right col) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <div className="lg:col-span-2 space-y-6">
          {/* Horizontal Destino Card directly ABOVE História */}
          <section className="nouveau-frame rounded-sm p-5 sm:p-7">
            <h2 className="font-display text-2xl font-semibold text-ink pb-2.5 border-b border-hairline">
              Destino
            </h2>
            {editing ? (
              <textarea
                id="char-destiny"
                aria-label="Destino"
                value={draft.destiny}
                onChange={(e) => setDraft({ ...draft, destiny: e.target.value })}
                maxLength={600}
                rows={3}
                className="mt-4 w-full px-3 py-2.5 text-sm leading-relaxed bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink resize-y"
              />
            ) : character.destiny.trim() ? (
              <p className="mt-4 text-sm sm:text-[0.95rem] text-ink/92 leading-[1.7] whitespace-pre-line max-w-prose">
                {character.destiny}
              </p>
            ) : (
              <p className="mt-4 text-sm text-sepia italic">
                Não preenchido.
              </p>
            )}
          </section>

          {/* História Card */}
          <section className="nouveau-frame rounded-sm p-5 sm:p-7">
            <h2 className="font-display text-2xl font-semibold text-ink pb-2.5 border-b border-hairline">
              História
            </h2>
            {editing ? (
              <textarea
                id="char-backstory"
                aria-label="História"
                value={draft.backstory}
                onChange={(e) => setDraft({ ...draft, backstory: e.target.value })}
                maxLength={4000}
                rows={7}
                className="mt-4 w-full px-3 py-2.5 text-sm leading-relaxed bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink resize-y"
              />
            ) : character.backstory.trim() ? (
              <p className="mt-4 text-sm sm:text-[0.95rem] text-ink/92 leading-[1.78] whitespace-pre-line max-w-prose first-letter:font-display first-letter:text-5xl first-letter:font-semibold first-letter:float-left first-letter:mr-2.5 first-letter:mt-1 first-letter:leading-[0.82] first-letter:text-gold">
                {character.backstory}
              </p>
            ) : (
              <p className="mt-4 text-sm text-sepia italic">
                Não preenchida.
              </p>
            )}
          </section>
        </div>

        {/* SECTION 2: Player - off */}
        <section className="nouveau-frame rounded-sm p-5 sm:p-7">
          <h2 className="font-display text-2xl font-semibold text-ink pb-2.5 border-b border-hairline">
            Player - off
          </h2>

          {editing ? (
            <div className="mt-4 space-y-4">
              <FieldInput
                id="player-name"
                label="Nome"
                value={draft.playerName}
                onChange={(v) => setDraft({ ...draft, playerName: v })}
                maxLength={60}
              />
              <FieldInput
                id="player-pronouns"
                label="Pronomes"
                value={draft.playerPronouns}
                onChange={(v) => setDraft({ ...draft, playerPronouns: v })}
                maxLength={40}
              />
              <FieldInput
                id="player-age"
                label="Idade"
                value={draft.playerAge}
                onChange={(v) => setDraft({ ...draft, playerAge: v })}
                maxLength={40}
              />
              <div>
                <label htmlFor="player-availability" className="block text-xs font-semibold text-ink mb-1">
                  Disponibilidade
                </label>
                <textarea
                  id="player-availability"
                  rows={3}
                  maxLength={240}
                  value={draft.playerAvailability}
                  onChange={(e) => setDraft({ ...draft, playerAvailability: e.target.value })}
                  className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink resize-y"
                />
              </div>
            </div>
          ) : (
            <dl className="mt-4 space-y-4 text-sm">
              <FieldDisplay label="Nome" value={character.playerName} />
              <FieldDisplay label="Pronomes" value={character.playerPronouns} />
              <FieldDisplay label="Idade" value={character.playerAge} />
              <FieldDisplay label="Disponibilidade" value={character.playerAvailability} />
            </dl>
          )}
        </section>
      </div>

      {/* Delete Confirmation Dialog */}
      {confirmDelete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-char-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1d1611]/55 backdrop-blur-[2px]"
          onClick={() => setConfirmDelete(false)}
        >
          <div
            className="nouveau-frame w-full max-w-sm rounded-sm p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h2 id="delete-char-title" className="font-display text-2xl font-semibold text-ink">
                Excluir ficha?
              </h2>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                aria-label="Fechar confirmação"
                className="p-1 text-sepia hover:text-ink cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="mt-2 text-sm text-sepia leading-relaxed">
              A ficha de <strong className="text-ink">{character.name}</strong> será removida do diretório e da distribuição da sala {character.room}.
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-4 py-2 text-xs font-medium text-ink bg-sand hover:bg-sand-deep rounded-sm cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onDelete(character.id);
                  setConfirmDelete(false);
                }}
                className="px-4 py-2 text-xs font-medium text-ivory bg-[#8f2f2f] hover:bg-[#732323] rounded-sm cursor-pointer"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function FieldDisplay({
  label,
  value,
  mono = false,
  className = '',
}: {
  label: string;
  value: string;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div className={`pb-2.5 border-b border-hairline/60 ${className}`}>
      <dt className="text-[11px] font-medium text-sepia">{label}</dt>
      <dd
        className={`mt-0.5 text-ink whitespace-pre-line ${
          mono ? 'font-mono tabular-nums font-medium' : 'font-normal'
        }`}
      >
        {value.trim() ? value : <span className="text-sepia/70 italic">—</span>}
      </dd>
    </div>
  );
}

function FieldInput({
  id,
  label,
  value,
  onChange,
  maxLength,
  className = '',
}: {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  maxLength: number;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-xs font-semibold text-ink mb-1">
        {label}
      </label>
      <input
        id={id}
        type="text"
        maxLength={maxLength}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink"
      />
    </div>
  );
}
