import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  makeUniqueId,
  OperationType,
  testConnection,
} from '../firebase';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  HUT40_LOGO_URL,
  SCHOOL_LOGO_URL,
  type ActivityLog,
  type Announcement,
  type AppSettings,
  type ClassRoom,
  type Competition,
  type FutsalPlayer,
  type FutsalTeam,
  type GalleryItem,
  type Judge,
  type JudgePublicProfile,
  type JudgingCriteria,
  type LiveScoreEvent,
  type MatchResult,
  type MatchScheduleItem,
  type NotificationItem,
  type Participant,
  type ScoreRecord,
  type SportsmanshipEvaluator,
  type SportsmanshipResult,
  type SportsmanshipScore,
  type UserProfile,
  type UserRole,
  type VoteAccessCode,
  type VoteTally,
  type VotingConfig,
  type WinnerRecord,
} from '../types';
import {
  DEFAULT_SETTINGS,
  SEED_ANNOUNCEMENTS,
  SEED_CLASSES,
  SEED_COMPETITIONS,
  SEED_CRITERIA,
  SEED_FUTSAL_PLAYERS,
  SEED_FUTSAL_TEAMS,
  SEED_JUDGES,
  SEED_NOTIFICATIONS,
  SEED_PARTICIPANTS,
  SEED_SCHEDULES,
  SEED_SCORES,
  SEED_WINNERS,
} from '../data/seedData';
import { generateKnockoutBracket } from '../utils/bracketGenerator';

export interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  // Auth & RBAC
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  effectiveRole: UserRole;
  isAdmin: boolean;
  isOperator: boolean;
  isJudge: boolean;
  assignedCompetitionId: string;
  canScoreCompetition: (compId: string) => boolean;
  canOperateLive: boolean;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;

  // Data
  loading: boolean;
  dbOnline: boolean;
  settings: AppSettings;
  competitions: Competition[];
  participants: Participant[];
  teams: FutsalTeam[];
  players: FutsalPlayer[];
  judges: Judge[];
  judgePublicProfiles: JudgePublicProfile[];
  criteria: JudgingCriteria[];
  scores: ScoreRecord[];
  schedules: MatchScheduleItem[];
  matches: MatchResult[];
  liveEvents: LiveScoreEvent[];
  winners: WinnerRecord[];
  announcements: Announcement[];
  classes: ClassRoom[];
  notifications: NotificationItem[];
  gallery: GalleryItem[];
  activityLogs: ActivityLog[];
  usersList: UserProfile[];
  sportsmanshipEvaluators: SportsmanshipEvaluator[];
  sportsmanshipScores: SportsmanshipScore[];
  sportsmanshipResults: SportsmanshipResult[];
  votingConfig: VotingConfig;
  voteTallies: VoteTally[];
  voteAccessCodes: VoteAccessCode[];
  isSportsmanshipEvaluatorUser: boolean;
  schoolLogoSrc: string;
  hutLogoSrc: string;

  // Actions
  refreshAll: () => Promise<void>;
  refreshAdminLists: () => Promise<void>;
  refreshV5Data: () => Promise<void>;
  logActivity: (action: string, targetType: string, targetId: string, detail: string) => Promise<void>;
  pushNotification: (category: NotificationItem['category'], title: string, message: string) => Promise<void>;
  seedInitialData: () => Promise<void>;
  seeding: boolean;

  // Toasts
  toasts: ToastItem[];
  showToast: (message: string, type?: ToastItem['type']) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [dbOnline, setDbOnline] = useState(true);
  const [loading, setLoading] = useState(true);
  const [seeding, setSeeding] = useState(false);

  const [settings, setSettings] = useState<AppSettings>({ ...DEFAULT_SETTINGS, seeded: false });
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [teams, setTeams] = useState<FutsalTeam[]>([]);
  const [players, setPlayers] = useState<FutsalPlayer[]>([]);
  const [judges, setJudges] = useState<Judge[]>([]);
  const [judgePublicProfiles, setJudgePublicProfiles] = useState<JudgePublicProfile[]>([]);
  const [criteria, setCriteria] = useState<JudgingCriteria[]>([]);
  const [scores, setScores] = useState<ScoreRecord[]>([]);
  const [schedules, setSchedules] = useState<MatchScheduleItem[]>([]);
  const [matches, setMatches] = useState<MatchResult[]>([]);
  const [liveEvents, setLiveEvents] = useState<LiveScoreEvent[]>([]);
  const [winners, setWinners] = useState<WinnerRecord[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [classes, setClasses] = useState<ClassRoom[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [sportsmanshipEvaluators, setSportsmanshipEvaluators] = useState<SportsmanshipEvaluator[]>([]);
  const [sportsmanshipScores, setSportsmanshipScores] = useState<SportsmanshipScore[]>([]);
  const [sportsmanshipResults, setSportsmanshipResults] = useState<SportsmanshipResult[]>([]);
  const [votingConfig, setVotingConfig] = useState<VotingConfig>({
    id: 'main',
    title: 'Voting Kelas Terfavorit HUT ke-40 Tahun 2027',
    description: 'Pilih satu kelas favorit Anda selama rangkaian HUT SMA Negeri 1 Tejakula ke-40. Hasil voting tidak memengaruhi poin Juara Umum.',
    isOpen: false,
    isLocked: false,
    authMode: 'both',
    showLiveResults: true,
  });
  const [voteTallies, setVoteTallies] = useState<VoteTally[]>([]);
  const [voteAccessCodes, setVoteAccessCodes] = useState<VoteAccessCode[]>([]);
  const [isSportsmanshipEvaluatorUser, setIsSportsmanshipEvaluatorUser] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const schoolLogoSrc = settings.schoolLogoDataUrl || SCHOOL_LOGO_URL;
  const hutLogoSrc = settings.hutLogoDataUrl || HUT40_LOGO_URL;

  const showToast = useCallback((message: string, type: ToastItem['type'] = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Derive RBAC roles strictly from auth + Firestore profile
  const isBootstrap = Boolean(user?.emailVerified && user.email === BOOTSTRAP_ADMIN_EMAIL);
  const effectiveRole: UserRole = isBootstrap
    ? 'super_admin'
    : profile?.role || 'publik';
  const isAdmin = effectiveRole === 'super_admin';
  const isOperator = effectiveRole === 'operator';
  const isJudge = effectiveRole === 'juri';
  const assignedCompetitionId = profile?.assignedCompetitionId || '';
  const canOperateLive = isAdmin || isOperator;
  const canScoreCompetition = useCallback(
    (compId: string) => isAdmin || (isJudge && assignedCompetitionId === compId),
    [isAdmin, isJudge, assignedCompetitionId]
  );

  // Startup connectivity check
  useEffect(() => {
    testConnection().then((ok) => setDbOnline(ok));
  }, []);

  // Auth listener & profile hydration
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setProfile(null);
        setJudges([]);
        setActivityLogs([]);
        setUsersList([]);
        setAuthReady(true);
        return;
      }

      try {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          setProfile(snap.data() as UserProfile);
        } else if (firebaseUser.emailVerified && firebaseUser.email) {
          const role: UserRole =
            firebaseUser.email === BOOTSTRAP_ADMIN_EMAIL ? 'super_admin' : 'publik';
          const newProfile: UserProfile = {
            uid: firebaseUser.uid,
            displayName: (firebaseUser.displayName || firebaseUser.email.split('@')[0]).slice(0, 120),
            email: firebaseUser.email.slice(0, 160),
            role,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          await setDoc(userRef, newProfile);
          setProfile({ ...newProfile, createdAt: new Date(), updatedAt: new Date() });
        }
      } catch (err) {
        console.error('Gagal memuat profil pengguna:', err);
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // One-time refresh of non-realtime collections (quota-efficient)
  const refreshAll = useCallback(async () => {
    try {
      const [
        compSnap,
        teamSnap,
        playerSnap,
        critSnap,
        scoreSnap,
        schedSnap,
        winSnap,
        annSnap,
        judgePubSnap,
        classSnap,
        gallerySnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'competitions'), orderBy('order', 'asc'), limit(20))),
        getDocs(query(collection(db, 'teams'), limit(100))),
        getDocs(query(collection(db, 'players'), limit(300))),
        getDocs(query(collection(db, 'judgingCriteria'), limit(100))),
        getDocs(query(collection(db, 'scores'), limit(400))),
        getDocs(query(collection(db, 'matchSchedule'), limit(100))),
        getDocs(query(collection(db, 'winners'), limit(20))),
        getDocs(query(collection(db, 'announcements'), limit(50))),
        getDocs(query(collection(db, 'judgePublicProfiles'), limit(100))),
        getDocs(query(collection(db, 'classes'), limit(60))),
        getDocs(query(collection(db, 'gallery'), limit(120))),
      ]);

      setCompetitions(compSnap.docs.map((d) => d.data() as Competition));
      setTeams(
        teamSnap.docs
          .map((d) => d.data() as FutsalTeam)
          .sort((a, b) => (a.drawNumber || 999) - (b.drawNumber || 999))
      );
      setPlayers(playerSnap.docs.map((d) => d.data() as FutsalPlayer));
      setCriteria(
        critSnap.docs
          .map((d) => d.data() as JudgingCriteria)
          .sort((a, b) => a.order - b.order)
      );
      setScores(scoreSnap.docs.map((d) => d.data() as ScoreRecord));
      setSchedules(
        schedSnap.docs
          .map((d) => d.data() as MatchScheduleItem)
          .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`))
      );
      setWinners(winSnap.docs.map((d) => d.data() as WinnerRecord));
      setAnnouncements(
        annSnap.docs
          .map((d) => d.data() as Announcement)
          .sort((a, b) => b.date.localeCompare(a.date))
      );
      setJudgePublicProfiles(judgePubSnap.docs.map((d) => d.data() as JudgePublicProfile));
      setClasses(
        classSnap.docs
          .map((d) => d.data() as ClassRoom)
          .sort((a, b) => {
            const gRank = (g: string) => (g === 'X' ? 1 : g === 'XI' ? 2 : 3);
            if (gRank(a.grade) !== gRank(b.grade)) return gRank(a.grade) - gRank(b.grade);
            return a.name.localeCompare(b.name, 'id', { numeric: true });
          })
      );
      setGallery(
        gallerySnap.docs
          .map((d) => d.data() as GalleryItem)
          .sort((a, b) => (b.eventDate || '').localeCompare(a.eventDate || ''))
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, 'public_collections');
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshAdminLists = useCallback(async () => {
    if (!authReady || !user || !isAdmin) return;
    try {
      const [uSnap, jSnap, lSnap] = await Promise.all([
        getDocs(query(collection(db, 'users'), limit(150))),
        getDocs(query(collection(db, 'judges'), limit(100))),
        getDocs(query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(150))),
      ]);
      setUsersList(uSnap.docs.map((d) => d.data() as UserProfile));
      setJudges(jSnap.docs.map((d) => d.data() as Judge));
      setActivityLogs(lSnap.docs.map((d) => d.data() as ActivityLog));
    } catch (error) {
      console.error('Gagal memuat daftar admin:', error);
    }
  }, [authReady, user, isAdmin]);

  const refreshV5Data = useCallback(async () => {
    try {
      const [srSnap, vcSnap, vtSnap] = await Promise.all([
        getDocs(query(collection(db, 'sportsmanshipResults'), limit(60))),
        getDoc(doc(db, 'votingConfig', 'main')),
        getDocs(query(collection(db, 'voteTallies'), limit(60))),
      ]);
      setSportsmanshipResults(
        srSnap.docs
          .map((d) => d.data() as SportsmanshipResult)
          .filter((r) => r.isOfficial)
          .sort((a, b) => b.finalScore - a.finalScore)
      );
      if (vcSnap.exists()) {
        setVotingConfig(vcSnap.data() as VotingConfig);
      }
      setVoteTallies(
        vtSnap.docs
          .map((d) => d.data() as VoteTally)
          .sort((a, b) => b.count - a.count)
      );
    } catch (err) {
      console.error('Gagal memuat data V5 publik:', err);
    }

    if (!authReady || !user) {
      setIsSportsmanshipEvaluatorUser(false);
      setSportsmanshipScores([]);
      setSportsmanshipEvaluators([]);
      setVoteAccessCodes([]);
      return;
    }

    try {
      const evalDoc = await getDoc(doc(db, 'sportsmanshipEvaluators', user.uid));
      const isEval = evalDoc.exists() && Boolean((evalDoc.data() as SportsmanshipEvaluator).isActive);
      setIsSportsmanshipEvaluatorUser(isEval);

      if (isAdmin) {
        const [evSnap, scSnap, codeSnap] = await Promise.all([
          getDocs(query(collection(db, 'sportsmanshipEvaluators'), limit(100))),
          getDocs(query(collection(db, 'sportsmanshipScores'), limit(400))),
          getDocs(query(collection(db, 'voteAccessCodes'), limit(500))),
        ]);
        setSportsmanshipEvaluators(evSnap.docs.map((d) => d.data() as SportsmanshipEvaluator));
        setSportsmanshipScores(scSnap.docs.map((d) => d.data() as SportsmanshipScore));
        setVoteAccessCodes(codeSnap.docs.map((d) => d.data() as VoteAccessCode));
      } else if (isEval) {
        const scSnap = await getDocs(
          query(
            collection(db, 'sportsmanshipScores'),
            where('evaluatorUid', '==', user.uid),
            limit(100)
          )
        );
        setSportsmanshipScores(scSnap.docs.map((d) => d.data() as SportsmanshipScore));
      } else {
        setSportsmanshipScores([]);
      }
    } catch (err) {
      console.error('Gagal memuat data penilaian sportivitas / kode voting:', err);
    }
  }, [authReady, user, isAdmin]);

  // Initial load of public data
  useEffect(() => {
    refreshAll().catch((err) => {
      console.error('Initial load failed:', err);
      setLoading(false);
    });
  }, [refreshAll]);

  // Load admin lists once authenticated as Super Admin
  useEffect(() => {
    if (authReady && isAdmin) {
      refreshAdminLists();
    }
  }, [authReady, isAdmin, refreshAdminLists]);

  // Load V5 data once auth readiness settles
  useEffect(() => {
    if (authReady) {
      refreshV5Data();
    }
  }, [authReady, user, isAdmin, refreshV5Data]);

  // REAL-TIME onSnapshot listeners strictly for live-sync data
  useEffect(() => {
    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'main'),
      (snap) => {
        if (snap.exists()) {
          setSettings(snap.data() as AppSettings);
        }
      },
      (err) => handleFirestoreError(err, OperationType.GET, 'settings/main')
    );

    const unsubMatches = onSnapshot(
      query(collection(db, 'matchResults'), limit(80)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as MatchResult)
          .sort((a, b) => a.matchNumber - b.matchNumber);
        setMatches(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'matchResults')
    );

    const unsubEvents = onSnapshot(
      query(collection(db, 'liveScoreEvents'), orderBy('createdAt', 'desc'), limit(120)),
      (snap) => {
        setLiveEvents(snap.docs.map((d) => d.data() as LiveScoreEvent));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'liveScoreEvents')
    );

    const unsubParticipants = onSnapshot(
      query(collection(db, 'participants'), limit(200)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as Participant)
          .sort((a, b) => (a.drawNumber || 999) - (b.drawNumber || 999));
        setParticipants(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'participants')
    );

    const unsubNotifs = onSnapshot(
      query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(40)),
      (snap) => {
        setNotifications(snap.docs.map((d) => d.data() as NotificationItem));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
    );

    return () => {
      unsubSettings();
      unsubMatches();
      unsubEvents();
      unsubParticipants();
      unsubNotifs();
    };
  }, []);

  const pushNotification = useCallback(
    async (category: NotificationItem['category'], title: string, message: string) => {
      if (!auth.currentUser) return;
      try {
        const id = makeUniqueId('notif');
        await setDoc(doc(db, 'notifications', id), {
          id,
          category,
          title: title.slice(0, 160),
          message: message.slice(0, 400),
          createdByUid: auth.currentUser.uid,
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Gagal mengirim notifikasi publik:', err);
      }
    },
    []
  );

  const logActivity = useCallback(
    async (action: string, targetType: string, targetId: string, detail: string) => {
      if (!auth.currentUser) return;
      try {
        const id = makeUniqueId('log');
        await setDoc(doc(db, 'activityLogs', id), {
          id,
          actorUid: auth.currentUser.uid,
          actorName: (profile?.displayName || auth.currentUser.displayName || auth.currentUser.email || 'Petugas').slice(0, 120),
          actorRole: effectiveRole,
          action: action.slice(0, 80),
          targetType: targetType.slice(0, 60),
          targetId: targetId.slice(0, 128),
          detail: detail.slice(0, 500),
          createdAt: serverTimestamp(),
        });
      } catch (err) {
        console.error('Gagal mencatat log aktivitas:', err);
      }
    },
    [profile, effectiveRole]
  );

  const loginWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Berhasil masuk ke sistem.', 'success');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      let message = 'Login Google gagal. Silakan coba lagi.';
      if (code === 'auth/unauthorized-domain') {
        message = `Domain "${host}" belum diizinkan. Tambahkan ke Firebase Console → Authentication → Settings → Authorized domains.`;
      } else if (code === 'auth/popup-blocked') {
        message = 'Popup login diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.';
      } else if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        message = 'Jendela login Google ditutup sebelum selesai.';
      } else if (code === 'auth/operation-not-allowed') {
        message = 'Metode login Google belum diaktifkan di Firebase Console → Authentication → Sign-in method.';
      } else if (code === 'auth/network-request-failed') {
        message = 'Koneksi internet bermasalah saat menghubungi Google Sign-In.';
      }
      showToast(message, 'error');
      console.error('Google Sign-In error:', code, err);
    }
  }, [showToast]);

  const logout = useCallback(async () => {
    try {
      await signOut(auth);
      showToast('Anda telah keluar dari sistem.', 'info');
    } catch (err) {
      console.error(err);
    }
  }, [showToast]);

  // Explicit Admin-triggered seeding (guarded once)
  const seedInitialData = useCallback(async () => {
    if (!isAdmin || !auth.currentUser) {
      showToast('Hanya Super Admin yang dapat memuat data awal.', 'error');
      return;
    }
    setSeeding(true);
    try {
      const batch1 = writeBatch(db);
      const now = serverTimestamp();

      batch1.set(doc(db, 'settings', 'main'), { ...DEFAULT_SETTINGS, updatedAt: now });

      for (const c of SEED_COMPETITIONS) {
        batch1.set(doc(db, 'competitions', c.id), { ...c, createdAt: now, updatedAt: now });
      }
      for (const cr of SEED_CRITERIA) {
        batch1.set(doc(db, 'judgingCriteria', cr.id), { ...cr, updatedAt: now });
      }
      for (const p of SEED_PARTICIPANTS) {
        batch1.set(doc(db, 'participants', p.id), { ...p, createdAt: now, updatedAt: now });
      }
      for (const j of SEED_JUDGES) {
        batch1.set(doc(db, 'judges', j.id), { ...j, createdAt: now, updatedAt: now });
        batch1.set(doc(db, 'judgePublicProfiles', j.id), {
          id: j.id,
          code: j.code,
          name: j.name,
          competitionId: j.competitionId,
          institution: j.institution,
          isActive: j.isActive,
          updatedAt: now,
        });
      }
      for (const sc of SEED_SCORES) {
        batch1.set(doc(db, 'scores', sc.id), {
          ...sc,
          updatedByUid: auth.currentUser.uid,
          createdAt: now,
          updatedAt: now,
        });
      }
      for (const s of SEED_SCHEDULES) {
        batch1.set(doc(db, 'matchSchedule', s.id), { ...s, createdAt: now, updatedAt: now });
      }
      for (const a of SEED_ANNOUNCEMENTS) {
        batch1.set(doc(db, 'announcements', a.id), { ...a, createdAt: now, updatedAt: now });
      }
      for (const w of SEED_WINNERS) {
        batch1.set(doc(db, 'winners', w.id), { ...w, updatedAt: now });
      }
      for (const cls of SEED_CLASSES) {
        batch1.set(doc(db, 'classes', cls.id), { ...cls, createdAt: now, updatedAt: now });
      }
      for (const n of SEED_NOTIFICATIONS) {
        batch1.set(doc(db, 'notifications', n.id), {
          ...n,
          createdByUid: auth.currentUser.uid,
          createdAt: now,
        });
      }
      await batch1.commit();

      // Batch 2: 23 Futsal teams + 69 players + 23 knockout bracket matches
      const batch2 = writeBatch(db);
      for (const t of SEED_FUTSAL_TEAMS) {
        batch2.set(doc(db, 'teams', t.id), { ...t, createdAt: now, updatedAt: now });
      }
      for (const pl of SEED_FUTSAL_PLAYERS) {
        batch2.set(doc(db, 'players', pl.id), { ...pl, createdAt: now, updatedAt: now });
      }
      const bracketMatches = generateKnockoutBracket(SEED_FUTSAL_TEAMS, {
        halfMinutes: 15,
        breakMinutes: 5,
        extraMinutes: 5,
        startDate: '2027-08-18',
      });
      for (const m of bracketMatches) {
        batch2.set(doc(db, 'matchResults', m.id), { ...m, updatedAt: now });
      }
      await batch2.commit();

      await logActivity('SEED_DATA', 'system', 'main', 'Inisialisasi 5 cabang lomba, 23 tim futsal, bagan gugur, juri, peserta, dan jadwal.');
      await refreshAll();
      await refreshAdminLists();
      showToast('Data awal HUT ke-40 SMAN 1 Tejakula berhasil dimuat ke Firebase.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'seed_initial_data');
    } finally {
      setSeeding(false);
    }
  }, [isAdmin, logActivity, refreshAll, refreshAdminLists, showToast]);

  return (
    <AppContext.Provider
      value={{
        authReady,
        user,
        profile,
        effectiveRole,
        isAdmin,
        isOperator,
        isJudge,
        assignedCompetitionId,
        canScoreCompetition,
        canOperateLive,
        loginWithGoogle,
        logout,
        loading,
        dbOnline,
        settings,
        competitions,
        participants,
        teams,
        players,
        judges,
        judgePublicProfiles,
        criteria,
        scores,
        schedules,
        matches,
        liveEvents,
        winners,
        announcements,
        classes,
        notifications,
        gallery,
        activityLogs,
        usersList,
        sportsmanshipEvaluators,
        sportsmanshipScores,
        sportsmanshipResults,
        votingConfig,
        voteTallies,
        voteAccessCodes,
        isSportsmanshipEvaluatorUser,
        schoolLogoSrc,
        hutLogoSrc,
        refreshAll,
        refreshAdminLists,
        refreshV5Data,
        logActivity,
        pushNotification,
        seedInitialData,
        seeding,
        toasts,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp harus digunakan di dalam AppProvider.');
  return ctx;
}
