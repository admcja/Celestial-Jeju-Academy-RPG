import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AcademyConfig,
  Character,
  Course,
  RoomAdjustment,
  RoomCode,
} from '../types/academy';
import {
  INITIAL_ACADEMY_CONFIG,
  INITIAL_CHARACTERS,
  INITIAL_COURSES,
  INITIAL_ROOM_ADJUSTMENTS,
} from '../data/seedData';
import { sanitizeHttpsUrl } from '../utils/academyRules';

const STORAGE_KEY_CONFIG = 'cjeju_config_v1';
const STORAGE_KEY_CHARS = 'cjeju_characters_v2';
const STORAGE_KEY_COURSES = 'cjeju_courses_v1';
const STORAGE_KEY_ROOMS = 'cjeju_rooms_v1';

export interface AcademySnapshotData {
  config: AcademyConfig;
  characters: Character[];
  courses: Course[];
  roomAdjustments: Partial<Record<RoomCode, RoomAdjustment>>;
}

function normalizeCharacter(raw: Partial<Character> & { id: string }): Character {
  return {
    id: raw.id,
    name: raw.name ?? '',
    age: raw.age ?? '',
    shape: raw.shape ?? '',
    height: raw.height ?? '',
    sexuality: raw.sexuality ?? '',
    additionals: raw.additionals ?? '',
    species: raw.species ?? '',
    kinship: raw.kinship ?? '',
    academyClass: raw.academyClass ?? 'SOLAR',
    room: raw.room ?? 'SA01',
    destiny: raw.destiny ?? '',
    backstory: raw.backstory ?? '',
    playerName: raw.playerName ?? '',
    playerPronouns: raw.playerPronouns ?? '',
    playerAge: raw.playerAge ?? '',
    playerAvailability: raw.playerAvailability ?? '',
    avatarUrl: raw.avatarUrl ?? '',
    mediaUrl: raw.mediaUrl ?? '',
    videoUrl: raw.videoUrl ?? '',
    mediaType: raw.mediaType ?? 'none',
    itinerary: {
      mandatory: raw.itinerary?.mandatory ?? '',
      monday: raw.itinerary?.monday ?? '',
      tuesday: raw.itinerary?.tuesday ?? '',
      fridayExtra: raw.itinerary?.fridayExtra ?? '',
      sports: raw.itinerary?.sports ?? '',
    },
    visibility: raw.visibility ?? 'public',
    ownerId: raw.ownerId ?? 'local_user',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function loadLocalAcademyData(): AcademySnapshotData {
  try {
    const rawConfig = localStorage.getItem(STORAGE_KEY_CONFIG);
    const rawChars = localStorage.getItem(STORAGE_KEY_CHARS);
    const rawCourses = localStorage.getItem(STORAGE_KEY_COURSES);
    const rawRooms = localStorage.getItem(STORAGE_KEY_ROOMS);

    const parsedChars = rawChars
      ? (JSON.parse(rawChars) as Partial<Character>[]).map((c) =>
          normalizeCharacter({ ...c, id: c.id || 'char_unknown' })
        )
      : INITIAL_CHARACTERS;

    return {
      config: rawConfig ? (JSON.parse(rawConfig) as AcademyConfig) : INITIAL_ACADEMY_CONFIG,
      characters: parsedChars,
      courses: rawCourses ? (JSON.parse(rawCourses) as Course[]) : INITIAL_COURSES,
      roomAdjustments: rawRooms
        ? (JSON.parse(rawRooms) as Partial<Record<RoomCode, RoomAdjustment>>)
        : INITIAL_ROOM_ADJUSTMENTS,
    };
  } catch {
    return {
      config: INITIAL_ACADEMY_CONFIG,
      characters: INITIAL_CHARACTERS,
      courses: INITIAL_COURSES,
      roomAdjustments: INITIAL_ROOM_ADJUSTMENTS,
    };
  }
}

export function saveLocalAcademyData(data: Partial<AcademySnapshotData>): void {
  try {
    if (data.config) localStorage.setItem(STORAGE_KEY_CONFIG, JSON.stringify(data.config));
    if (data.characters) localStorage.setItem(STORAGE_KEY_CHARS, JSON.stringify(data.characters));
    if (data.courses) localStorage.setItem(STORAGE_KEY_COURSES, JSON.stringify(data.courses));
    if (data.roomAdjustments) {
      localStorage.setItem(STORAGE_KEY_ROOMS, JSON.stringify(data.roomAdjustments));
    }
  } catch {
    // ignore storage quota errors gracefully
  }
}

export async function fetchCloudAcademyData(
  currentUid?: string | null
): Promise<Partial<AcademySnapshotData> | null> {
  try {
    const [configSnap, charsSnap, coursesSnap, roomsSnap] = await Promise.all([
      getDocs(
        query(collection(db, 'academyConfig'), where('visibility', '==', 'public'), limit(1))
      ),
      getDocs(
        query(collection(db, 'characters'), where('visibility', '==', 'public'), limit(100))
      ),
      getDocs(
        query(collection(db, 'courses'), where('visibility', '==', 'public'), limit(100))
      ),
      getDocs(
        query(collection(db, 'roomAdjustments'), where('visibility', '==', 'public'), limit(20))
      ),
    ]);

    const result: Partial<AcademySnapshotData> = {};

    if (!configSnap.empty) {
      result.config = configSnap.docs[0].data() as AcademyConfig;
    }

    const loadedChars: Character[] = charsSnap.docs.map((d) =>
      normalizeCharacter({ ...(d.data() as Partial<Character>), id: d.id })
    );

    if (currentUid) {
      try {
        const privateSnap = await getDocs(
          query(
            collection(db, 'characters'),
            where('ownerId', '==', currentUid),
            where('visibility', '==', 'private'),
            limit(50)
          )
        );
        for (const d of privateSnap.docs) {
          if (!loadedChars.some((c) => c.id === d.id)) {
            loadedChars.push(
              normalizeCharacter({ ...(d.data() as Partial<Character>), id: d.id })
            );
          }
        }
      } catch {
        // ignore optional private list read failure if rules deny
      }
    }

    if (loadedChars.length > 0) {
      result.characters = loadedChars;
    }

    if (!coursesSnap.empty) {
      result.courses = coursesSnap.docs.map((d) => ({
        ...(d.data() as Omit<Course, 'id'>),
        id: d.id,
      }));
    }

    if (!roomsSnap.empty) {
      const map: Partial<Record<RoomCode, RoomAdjustment>> = {};
      for (const d of roomsSnap.docs) {
        const data = d.data() as Omit<RoomAdjustment, 'roomId'>;
        const roomId = d.id as RoomCode;
        map[roomId] = { ...data, roomId };
      }
      result.roomAdjustments = map;
    }

    return Object.keys(result).length > 0 ? result : null;
  } catch (error) {
    console.warn('Cloud fetch skipped or unavailable:', error);
    return null;
  }
}

export async function saveConfigToCloud(config: AcademyConfig, uid: string): Promise<void> {
  const path = 'academyConfig/main';
  const safeUrl = sanitizeHttpsUrl(config.bannerUrl);
  const payload = {
    bannerUrl: safeUrl,
    bannerCaption: config.bannerCaption.slice(0, 160),
    academicTerm: config.academicTerm.slice(0, 60) || 'Semestre I · 2026',
    visibility: 'public' as const,
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(doc(db, 'academyConfig', 'main'));
    if (existing.exists()) {
      await updateDoc(doc(db, 'academyConfig', 'main'), {
        bannerUrl: payload.bannerUrl,
        bannerCaption: payload.bannerCaption,
        academicTerm: payload.academicTerm,
        updatedBy: payload.updatedBy,
        updatedAt: payload.updatedAt,
      });
    } else {
      await setDoc(doc(db, 'academyConfig', 'main'), payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function buildCharacterPayload(character: Character, uid: string, isCreate: boolean) {
  const base = {
    name: character.name.trim().slice(0, 80),
    age: character.age.trim().slice(0, 40),
    shape: character.shape.trim().slice(0, 120),
    height: character.height.trim().slice(0, 40),
    sexuality: character.sexuality.trim().slice(0, 80),
    additionals: character.additionals.trim().slice(0, 1500),
    species: character.species.trim().slice(0, 80),
    kinship: character.kinship.trim().slice(0, 200),
    academyClass: character.academyClass,
    room: character.room,
    destiny: character.destiny.trim().slice(0, 600),
    backstory: character.backstory.trim().slice(0, 4000),
    playerName: character.playerName.trim().slice(0, 60),
    playerPronouns: character.playerPronouns.trim().slice(0, 40),
    playerAge: character.playerAge.trim().slice(0, 40),
    playerAvailability: character.playerAvailability.trim().slice(0, 240),
    avatarUrl: sanitizeHttpsUrl(character.avatarUrl).slice(0, 500),
    mediaUrl: sanitizeHttpsUrl(character.mediaUrl).slice(0, 500),
    videoUrl: sanitizeHttpsUrl(character.videoUrl).slice(0, 500),
    mediaType: character.mediaType,
    itinerary: {
      mandatory: character.itinerary.mandatory.trim().slice(0, 100),
      monday: character.itinerary.monday.trim().slice(0, 100),
      tuesday: character.itinerary.tuesday.trim().slice(0, 100),
      fridayExtra: character.itinerary.fridayExtra.trim().slice(0, 100),
      sports: character.itinerary.sports.trim().slice(0, 100),
    },
    visibility: character.visibility,
    updatedAt: serverTimestamp(),
  };

  if (isCreate) {
    return {
      ...base,
      ownerId: uid,
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

export async function createCharacterInCloud(character: Character, uid: string): Promise<void> {
  const path = `characters/${character.id}`;
  try {
    await setDoc(doc(db, 'characters', character.id), buildCharacterPayload(character, uid, true));
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCharacterInCloud(character: Character, uid: string): Promise<void> {
  const path = `characters/${character.id}`;
  try {
    const ref = doc(db, 'characters', character.id);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, buildCharacterPayload(character, uid, true));
      return;
    }
    await updateDoc(ref, buildCharacterPayload(character, uid, false));
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCharacterInCloud(characterId: string): Promise<void> {
  const path = `characters/${characterId}`;
  try {
    await deleteDoc(doc(db, 'characters', characterId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCourseToCloud(course: Course, uid: string): Promise<void> {
  const path = `courses/${course.id}`;
  try {
    const ref = doc(db, 'courses', course.id);
    const snap = await getDoc(ref);
    const base = {
      name: course.name.trim().slice(0, 100),
      category: course.category,
      academyClass: course.academyClass,
      daySlot: course.daySlot.trim().slice(0, 60),
      description: course.description.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, {
        ...base,
        visibility: 'public',
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteCourseInCloud(courseId: string): Promise<void> {
  const path = `courses/${courseId}`;
  try {
    await deleteDoc(doc(db, 'courses', courseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveRoomAdjustmentToCloud(adjustment: RoomAdjustment, uid: string): Promise<void> {
  const path = `roomAdjustments/${adjustment.roomId}`;
  try {
    const ref = doc(db, 'roomAdjustments', adjustment.roomId);
    const snap = await getDoc(ref);
    const trimmedNames = adjustment.extraNames
      .map((n) => n.trim().slice(0, 60))
      .filter(Boolean)
      .slice(0, 40);
    const base = {
      extraCount: Math.max(0, Math.min(200, Math.floor(adjustment.extraCount))),
      extraNames: trimmedNames,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, {
        ...base,
        academyClass: adjustment.academyClass,
        visibility: 'public',
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
