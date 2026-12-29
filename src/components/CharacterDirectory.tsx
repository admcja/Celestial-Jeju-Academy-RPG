import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { AcademyClass, Character } from '../types/academy';
import {
  CLASS_META,
  CLASS_ORDER,
  filterCharacters,
  getInitials,
  groupAndSortCharactersByClass,
} from '../utils/academyRules';
import { ClassEmblem, NouveauDivider } from './ArtNouveauOrnaments';

interface CharacterDirectoryProps {
  characters: Character[];
  resolvedAvatars: Record<string, string>;
  onSelectCharacter: (characterId: string) => void;
  onOpenNewCharacter: () => void;
}

export function CharacterDirectory({
  characters,
  resolvedAvatars,
  onSelectCharacter,
  onOpenNewCharacter,
}: CharacterDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<AcademyClass | 'ALL'>('ALL');

  const filtered = useMemo(
    () => filterCharacters(characters, searchQuery, classFilter),
    [characters, searchQuery, classFilter]
  );

  const grouped = useMemo(
    () => groupAndSortCharactersByClass(filtered),
    [filtered]
  );

  const visibleClasses = classFilter === 'ALL' ? CLASS_ORDER : [classFilter];

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-16">
      {/* Search & Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-sepia absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <label htmlFor="character-search" className="sr-only">
            Buscar personagem por nome, player ou sala
          </label>
          <input
            id="character-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nome do personagem, player ou sala..."
            className="w-full pl-10 pr-9 py-2.5 text-sm bg-ivory border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink placeholder:text-sepia/75"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Limpar busca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-sepia hover:text-ink cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Interactive class filter buttons */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-sand border border-hairline rounded-sm max-w-full">
            <button
              type="button"
              onClick={() => setClassFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                classFilter === 'ALL'
                  ? 'bg-ivory text-ink font-semibold border border-hairline/70'
                  : 'text-sepia hover:text-ink'
              }`}
            >
              Todas ({characters.length})
            </button>
            {CLASS_ORDER.map((cls) => {
              const count = characters.filter((c) => c.academyClass === cls).length;
              const active = classFilter === cls;
              return (
                <button
                  key={cls}
                  type="button"
                  onClick={() => setClassFilter(cls)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-ivory text-ink font-semibold border border-hairline/70'
                      : 'text-sepia hover:text-ink'
                  }`}
                >
                  {CLASS_META[cls].label} ({count})
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onOpenNewCharacter}
            className="px-4 py-2.5 text-xs font-medium text-ivory bg-gold hover:bg-gold-dark rounded-sm transition-colors flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Nova Ficha</span>
          </button>
        </div>
      </div>

      {/* Directory Header Summary */}
      <div className="mt-5 flex items-center justify-between text-xs text-sepia">
        <p>
          Exibindo <span className="font-mono font-medium text-ink tabular-nums">{filtered.length}</span>{' '}
          {filtered.length === 1 ? 'personagem' : 'personagens'} · Ordem alfabética por player
        </p>
      </div>

      {/* Class-Grouped Lists */}
      {filtered.length === 0 ? (
        <div className="mt-10 nouveau-frame rounded-sm p-10 text-center">
          <h2 className="font-display text-2xl font-semibold text-ink">
            Nenhum personagem encontrado
          </h2>
          <p className="mt-2 text-sm text-sepia max-w-md mx-auto">
            Tente outro nome, player ou sala — ou cadastre uma nova ficha no arquivo da academia.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setClassFilter('ALL');
              }}
              className="px-4 py-2 text-xs font-medium text-ink bg-sand hover:bg-sand-deep rounded-sm transition-colors cursor-pointer"
            >
              Limpar filtros
            </button>
            <button
              type="button"
              onClick={onOpenNewCharacter}
              className="px-4 py-2 text-xs font-medium text-ivory bg-gold hover:bg-gold-dark rounded-sm transition-colors cursor-pointer"
            >
              Criar primeira ficha
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-8 space-y-12">
          {visibleClasses.map((cls, index) => {
            const meta = CLASS_META[cls];
            const list = grouped[cls];
            if (classFilter === 'ALL' && list.length === 0) return null;

            return (
              <div key={cls}>
                {index > 0 && <NouveauDivider className="mb-10" />}

                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-hairline">
                  <div className="flex items-center gap-2.5">
                    <ClassEmblem academyClass={cls} className="w-5 h-5" />
                    <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
                      {cls}
                    </h2>
                    <span className="text-xs text-sepia hidden sm:inline">
                      · <span className="italic">{meta.subtitle}</span>
                    </span>
                  </div>
                  <p className="text-xs text-sepia font-mono tabular-nums">
                    {list.length} {list.length === 1 ? 'aluno' : 'alunos'}
                  </p>
                </div>

                {list.length === 0 ? (
                  <p className="mt-4 text-sm text-sepia">
                    Nenhum personagem cadastrado na classe {meta.label}.
                  </p>
                ) : (
                  <div className="mt-5 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {list.map((char) => (
                      <CharacterCard
                        key={char.id}
                        character={char}
                        avatarSrc={resolvedAvatars[char.id] || char.avatarUrl}
                        onClick={() => onSelectCharacter(char.id)}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function CharacterCard({
  character,
  avatarSrc,
  onClick,
}: {
  character: Character;
  avatarSrc: string;
  onClick: () => void;
}) {
  const [imgError, setImgError] = useState(false);
  const meta = CLASS_META[character.academyClass];
  const hasPhoto = Boolean(avatarSrc) && !imgError;

  return (
    <button
      type="button"
      onClick={onClick}
      className="group w-full text-left nouveau-frame hover:border-gold rounded-sm p-3.5 transition-all duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold cursor-pointer flex items-stretch gap-3.5 min-h-[96px]"
    >
      {/* Left-aligned character portrait icon */}
      <div
        className="w-[68px] h-[68px] shrink-0 rounded-sm overflow-hidden border border-hairline flex items-center justify-center self-center"
        style={{ backgroundColor: meta.softBg }}
      >
        {hasPhoto ? (
          <img
            src={avatarSrc}
            alt={`Retrato de ${character.name}`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover object-top"
          />
        ) : (
          <div className="flex flex-col items-center justify-center gap-0.5">
            <span
              className="font-display text-xl font-semibold leading-none"
              style={{ color: meta.primaryColor }}
            >
              {getInitials(character.name)}
            </span>
            <ClassEmblem academyClass={character.academyClass} className="w-3.5 h-3.5 opacity-80" />
          </div>
        )}
      </div>

      {/* Right side: Name at top, Room underneath, Player anchored bottom-right */}
      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
        <div className="min-w-0">
          <h3 className="font-display text-[1.35rem] leading-tight font-semibold text-ink group-hover:text-gold transition-colors truncate">
            {character.name}
          </h3>
          <p className="mt-1 text-xs font-mono text-sepia tabular-nums">
            {character.room}
            <span className="mx-1.5 opacity-50" aria-hidden="true">·</span>
            <span className="font-sans">{meta.label}</span>
          </p>
        </div>

        <p className="text-[11px] text-sepia text-right truncate mt-2">
          Player: <span className="font-medium text-ink">{character.playerName}</span>
        </p>
      </div>
    </button>
  );
}
