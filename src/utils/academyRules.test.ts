import test from 'node:test';
import assert from 'node:assert/strict';
import {
  groupAndSortCharactersByClass,
  filterCharacters,
  getBlockedFridayCourse,
  validateItinerary,
  formatNotionItinerarySummary,
  computeClassroomDistribution,
  isValidClassRoomPair,
} from './academyRules';
import type { Character, Course, RoomAdjustment } from '../types/academy';

const sampleCourses: Course[] = [
  { id: 'c1', name: 'Luxxadrez', category: 'mandatory', academyClass: 'SOLAR', daySlot: 'Obrigatório', description: '', visibility: 'public', ownerId: 'u1' },
  { id: 'c2', name: 'Cristalogia', category: 'mandatory', academyClass: 'SOLAR', daySlot: 'Obrigatório', description: '', visibility: 'public', ownerId: 'u1' },
  { id: 'c3', name: 'Espelhologia', category: 'mandatory', academyClass: 'GLOOM', daySlot: 'Obrigatório', description: '', visibility: 'public', ownerId: 'u1' },
  { id: 'c4', name: 'Encantapés', category: 'elective', academyClass: 'ALL', daySlot: 'Segunda e Terça', description: '', visibility: 'public', ownerId: 'u1' },
  { id: 'c5', name: 'Dracologia', category: 'elective', academyClass: 'ALL', daySlot: 'Segunda e Terça', description: '', visibility: 'public', ownerId: 'u1' },
  { id: 'c6', name: 'Feitiçom: magia em notas', category: 'elective', academyClass: 'ALL', daySlot: 'Segunda e Terça', description: '', visibility: 'public', ownerId: 'u1' },
];

function makeChar(overrides: Partial<Character>): Character {
  return {
    id: overrides.id ?? 'c1',
    name: overrides.name ?? 'Aluno Teste',
    age: '17',
    shape: '',
    height: '',
    sexuality: '',
    additionals: '',
    species: 'Humano',
    kinship: '',
    academyClass: overrides.academyClass ?? 'SOLAR',
    room: overrides.room ?? 'SA01',
    destiny: '',
    backstory: '',
    playerName: overrides.playerName ?? 'Zara',
    playerPronouns: 'ela/dela',
    playerAge: '20',
    playerAvailability: 'Noites',
    avatarUrl: '',
    mediaUrl: '',
    videoUrl: '',
    mediaType: 'none',
    itinerary: overrides.itinerary ?? {
      mandatory: 'Luxxadrez',
      monday: 'Encantapés',
      tuesday: 'Dracologia',
      fridayExtra: '',
      sports: 'Esgrima',
    },
    visibility: 'public',
    ownerId: 'owner1',
  };
}

test('groupAndSortCharactersByClass separates by class and sorts alphabetically by playerName', () => {
  const chars = [
    makeChar({ id: '1', name: 'Theo', playerName: 'Lucas', academyClass: 'SOLAR', room: 'SB01' }),
    makeChar({ id: '2', name: 'Aurora', playerName: 'Ana', academyClass: 'SOLAR', room: 'SA01' }),
    makeChar({ id: '3', name: 'Mista Joestar', playerName: 'Bruno', academyClass: 'GLOOM', room: 'GB02' }),
    makeChar({ id: '4', name: 'Nero', playerName: 'Beatriz', academyClass: 'GLOOM', room: 'GA02' }),
  ];

  const grouped = groupAndSortCharactersByClass(chars);
  assert.deepEqual(grouped.SOLAR.map((c) => c.playerName), ['Ana', 'Lucas']);
  assert.deepEqual(grouped.GLOOM.map((c) => c.playerName), ['Beatriz', 'Bruno']);
  assert.equal(grouped.FABBLE.length, 0);
  assert.equal(grouped.MIRELING.length, 0);
});

test('filterCharacters matches name, player, or room ignoring accents and case', () => {
  const chars = [
    makeChar({ id: '1', name: 'Mista Joestar', playerName: 'Bruno', academyClass: 'GLOOM', room: 'GB02' }),
    makeChar({ id: '2', name: 'Érica Sol', playerName: 'Camila', academyClass: 'SOLAR', room: 'SC01' }),
  ];

  assert.equal(filterCharacters(chars, 'mista').length, 1);
  assert.equal(filterCharacters(chars, 'gb02').length, 1);
  assert.equal(filterCharacters(chars, 'erica').length, 1);
  assert.equal(filterCharacters(chars, 'camila', 'SOLAR').length, 1);
  assert.equal(filterCharacters(chars, 'camila', 'GLOOM').length, 0);
});

