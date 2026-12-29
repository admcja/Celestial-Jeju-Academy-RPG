import { useState } from 'react';
import { Minus, Plus, Trash2, UserPlus } from 'lucide-react';
import type { AcademyClass, Character, RoomAdjustment, RoomCode } from '../types/academy';
import {
  CLASS_META,
  CLASS_ORDER,
  computeClassroomDistribution,
  getRoomsForClass,
} from '../utils/academyRules';
import { ClassEmblem, NouveauDivider } from './ArtNouveauOrnaments';

interface ClassroomChartsProps {
  characters: Character[];
  roomAdjustments: Partial<Record<RoomCode, RoomAdjustment>>;
  onMoveCharacterRoom: (characterId: string, nextRoom: RoomCode) => Promise<void>;
  onUpdateRoomAdjustment: (adjustment: RoomAdjustment) => Promise<void>;
  onOpenCharacter: (characterId: string) => void;
}

export function ClassroomCharts({
  characters,
  roomAdjustments,
  onMoveCharacterRoom,
  onUpdateRoomAdjustment,
  onOpenCharacter,
}: ClassroomChartsProps) {
  const [selectedClass, setSelectedClass] = useState<AcademyClass | 'ALL'>('ALL');

  const classesToRender = selectedClass === 'ALL' ? CLASS_ORDER : [selectedClass];

  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-16">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-hairline">
        <h2 className="font-display text-3xl sm:text-4xl font-semibold text-ink">
          Distribuição das Salas
        </h2>

        <div className="flex items-center gap-1 p-1 bg-sand border border-hairline rounded-sm overflow-x-auto max-w-full shrink-0">
          <button
            type="button"
            onClick={() => setSelectedClass('ALL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap cursor-pointer ${
              selectedClass === 'ALL'
                ? 'bg-ivory text-ink font-semibold border border-hairline/70'
                : 'text-sepia hover:text-ink'
            }`}
          >
            Todas (4)
          </button>
          {CLASS_ORDER.map((cls) => (
            <button
              key={cls}
              type="button"
              onClick={() => setSelectedClass(cls)}
              className={`px-3 py-1.5 text-xs font-medium rounded-sm whitespace-nowrap cursor-pointer ${
                selectedClass === cls
                  ? 'bg-ivory text-ink font-semibold border border-hairline/70'
                  : 'text-sepia hover:text-ink'
              }`}
            >
              {CLASS_META[cls].label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 space-y-12">
        {classesToRender.map((cls, index) => (
          <div key={cls}>
            {index > 0 && <NouveauDivider className="mb-10" />}
            <ClassPieCard
              academyClass={cls}
              characters={characters}
              roomAdjustments={roomAdjustments}
              onMoveCharacterRoom={onMoveCharacterRoom}
              onUpdateRoomAdjustment={onUpdateRoomAdjustment}
              onOpenCharacter={onOpenCharacter}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

function ClassPieCard({
  academyClass,
  characters,
  roomAdjustments,
  onMoveCharacterRoom,
  onUpdateRoomAdjustment,
  onOpenCharacter,
}: {
  academyClass: AcademyClass;
  characters: Character[];
  roomAdjustments: Partial<Record<RoomCode, RoomAdjustment>>;
  onMoveCharacterRoom: (characterId: string, nextRoom: RoomCode) => Promise<void>;
  onUpdateRoomAdjustment: (adjustment: RoomAdjustment) => Promise<void>;
  onOpenCharacter: (characterId: string) => void;
}) {
  const [hoveredRoom, setHoveredRoom] = useState<RoomCode | null>(null);
  const [newNameByRoom, setNewNameByRoom] = useState<Record<string, string>>({});

  const meta = CLASS_META[academyClass];
  const rooms = getRoomsForClass(academyClass);
  const distribution = computeClassroomDistribution(academyClass, characters, roomAdjustments, 120, 120, 96);
  const activeSlice = hoveredRoom
    ? distribution.slices.find((s) => s.room === hoveredRoom) ?? null
    : null;

  const getOrInitAdjustment = (room: RoomCode): RoomAdjustment => {
    const existing = roomAdjustments[room];
    return {
      roomId: room,
      academyClass,
      extraCount: existing ? existing.extraCount : 0,
      extraNames: existing ? [...existing.extraNames] : [],
      visibility: 'public',
    };
  };

  const handleAdjustExtraCount = async (room: RoomCode, delta: number) => {
    const current = getOrInitAdjustment(room);
    const minByNames = current.extraNames.length;
    const nextCount = Math.max(minByNames, Math.min(200, current.extraCount + delta));
    await onUpdateRoomAdjustment({
      ...current,
      extraCount: nextCount,
    });
  };

  const handleAddExtraName = async (room: RoomCode) => {
    const name = (newNameByRoom[room] || '').trim();
    if (!name) return;
    const current = getOrInitAdjustment(room);
    if (current.extraNames.length >= 40) return;
    const nextNames = [...current.extraNames, name.slice(0, 60)];
    await onUpdateRoomAdjustment({
      ...current,
      extraNames: nextNames,
      extraCount: Math.max(current.extraCount, nextNames.length),
    });
    setNewNameByRoom((prev) => ({ ...prev, [room]: '' }));
  };

  const handleRemoveExtraName = async (room: RoomCode, idx: number) => {
    const current = getOrInitAdjustment(room);
    const nextNames = current.extraNames.filter((_, i) => i !== idx);
    const nextCount = Math.max(nextNames.length, current.extraCount - 1);
    await onUpdateRoomAdjustment({
      ...current,
      extraNames: nextNames,
      extraCount: nextCount,
    });
  };

  return (
    <article className="nouveau-frame rounded-sm p-5 sm:p-7">
      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-hairline">
        <div className="flex items-center gap-2.5">
          <ClassEmblem academyClass={academyClass} className="w-5 h-5" />
          <h3 className="font-display text-3xl font-semibold text-ink">{academyClass}</h3>
          <span className="text-xs font-mono text-sepia">
            {rooms.join(' · ')}
          </span>
        </div>
        <p className="text-sm font-mono text-ink tabular-nums">
          Total: <strong>{distribution.totalStudents}</strong>{' '}
          <span className="font-sans text-xs text-sepia">
            {distribution.totalStudents === 1 ? 'estudante' : 'estudantes'}
          </span>
        </p>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-8 items-start">
        {/* Editable Interactive SVG Pie Chart */}
        <div className="flex flex-col items-center">
          <div className="relative w-[240px] h-[240px]">
            <svg
              viewBox="0 0 240 240"
              className="w-full h-full overflow-visible"
              role="img"
              aria-label={`Gráfico de pizza da classe ${meta.label}: ${distribution.slices
                .map((s) => `${s.room} com ${s.totalCount} estudantes (${Math.round(s.percentage)}%)`)
                .join(', ')}`}
            >
              {/* Delicate Art Nouveau outer hairline ring */}
              <circle
                cx="120"
                cy="120"
                r="104"
                fill="none"
                stroke="#d7c8af"
                strokeWidth="1"
              />

              {distribution.totalStudents === 0 ? (
                <circle cx="120" cy="120" r="96" fill="#efe6d5" stroke="#d7c8af" strokeWidth="1" />
              ) : (
                distribution.slices.map((slice) => {
                  if (!slice.svgPath) return null;
                  const isHovered = hoveredRoom === slice.room;
                  return (
                    <g
                      key={slice.room}
                      onMouseEnter={() => setHoveredRoom(slice.room)}
                      onMouseLeave={() => setHoveredRoom(null)}
                      onFocus={() => setHoveredRoom(slice.room)}
                      onBlur={() => setHoveredRoom(null)}
                      tabIndex={0}
                      className="cursor-pointer focus:outline-none"
                    >
                      <path
                        d={slice.svgPath}
                        fill={slice.color}
                        stroke="#fdfbf6"
                        strokeWidth={isHovered ? 3 : 2}
                        className="transition-all duration-150"
                        style={{
                          transformOrigin: '120px 120px',
                          transform: isHovered ? 'scale(1.035)' : 'scale(1)',
                        }}
                      />
                      {slice.percentage >= 10 && (
                        <text
                          x={slice.labelX}
                          y={slice.labelY}
                          textAnchor="middle"
                          dominantBaseline="central"
                          className="fill-[#fdfbf6] font-mono text-[12px] font-semibold pointer-events-none select-none tabular-nums"
                        >
                          {slice.totalCount}
                        </text>
                      )}
                    </g>
                  );
                })
              )}

              {/* Subtle inner cream medallion */}
              <circle cx="120" cy="120" r="34" fill="#fdfbf6" stroke="#d7c8af" strokeWidth="1" />
              <text
                x="120"
                y="114"
                textAnchor="middle"
                className="fill-[#2b231d] font-mono text-[16px] font-semibold tabular-nums"
              >
                {activeSlice ? activeSlice.totalCount : distribution.totalStudents}
              </text>
              <text
                x="120"
                y="131"
                textAnchor="middle"
                className="fill-[#6a5a4b] font-sans text-[9px] font-medium"
              >
                {activeSlice ? activeSlice.room : 'ALUNOS'}
              </text>
            </svg>
          </div>

          {/* Crisp Legend */}
          <div className="mt-5 w-full space-y-1.5 text-xs">
            {distribution.slices.map((slice) => (
              <div
                key={slice.room}
                onMouseEnter={() => setHoveredRoom(slice.room)}
                onMouseLeave={() => setHoveredRoom(null)}
                className={`flex items-center justify-between px-3 py-1.5 rounded-sm transition-colors ${
                  hoveredRoom === slice.room ? 'bg-sand' : ''
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className="w-3 h-3 rounded-[2px] shrink-0"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden="true"
                  />
                  <span className="font-mono font-semibold text-ink">{slice.room}</span>
                </div>
                <span className="font-mono text-sepia tabular-nums">
                  {slice.totalCount} · {Math.round(slice.percentage)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Editable Room Lists */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {distribution.slices.map((slice) => {
            const roomAdjustment = getOrInitAdjustment(slice.room);
            const unNamedExtras = Math.max(0, slice.extraCount - slice.extraNames.length);

            return (
              <div
                key={slice.room}
                className="bg-parchment border border-hairline rounded-sm p-4 flex flex-col justify-between gap-4"
              >
                <div>
                  {/* Room header with color bar swatch and count */}
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-hairline">
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-[2px]"
                        style={{ backgroundColor: slice.color }}
                        aria-hidden="true"
                      />
                      <h4 className="font-mono text-sm font-semibold text-ink">{slice.room}</h4>
                    </div>
                    <span className="font-mono text-xs text-sepia tabular-nums">
                      {slice.totalCount} ({Math.round(slice.percentage)}%)
                    </span>
                  </div>

                  {/* Students with full character sheet */}
                  <ul className="mt-3 space-y-2">
                    {slice.students.map((student) => (
                      <li
                        key={student.id}
                        className="flex flex-col gap-1 pb-2 border-b border-hairline/55 last:border-b-0 last:pb-0"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenCharacter(student.id)}
                          className="text-left text-xs font-semibold text-ink hover:text-gold transition-colors truncate cursor-pointer"
                        >
                          {student.name}
                        </button>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-sepia truncate">
                            {student.playerName}
                          </span>
                          <select
                            aria-label={`Mover ${student.name} de sala`}
                            value={student.room}
                            onChange={(e) =>
                              onMoveCharacterRoom(student.id, e.target.value as RoomCode)
                            }
                            className="text-[11px] font-mono bg-ivory border border-hairline focus:border-gold focus:outline-none rounded-sm px-1.5 py-0.5 text-ink cursor-pointer"
                          >
                            {rooms.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        </div>
                      </li>
                    ))}

                    {/* Extra named students without full sheet */}
                    {slice.extraNames.map((extraName, idx) => (
                      <li
                        key={`${slice.room}_extra_${idx}`}
                        className="flex items-center justify-between gap-2 text-xs text-ink pt-1"
                      >
                        <span className="truncate">
                          {extraName}{' '}
                          <span className="text-[10px] text-sepia">(sem ficha)</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveExtraName(slice.room, idx)}
                          aria-label={`Remover ${extraName} da sala ${slice.room}`}
                          className="p-1 text-sepia hover:text-[#8f2f2f] cursor-pointer shrink-0"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                        </button>
                      </li>
                    ))}

                    {unNamedExtras > 0 && (
                      <li className="text-[11px] text-sepia italic pt-1">
                        + {unNamedExtras} {unNamedExtras === 1 ? 'vaga adicional' : 'vagas adicionais'}
                      </li>
                    )}

                    {slice.totalCount === 0 && (
                      <li className="text-xs text-sepia italic">Nenhum estudante nesta sala.</li>
                    )}
                  </ul>
                </div>

                {/* Quick editor footer for pie numbers & extra student names */}
                <div className="pt-3 border-t border-hairline space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-sepia">Ajuste manual</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleAdjustExtraCount(slice.room, -1)}
                        disabled={roomAdjustment.extraCount <= slice.extraNames.length}
                        aria-label={`Diminuir alunos extras em ${slice.room}`}
                        className="w-6 h-6 flex items-center justify-center bg-ivory border border-hairline hover:border-gold disabled:opacity-40 rounded-sm cursor-pointer"
                      >
                        <Minus className="w-3 h-3" aria-hidden="true" />
                      </button>
                      <span className="font-mono w-6 text-center text-ink tabular-nums">
                        {slice.extraCount}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAdjustExtraCount(slice.room, 1)}
                        aria-label={`Aumentar alunos extras em ${slice.room}`}
                        className="w-6 h-6 flex items-center justify-center bg-ivory border border-hairline hover:border-gold rounded-sm cursor-pointer"
                      >
                        <Plus className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleAddExtraName(slice.room);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      maxLength={60}
                      value={newNameByRoom[slice.room] || ''}
                      onChange={(e) =>
                        setNewNameByRoom((prev) => ({ ...prev, [slice.room]: e.target.value }))
                      }
                      placeholder="Adicionar nome..."
                      aria-label={`Adicionar aluno sem ficha em ${slice.room}`}
                      className="flex-1 min-w-0 px-2 py-1 text-[11px] bg-ivory border border-hairline focus:border-gold focus:outline-none rounded-sm text-ink"
                    />
                    <button
                      type="submit"
                      aria-label={`Confirmar nome em ${slice.room}`}
                      className="p-1.5 bg-sand hover:bg-sand-deep border border-hairline rounded-sm text-ink cursor-pointer shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </form>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </article>
  );
}
