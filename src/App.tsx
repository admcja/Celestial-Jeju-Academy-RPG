import { useEffect, useRef, useState, useCallback } from 'react';
import {
  loadLocalAcademyData,
  saveLocalAcademyData,
} from './lib/academyService';
import {
  AcademyRealtimeClient,
  type AcademySharedState,
  type AcademySyncAction,
} from './lib/realtimeClient';
import {
  deleteLocalMedia,
  getLocalMediaUrl,
  saveLocalMedia,
} from './lib/mediaStore';
import type {
  AcademyConfig,
  ActiveTab,
  Character,
  CharacterItinerary,
  Course,
  MediaType,
  RoomAdjustment,
  RoomCode,
} from './types/academy';
import { DEFAULT_BANNER_URL } from './data/seedData';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AccessGate } from './components/AccessGate';
import { BackupModal } from './components/BackupModal';
import { HeaderBanner } from './components/HeaderBanner';
import { CharacterDirectory } from './components/CharacterDirectory';
import { CharacterSheet } from './components/CharacterSheet';
import { ClassroomCharts } from './components/ClassroomCharts';
import { ItineraryPlanner } from './components/ItineraryPlanner';
import { NewCharacterModal } from './components/NewCharacterModal';
import { NouveauDivider } from './components/ArtNouveauOrnaments';

const BANNER_MEDIA_KEY = 'banner_main';

