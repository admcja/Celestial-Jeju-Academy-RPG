import type {
  AcademyClass,
  Character,
  CharacterItinerary,
  Course,
  RoomAdjustment,
  RoomCode,
  ClassMeta,
} from '../types/academy';

export const CLASS_ORDER: AcademyClass[] = ['SOLAR', 'GLOOM', 'FABBLE', 'MIRELING'];

export const CLASS_META: Record<AcademyClass, ClassMeta> = {
  SOLAR: {
    id: 'SOLAR',
    label: 'Solar',
    subtitle: '“Nobile sanguine, clari nomine, magni potentia.”',
    rooms: ['SA01', 'SB01', 'SC01'],
    primaryColor: '#b37d24',
    softBg: '#fbf3e1',
    roomColors: {
      SA01: '#b37d24',
      SB01: '#cfa14d',
      SC01: '#e3c381',
    },
  },
  GLOOM: {
    id: 'GLOOM',
    label: 'Gloom',
    subtitle: '“Nobiles sanguine, obscuri arte, terribiles potentia.”',
    rooms: ['GA02', 'GB02', 'GC02'],
    primaryColor: '#4e4c73',
    softBg: '#f0eff6',
    roomColors: {
      GA02: '#46446b',
      GB02: '#6b6894',
      GC02: '#9a97bd',
    },
  },
  FABBLE: {
    id: 'FABBLE',
    label: 'Fabble',
    subtitle: '“Divini origine, mirabiles natura, varii forma.”',
    rooms: ['FA03', 'FB03', 'FC03'],
    primaryColor: '#2e6f46',
    softBg: '#e8f2eb',
    roomColors: {
      FA03: '#255c39',
      FB03: '#408256',
      FC03: '#6aa67c',
    },
  },
  MIRELING: {
    id: 'MIRELING',
    label: 'Mireling',
    subtitle: '“Humiles origine, communes vita, ignobiles sanguine.”',
    rooms: ['MA04', 'MB04', 'MC04'],
    primaryColor: '#6d452c',
    softBg: '#f2eae3',
    roomColors: {
      MA04: '#593621',
      MB04: '#825639',
      MC04: '#ab7d5c',
    },
  },
};

export function getRoomsForClass(academyClass: AcademyClass): RoomCode[] {
  return CLASS_META[academyClass].rooms;
}

export function isValidClassRoomPair(academyClass: AcademyClass, room: string): room is RoomCode {
  return CLASS_META[academyClass].rooms.includes(room as RoomCode);
}

/**
 * Filter characters by name, player name, or room code (accent-insensitive).
 */
export function filterCharacters(characters: Character[], query: string, classFilter: AcademyClass | 'ALL' = 'ALL'): Character[] {
  const normalizedQuery = normalizeText(query);
  return characters.filter((char) => {
    if (classFilter !== 'ALL' && char.academyClass !== classFilter) {
      return false;
    }
    if (!normalizedQuery) {
      return true;
    }
    return (
      normalizeText(char.name).includes(normalizedQuery) ||
      normalizeText(char.playerName).includes(normalizedQuery) ||
      normalizeText(char.room).includes(normalizedQuery) ||
      normalizeText(char.academyClass).includes(normalizedQuery)
    );
  });
}

function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Groups characters strictly by AcademyClass in canonical order,
 * sorting alphabetically by playerName inside each class (then by character name).
 */
export function groupAndSortCharactersByClass(
  characters: Character[]
): Record<AcademyClass, Character[]> {
  const grouped: Record<AcademyClass, Character[]> = {
    SOLAR: [],
    GLOOM: [],
    FABBLE: [],
    MIRELING: [],
  };

  for (const char of characters) {
    if (grouped[char.academyClass]) {
      grouped[char.academyClass].push(char);
    }
  }

  for (const cls of CLASS_ORDER) {
    grouped[cls].sort((a, b) => {
      const playerCompare = a.playerName.localeCompare(b.playerName, 'pt-BR', { sensitivity: 'base' });
      if (playerCompare !== 0) return playerCompare;
      return a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' });
    });
  }

  return grouped;
}

/**
 * Determines whether a course is blocked on Friday Extra because the student
 * already took the exact same course on BOTH Monday (Frente 1) and Tuesday (Frente 2).
 */
export function getBlockedFridayCourse(itinerary: Pick<CharacterItinerary, 'monday' | 'tuesday'>): string | null {
  const mon = itinerary.monday.trim();
  const tue = itinerary.tuesday.trim();
  if (mon && tue && normalizeText(mon) === normalizeText(tue)) {
    return mon;
  }
  return null;
}

export interface ItineraryValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  blockedFridayCourse: string | null;
  hasDoubleLoad: boolean;
}

export function validateItinerary(
  academyClass: AcademyClass,
  itinerary: CharacterItinerary,
  courses: Course[]
): ItineraryValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const blockedFridayCourse = getBlockedFridayCourse(itinerary);
  const hasDoubleLoad = blockedFridayCourse !== null;

  const mandatoryCourses = courses.filter(
    (c) => c.category === 'mandatory' && c.academyClass === academyClass
  );

  if (!itinerary.mandatory.trim()) {
    errors.push(`Escolha um itinerário obrigatório da classe ${CLASS_META[academyClass].label}.`);
  } else if (
    mandatoryCourses.length > 0 &&
    !mandatoryCourses.some((c) => normalizeText(c.name) === normalizeText(itinerary.mandatory))
  ) {
    errors.push(
      `O itinerário obrigatório "${itinerary.mandatory}" não pertence à classe ${CLASS_META[academyClass].label}.`
    );
  }

  if (!itinerary.monday.trim()) {
    warnings.push('Frente 1 (Segunda) ainda não foi definida.');
  }
  if (!itinerary.tuesday.trim()) {
    warnings.push('Frente 2 (Terça) ainda não foi definida.');
  }

  if (
    blockedFridayCourse &&
    itinerary.fridayExtra.trim() &&
    normalizeText(itinerary.fridayExtra) === normalizeText(blockedFridayCourse)
  ) {
    errors.push(
      `Não é permitido cursar "${blockedFridayCourse}" na Sexta Extra porque o personagem já faz essa matéria na Segunda e na Terça.`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    blockedFridayCourse,
    hasDoubleLoad,
  };
}

