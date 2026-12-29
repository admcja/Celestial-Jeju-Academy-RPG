import { useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';
import type {
  AcademyClass,
  Character,
  CharacterItinerary,
  Course,
  CourseCategory,
} from '../types/academy';
import {
  CLASS_META,
  CLASS_ORDER,
  formatNotionItinerarySummary,
  generateSafeId,
  getBlockedFridayCourse,
  validateItinerary,
} from '../utils/academyRules';
import { ClassEmblem } from './ArtNouveauOrnaments';

interface ItineraryPlannerProps {
  characters: Character[];
  courses: Course[];
  selectedCharacterId: string | null;
  onSelectCharacterId: (id: string) => void;
  onSaveCharacterItinerary: (characterId: string, nextItinerary: CharacterItinerary) => Promise<void>;
  onSaveCourse: (course: Course) => Promise<void>;
  onDeleteCourse: (courseId: string) => Promise<void>;
}

type ItinerarySubView = 'builder' | 'matrix' | 'catalog';

export function ItineraryPlanner({
  characters,
  courses,
  selectedCharacterId,
  onSelectCharacterId,
  onSaveCharacterItinerary,
  onSaveCourse,
  onDeleteCourse,
}: ItineraryPlannerProps) {
  const [subView, setSubView] = useState<ItinerarySubView>('builder');
  const activeChar =
    characters.find((c) => c.id === selectedCharacterId) ?? characters[0] ?? null;

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-hairline">
        <h2 className="font-display text-3xl sm:text-4xl font-semibold text-ink">
          Itinerários da Academia
        </h2>

        <div
          role="tablist"
          aria-label="Visualizações de itinerários"
          className="flex flex-wrap items-center gap-1 p-1 bg-sand border border-hairline rounded-sm max-w-full shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'builder'}
            onClick={() => setSubView('builder')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subView === 'builder'
                ? 'bg-ivory text-ink font-semibold border border-hairline/70'
                : 'text-sepia hover:text-ink'
            }`}
          >
            Construtor Semanal
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'matrix'}
            onClick={() => setSubView('matrix')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subView === 'matrix'
                ? 'bg-ivory text-ink font-semibold border border-hairline/70'
                : 'text-sepia hover:text-ink'
            }`}
          >
            Matriz por Matéria
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={subView === 'catalog'}
            onClick={() => setSubView('catalog')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subView === 'catalog'
                ? 'bg-ivory text-ink font-semibold border border-hairline/70'
                : 'text-sepia hover:text-ink'
            }`}
          >
            Catálogo de Disciplinas
          </button>
        </div>
      </div>

      {/* Unified Editorial Rule Ribbon (replaces 4 floating boxes) */}
      <div className="mt-6 nouveau-frame rounded-sm overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 lg:divide-x divide-hairline">
          {[
            {
              step: '01',
              title: 'Obrigatório da Classe',
              desc: 'Uma matéria exclusiva da classe do personagem.',
            },
            {
              step: '02',
              title: 'Segunda e Terça',
              desc: 'Escolha livre nas Frentes 1 e 2; pode repetir.',
            },
            {
              step: '03',
              title: 'Extra de Sexta',
              desc: 'Opcional. Dose dupla Seg+Ter bloqueia repetição.',
            },
            {
              step: '04',
              title: 'Esportes',
              desc: 'Sábados e domingos, opcional e livre.',
            },
          ].map((item, idx) => (
            <div
              key={item.step}
              className={`px-5 py-4 ${
                idx < 2 ? 'sm:border-b lg:border-b-0 sm:border-hairline' : ''
              } ${idx % 2 === 0 ? 'sm:border-r lg:border-r-0 sm:border-hairline' : ''}`}
            >
              <div className="flex items-baseline gap-2">
                <span className="font-mono text-[11px] font-semibold text-gold tabular-nums">
                  {item.step}
                </span>
                <h3 className="font-display text-lg font-semibold text-ink leading-tight">
                  {item.title}
                </h3>
              </div>
              <p className="mt-1 text-xs text-sepia leading-relaxed pl-[22px]">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-8">
        {subView === 'builder' && (
          activeChar ? (
            <WeeklyBuilder
              key={`${activeChar.id}_${JSON.stringify(activeChar.itinerary)}`}
              characters={characters}
              character={activeChar}
              courses={courses}
              onSelectCharacterId={onSelectCharacterId}
              onSave={onSaveCharacterItinerary}
            />
          ) : (
            <div className="nouveau-frame rounded-sm p-10 text-center">
              <p className="text-sm text-sepia">
                Crie um personagem na guia Personagens para montar seu itinerário.
              </p>
            </div>
          )
        )}

        {subView === 'matrix' && (
          <CourseMatrixView characters={characters} courses={courses} />
        )}

        {subView === 'catalog' && (
          <CourseCatalogManager
            courses={courses}
            onSaveCourse={onSaveCourse}
            onDeleteCourse={onDeleteCourse}
          />
        )}
      </div>
    </section>
  );
}

function WeeklyBuilder({
  characters,
  character,
  courses,
  onSelectCharacterId,
  onSave,
}: {
  characters: Character[];
  character: Character;
  courses: Course[];
  onSelectCharacterId: (id: string) => void;
  onSave: (characterId: string, nextItinerary: CharacterItinerary) => Promise<void>;
}) {
  const [draft, setDraft] = useState<CharacterItinerary>(character.itinerary);
  const [copied, setCopied] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const meta = CLASS_META[character.academyClass];
  const mandatoryOptions = courses.filter(
    (c) => c.category === 'mandatory' && c.academyClass === character.academyClass
  );
  const electiveOptions = courses.filter((c) => c.category === 'elective');
  const sportOptions = courses.filter((c) => c.category === 'sport');

  const validation = validateItinerary(character.academyClass, draft, courses);
  const blockedFriday = getBlockedFridayCourse(draft);

  const summaryText = formatNotionItinerarySummary({
    name: character.name,
    room: character.room,
    itinerary: draft,
  });

  const handleSave = async () => {
    if (!validation.valid) return;
    await onSave(character.id, draft);
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2400);
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // clipboard fallback silently ignored
    }
  };

  const handleSelectMondayOrTuesday = (slot: 'monday' | 'tuesday', value: string) => {
    const next = { ...draft, [slot]: value };
    const nextBlocked = getBlockedFridayCourse(next);
    if (
      nextBlocked &&
      next.fridayExtra &&
      next.fridayExtra.toLowerCase() === nextBlocked.toLowerCase()
    ) {
      next.fridayExtra = '';
    }
    setDraft(next);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px] gap-6 items-start">
      {/* Single Unified Academic Agenda Sheet */}
      <div className="nouveau-frame rounded-sm overflow-hidden">
        {/* Sheet Header Band: Character Selector */}
        <div className="bg-sand/65 border-b border-hairline px-5 sm:px-7 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <ClassEmblem academyClass={character.academyClass} className="w-7 h-7 shrink-0" />
            <div className="min-w-0 flex-1">
              <label
                htmlFor="itinerary-char-select"
                className="block text-[11px] font-medium text-sepia"
              >
                Grade semanal de
              </label>
              <select
                id="itinerary-char-select"
                value={character.id}
                onChange={(e) => onSelectCharacterId(e.target.value)}
                className="mt-0.5 w-full max-w-md font-display text-xl sm:text-[1.75rem] leading-tight font-semibold text-ink bg-transparent border-b border-hairline focus:border-gold focus:outline-none pr-6 cursor-pointer"
              >
                {characters.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.room})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <p className="text-xs font-mono text-sepia shrink-0 tabular-nums">
            {meta.label} · {character.room} · {character.playerName}
          </p>
        </div>

        {/* Structured Schedule Rows (zero floating boxes) */}
        <div className="divide-y divide-hairline px-5 sm:px-7">
          {/* Obrigatório */}
          <div className="py-4 sm:py-5 grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-2 sm:gap-6 items-center">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.primaryColor }}
                  aria-hidden="true"
                />
                <label
                  htmlFor="slot-mandatory"
                  className="font-display text-xl font-semibold text-ink leading-tight"
                >
                  Obrigatório
                </label>
              </div>
              <p className="mt-0.5 pl-4 text-[11px] text-sepia">
                Exclusivo da classe {meta.label}
              </p>
            </div>
            <select
              id="slot-mandatory"
              value={draft.mandatory}
              onChange={(e) => setDraft({ ...draft, mandatory: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink cursor-pointer"
            >
              <option value="">Selecione uma disciplina obrigatória...</option>
              {mandatoryOptions.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Segunda-feira */}
          <div className="py-4 sm:py-5 grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-2 sm:gap-6 items-center">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.primaryColor }}
                  aria-hidden="true"
                />
                <label
                  htmlFor="slot-monday"
                  className="font-display text-xl font-semibold text-ink leading-tight"
                >
                  Segunda-feira
                </label>
              </div>
              <p className="mt-0.5 pl-4 text-[11px] text-sepia">Frente 1 · Livre</p>
            </div>
            <select
              id="slot-monday"
              value={draft.monday}
              onChange={(e) => handleSelectMondayOrTuesday('monday', e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink cursor-pointer"
            >
              <option value="">Selecione uma matéria...</option>
              {electiveOptions.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Terça-feira */}
          <div className="py-4 sm:py-5 grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-2 sm:gap-6 items-center">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.primaryColor }}
                  aria-hidden="true"
                />
                <label
                  htmlFor="slot-tuesday"
                  className="font-display text-xl font-semibold text-ink leading-tight"
                >
                  Terça-feira
                </label>
              </div>
              <p className="mt-0.5 pl-4 text-[11px] text-sepia">Frente 2 · Livre</p>
            </div>
            <select
              id="slot-tuesday"
              value={draft.tuesday}
              onChange={(e) => handleSelectMondayOrTuesday('tuesday', e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink cursor-pointer"
            >
              <option value="">Selecione uma matéria...</option>
              {electiveOptions.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Sexta-feira (Extra) */}
          <div className="py-4 sm:py-5 grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-2 sm:gap-6 items-start">
            <div className="sm:pt-1.5">
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full shrink-0 bg-gold"
                  aria-hidden="true"
                />
                <label
                  htmlFor="slot-friday"
                  className="font-display text-xl font-semibold text-ink leading-tight"
                >
                  Sexta-feira (Extra)
                </label>
              </div>
              <p className="mt-0.5 pl-4 text-[11px] text-sepia">Opcional · Frente 1 ou 2</p>
            </div>
            <div>
              <select
                id="slot-friday"
                value={draft.fridayExtra}
                onChange={(e) => setDraft({ ...draft, fridayExtra: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink cursor-pointer"
              >
                <option value="">Nenhum (opcional)</option>
                {electiveOptions.map((c) => {
                  const isBlocked =
                    blockedFriday !== null &&
                    c.name.toLowerCase() === blockedFriday.toLowerCase();
                  return (
                    <option key={c.id} value={c.name} disabled={isBlocked}>
                      {c.name}
                      {isBlocked ? ' (Bloqueado: dose dupla Seg/Ter)' : ''}
                    </option>
                  );
                })}
              </select>
              {blockedFriday && (
                <p className="mt-2 text-xs text-gold-dark leading-relaxed">
                  <strong>Regra ativa:</strong> como {blockedFriday} já foi escolhida na Segunda e na Terça, ela não pode ser repetida na Sexta Extra.
                </p>
              )}
            </div>
          </div>

          {/* Esportes */}
          <div className="py-4 sm:py-5 grid grid-cols-1 sm:grid-cols-[210px_1fr] gap-2 sm:gap-6 items-center">
            <div>
              <div className="flex items-center gap-2">
                <span
                  className="w-2 h-2 rounded-full shrink-0 bg-sepia/70"
                  aria-hidden="true"
                />
                <label
                  htmlFor="slot-sports"
                  className="font-display text-xl font-semibold text-ink leading-tight"
                >
                  Esportes
                </label>
              </div>
              <p className="mt-0.5 pl-4 text-[11px] text-sepia">Sábados e domingos · Opcional</p>
            </div>
            <select
              id="slot-sports"
              value={draft.sports}
              onChange={(e) => setDraft({ ...draft, sports: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink cursor-pointer"
            >
              <option value="">Nenhum esporte</option>
              {sportOptions.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Integrated Weekly Timetable Strip */}
        <div className="border-t border-hairline bg-parchment/70">
          <div className="px-5 sm:px-7 py-2.5 border-b border-hairline/70 flex items-center justify-between">
            <h3 className="text-[11px] font-semibold tracking-wide uppercase text-sepia">
              Panorama da semana
            </h3>
            <span className="text-[11px] text-sepia">
              {validation.hasDoubleLoad
                ? `Carga dupla em ${validation.blockedFridayCourse}`
                : 'Frentes distintas'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-hairline/80">
            <TimelineSlot
              day="Seg"
              label="Frente 1"
              subject={draft.monday || 'Livre'}
              accent={meta.primaryColor}
              muted={!draft.monday}
            />
            <TimelineSlot
              day="Ter"
              label="Frente 2"
              subject={draft.tuesday || 'Livre'}
              accent={meta.primaryColor}
              muted={!draft.tuesday}
            />
            <TimelineSlot
              day="Qua–Qui"
              label="Obrigatório"
              subject={draft.mandatory || 'Pendente'}
              accent={meta.primaryColor}
              muted={!draft.mandatory}
            />
            <TimelineSlot
              day="Sex"
              label="Extra"
              subject={draft.fridayExtra || 'Opcional'}
              accent="#9b7432"
              muted={!draft.fridayExtra}
            />
            <TimelineSlot
              day="Sáb–Dom"
              label="Esporte"
              subject={draft.sports || 'Nenhum'}
              accent="#6a5a4b"
              muted={!draft.sports}
            />
          </div>
        </div>

        {/* Validation Errors */}
        {validation.errors.length > 0 && (
          <div
            role="alert"
            className="px-5 sm:px-7 py-3.5 bg-[#f9ecec] border-t border-[#c98f8f] text-xs text-[#7a2323] space-y-1"
          >
            {validation.errors.map((err, i) => (
              <p key={i} className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{err}</span>
              </p>
            ))}
          </div>
        )}

        {/* Action Footer */}
        <div className="border-t border-hairline px-5 sm:px-7 py-4 bg-ivory flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-sepia">
            {validation.valid
              ? 'Grade pronta para salvar.'
              : 'Corrija os campos indicados acima antes de salvar.'}
          </p>
          <button
            type="button"
            onClick={handleSave}
            disabled={!validation.valid}
            className="px-5 py-2.5 text-xs font-medium text-ivory bg-gold hover:bg-gold-dark disabled:opacity-45 rounded-sm transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            {savedToast ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Grade salva!</span>
              </>
            ) : (
              <>
                <Save className="w-4 h-4" aria-hidden="true" />
                <span>Salvar itinerário</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Notion Summary Sidebar */}
      <aside className="nouveau-frame rounded-sm overflow-hidden lg:sticky lg:top-24">
        <div className="bg-sand/65 px-5 py-4 border-b border-hairline flex items-center justify-between gap-2">
          <h3 className="font-display text-2xl font-semibold text-ink leading-tight">
            Resumo para Notion
          </h3>
          <BookOpen className="w-4 h-4 text-gold shrink-0" aria-hidden="true" />
        </div>
        <div className="p-5">
          <p className="text-xs text-sepia leading-relaxed">
            Pronto para colar no Notion ou Discord.
          </p>
          <pre className="mt-3.5 p-4 bg-parchment border border-hairline/80 rounded-sm text-xs font-mono text-ink whitespace-pre-wrap leading-relaxed">
            {summaryText}
          </pre>
          <button
            type="button"
            onClick={handleCopySummary}
            className="mt-4 w-full py-2.5 px-4 text-xs font-medium text-ink bg-sand hover:bg-sand-deep border border-hairline rounded-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
                <span>Copiado!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-gold" aria-hidden="true" />
                <span>Copiar resumo</span>
              </>
            )}
          </button>
        </div>
      </aside>
    </div>
  );
}

function TimelineSlot({
  day,
  label,
  subject,
  accent,
  muted = false,
}: {
  day: string;
  label: string;
  subject: string;
  accent: string;
  muted?: boolean;
}) {
  return (
    <div className="px-4 py-3.5 min-w-0">
      <div className="flex items-center gap-1.5">
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: muted ? '#c8b99e' : accent }}
          aria-hidden="true"
        />
        <span className="font-mono text-[10px] font-semibold text-ink tabular-nums whitespace-nowrap">
          {day}
        </span>
      </div>
      <p className="mt-0.5 pl-3 text-[10px] text-sepia leading-tight">
        {label}
      </p>
      <p
        className={`mt-1.5 pl-3 text-xs leading-snug ${
          muted ? 'text-sepia italic' : 'text-ink font-medium'
        }`}
      >
        {subject}
      </p>
    </div>
  );
}

function CourseMatrixView({
  characters,
  courses,
}: {
  characters: Character[];
  courses: Course[];
}) {
  const sections = useMemo(() => {
    const mandatory = courses.filter((c) => c.category === 'mandatory');
    const elective = courses.filter((c) => c.category === 'elective');
    const sport = courses.filter((c) => c.category === 'sport');
    return { mandatory, elective, sport };
  }, [courses]);

  const getStudentsInElective = (courseName: string) => {
    const lower = courseName.toLowerCase();
    return characters
      .map((c) => {
        const slots: string[] = [];
        if (c.itinerary.monday.toLowerCase() === lower) slots.push('Seg');
        if (c.itinerary.tuesday.toLowerCase() === lower) slots.push('Ter');
        if (c.itinerary.fridayExtra.toLowerCase() === lower) slots.push('Sex');
        return slots.length > 0 ? { char: c, slots } : null;
      })
      .filter((x): x is { char: Character; slots: string[] } => x !== null);
  };

  return (
    <div className="space-y-8">
      {/* Compact Overview Line */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sepia font-mono tabular-nums">
        <span>
          <strong className="text-ink">{sections.mandatory.length}</strong> obrigatórias
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong className="text-ink">{sections.elective.length}</strong> frentes livres
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong className="text-ink">{sections.sport.length}</strong> esportes
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <strong className="text-ink">{characters.length}</strong> alunos registrados
        </span>
      </div>

      {/* Mandatory Ledger */}
      <div className="nouveau-frame rounded-sm overflow-hidden">
        <div className="bg-sand/65 px-5 sm:px-6 py-4 border-b border-hairline flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-2xl font-semibold text-ink">
            Obrigatórios por Classe
          </h3>
          <span className="text-xs text-sepia">Exclusivo de cada classe</span>
        </div>

        <div className="divide-y divide-hairline">
          {sections.mandatory.map((course) => {
            const enrolled = characters.filter(
              (c) => c.itinerary.mandatory.toLowerCase() === course.name.toLowerCase()
            );
            const cls = course.academyClass === 'ALL' ? 'SOLAR' : course.academyClass;
            const meta = CLASS_META[cls];
            return (
              <div
                key={course.id}
                className="px-5 sm:px-6 py-4 grid grid-cols-1 md:grid-cols-[260px_1fr_72px] gap-3 md:gap-6 items-start hover:bg-parchment/55 transition-colors"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <ClassEmblem academyClass={cls} className="w-4 h-4 shrink-0 mt-1" />
                  <div className="min-w-0">
                    <h4 className="font-display text-xl font-semibold text-ink leading-tight">
                      {course.name}
                    </h4>
                    <p className="text-[11px] font-medium" style={{ color: meta.primaryColor }}>
                      {meta.label}
                    </p>
                    {course.description && (
                      <p className="mt-1 text-xs text-sepia leading-relaxed">
                        {course.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="text-xs text-ink md:pt-1">
                  {enrolled.length === 0 ? (
                    <span className="text-sepia italic">Nenhum aluno inscrito</span>
                  ) : (
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                      {enrolled.map((c) => (
                        <span key={c.id} className="inline-flex items-baseline gap-1.5">
                          <span className="font-medium text-ink">{c.name}</span>
                          <span className="font-mono text-[11px] text-sepia tabular-nums">
                            {c.room}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="md:text-right md:pt-1 font-mono tabular-nums text-xs text-sepia">
                  <span className="text-base font-semibold text-ink">{enrolled.length}</span>{' '}
                  <span className="text-[10px]">
                    {enrolled.length === 1 ? 'aluno' : 'alunos'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Electives Ledger */}
      <div className="nouveau-frame rounded-sm overflow-hidden">
        <div className="bg-sand/65 px-5 sm:px-6 py-4 border-b border-hairline flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-2xl font-semibold text-ink">
            Frentes Livres
          </h3>
          <span className="text-xs text-sepia">Segunda, Terça e Sexta Extra</span>
        </div>

        <div className="divide-y divide-hairline">
          {sections.elective.map((course) => {
            const enrolled = getStudentsInElective(course.name);
            return (
              <div
                key={course.id}
                className="px-5 sm:px-6 py-4 grid grid-cols-1 md:grid-cols-[260px_1fr_72px] gap-3 md:gap-6 items-start hover:bg-parchment/55 transition-colors"
              >
                <div className="min-w-0">
                  <h4 className="font-display text-xl font-semibold text-ink leading-tight">
                    {course.name}
                  </h4>
                  {course.description && (
                    <p className="mt-1 text-xs text-sepia leading-relaxed">
                      {course.description}
                    </p>
                  )}
                </div>

                <div className="text-xs text-ink md:pt-1">
                  {enrolled.length === 0 ? (
                    <span className="text-sepia italic">Nenhum aluno inscrito</span>
                  ) : (
                    <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                      {enrolled.map(({ char, slots }) => (
                        <span key={char.id} className="inline-flex items-baseline gap-1.5">
                          <span className="font-medium text-ink">{char.name}</span>
                          <span className="font-mono text-[10px] text-gold-dark tabular-nums">
                            {slots.join(' + ')}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="md:text-right md:pt-1 font-mono tabular-nums text-xs text-sepia">
                  <span className="text-base font-semibold text-ink">{enrolled.length}</span>{' '}
                  <span className="text-[10px]">
                    {enrolled.length === 1 ? 'aluno' : 'alunos'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Sports Ledger */}
      <div className="nouveau-frame rounded-sm overflow-hidden">
        <div className="bg-sand/65 px-5 sm:px-6 py-4 border-b border-hairline flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-display text-2xl font-semibold text-ink">
            Esportes
          </h3>
          <span className="text-xs text-sepia">Sábados e Domingos · Opcional</span>
        </div>

        <div className="divide-y divide-hairline">
          {sections.sport.map((course) => {
            const enrolled = characters.filter(
              (c) => c.itinerary.sports.toLowerCase() === course.name.toLowerCase()
            );
            return (
              <div
                key={course.id}
                className="px-5 sm:px-6 py-4 grid grid-cols-1 md:grid-cols-[260px_1fr_72px] gap-3 md:gap-6 items-start hover:bg-parchment/55 transition-colors"
              >
                <div className="min-w-0">
                  <h4 className="font-display text-xl font-semibold text-ink leading-tight">
                    {course.name}
                  </h4>
                  {course.description && (
                    <p className="mt-1 text-xs text-sepia leading-relaxed">
                      {course.description}
                    </p>
                  )}
                </div>

                <div className="text-xs text-ink md:pt-1">
                  {enrolled.length === 0 ? (
                    <span className="text-sepia italic">Nenhum aluno inscrito</span>
                  ) : (
                    <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                      {enrolled.map((c) => (
                        <span key={c.id} className="inline-flex items-baseline gap-1.5">
                          <span className="font-medium text-ink">{c.name}</span>
                          <span className="font-mono text-[11px] text-sepia tabular-nums">
                            {c.room}
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="md:text-right md:pt-1 font-mono tabular-nums text-xs text-sepia">
                  <span className="text-base font-semibold text-ink">{enrolled.length}</span>{' '}
                  <span className="text-[10px]">
                    {enrolled.length === 1 ? 'aluno' : 'alunos'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CourseCatalogManager({
  courses,
  onSaveCourse,
  onDeleteCourse,
}: {
  courses: Course[];
  onSaveCourse: (course: Course) => Promise<void>;
  onDeleteCourse: (courseId: string) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<CourseCategory>('elective');
  const [academyClass, setAcademyClass] = useState<AcademyClass | 'ALL'>('ALL');
  const [description, setDescription] = useState('');
  const [formError, setFormError] = useState('');

  const grouped = useMemo(
    () => [
      {
        key: 'mandatory' as CourseCategory,
        title: 'Obrigatórios por Classe',
        items: courses.filter((c) => c.category === 'mandatory'),
      },
      {
        key: 'elective' as CourseCategory,
        title: 'Frentes Livres (Segunda, Terça e Extra)',
        items: courses.filter((c) => c.category === 'elective'),
      },
      {
        key: 'sport' as CourseCategory,
        title: 'Esportes (Sábados e Domingos)',
        items: courses.filter((c) => c.category === 'sport'),
      },
    ],
    [courses]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setFormError('Informe o nome da disciplina.');
      return;
    }
    setFormError('');
    const effectiveClass =
      category === 'mandatory' && academyClass === 'ALL'
        ? 'SOLAR'
        : category === 'mandatory'
        ? academyClass
        : 'ALL';
    const daySlot =
      category === 'mandatory'
        ? `Obrigatório ${CLASS_META[effectiveClass === 'ALL' ? 'SOLAR' : effectiveClass].label}`
        : category === 'sport'
        ? 'Sábados e Domingos'
        : 'Frente 1 (Seg) · Frente 2 (Ter)';

    await onSaveCourse({
      id: generateSafeId('crs'),
      name: name.trim(),
      category,
      academyClass: effectiveClass,
      daySlot,
      description: description.trim(),
      visibility: 'public',
      ownerId: 'local_user',
    });

    setName('');
    setDescription('');
  };

  return (
    <div className="nouveau-frame rounded-sm overflow-hidden flex flex-col lg:flex-row">
      {/* Left Integrated Creation Column */}
      <form
        onSubmit={handleAdd}
        className="lg:w-[320px] shrink-0 bg-sand/40 border-b lg:border-b-0 lg:border-r border-hairline p-5 sm:p-6 space-y-4"
      >
        <div className="pb-3 border-b border-hairline">
          <h3 className="font-display text-2xl font-semibold text-ink">
            Adicionar disciplina
          </h3>
          <p className="mt-0.5 text-xs text-sepia">
            Novas matérias aparecem na grade semanal imediatamente.
          </p>
        </div>

        <div>
          <label htmlFor="new-course-name" className="block text-xs font-semibold text-ink mb-1">
            Nome da disciplina
          </label>
          <input
            id="new-course-name"
            type="text"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Ex.: Alquimia de Vidro"
            className="w-full px-3 py-2 text-sm bg-ivory border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink"
          />
        </div>

        <div>
          <label htmlFor="new-course-category" className="block text-xs font-semibold text-ink mb-1">
            Categoria
          </label>
          <select
            id="new-course-category"
            value={category}
            onChange={(e) => {
              const cat = e.target.value as CourseCategory;
              setCategory(cat);
              if (cat === 'mandatory' && academyClass === 'ALL') setAcademyClass('SOLAR');
              if (cat !== 'mandatory') setAcademyClass('ALL');
            }}
            className="w-full px-3 py-2 text-sm bg-ivory border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink cursor-pointer"
          >
            <option value="mandatory">Obrigatório (por classe)</option>
            <option value="elective">Frente 1 / 2 (Livre)</option>
            <option value="sport">Esporte (Sáb/Dom)</option>
          </select>
        </div>

        {category === 'mandatory' && (
          <div>
            <label htmlFor="new-course-class" className="block text-xs font-semibold text-ink mb-1">
              Classe exclusiva
            </label>
            <select
              id="new-course-class"
              value={academyClass === 'ALL' ? 'SOLAR' : academyClass}
              onChange={(e) => setAcademyClass(e.target.value as AcademyClass)}
              className="w-full px-3 py-2 text-sm bg-ivory border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink cursor-pointer"
            >
              {CLASS_ORDER.map((c) => (
                <option key={c} value={c}>
                  {CLASS_META[c].label}
                </option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label htmlFor="new-course-desc" className="block text-xs font-semibold text-ink mb-1">
            Descrição breve
          </label>
          <textarea
            id="new-course-desc"
            rows={2}
            maxLength={400}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-ivory border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink resize-y"
          />
        </div>

        {formError && (
          <p role="alert" className="text-xs text-[#8f2f2f]">
            {formError}
          </p>
        )}

        <button
          type="submit"
          className="w-full py-2.5 px-4 text-xs font-medium text-ivory bg-gold hover:bg-gold-dark rounded-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Adicionar ao catálogo</span>
        </button>
      </form>

      {/* Right Grouped Editorial Ledger */}
      <div className="flex-1 min-w-0 divide-y divide-hairline">
        {grouped.map((group) => (
          <div key={group.key}>
            <div className="bg-sand/55 px-5 sm:px-6 py-3 border-b border-hairline flex items-baseline justify-between gap-2">
              <h4 className="font-display text-xl font-semibold text-ink">
                {group.title}
              </h4>
              <span className="font-mono text-[11px] text-sepia tabular-nums">
                {group.items.length}
              </span>
            </div>

            {group.items.length === 0 ? (
              <p className="px-5 sm:px-6 py-4 text-xs text-sepia italic">
                Nenhuma disciplina nesta categoria.
              </p>
            ) : (
              <ul className="divide-y divide-hairline/75">
                {group.items.map((course) => {
                  const cls =
                    course.academyClass === 'ALL' ? null : CLASS_META[course.academyClass];
                  return (
                    <li
                      key={course.id}
                      className="px-5 sm:px-6 py-3.5 flex items-start justify-between gap-4 hover:bg-parchment/55 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-sm font-semibold text-ink">
                            {course.name}
                          </span>
                          {cls && (
                            <span
                              className="text-[11px] font-medium"
                              style={{ color: cls.primaryColor }}
                            >
                              · {cls.label}
                            </span>
                          )}
                        </div>
                        {course.description && (
                          <p className="mt-0.5 text-xs text-sepia leading-relaxed">
                            {course.description}
                          </p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteCourse(course.id)}
                        aria-label={`Remover disciplina ${course.name}`}
                        className="p-1.5 text-sepia hover:text-[#8f2f2f] transition-colors shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
