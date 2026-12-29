export type AcademyClass = 'SOLAR' | 'GLOOM' | 'FABBLE' | 'MIRELING';

export type SolarRoom = 'SA01' | 'SB01' | 'SC01';
export type GloomRoom = 'GA02' | 'GB02' | 'GC02';
export type FabbleRoom = 'FA03' | 'FB03' | 'FC03';
export type MirelingRoom = 'MA04' | 'MB04' | 'MC04';
export type RoomCode = SolarRoom | GloomRoom | FabbleRoom | MirelingRoom;

export type CourseCategory = 'mandatory' | 'elective' | 'sport';
export type MediaType = 'image' | 'video' | 'none';
export type ActiveTab = 'personagens' | 'salas' | 'itinerarios';

export interface CharacterItinerary {
  mandatory: string;
  monday: string;
  tuesday: string;
  fridayExtra: string;
  sports: string;
}

export interface CharacterStats {
  vigor: number;
  mente: number;
  presenca: number;
  destreza: number;
  arcano: number;
}

export interface Character {
  id: string;
  // Personagem
  name: string;
  age: string;
  shape: string;
  height: string;
  sexuality: string;
  additionals: string;
  species: string;
  kinship: string;
  academyClass: AcademyClass;
  room: RoomCode;
  destiny: string;
  backstory: string;
  // Player - off
  playerName: string;
  playerPronouns: string;
  playerAge: string;
  playerAvailability: string;
  // Media & app sync
  avatarUrl: string;
  mediaUrl: string;
  videoUrl: string;
  mediaType: MediaType;
  itinerary: CharacterItinerary;
  visibility: 'public' | 'private';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Course {
  id: string;
  name: string;
  category: CourseCategory;
  academyClass: AcademyClass | 'ALL';
  daySlot: string;
  description: string;
  visibility: 'public';
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoomAdjustment {
  roomId: RoomCode;
  academyClass: AcademyClass;
  extraCount: number;
  extraNames: string[];
  visibility: 'public';
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface AcademyConfig {
  bannerUrl: string;
  bannerCaption: string;
  academicTerm: string;
  visibility: 'public';
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface ClassMeta {
  id: AcademyClass;
  label: string;
  subtitle: string;
  rooms: RoomCode[];
  primaryColor: string;
  softBg: string;
  roomColors: Record<string, string>;
}
