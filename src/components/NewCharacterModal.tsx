import { useState } from 'react';
import { X } from 'lucide-react';
import type { AcademyClass, Character, Course, RoomCode } from '../types/academy';
import {
  CLASS_META,
  CLASS_ORDER,
  generateSafeId,
  getRoomsForClass,
} from '../utils/academyRules';

interface NewCharacterModalProps {
  courses: Course[];
  ownerId: string;
  onClose: () => void;
  onCreate: (character: Character) => Promise<void>;
}

export function NewCharacterModal({
  courses,
  ownerId,
  onClose,
  onCreate,
}: NewCharacterModalProps) {
  const [name, setName] = useState('');
  const [playerName, setPlayerName] = useState('');
  const [academyClass, setAcademyClass] = useState<AcademyClass>('SOLAR');
  const [room, setRoom] = useState<RoomCode>('SA01');
  const [age, setAge] = useState('');
  const [mandatory, setMandatory] = useState(
    courses.find((c) => c.category === 'mandatory' && c.academyClass === 'SOLAR')?.name || ''
  );
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const rooms = getRoomsForClass(academyClass);
  const mandatoryOptions = courses.filter(
    (c) => c.category === 'mandatory' && c.academyClass === academyClass
  );

  const handleClassChange = (nextClass: AcademyClass) => {
    setAcademyClass(nextClass);
    const nextRooms = getRoomsForClass(nextClass);
    setRoom(nextRooms[0]);
    const firstMandatory =
      courses.find((c) => c.category === 'mandatory' && c.academyClass === nextClass)?.name || '';
    setMandatory(firstMandatory);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Informe o nome do personagem.');
      return;
    }
    if (!playerName.trim()) {
      setError('Informe o nome do player.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const char: Character = {
        id: generateSafeId('char'),
        name: name.trim(),
        age: age.trim(),
        shape: '',
        height: '',
        sexuality: '',
        additionals: '',
        species: '',
        kinship: '',
        academyClass,
        room,
        destiny: '',
        backstory: '',
        playerName: playerName.trim(),
        playerPronouns: '',
        playerAge: '',
        playerAvailability: '',
        avatarUrl: '',
        mediaUrl: '',
        videoUrl: '',
        mediaType: 'none',
        itinerary: {
          mandatory,
          monday: '',
          tuesday: '',
          fridayExtra: '',
          sports: '',
        },
        visibility: 'public',
        ownerId,
      };
      await onCreate(char);
      onClose();
    } catch {
      setError('Não foi possível criar a ficha.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-char-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#1d1611]/55 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="nouveau-frame w-full max-w-md rounded-sm p-6 sm:p-7"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-hairline">
          <div>
            <h2 id="new-char-title" className="font-display text-3xl font-semibold text-ink">
              Nova Ficha
            </h2>
            <p className="text-xs text-sepia mt-0.5">
              Adicione um novo estudante ao registro da academia.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal"
            className="p-1 text-sepia hover:text-ink cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="new-char-name" className="block text-xs font-semibold text-ink mb-1">
              Nome do personagem
            </label>
            <input
              id="new-char-name"
              type="text"
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Clara Valmont"
              className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-char-player" className="block text-xs font-semibold text-ink mb-1">
                Nome do player
              </label>
              <input
                id="new-char-player"
                type="text"
                maxLength={60}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder="Ex.: Beatriz"
                className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm"
              />
            </div>
            <div>
              <label htmlFor="new-char-age" className="block text-xs font-semibold text-ink mb-1">
                Idade
              </label>
              <input
                id="new-char-age"
                type="text"
                maxLength={24}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Ex.: 17 anos"
                className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-char-class" className="block text-xs font-semibold text-ink mb-1">
                Classe
              </label>
              <select
                id="new-char-class"
                value={academyClass}
                onChange={(e) => handleClassChange(e.target.value as AcademyClass)}
                className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm"
              >
                {CLASS_ORDER.map((cls) => (
                  <option key={cls} value={cls}>
                    {CLASS_META[cls].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="new-char-room" className="block text-xs font-semibold text-ink mb-1">
                Sala
              </label>
              <select
                id="new-char-room"
                value={room}
                onChange={(e) => setRoom(e.target.value as RoomCode)}
                className="w-full px-3 py-2 text-sm font-mono bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm"
              >
                {rooms.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="new-char-mandatory" className="block text-xs font-semibold text-ink mb-1">
              Itinerário obrigatório inicial
            </label>
            <select
              id="new-char-mandatory"
              value={mandatory}
              onChange={(e) => setMandatory(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-parchment border border-hairline focus:border-gold focus:outline-none rounded-sm"
            >
              <option value="">Definir depois</option>
              {mandatoryOptions.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {error && <p role="alert" className="text-xs text-[#8f2f2f]">{error}</p>}

          <div className="pt-3 border-t border-hairline flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-ink bg-sand hover:bg-sand-deep rounded-sm cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-xs font-medium text-ivory bg-gold hover:bg-gold-dark rounded-sm cursor-pointer"
            >
              {submitting ? 'Criando...' : 'Criar ficha'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