function parseHashCharacterId(): string | null {
  const hash = window.location.hash;
  const match = hash.match(/^#\/personagem\/([a-zA-Z0-9_-]+)$/);
  return match ? match[1] : null;
}

function AcademyApp() {
  const [gateMode, setGateMode] = useState<'loading' | 'setup' | 'unlock' | 'open'>('loading');
  // Server-verified session token kept strictly in JS memory
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const realtimeRef = useRef<AcademyRealtimeClient | null>(null);

  const [initial] = useState(() => loadLocalAcademyData());
  const [config, setConfig] = useState<AcademyConfig>(initial.config);
  const [characters, setCharacters] = useState<Character[]>(initial.characters);
  const [courses, setCourses] = useState<Course[]>(initial.courses);
  const [roomAdjustments, setRoomAdjustments] = useState<Partial<Record<RoomCode, RoomAdjustment>>>(
    initial.roomAdjustments
  );
  const [stateVersion, setStateVersion] = useState(1);
  const [activeCount, setActiveCount] = useState(1);

  const [activeTab, setActiveTab] = useState<ActiveTab>('personagens');
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(() =>
    parseHashCharacterId()
  );
  const [itineraryCharId, setItineraryCharId] = useState<string | null>(
    initial.characters[0]?.id ?? null
  );
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const [localBannerUrl, setLocalBannerUrl] = useState<string | null>(null);
  const [localCharMedia, setLocalCharMedia] = useState<Record<string, { url: string; type: MediaType }>>({});
  const [localCharVideos, setLocalCharVideos] = useState<Record<string, string>>({});

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  // Apply authoritative full state received from server (initial connect, reconnect, or backup restore)
  const applySharedState = useCallback(
    (shared: AcademySharedState, nextActive: number, summary?: string) => {
      setConfig(shared.config);
      setCharacters(shared.characters);
      setCourses(shared.courses);
      setRoomAdjustments(shared.roomAdjustments);
      setStateVersion(shared.version);
      setActiveCount(nextActive);
      saveLocalAcademyData({
        config: shared.config,
        characters: shared.characters,
        courses: shared.courses,
        roomAdjustments: shared.roomAdjustments,
      });
      if (summary) showNotice(summary);
    },
    [showNotice]
  );

  // Apply idempotent delta events broadcast by the server in real time
  const applyRemoteAction = useCallback(
    (action: AcademySyncAction, version: number, isRemote: boolean, summary?: string) => {
      setStateVersion(version);

      switch (action.type) {
        case 'config:update':
          setConfig(action.config);
          saveLocalAcademyData({ config: action.config });
          break;
        case 'character:create':
          setCharacters((prev) => {
            if (prev.some((c) => c.id === action.character.id)) return prev;
            const next = [...prev, action.character];
            saveLocalAcademyData({ characters: next });
            return next;
          });
          break;
        case 'character:update':
          setCharacters((prev) => {
            const exists = prev.some((c) => c.id === action.character.id);
            const next = exists
              ? prev.map((c) => (c.id === action.character.id ? action.character : c))
              : [...prev, action.character];
            saveLocalAcademyData({ characters: next });
            return next;
          });
          break;
        case 'character:delete':
          setCharacters((prev) => {
            const next = prev.filter((c) => c.id !== action.characterId);
            saveLocalAcademyData({ characters: next });
            return next;
          });
          setSelectedCharacterId((prev) => (prev === action.characterId ? null : prev));
          break;
        case 'course:upsert':
          setCourses((prev) => {
            const exists = prev.some((c) => c.id === action.course.id);
            const next = exists
              ? prev.map((c) => (c.id === action.course.id ? action.course : c))
              : [...prev, action.course];
            saveLocalAcademyData({ courses: next });
            return next;
          });
          break;
        case 'course:delete':
          setCourses((prev) => {
            const next = prev.filter((c) => c.id !== action.courseId);
            saveLocalAcademyData({ courses: next });
            return next;
          });
          break;
        case 'room:update':
          setRoomAdjustments((prev) => {
            const next = {
              ...prev,
              [action.adjustment.roomId]: action.adjustment,
            };
            saveLocalAcademyData({ roomAdjustments: next });
            return next;
          });
          break;
      }

      if (isRemote && summary) {
        showNotice(summary);
      }
    },
    [showNotice]
  );

  // Check server-side passcode setup state on boot
  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const res = await fetch('/api/access/status');
        if (!res.ok) throw new Error('status error');
        const data = (await res.json()) as { configured?: boolean };
        if (!active) return;
        setGateMode(data.configured ? 'unlock' : 'setup');
      } catch {
        if (active) setGateMode('unlock');
      }
    };
    void checkStatus();
    return () => {
      active = false;
    };
  }, []);

  // Connect live WebSocket sync whenever authenticated & unlocked
  useEffect(() => {
    if (gateMode !== 'open' || !sessionToken) {
      realtimeRef.current?.disconnect();
      realtimeRef.current = null;
      return;
    }

    const client = new AcademyRealtimeClient(sessionToken, {
      onInit: (state, nextActive, summary) => {
        applySharedState(state, nextActive, summary);
      },
      onEvent: (action, version, _updatedAt, isRemote, summary) => {
        applyRemoteAction(action, version, isRemote, summary);
      },
      onPresence: (nextActive) => {
        setActiveCount(nextActive);
      },
      onError: (msg) => {
        showNotice(msg);
      },
    });
    realtimeRef.current = client;

    return () => {
      client.disconnect();
      if (realtimeRef.current === client) {
        realtimeRef.current = null;
      }
    };
  }, [gateMode, sessionToken, applySharedState, applyRemoteAction, showNotice]);

  // Sync hash routing for dedicated character sheet pages
  useEffect(() => {
    const onHashChange = () => {
      setSelectedCharacterId(parseHashCharacterId());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Restore locally attached banner, portraits, and MP4 videos from IndexedDB
  useEffect(() => {
    let active = true;
    void getLocalMediaUrl(BANNER_MEDIA_KEY).then((url) => {
      if (active && url) setLocalBannerUrl(url);
    });

    const loadAllCharMedia = async () => {
      const next: Record<string, { url: string; type: MediaType }> = {};
      const nextVideos: Record<string, string> = {};
      for (const ch of characters) {
        const blobUrl = await getLocalMediaUrl(`char_media_${ch.id}`);
        if (blobUrl) {
          next[ch.id] = { url: blobUrl, type: ch.mediaType === 'video' ? 'video' : 'image' };
        }
        const videoBlobUrl = await getLocalMediaUrl(`char_video_${ch.id}`);
        if (videoBlobUrl) {
          nextVideos[ch.id] = videoBlobUrl;
        }
      }
      if (active && Object.keys(next).length > 0) {
        setLocalCharMedia((prev) => ({ ...next, ...prev }));
      }
      if (active && Object.keys(nextVideos).length > 0) {
        setLocalCharVideos((prev) => ({ ...nextVideos, ...prev }));
      }
    };
    void loadAllCharMedia();

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [characters.length]);

  const emitAction = useCallback(
    async (action: AcademySyncAction) => {
      if (!realtimeRef.current) return;
      try {
        await realtimeRef.current.sendAction(action);
      } catch (err) {
        showNotice(
          err instanceof Error
            ? err.message
            : 'Alteração salva localmente; aguardando reconexão.'
        );
      }
    },
    [showNotice]
  );

  const handleUnlock = (token: string) => {
    setSessionToken(token);
    setGateMode('open');
  };

  const handleLock = () => {
    realtimeRef.current?.disconnect();
    realtimeRef.current = null;
    if (sessionToken) {
      void fetch('/api/access/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      }).catch(() => {
        // local token cleared regardless
      });
    }
    setBackupModalOpen(false);
    setSessionToken(null);
    setGateMode('unlock');
  };

  const handleOpenCharacter = (id: string) => {
    setSelectedCharacterId(id);
    window.location.hash = `#/personagem/${id}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToDirectory = () => {
    setSelectedCharacterId(null);
    setActiveTab('personagens');
    if (window.location.hash) {
      window.location.hash = '';
    }
  };

  const handleSelectTab = (tab: ActiveTab) => {
    setActiveTab(tab);
    setSelectedCharacterId(null);
    if (window.location.hash) {
      window.location.hash = '';
    }
  };

  // Banner Handlers
  const handleSaveBannerFile = async (file: File) => {
    await saveLocalMedia(BANNER_MEDIA_KEY, file);
    const blobUrl = URL.createObjectURL(file);
    setLocalBannerUrl(blobUrl);
    showNotice('Banner atualizado neste navegador.');
  };

  const handleSaveBannerMeta = async (nextConfig: AcademyConfig) => {
    await deleteLocalMedia(BANNER_MEDIA_KEY);
    setLocalBannerUrl(null);
    setConfig(nextConfig);
    saveLocalAcademyData({ config: nextConfig });
    await emitAction({ type: 'config:update', config: nextConfig });
    showNotice('Banner atualizado para todos.');
  };

  const handleResetBanner = async () => {
    await deleteLocalMedia(BANNER_MEDIA_KEY);
    setLocalBannerUrl(null);
    const resetConfig: AcademyConfig = {
      ...config,
      bannerUrl: DEFAULT_BANNER_URL,
    };
    setConfig(resetConfig);
    saveLocalAcademyData({ config: resetConfig });
    await emitAction({ type: 'config:update', config: resetConfig });
    showNotice('Banner restaurado para o padrão.');
  };

  // Character CRUD — optimistic local update + instant broadcast to all connected viewers
  const handleCreateCharacter = async (character: Character) => {
    setCharacters((prev) => {
      if (prev.some((c) => c.id === character.id)) return prev;
      const next = [...prev, character];
      saveLocalAcademyData({ characters: next });
      return next;
    });
    await emitAction({ type: 'character:create', character });
    handleOpenCharacter(character.id);
    showNotice(`Ficha de ${character.name} criada e compartilhada.`);
  };

  const handleSaveCharacter = async (updated: Character) => {
    setCharacters((prev) => {
      const next = prev.map((c) => (c.id === updated.id ? updated : c));
      saveLocalAcademyData({ characters: next });
      return next;
    });
    await emitAction({ type: 'character:update', character: updated });
    showNotice(`Alterações em ${updated.name} sincronizadas.`);
  };

  const handleDeleteCharacter = async (characterId: string) => {
    setCharacters((prev) => {
      const next = prev.filter((c) => c.id !== characterId);
      saveLocalAcademyData({ characters: next });
      return next;
    });
    await deleteLocalMedia(`char_media_${characterId}`);
    await deleteLocalMedia(`char_video_${characterId}`);
    setLocalCharMedia((prev) => {
      const copy = { ...prev };
      delete copy[characterId];
      return copy;
    });
    setLocalCharVideos((prev) => {
      const copy = { ...prev };
      delete copy[characterId];
      return copy;
    });
    await emitAction({ type: 'character:delete', characterId });
    handleBackToDirectory();
    showNotice('Ficha removida para todos.');
  };

  // Character Media Upload (IndexedDB for heavy binary blobs)
  const handleAttachCharacterMedia = async (
    characterId: string,
    file: File,
    mediaType: MediaType
  ) => {
    await saveLocalMedia(`char_media_${characterId}`, file);
    const blobUrl = URL.createObjectURL(file);
    setLocalCharMedia((prev) => ({
      ...prev,
      [characterId]: { url: blobUrl, type: mediaType },
    }));
    setCharacters((prev) => {
      const next = prev.map((c) =>
        c.id === characterId ? { ...c, mediaType } : c
      );
      saveLocalAcademyData({ characters: next });
      return next;
    });
    showNotice('Imagem anexada neste navegador. Use link HTTPS para exibir em outros dispositivos.');
  };

  const handleClearCharacterMedia = async (characterId: string) => {
    await deleteLocalMedia(`char_media_${characterId}`);
    setLocalCharMedia((prev) => {
      const copy = { ...prev };
      delete copy[characterId];
      return copy;
    });
    const target = characters.find((c) => c.id === characterId);
    if (target) {
      await handleSaveCharacter({
        ...target,
        avatarUrl: '',
        mediaUrl: '',
        mediaType: 'none',
      });
    }
  };

  const handleAttachCharacterVideo = async (characterId: string, file: File) => {
    await saveLocalMedia(`char_video_${characterId}`, file);
    const blobUrl = URL.createObjectURL(file);
    setLocalCharVideos((prev) => ({
      ...prev,
      [characterId]: blobUrl,
    }));
    showNotice('Vídeo MP4 anexado neste navegador. Use link HTTPS para exibir em outros dispositivos.');
  };

  const handleClearCharacterVideo = async (characterId: string) => {
    await deleteLocalMedia(`char_video_${characterId}`);
    setLocalCharVideos((prev) => {
      const copy = { ...prev };
      delete copy[characterId];
      return copy;
    });
    const target = characters.find((c) => c.id === characterId);
    if (target && target.videoUrl) {
      await handleSaveCharacter({
        ...target,
        videoUrl: '',
      });
    } else {
      showNotice('Vídeo MP4 removido.');
    }
  };

  // Room & Itinerary Handlers — instant live sync
  const handleMoveCharacterRoom = async (characterId: string, nextRoom: RoomCode) => {
    const target = characters.find((c) => c.id === characterId);
    if (!target || target.room === nextRoom) return;
    await handleSaveCharacter({
      ...target,
      room: nextRoom,
    });
  };

  const handleUpdateRoomAdjustment = async (adjustment: RoomAdjustment) => {
    setRoomAdjustments((prev) => {
      const next = {
        ...prev,
        [adjustment.roomId]: adjustment,
      };
      saveLocalAcademyData({ roomAdjustments: next });
      return next;
    });
    await emitAction({ type: 'room:update', adjustment });
  };

  const handleSaveItinerary = async (characterId: string, nextItinerary: CharacterItinerary) => {
    const target = characters.find((c) => c.id === characterId);
    if (!target) return;
    await handleSaveCharacter({
      ...target,
      itinerary: nextItinerary,
    });
  };

  const handleSaveCourse = async (course: Course) => {
    setCourses((prev) => {
      const exists = prev.some((c) => c.id === course.id);
      const next = exists
        ? prev.map((c) => (c.id === course.id ? course : c))
        : [...prev, course];
      saveLocalAcademyData({ courses: next });
      return next;
    });
    await emitAction({ type: 'course:upsert', course });
    showNotice(`Disciplina "${course.name}" sincronizada.`);
  };

  const handleDeleteCourse = async (courseId: string) => {
    setCourses((prev) => {
      const next = prev.filter((c) => c.id !== courseId);
      saveLocalAcademyData({ courses: next });
      return next;
    });
    await emitAction({ type: 'course:delete', courseId });
    showNotice('Disciplina removida para todos.');
  };

  if (gateMode !== 'open') {
    return <AccessGate mode={gateMode} onUnlock={handleUnlock} />;
  }

  const selectedCharacter = selectedCharacterId
    ? characters.find((c) => c.id === selectedCharacterId) ?? null
    : null;

  const resolvedAvatars: Record<string, string> = {};
  for (const ch of characters) {
    const local = localCharMedia[ch.id];
    if (local && local.type === 'image') {
      resolvedAvatars[ch.id] = local.url;
    } else {
      resolvedAvatars[ch.id] = ch.avatarUrl;
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-parchment text-ink">
      <HeaderBanner
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        config={config}
        resolvedBannerUrl={localBannerUrl || config.bannerUrl}
        onSaveBannerFile={handleSaveBannerFile}
        onSaveBannerMeta={handleSaveBannerMeta}
        onResetBanner={handleResetBanner}
        onOpenBackup={() => setBackupModalOpen(true)}
        onLock={handleLock}
        showBanner={!selectedCharacter}
        onGoHome={handleBackToDirectory}
      />

      <div className="flex-1">
        {selectedCharacter ? (
          <CharacterSheet
            key={selectedCharacter.id}
            character={selectedCharacter}
            resolvedMediaUrl={localCharMedia[selectedCharacter.id]?.url || selectedCharacter.mediaUrl}
            resolvedAvatarUrl={resolvedAvatars[selectedCharacter.id] || selectedCharacter.avatarUrl}
            resolvedVideoUrl={localCharVideos[selectedCharacter.id] || selectedCharacter.videoUrl}
            onBack={handleBackToDirectory}
            onSave={handleSaveCharacter}
            onDelete={handleDeleteCharacter}
            onAttachMediaFile={handleAttachCharacterMedia}
            onClearMedia={handleClearCharacterMedia}
            onAttachVideoFile={handleAttachCharacterVideo}
            onClearVideo={handleClearCharacterVideo}
          />
        ) : activeTab === 'personagens' ? (
          <CharacterDirectory
            characters={characters}
            resolvedAvatars={resolvedAvatars}
            onSelectCharacter={handleOpenCharacter}
            onOpenNewCharacter={() => setNewModalOpen(true)}
          />
        ) : activeTab === 'salas' ? (
          <ClassroomCharts
            characters={characters}
            roomAdjustments={roomAdjustments}
            onMoveCharacterRoom={handleMoveCharacterRoom}
            onUpdateRoomAdjustment={handleUpdateRoomAdjustment}
            onOpenCharacter={handleOpenCharacter}
          />
        ) : (
          <ItineraryPlanner
            characters={characters}
            courses={courses}
            selectedCharacterId={itineraryCharId}
            onSelectCharacterId={setItineraryCharId}
            onSaveCharacterItinerary={handleSaveItinerary}
            onSaveCourse={handleSaveCourse}
            onDeleteCourse={handleDeleteCourse}
          />
        )}
      </div>

      {/* Quiet Editorial Footer */}
      <footer className="max-w-6xl w-full mx-auto px-4 sm:px-6 pb-10 pt-4">
        <NouveauDivider className="mb-6" />
        <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-sepia">
          <p className="font-display text-base text-ink">Celestial Jeju Academy</p>
          <p>
            Solar · Gloom · Fabble · Mireling — Registro de RPG
          </p>
        </div>
      </footer>

      {newModalOpen && (
        <NewCharacterModal
          courses={courses}
          ownerId="shared_member"
          onClose={() => setNewModalOpen(false)}
          onCreate={handleCreateCharacter}
        />
      )}

      {backupModalOpen && sessionToken && (
        <BackupModal
          token={sessionToken}
          activeCount={activeCount}
          currentVersion={stateVersion}
          onClose={() => setBackupModalOpen(false)}
          onNotice={showNotice}
        />
      )}

      {/* Subtle transient feedback toast */}
      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-4 py-2.5 text-xs font-medium text-ivory bg-ink/95 border border-gold/50 rounded-sm shadow-sm max-w-sm"
        >
          {notice}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AcademyApp />
    </ErrorBoundary>
  );
}