export function formatNotionItinerarySummary(
  character: Pick<Character, 'name' | 'room' | 'itinerary'>
): string {
  const lines = [
    `${character.name} - ${character.room}`,
    `obrigatórios: ${character.itinerary.mandatory || 'Não definido'}`,
    `segunda: ${character.itinerary.monday || 'Não definido'}`,
    `terça: ${character.itinerary.tuesday || 'Não definido'}`,
  ];

  if (character.itinerary.fridayExtra.trim()) {
    lines.push(`sexta-feira (extra): ${character.itinerary.fridayExtra}`);
  }

  lines.push(
    `esportes (não é obrigatório): ${character.itinerary.sports || 'Nenhum'}`
  );

  return lines.join('\n');
}

export interface RoomSliceData {
  room: RoomCode;
  color: string;
  students: Character[];
  extraNames: string[];
  extraCount: number;
  totalCount: number;
  percentage: number;
  startAngle: number;
  endAngle: number;
  svgPath: string;
  labelX: number;
  labelY: number;
}

export interface ClassDistribution {
  academyClass: AcademyClass;
  totalStudents: number;
  slices: RoomSliceData[];
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const angleRad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(angleRad),
    y: cy + radius * Math.sin(angleRad),
  };
}

export function describePieSlice(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number
): string {
  const sweep = endAngle - startAngle;
  if (sweep <= 0.001) return '';
  if (sweep >= 359.99) {
    // Full circle path using two arcs
    const top = polarToCartesian(cx, cy, radius, 0);
    const bottom = polarToCartesian(cx, cy, radius, 180);
    return [
      `M ${top.x.toFixed(3)} ${top.y.toFixed(3)}`,
      `A ${radius} ${radius} 0 1 1 ${bottom.x.toFixed(3)} ${bottom.y.toFixed(3)}`,
      `A ${radius} ${radius} 0 1 1 ${top.x.toFixed(3)} ${top.y.toFixed(3)}`,
      'Z',
    ].join(' ');
  }
  const start = polarToCartesian(cx, cy, radius, startAngle);
  const end = polarToCartesian(cx, cy, radius, endAngle);
  const largeArc = sweep > 180 ? 1 : 0;
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(3)} ${start.y.toFixed(3)}`,
    `A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(3)} ${end.y.toFixed(3)}`,
    'Z',
  ].join(' ');
}

export function computeClassroomDistribution(
  academyClass: AcademyClass,
  characters: Character[],
  adjustments: Partial<Record<RoomCode, RoomAdjustment>>,
  cx = 120,
  cy = 120,
  radius = 96
): ClassDistribution {
  const meta = CLASS_META[academyClass];
  const rooms = meta.rooms;

  const rawRooms = rooms.map((room) => {
    const students = characters
      .filter((c) => c.academyClass === academyClass && c.room === room)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' }));
    const adj = adjustments[room];
    const extraNames = adj ? adj.extraNames.filter((n) => n.trim().length > 0) : [];
    const extraCount = adj ? Math.max(0, Math.floor(adj.extraCount)) : 0;
    const effectiveExtra = Math.max(extraCount, extraNames.length);
    const totalCount = students.length + effectiveExtra;

    return {
      room,
      color: meta.roomColors[room],
      students,
      extraNames,
      extraCount: effectiveExtra,
      totalCount,
    };
  });

  const totalStudents = rawRooms.reduce((sum, r) => sum + r.totalCount, 0);

  let currentAngle = 0;
  const slices: RoomSliceData[] = rawRooms.map((item) => {
    const percentage = totalStudents > 0 ? (item.totalCount / totalStudents) * 100 : 0;
    const angleSpan = totalStudents > 0 ? (item.totalCount / totalStudents) * 360 : 0;
    const startAngle = currentAngle;
    const endAngle = currentAngle + angleSpan;
    currentAngle = endAngle;

    const midAngle = startAngle + angleSpan / 2;
    const labelPoint = polarToCartesian(cx, cy, radius * 0.62, midAngle);

    return {
      ...item,
      percentage,
      startAngle,
      endAngle,
      svgPath: describePieSlice(cx, cy, radius, startAngle, endAngle),
      labelX: labelPoint.x,
      labelY: labelPoint.y,
    };
  });

  return {
    academyClass,
    totalStudents,
    slices,
  };
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CJ';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function sanitizeHttpsUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/src/assets/images/')) return trimmed;
  if (trimmed.startsWith('https://')) return trimmed;
  return '';
}

export function clampStat(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(20, Math.round(val)));
}

export function generateSafeId(prefix: string): string {
  const cleanPrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20) || 'item';
  const rand = Math.random().toString(36).slice(2, 10);
  return `${cleanPrefix}_${Date.now().toString(36)}_${rand}`;
}