test('itinerary validation blocks Friday Extra when same course is taken Monday and Tuesday', () => {
  assert.equal(getBlockedFridayCourse({ monday: 'Encantapés', tuesday: 'Encantapés' }), 'Encantapés');
  assert.equal(getBlockedFridayCourse({ monday: 'Encantapés', tuesday: 'Dracologia' }), null);

  const invalidResult = validateItinerary(
    'SOLAR',
    {
      mandatory: 'Luxxadrez',
      monday: 'Encantapés',
      tuesday: 'Encantapés',
      fridayExtra: 'Encantapés',
      sports: 'Esgrima',
    },
    sampleCourses
  );
  assert.equal(invalidResult.valid, false);
  assert.equal(invalidResult.blockedFridayCourse, 'Encantapés');
  assert.ok(invalidResult.errors.some((e) => e.includes('Sexta Extra')));

  const validDifferentFriday = validateItinerary(
    'SOLAR',
    {
      mandatory: 'Luxxadrez',
      monday: 'Encantapés',
      tuesday: 'Encantapés',
      fridayExtra: 'Dracologia',
      sports: 'Esgrima',
    },
    sampleCourses
  );
  assert.equal(validDifferentFriday.valid, true);
});

test('itinerary validation rejects mandatory course from another class', () => {
  const result = validateItinerary(
    'SOLAR',
    {
      mandatory: 'Espelhologia',
      monday: 'Dracologia',
      tuesday: 'Feitiçom: magia em notas',
      fridayExtra: '',
      sports: 'Esgrima',
    },
    sampleCourses
  );
  assert.equal(result.valid, false);
  assert.ok(result.errors.some((e) => e.includes('não pertence à classe Solar')));
});

test('formatNotionItinerarySummary matches requested format cleanly', () => {
  const summary = formatNotionItinerarySummary({
    name: 'Mista Joestar',
    room: 'GB02',
    itinerary: {
      mandatory: 'Espelhologia',
      monday: 'Dracologia',
      tuesday: 'Feitiçom: magia em notas',
      fridayExtra: '',
      sports: 'Esgrima',
    },
  });

  assert.equal(
    summary,
    [
      'Mista Joestar - GB02',
      'obrigatórios: Espelhologia',
      'segunda: Dracologia',
      'terça: Feitiçom: magia em notas',
      'esportes (não é obrigatório): Esgrima',
    ].join('\n')
  );
});

test('computeClassroomDistribution aggregates character sheets and manual adjustments', () => {
  const chars = [
    makeChar({ id: '1', name: 'Aurora', academyClass: 'SOLAR', room: 'SA01' }),
    makeChar({ id: '2', name: 'Theo', academyClass: 'SOLAR', room: 'SB01' }),
    makeChar({ id: '3', name: 'Cael', academyClass: 'SOLAR', room: 'SA01' }),
  ];

  const adjustments: Partial<Record<'SA01' | 'SB01' | 'SC01', RoomAdjustment>> = {
    SC01: { roomId: 'SC01', academyClass: 'SOLAR', extraCount: 2, extraNames: ['Dante', 'Iris'], visibility: 'public' },
  };

  const dist = computeClassroomDistribution('SOLAR', chars, adjustments);
  assert.equal(dist.totalStudents, 5);
  assert.equal(dist.slices[0].room, 'SA01');
  assert.equal(dist.slices[0].totalCount, 2);
  assert.equal(dist.slices[0].percentage, 40);
  assert.equal(dist.slices[1].room, 'SB01');
  assert.equal(dist.slices[1].totalCount, 1);
  assert.equal(dist.slices[1].percentage, 20);
  assert.equal(dist.slices[2].room, 'SC01');
  assert.equal(dist.slices[2].totalCount, 2);
  assert.equal(dist.slices[2].percentage, 40);
  assert.ok(dist.slices[0].svgPath.includes('M '));
});

test('isValidClassRoomPair enforces strict room ownership per class', () => {
  assert.equal(isValidClassRoomPair('SOLAR', 'SA01'), true);
  assert.equal(isValidClassRoomPair('SOLAR', 'GB02'), false);
  assert.equal(isValidClassRoomPair('GLOOM', 'GB02'), true);
  assert.equal(isValidClassRoomPair('FABBLE', 'FC03'), true);
  assert.equal(isValidClassRoomPair('MIRELING', 'MC04'), true);
  assert.equal(isValidClassRoomPair('MIRELING', 'FA03'), false);
});
