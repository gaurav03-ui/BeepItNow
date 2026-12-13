import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  MessageSquare,
  Moon,
  QrCode,
  Settings,
  Shirt,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { ensureUserInitialized, getPairId, updateUserSettings } from './lib/beepStore';
import { retroAudio } from './lib/audio';
import { composeAvatarPixels, DEFAULT_EQUIPPED_OUTFITS } from './lib/outfits';
import { AvatarStudioPanel } from './components/AvatarStudioPanel';
import { ChatPanel } from './components/ChatPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PipTutorialModal } from './components/PipMascot';
import { PixelAvatar } from './components/PixelAvatar';
import { PixelSparkles } from './components/PixelSparkles';
import { ProfileModal } from './components/ProfileModal';
import { QrSyncPanel } from './components/QrSyncPanel';
import { SettingsPanel } from './components/SettingsPanel';
import type {
  ActiveTab,
  ChatMessage,
  Friendship,
  UserPrivate,
  UserPublic,
} from './types';

function BeepHandheldApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [initializingProfile, setInitializingProfile] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const [myPrivate, setMyPrivate] = useState<UserPrivate | null>(null);
  const [myProfile, setMyProfile] = useState<UserPublic | null>(null);
  const [friendships, setFriendships] = useState<Friendship[]>([]);
  const [friends, setFriends] = useState<UserPublic[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('chat');
  const [selectedFriendUid, setSelectedFriendUid] = useState<string | null>(null);
  const [guestDarkMode, setGuestDarkMode] = useState(false);
  const [guestSound, setGuestSound] = useState(true);
  const [showTutorial, setShowTutorial] = useState(false);
  const [inspectedProfileUid, setInspectedProfileUid] = useState<string | null>(null);

  const starterPreviewPixels = useMemo(
    () => composeAvatarPixels(DEFAULT_EQUIPPED_OUTFITS),
    []
  );

  const initialAddCode = useMemo(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('add');
  }, []);

  useEffect(() => {
    if (initialAddCode) {
      setActiveTab('qr');
    }
  }, [initialAddCode]);

  useEffect(() => {
    if (!user || !myProfile) return;
    try {
      const seen = window.localStorage.getItem(`beep_tutorial_seen_${user.uid}`);
      if (!seen) {
        setShowTutorial(true);
      }
    } catch {
      // ignore storage issues
    }
  }, [user, myProfile]);

  const closeTutorial = () => {
    setShowTutorial(false);
    if (user) {
      try {
        window.localStorage.setItem(`beep_tutorial_seen_${user.uid}`, '1');
      } catch {
        // ignore
      }
    }
  };

  // 1. Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setInitializingProfile(true);
        try {
          await ensureUserInitialized(nextUser);
        } finally {
          setInitializingProfile(false);
        }
      } else {
        setMyPrivate(null);
        setMyProfile(null);
        setFriendships([]);
        setFriends([]);
        setMessages([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const effectiveDarkMode = myPrivate ? myPrivate.darkMode : guestDarkMode;
  const effectiveSound = myPrivate ? myPrivate.soundEnabled : guestSound;
  const effectiveSparkles = myPrivate ? myPrivate.cursorSparkles : true;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', effectiveDarkMode);
  }, [effectiveDarkMode]);

  useEffect(() => {
    retroAudio.enabled = effectiveSound;
  }, [effectiveSound]);

  // 2. User Private & Public Profile + Friendships Subscriptions
  useEffect(() => {
    if (!authReady || !user || initializingProfile) return;
    const uid = user.uid;

    const unsubPriv = onSnapshot(
      doc(db, 'usersPrivate', uid),
      (snap) => {
        if (snap.exists()) {
          setMyPrivate(snap.data() as UserPrivate);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `usersPrivate/${uid}`)
    );

    const unsubPub = onSnapshot(
      doc(db, 'usersPublic', uid),
      (snap) => {
        if (snap.exists()) {
          setMyProfile(snap.data() as UserPublic);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, `usersPublic/${uid}`)
    );

    const unsubFriends = onSnapshot(
      query(
        collection(db, 'friendships'),
        where('participants', 'array-contains', uid),
        limit(40)
      ),
      (snap) => {
        setFriendships(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Friendship));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'friendships')
    );

    return () => {
      unsubPriv();
      unsubPub();
      unsubFriends();
    };
  }, [authReady, user, initializingProfile]);

  // 3. Resolve friend public profiles from friendships
  useEffect(() => {
    if (!user) return;
    if (friendships.length === 0) {
      setFriends([]);
      return;
    }
    const uid = user.uid;
    const peerUids = friendships
      .map((f) => f.participants.find((p) => p !== uid))
      .filter((id): id is string => Boolean(id));

    let cancelled = false;
    Promise.all(
      peerUids.map(async (peerUid) => {
        try {
          const snap = await getDoc(doc(db, 'usersPublic', peerUid));
          return snap.exists() ? (snap.data() as UserPublic) : null;
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `usersPublic/${peerUid}`);
        }
      })
    ).then((profiles) => {
      if (cancelled) return;
      const valid = profiles.filter((p): p is UserPublic => Boolean(p));
      setFriends(valid);
      if (valid.length > 0) {
        setSelectedFriendUid((cur) =>
          cur && valid.some((v) => v.uid === cur) ? cur : valid[0].uid
        );
      }
    });

    return () => {
      cancelled = true;
    };
  }, [friendships, user]);

  // 4. Active Chat Messages Listener
  const activeChatId = useMemo(() => {
    if (!user || !selectedFriendUid) return null;
    return getPairId(user.uid, selectedFriendUid).pairId;
  }, [user, selectedFriendUid]);

  useEffect(() => {
    if (!authReady || !user || !activeChatId) {
      setMessages([]);
      return;
    }
    const path = `chats/${activeChatId}/messages`;
    const q = query(collection(db, 'chats', activeChatId, 'messages'), orderBy('createdAt', 'asc'), limit(60));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMessages(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as ChatMessage));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [authReady, user, activeChatId]);

  const handleGoogleSignIn = async () => {
    setLoginError(null);
    retroAudio.playButtonClick();
    try {
      await signInWithPopup(auth, googleProvider);
      retroAudio.playTradeFanfare();
    } catch (err) {
      retroAudio.playErrorBuzz();
      setLoginError(err instanceof Error ? err.message : 'Sign-in cancelled.');
    }
  };

  const handleQuickDarkToggle = async () => {
    retroAudio.playButtonClick();
    if (myPrivate) {
      await updateUserSettings(myPrivate.uid, { darkMode: !myPrivate.darkMode });
    } else {
      setGuestDarkMode((d) => !d);
    }
  };

  const handleQuickSoundToggle = async () => {
    if (myPrivate) {
      const next = !myPrivate.soundEnabled;
      retroAudio.enabled = next;
      if (next) retroAudio.playReceiveChime();
      await updateUserSettings(myPrivate.uid, { soundEnabled: next });
    } else {
      const next = !guestSound;
      setGuestSound(next);
      retroAudio.enabled = next;
      if (next) retroAudio.playReceiveChime();
    }
  };

  const tabs: Array<{ id: ActiveTab; label: string; icon: typeof MessageSquare }> = [
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'outfits', label: 'Outfits', icon: Shirt },
    { id: 'qr', label: 'Add Friend', icon: QrCode },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const cycleTab = (dir: -1 | 1) => {
    retroAudio.playButtonClick();
    const idx = tabs.findIndex((t) => t.id === activeTab);
    const nextIdx = (idx + dir + tabs.length) % tabs.length;
    setActiveTab(tabs[nextIdx].id);
  };

  const inspectedProfile = useMemo(() => {
    if (!inspectedProfileUid) return null;
    if (myProfile?.uid === inspectedProfileUid) return myProfile;
    return friends.find((f) => f.uid === inspectedProfileUid) || null;
  }, [inspectedProfileUid, myProfile, friends]);

  return (
    <div className="min-h-screen bg-[var(--shell-bg)] text-[var(--lcd-ink)] transition-colors flex flex-col">
      <PixelSparkles enabled={effectiveSparkles} darkMode={effectiveDarkMode} />
      <PipTutorialModal
        open={showTutorial}
        onClose={closeTutorial}
        onJumpToTab={(t) => setActiveTab(t)}
      />
      <ProfileModal
        profile={inspectedProfile}
        isMe={Boolean(myProfile && inspectedProfile && myProfile.uid === inspectedProfile.uid)}
        onClose={() => setInspectedProfileUid(null)}
      />

      {/* Outer Handheld Console Frame */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 flex-1 flex flex-col">
        <div className="pixel-shell-card p-3 sm:p-5 flex-1 flex flex-col gap-4">
          {/* 3-Zone Top Bar Contract inside Handheld Shell Header */}
          <header className="flex flex-wrap items-center justify-between gap-8 pb-3 border-b-2 border-[var(--shell-border)]">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                retroAudio.playButtonClick();
                setActiveTab('chat');
              }}
              className="font-pixel-display text-xl tracking-tight text-[var(--lcd-ink)] dark:text-[#5cff47] whitespace-nowrap shrink-0"
            >
              BEEP
            </a>

            {user && myProfile ? (
              <nav className="flex items-center gap-4 sm:gap-6 overflow-x-auto">
                {tabs.map((t) => {
                  const active = activeTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        retroAudio.playButtonClick();
                        setActiveTab(t.id);
                      }}
                      className={`font-pixel-body text-xs sm:text-sm whitespace-nowrap shrink-0 pb-0.5 border-b-2 cursor-pointer transition-colors ${
                        active
                          ? 'border-[#ff2e93] text-[#ff2e93] font-bold'
                          : 'border-transparent text-[var(--lcd-ink)] hover:border-[var(--lcd-ink)]'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </nav>
            ) : (
              <div className="font-pixel-mono text-lg opacity-80 whitespace-nowrap shrink-0">
                COZY 90S HANDHELD MESSENGER
              </div>
            )}

            <div className="shrink-0">
              <button
                type="button"
                onClick={() => void handleQuickDarkToggle()}
                className="pixel-btn px-3 py-1.5 bg-[#ff2e93] text-white font-pixel-body text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                {effectiveDarkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {effectiveDarkMode ? 'DAY LCD' : 'DARK LCD'}
              </button>
            </div>
          </header>

          {/* Handheld Body */}
          <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
            <main className="xl:col-span-10 lcd-screen p-3 sm:p-5 flex flex-col min-h-[560px]">
              {!authReady || initializingProfile ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
                  <div className="font-pixel-display text-sm">WAKING UP PIP...</div>
                  <div className="w-48 h-4 border-2 border-[var(--lcd-ink)] p-0.5">
                    <div className="h-full w-2/3 bg-[#ff2e93]" />
                  </div>
                </div>
              ) : !user || !myProfile || !myPrivate ? (
                <div className="flex-1 flex items-center justify-center p-4">
                  <div className="max-w-xl w-full lcd-panel p-6 sm:p-8 space-y-6 text-center">
                    <div className="flex justify-center">
                      <PixelAvatar pixels={starterPreviewPixels} size={88} />
                    </div>
                    <div className="space-y-2">
                      <h1 className="font-pixel-display text-lg sm:text-xl leading-relaxed">
                        WELCOME TO BEEP
                      </h1>
                      <p className="font-pixel-body text-xs sm:text-sm leading-relaxed opacity-90">
                        YOUR COZY 1990S HANDHELD FOR SECRET CHATS, EARNING CHAT TOKENS, PIXEL QR FRIENDS &amp; 8-BIT OUTFITS.
                      </p>
                    </div>

                    {loginError && (
                      <div className="p-2.5 bg-[#ff2e93] text-white font-pixel-body text-xs">
                        {loginError}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => void handleGoogleSignIn()}
                        className="pixel-btn px-6 py-3 bg-[#ff2e93] text-white font-pixel-display text-xs cursor-pointer"
                      >
                        SIGN IN WITH GOOGLE
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleQuickSoundToggle()}
                        className="pixel-btn px-4 py-3 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        {effectiveSound ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                        {effectiveSound ? 'AUDIO ON' : 'MUTED'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col">
                  {activeTab === 'chat' && (
                    <ChatPanel
                      myProfile={myProfile}
                      friends={friends}
                      selectedFriendUid={selectedFriendUid}
                      onSelectFriend={setSelectedFriendUid}
                      messages={messages}
                      activeChatId={activeChatId}
                      burnMode={myPrivate.burnMode}
                      onOpenQr={() => setActiveTab('qr')}
                      onOpenOutfits={() => setActiveTab('outfits')}
                      onInspectProfile={(p) => setInspectedProfileUid(p.uid)}
                    />
                  )}

                  {activeTab === 'outfits' && (
                    <AvatarStudioPanel myProfile={myProfile} friends={friends} />
                  )}

                  {activeTab === 'qr' && (
                    <QrSyncPanel
                      myProfile={myProfile}
                      darkMode={effectiveDarkMode}
                      initialAddCode={initialAddCode}
                      onFriendAdded={(uid, friendProfile) => {
                        if (friendProfile) {
                          setFriends((prev) =>
                            prev.some((f) => f.uid === uid) ? prev : [...prev, friendProfile]
                          );
                        }
                        setSelectedFriendUid(uid);
                        setActiveTab('chat');
                      }}
                    />
                  )}

                  {activeTab === 'settings' && (
                    <SettingsPanel
                      myProfile={myProfile}
                      myPrivate={myPrivate}
                      onSignOut={() => void signOut(auth)}
                    />
                  )}
                </div>
              )}
            </main>

            {/* Right Hardware Tactile Console Rail */}
            <aside className="xl:col-span-2 flex xl:flex-col justify-between gap-4 p-3 bg-[var(--shell-bg)] border-2 border-[var(--shell-border)]">
              <button
                type="button"
                disabled={!myProfile}
                onClick={() => {
                  if (!myProfile) return;
                  retroAudio.playButtonClick();
                  setInspectedProfileUid(myProfile.uid);
                }}
                title={myProfile ? 'View My Profile' : undefined}
                className="flex items-center gap-2.5 text-left disabled:cursor-default cursor-pointer hover:opacity-90"
              >
                <PixelAvatar
                  pixels={myProfile?.avatarPixels || starterPreviewPixels}
                  size={44}
                />
                <div className="min-w-0">
                  <div className="font-pixel-body text-xs font-bold truncate">
                    {myProfile?.handle || 'GUEST'}
                  </div>
                  <div className="font-pixel-mono text-sm opacity-85 truncate">
                    {myProfile ? `${myProfile.bpBalance} TOKENS` : 'OFFLINE'}
                  </div>
                  {myProfile && (
                    <div className="font-pixel-mono text-[11px] text-[#ff2e93] font-bold">
                      VIEW PROFILE
                    </div>
                  )}
                </div>
              </button>

              {user && myProfile && (
                <button
                  type="button"
                  onClick={() => {
                    retroAudio.playButtonClick();
                    setShowTutorial(true);
                  }}
                  className="pixel-btn px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-xs font-bold cursor-pointer"
                >
                  ? PIP GUIDE
                </button>
              )}

              <div className="hidden sm:flex flex-col items-center gap-1.5">
                <div className="font-pixel-mono text-xs opacity-75">CHANNEL PAD</div>
                <div className="grid grid-cols-3 gap-1 w-24">
                  <div />
                  <button
                    type="button"
                    aria-label="Previous tab"
                    onClick={() => cycleTab(-1)}
                    className="h-7 bg-[#252830] text-white border-2 border-black font-pixel-mono text-sm cursor-pointer active:translate-y-0.5"
                  >
                    ▲
                  </button>
                  <div />
                  <button
                    type="button"
                    aria-label="Previous tab"
                    onClick={() => cycleTab(-1)}
                    className="h-7 bg-[#252830] text-white border-2 border-black font-pixel-mono text-sm cursor-pointer active:translate-y-0.5"
                  >
                    ◀
                  </button>
                  <div className="h-7 bg-[#252830] border-2 border-black" />
                  <button
                    type="button"
                    aria-label="Next tab"
                    onClick={() => cycleTab(1)}
                    className="h-7 bg-[#252830] text-white border-2 border-black font-pixel-mono text-sm cursor-pointer active:translate-y-0.5"
                  >
                    ▶
                  </button>
                  <div />
                  <button
                    type="button"
                    aria-label="Next tab"
                    onClick={() => cycleTab(1)}
                    className="h-7 bg-[#252830] text-white border-2 border-black font-pixel-mono text-sm cursor-pointer active:translate-y-0.5"
                  >
                    ▼
                  </button>
                  <div />
                </div>
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleQuickSoundToggle()}
                  title="Toggle 8-Bit Audio"
                  className="pixel-btn w-11 h-11 bg-[#ff2e93] text-white font-pixel-display text-[10px] flex flex-col items-center justify-center cursor-pointer"
                >
                  <span>A</span>
                  <span className="font-pixel-mono text-[10px] leading-none">
                    {effectiveSound ? 'SFX' : 'OFF'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => retroAudio.playReceiveChime()}
                  title="Test 8-Bit Chime"
                  className="pixel-btn w-11 h-11 bg-[#ff2e93] text-white font-pixel-display text-[10px] flex flex-col items-center justify-center cursor-pointer"
                >
                  <span>B</span>
                  <span className="font-pixel-mono text-[10px] leading-none">BEEP</span>
                </button>
              </div>

              <div className="hidden xl:flex flex-col gap-1.5 px-2 pt-2" aria-hidden="true">
                {[0, 1, 2, 3].map((slot) => (
                  <div
                    key={slot}
                    className="h-1.5 w-full bg-[var(--shell-border)] opacity-60"
                  />
                ))}
              </div>
            </aside>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BeepHandheldApp />
    </ErrorBoundary>
  );
}
