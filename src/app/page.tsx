'use client';

import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import {
  Award,
  ChevronRight,
  Compass,
  HelpCircle,
  Home,
  Menu,
  Moon,
  Palette,
  Search,
  Settings,
  Sparkles,
  Stars,
  Sun,
  Target,
  UserSquare2,
  X
} from 'lucide-react';
import { AccountView } from '@/components/AccountView';
import { AmbientCanvas } from '@/components/AmbientCanvas';
import { CommandPalette } from '@/components/CommandPalette';
import { ExplorationView } from '@/components/ExplorationView';
import { GoalsView } from '@/components/GoalsView';
import { NexusCrest } from '@/components/NexusCrest';
import { OnboardingTour } from '@/components/OnboardingTour';
import { OverviewView } from '@/components/OverviewView';
import { RankingsView } from '@/components/RankingsView';
import { ShowcaseView } from '@/components/ShowcaseView';
import { SyncModal } from '@/components/SyncModal';
import { ThemeStudioDrawer } from '@/components/ThemeStudioDrawer';
import { WelcomeAuthModal } from '@/components/WelcomeAuthModal';
import { WishesView } from '@/components/WishesView';
import { getRegionAtmosphere, getRegionBackgroundImage, REGION_ATMOSPHERE } from '@/lib/assets';
import { DEFAULT_THEME_CONFIG, THEME_PRESETS } from '@/lib/demo-data';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  loadUserCloudData,
  type CloudGameAccountSummary
} from '@/lib/supabase-cloud';
import type {
  CharacterBuild,
  CharacterGoal,
  MainTab,
  PlayerProfile,
  ThemeConfig,
  WishBanner,
  WishEntry
} from '@/types/nexus';

const STORAGE_KEY = 'teyvat_nexus_real_v1';
const TOUR_STORAGE_KEY = 'teyvat_nexus_tour_done_v2';
const DEFAULT_UID = '';

interface PersistedState {
  lastUid: string;
  lastProfile: PlayerProfile | null;
  theme: ThemeConfig;
  goals: CharacterGoal[];
  wishes: Record<WishBanner, WishEntry[]>;
  activeBanner: WishBanner;
  guaranteed: Record<WishBanner, boolean>;
  resin: number | null;
  checkinDays: boolean[];
  domainDone: Record<string, boolean>;
}

const DEFAULT_PERSIST: PersistedState = {
  lastUid: DEFAULT_UID,
  lastProfile: null,
  theme: DEFAULT_THEME_CONFIG,
  goals: [],
  wishes: { character: [], weapon: [], standard: [] },
  activeBanner: 'character',
  guaranteed: { character: false, weapon: false, standard: false },
  resin: null,
  checkinDays: [false, false, false, false, false, false, false],
  domainDone: {}
};

const NAV_ITEMS: Array<{ key: MainTab; label: string; icon: typeof Home }> = [
  { key: 'overview', label: 'Visão Geral', icon: Home },
  { key: 'showcase', label: 'Personagens', icon: UserSquare2 },
  { key: 'goals', label: 'Metas & Planos', icon: Target },
  { key: 'rankings', label: 'Builds Ideais', icon: Award },
  { key: 'wishes', label: 'Desejos', icon: Sparkles },
  { key: 'exploration', label: 'Exploração', icon: Compass },
  { key: 'account', label: 'Conta', icon: Settings }
];

export default function TeyvatNexusPage() {
  const [activeTab, setActiveTab] = useState<MainTab>('overview');
  const [showcaseMode, setShowcaseMode] = useState<'gallery' | 'detail'>('gallery');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Restaura aba e modo ao recarregar a página (F5 não volta mais para a tela inicial!)
  useEffect(() => {
    try {
      const savedTab = sessionStorage.getItem('teyvat-nexus-active-tab') as MainTab | null;
      const savedMode = sessionStorage.getItem('teyvat-nexus-showcase-mode') as
        | 'gallery'
        | 'detail'
        | null;
      if (savedTab && NAV_ITEMS.some((n) => n.key === savedTab)) {
        setActiveTab(savedTab);
      }
      if (savedMode === 'gallery' || savedMode === 'detail') {
        setShowcaseMode(savedMode);
      }
    } catch {
      // Ignora erro de sessionStorage
    }
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem('teyvat-nexus-active-tab', activeTab);
      sessionStorage.setItem('teyvat-nexus-showcase-mode', showcaseMode);
    } catch {
      // Ignora erro de sessionStorage
    }
  }, [activeTab, showcaseMode]);

  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [selectedCharId, setSelectedCharId] = useState<string>('');
  const [hoveredGalleryChar, setHoveredGalleryChar] = useState<CharacterBuild | null>(null);
  const [uidQuery, setUidQuery] = useState<string>(DEFAULT_UID);

  const [themeStudioOpen, setThemeStudioOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [syncInitialMode, setSyncInitialMode] = useState<'uid' | 'cookies' | 'json'>('uid');

  // Abre o Tutorial Interativo na primeira visita; se já viu o tutorial e não tem perfil, abre o Pop-up de Login/UID
  useEffect(() => {
    try {
      const done = localStorage.getItem(TOUR_STORAGE_KEY);
      if (done !== '1') {
        setTourOpen(true);
      } else {
        const saved = localStorage.getItem(STORAGE_KEY);
        const parsed = saved ? (JSON.parse(saved) as Partial<PersistedState>) : null;
        if (!parsed?.lastUid && !parsed?.lastProfile) {
          setAuthModalOpen(true);
        }
      }
    } catch {
      // Ignora erro de localStorage
    }
  }, []);

  const closeTour = (markDone = true) => {
    setTourOpen(false);
    if (markDone) {
      try {
        localStorage.setItem(TOUR_STORAGE_KEY, '1');
      } catch {
        // Ignora erro de localStorage
      }
    }
    if (!profile && !cloudUserId) {
      setAuthModalOpen(true);
    }
  };

  // Atalho global Ctrl+K / Cmd+K para a Busca Rápida Universal 2.0
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const [persist, setPersist] = useState<PersistedState>(DEFAULT_PERSIST);
  const [hydrated, setHydrated] = useState(false);

  // Autenticação e nuvem Supabase (mesmo banco genshin-impact-pessoal)
  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [cloudUserEmail, setCloudUserEmail] = useState<string | null>(null);
  const [cloudAuthBusy, setCloudAuthBusy] = useState(false);
  const [cloudAuthError, setCloudAuthError] = useState<string | null>(null);
  const [cloudAuthNotice, setCloudAuthNotice] = useState<string | null>(null);
  const [cloudAccounts, setCloudAccounts] = useState<CloudGameAccountSummary[]>([]);

  const hydrateFromCloud = async (userId: string) => {
    setCloudAuthBusy(true);
    setCloudAuthError(null);
    try {
      const result = await loadUserCloudData(userId);
      setCloudAccounts(result.accounts);
      if (result.profile) {
        setProfile(result.profile);
        setProfileError(null);
        setSelectedCharId(result.profile.characters[0]?.id || '');
        setPersist((p) => ({
          ...p,
          lastUid: result.profile!.uid,
          lastProfile: result.profile,
          wishes: result.wishes ?? p.wishes,
          resin: result.profile!.realtimeNote?.currentResin ?? p.resin
        }));
      } else if (result.wishes) {
        setPersist((p) => ({ ...p, wishes: result.wishes! }));
      }

      // Sincronização automática em tempo real via cookies criptografados da conta (qualquer dispositivo)
      if (supabase) {
        const { data: sess } = await supabase.auth.getSession();
        const accessToken = sess?.session?.access_token;
        if (accessToken) {
          const syncRes = await fetch('/api/hoyolab-sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${accessToken}`
            },
            body: JSON.stringify({ action: 'auto' })
          });
          if (syncRes.ok) {
            const syncData = await syncRes.json();
            if (syncData.autoSynced && syncData.profile) {
              const live = syncData.profile as PlayerProfile;
              setProfile(live);
              setProfileError(null);
              setSelectedCharId((curr) => curr || live.characters[0]?.id || '');
              setPersist((p) => ({
                ...p,
                lastUid: live.uid,
                lastProfile: live,
                resin: live.realtimeNote?.currentResin ?? p.resin
              }));
              notify(
                `HoYoLAB sincronizada automaticamente: ${live.nickname} (${live.characters.length} personagens com builds e Resina em tempo real).`
              );
              return;
            }
          }
        }
      }

      if (result.profile) {
        notify(
          `Conta da nuvem carregada: ${result.profile.nickname} (${result.profile.characters.length} personagens).`
        );
      }
    } catch (err) {
      setCloudAuthError(
        err instanceof Error ? err.message : 'Falha ao carregar dados da nuvem.'
      );
    } finally {
      setCloudAuthBusy(false);
    }
  };

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const u = session?.user ?? null;
      setCloudUserId(u?.id ?? null);
      setCloudUserEmail(u?.email ?? null);
      if (u?.id) {
        void hydrateFromCloud(u.id);
      } else {
        setCloudAccounts([]);
      }
    });

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const u = data.session?.user ?? null;
      setCloudUserId(u?.id ?? null);
      setCloudUserEmail(u?.email ?? null);
      if (u?.id) {
        void hydrateFromCloud(u.id);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleCloudSignIn = async (email: string, password: string) => {
    if (!supabase) return;
    setCloudAuthBusy(true);
    setCloudAuthError(null);
    setCloudAuthNotice(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        const msg = error.message.toLowerCase();
        if (msg.includes('invalid login credentials')) {
          throw new Error('E-mail ou senha incorretos.');
        }
        if (msg.includes('email not confirmed')) {
          throw new Error('Confirme seu e-mail antes de entrar.');
        }
        throw new Error(error.message);
      }
      notify('Login realizado! Carregando seus dados da nuvem...');
    } catch (err) {
      setCloudAuthError(
        err instanceof Error ? err.message : 'Não foi possível entrar na conta.'
      );
    } finally {
      setCloudAuthBusy(false);
    }
  };

  const handleCloudSignUp = async (email: string, password: string) => {
    if (!supabase) return;
    setCloudAuthBusy(true);
    setCloudAuthError(null);
    setCloudAuthNotice(null);
    try {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw new Error(error.message);
      if (!data.session) {
        setCloudAuthNotice(
          'Cadastro enviado! Verifique seu e-mail para confirmar a conta.'
        );
      } else {
        notify('Conta criada e conectada com sucesso!');
      }
    } catch (err) {
      setCloudAuthError(
        err instanceof Error ? err.message : 'Não foi possível criar a conta.'
      );
    } finally {
      setCloudAuthBusy(false);
    }
  };

  const handleCloudSignOut = async () => {
    if (!supabase) return;
    setCloudAuthBusy(true);
    try {
      await supabase.auth.signOut();
      setCloudAccounts([]);
      setProfile(null);
      setUidQuery('');
      setSelectedCharId('');
      setPersist((p) => ({
        ...p,
        lastUid: '',
        lastProfile: null,
        resin: null
      }));
      notify('Você saiu da sua conta na nuvem.');
    } finally {
      setCloudAuthBusy(false);
    }
  };

  const fetchRealUid = async (uid: string, fallbackSnapshot?: PlayerProfile | null) => {
    const clean = uid.trim();
    if (!/^\d{9,10}$/.test(clean)) {
      setProfileError('Informe um UID válido com 9 ou 10 dígitos.');
      setLoadingProfile(false);
      return;
    }

    setLoadingProfile(true);
    setProfileError(null);
    try {
      const res = await fetch(`/api/uid?uid=${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao consultar UID.');
      const enkaProfile = data as PlayerProfile;
      // Se já temos um snapshot salvo da HoYoLAB para o mesmo UID com mais personagens (ex.: 89 vs 12 do Enka),
      // mescla os builds frescos do Enka sem apagar o elenco completo nem a exploração!
      let nextProfile = enkaProfile;
      if (
        fallbackSnapshot &&
        fallbackSnapshot.uid === enkaProfile.uid &&
        fallbackSnapshot.characters.length > enkaProfile.characters.length
      ) {
        const freshById = new Map(enkaProfile.characters.map((c) => [c.id, c]));
        const mergedChars = fallbackSnapshot.characters.map((oldChar) => {
          const fresh = freshById.get(oldChar.id);
          return fresh ? { ...oldChar, ...fresh } : oldChar;
        });
        for (const fresh of enkaProfile.characters) {
          if (!mergedChars.some((c) => c.id === fresh.id)) {
            mergedChars.push(fresh);
          }
        }
        nextProfile = {
          ...fallbackSnapshot,
          nickname: enkaProfile.nickname || fallbackSnapshot.nickname,
          level: enkaProfile.level || fallbackSnapshot.level,
          worldLevel: enkaProfile.worldLevel || fallbackSnapshot.worldLevel,
          signature: enkaProfile.signature || fallbackSnapshot.signature,
          achievements: Math.max(enkaProfile.achievements || 0, fallbackSnapshot.achievements || 0),
          characters: mergedChars
        };
      }
      setProfile(nextProfile);
      setSelectedCharId((curr) => curr || nextProfile.characters[0]?.id || '');
      setPersist((p) => ({
        ...p,
        lastUid: nextProfile.uid,
        lastProfile: nextProfile,
        resin: nextProfile.realtimeNote?.currentResin ?? p.resin
      }));
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Falha ao consultar dados reais do UID.';
      if (fallbackSnapshot && fallbackSnapshot.uid === clean) {
        setProfile(fallbackSnapshot);
        setSelectedCharId((curr) => curr || fallbackSnapshot.characters[0]?.id || '');
        setProfileError(`${msg} Exibindo seu último snapshot real salvo neste navegador.`);
      } else {
        setProfileError(msg);
        setProfile(null);
      }
    } finally {
      setLoadingProfile(false);
    }
  };

  useEffect(() => {
    let targetUid = DEFAULT_UID;
    let savedSnapshot: PlayerProfile | null = null;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PersistedState>;
        if (parsed.lastUid && /^\d{9,10}$/.test(parsed.lastUid)) {
          targetUid = parsed.lastUid;
        }
        if (parsed.lastProfile && parsed.lastProfile.uid) {
          savedSnapshot = parsed.lastProfile;
          setProfile(savedSnapshot);
          setSelectedCharId(savedSnapshot.characters[0]?.id || '');
        }
        setPersist((prev) => ({
          ...prev,
          ...parsed,
          theme: {
            ...DEFAULT_THEME_CONFIG,
            ...(parsed.theme || {}),
            homeSections: {
              ...DEFAULT_THEME_CONFIG.homeSections,
              ...(parsed.theme?.homeSections || {})
            }
          }
        }));
      }
    } catch {
      // Ignora erro de leitura local
    } finally {
      setHydrated(true);
    }

    if (targetUid && /^\d{9,10}$/.test(targetUid)) {
      void fetchRealUid(targetUid, savedSnapshot);
    } else {
      setLoadingProfile(false);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persist));
    } catch {
      // Ignora caso armazenamento exceda cota
    }
  }, [persist, hydrated]);

  useEffect(() => {
    const mode = persist.theme.colorMode || 'dark';
    const styleId = persist.theme.styleId || 'celestial';
    document.documentElement.setAttribute('data-theme-mode', mode);
    document.documentElement.setAttribute('data-theme-style', styleId);
  }, [persist.theme.colorMode, persist.theme.styleId]);

  // Pré-carrega paisagens regionais para troca instantânea no hover dos cards
  useEffect(() => {
    Object.values(REGION_ATMOSPHERE).forEach((atm) => {
      if (!atm.backgroundUrl) return;
      const img = new window.Image();
      img.src = atm.backgroundUrl;
    });
  }, []);

  const notify = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((current) => (current === msg ? null : current));
    }, 3400);
  };

  const handleQuickUidSearch = async (e: FormEvent) => {
    e.preventDefault();
    const searched = uidQuery.trim();
    if (!searched) return;
    await fetchRealUid(searched, persist.lastProfile);
    setUidQuery('');
    notify(`Consulta ao UID ${searched} concluída.`);
  };

  const handleNavigateTab = (tab: MainTab) => {
    if (tab === 'showcase') {
      setShowcaseMode('gallery');
    }
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const toggleAnimations = () => {
    setPersist((p) => {
      const nextEffect = p.theme.ambientEffect === 'off' ? 'element' : 'off';
      notify(
        nextEffect === 'off'
          ? 'Animações de elemento desativadas.'
          : 'Animações dos 7 elementos ativadas!'
      );
      return {
        ...p,
        theme: { ...p.theme, ambientEffect: nextEffect }
      };
    });
  };

  const toggleColorMode = () => {
    setPersist((p) => {
      const nextMode = p.theme.colorMode === 'light' ? 'dark' : 'light';
      notify(nextMode === 'light' ? 'Modo Claro ativado.' : 'Modo Noturno ativado.');
      return {
        ...p,
        theme: { ...p.theme, colorMode: nextMode }
      };
    });
  };

  const activeChar =
    profile?.characters.find((c) => c.id === selectedCharId) ||
    profile?.characters[0] ||
    null;

  const visualChar =
    activeTab === 'showcase' && showcaseMode === 'gallery' && hoveredGalleryChar
      ? hoveredGalleryChar
      : activeChar;

  const regionAtm = getRegionAtmosphere(visualChar?.region);
  const activeElement = visualChar?.element || 'Geo';
  const animationsEnabled = persist.theme.ambientEffect !== 'off';
  const elementAnimAllowed =
    animationsEnabled && (persist.theme.enabledElements?.[activeElement] ?? true);
  const animLayer: 'front' | 'back' =
    activeTab === 'overview' || (activeTab === 'showcase' && showcaseMode === 'detail')
      ? 'front'
      : 'back';
  const activePreset = THEME_PRESETS.find((t) => t.id === persist.theme.presetId);
  const activeStyleId = persist.theme.styleId || activePreset?.styleId || 'celestial';
  const isLightMode = persist.theme.colorMode === 'light';
  const regionBgUrl = getRegionBackgroundImage(regionAtm.name || visualChar?.region || 'Teyvat');

  const rootStyle = {
    '--nx-accent': persist.theme.accentHex,
    '--nx-border': persist.theme.borderHex,
    '--nx-glass-alpha': String(persist.theme.glassOpacity),
    '--nx-blur': `${persist.theme.blurPx}px`
  } as CSSProperties;

  const activeNavLabel =
    NAV_ITEMS.find((item) => item.key === activeTab)?.label || 'Visão Geral';

  const renderSidebarLinks = () => (
    <nav className="space-y-1" aria-label="Navegação principal">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        const active = activeTab === item.key;
        return (
          <button
            key={item.key}
            type="button"
            data-tour={`nav-${item.key}`}
            onClick={() => handleNavigateTab(item.key)}
            data-element={active ? activeChar?.element || 'Geo' : undefined}
            className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
              active
                ? 'nx-el-frame border-transparent bg-white/5 text-white shadow-sm'
                : 'border-transparent text-slate-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Icon
              className="h-4 w-4"
              style={active ? { color: 'var(--nx-accent)' } : undefined}
            />
            {item.label}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div
      style={rootStyle}
      data-density={persist.theme.layoutDensity}
      data-motion={animationsEnabled ? 'on' : 'off'}
      data-theme-mode={persist.theme.colorMode || 'dark'}
      data-theme-style={activeStyleId}
      className="relative flex min-h-screen overflow-x-clip"
    >
      {/* Fundo Vivo com Paisagem Oficial da Região (z-0 acima do body — agora 100% visível no hover!) */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-all duration-300">
        {persist.theme.wallpaperUrl ? (
          <>
            <img
              src={persist.theme.wallpaperUrl}
              alt="Papel de parede personalizado"
              className={`h-full w-full object-cover ${animationsEnabled ? 'nx-bg-live' : ''}`}
            />
            <div
              className="nx-region-scrim absolute inset-0 bg-slate-950"
              style={{ opacity: persist.theme.wallpaperDim }}
            />
          </>
        ) : (
          <>
            <div
              className="nexus-starfield absolute inset-0 transition-all duration-300"
              style={
                isLightMode
                  ? undefined
                  : {
                      background:
                        activePreset && activePreset.id !== 'celestial-gold' && !hoveredGalleryChar
                          ? `${activePreset.previewGradient}`
                          : regionAtm.gradient
                    }
              }
            />
            {regionBgUrl && (
              <img
                key={regionBgUrl}
                src={regionBgUrl}
                alt={regionAtm.name}
                className={`nx-region-emerge absolute inset-0 h-full w-full object-cover ${
                  isLightMode ? 'opacity-45' : ''
                }`}
              />
            )}
            <div
              className="nx-region-scrim absolute inset-0 transition-all duration-300"
              style={
                isLightMode
                  ? undefined
                  : {
                      background: hoveredGalleryChar
                        ? `radial-gradient(circle at 50% 22%, color-mix(in srgb, ${regionAtm.accent} 34%, transparent), transparent 62%), linear-gradient(180deg, rgba(5, 9, 20, 0.24) 0%, rgba(6, 12, 26, 0.52) 65%, rgba(5, 9, 20, 0.78) 100%)`
                        : `radial-gradient(circle at 50% 18%, color-mix(in srgb, ${persist.theme.accentHex} 24%, transparent), transparent 60%), linear-gradient(180deg, rgba(5, 9, 20, 0.42) 0%, rgba(6, 12, 26, 0.68) 65%, rgba(5, 9, 20, 0.86) 100%)`
                    }
              }
            />
          </>
        )}
      </div>

      {/* Animação Física Interativa dos 7 Elementos (frente na Home/Ficha, fundo nas demais abas) */}
      <AmbientCanvas
        enabled={elementAnimAllowed}
        element={activeElement}
        intensity={persist.theme.animationIntensity ?? 0.75}
        layer={animLayer}
      />

      {/* Barra Lateral Fixa (Desktop) — sticky para nunca deixar espaço morto ao rolar */}
      <aside
        className="sticky top-0 z-20 hidden h-screen w-64 shrink-0 flex-col justify-between overflow-y-auto border-r border-white/10 p-4 transition-colors duration-300 lg:flex"
        style={
          isLightMode
            ? undefined
            : {
                background: `linear-gradient(180deg, color-mix(in srgb, ${
                  hoveredGalleryChar ? regionAtm.accent : persist.theme.accentHex
                } 14%, rgba(8, 12, 22, 0.94)) 0%, color-mix(in srgb, ${
                  regionAtm.accent
                } 8%, rgba(5, 8, 16, 0.96)) 100%)`
              }
        }
      >
        <div>
          <button
            type="button"
            onClick={() => handleNavigateTab('overview')}
            className="mb-6 flex w-full items-center gap-3 rounded-xl p-1 text-left"
          >
            <NexusCrest className="h-10 w-10 shrink-0" />
            <div>
              <span className="flex items-center gap-1.5 font-display text-base font-bold tracking-wider text-white">
                TEYVAT NEXUS
                <span className="rounded-md border border-amber-300/45 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-extrabold tracking-normal text-amber-200">
                  2.0
                </span>
              </span>
              <span className="block text-[10px] uppercase tracking-[0.16em] text-slate-400">
                {regionAtm.name} · {activeChar?.element || 'Teyvat'}
              </span>
            </div>
          </button>

          <div className="mb-2 px-2 text-[10px] font-semibold uppercase tracking-widest text-slate-500">
            Navegação
          </div>
          {renderSidebarLinks()}
        </div>

        <div className="space-y-2.5 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={toggleAnimations}
            className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-[11px] font-medium text-slate-300 hover:border-amber-300/40"
          >
            <span>Animação ({activeChar?.element || 'Elemento'})</span>
            <span className={animationsEnabled ? 'text-emerald-300' : 'text-slate-500'}>
              {animationsEnabled ? 'ON' : 'OFF'}
            </span>
          </button>
          <button
            type="button"
            data-tour="theme-studio"
            onClick={() => setThemeStudioOpen(true)}
            className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-white transition hover:border-amber-300/50"
          >
            <span className="flex items-center gap-2">
              <Palette className="h-4 w-4" style={{ color: 'var(--nx-accent)' }} />
              Temas &amp; RGB
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
          </button>
        </div>
      </aside>

      {/* Menu Hambúrguer Deslizante (Mobile) */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-black/65 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="flex h-full w-72 flex-col justify-between border-r border-amber-300/25 bg-[#060b16]/95 p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="mb-5 flex items-center justify-between border-b border-white/10 pb-3">
                <div className="flex items-center gap-2.5">
                  <NexusCrest className="h-8 w-8 shrink-0" />
                  <span className="font-display text-sm font-bold text-white">
                    TEYVAT NEXUS
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Fechar menu"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleQuickUidSearch} className="relative mb-4 flex items-center">
                <input
                  type="text"
                  value={uidQuery}
                  onChange={(e) => setUidQuery(e.target.value)}
                  placeholder="Buscar UID..."
                  className="w-full rounded-xl border border-white/15 bg-black/50 py-2 pl-3 pr-8 font-mono text-xs text-white"
                />
                <button
                  type="submit"
                  className="absolute right-2.5 text-slate-400 hover:text-white"
                >
                  <Search className="h-4 w-4" />
                </button>
              </form>

              <div className="space-y-1.5">
                {NAV_ITEMS.filter(
                  (item) =>
                    item.key === 'goals' ||
                    item.key === 'wishes' ||
                    item.key === 'account'
                ).map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => handleNavigateTab(item.key)}
                      className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-xs font-medium transition ${
                        active
                          ? 'border-amber-300/50 bg-amber-400/15 text-white'
                          : 'border-transparent text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <Icon
                        className="h-4 w-4"
                        style={active ? { color: 'var(--nx-accent)' } : undefined}
                      />
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={toggleAnimations}
                className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2 text-xs text-slate-300"
              >
                <span>Animações Elementais</span>
                <span className={animationsEnabled ? 'text-emerald-300' : 'text-slate-500'}>
                  {animationsEnabled ? 'Ativas' : 'Desligadas'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setThemeStudioOpen(true);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-xs font-semibold text-white"
              >
                <span className="flex items-center gap-2">
                  <Palette className="h-4 w-4" style={{ color: 'var(--nx-accent)' }} />
                  Temas &amp; RGB
                </span>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Coluna Principal */}
      <div className="z-20 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070b14]/85 backdrop-blur-xl">
          <div className="mx-auto flex max-w-[1360px] items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {/* Logo compacto no Mobile (navegação principal fica fixa na barra inferior) */}
              <button
                type="button"
                onClick={() => handleNavigateTab('overview')}
                aria-label="Ir para Visão Geral"
                className="flex shrink-0 items-center lg:hidden"
              >
                <NexusCrest className="h-8 w-8" />
              </button>

              <div className="min-w-0">
                <div className="truncate text-[10px] uppercase tracking-widest text-slate-500">
                  Teyvat Nexus · {regionAtm.name}
                </div>
                <div className="truncate text-sm font-bold text-white">
                  {activeNavLabel}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <form
                onSubmit={handleQuickUidSearch}
                className="relative hidden items-center sm:flex"
              >
                <input
                  type="text"
                  value={uidQuery}
                  onChange={(e) => setUidQuery(e.target.value)}
                  placeholder="Buscar UID..."
                  className="w-40 rounded-xl border border-white/15 bg-black/45 py-1.5 pl-3 pr-8 font-mono text-xs text-white placeholder:text-slate-500 focus:border-amber-300 focus:outline-none md:w-52"
                />
                <button
                  type="submit"
                  disabled={loadingProfile}
                  className="absolute right-2 text-slate-400 hover:text-white"
                  title="Buscar UID"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </form>

              {/* Botão Busca Rápida Universal (Ctrl+K) */}
              <button
                type="button"
                data-tour="header-search"
                onClick={() => setCmdOpen(true)}
                title="Busca Rápida Universal (Ctrl+K)"
                className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:border-amber-300/60 hover:text-white"
              >
                <Search className="h-3.5 w-3.5 text-amber-300" />
                <span className="hidden md:inline">Busca</span>
                <kbd className="hidden rounded border border-white/15 bg-black/30 px-1 py-0.5 font-mono text-[9px] text-slate-400 lg:inline">
                  Ctrl K
                </kbd>
              </button>

              {/* Botão Tutorial Interativo (?) */}
              <button
                type="button"
                onClick={() => setTourOpen(true)}
                title="Abrir Tutorial Interativo"
                aria-label="Abrir Tutorial Interativo"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-amber-300 transition hover:border-amber-300/60"
              >
                <HelpCircle className="h-4 w-4" />
              </button>

              {/* Botão Modo Claro / Noturno */}
              <button
                type="button"
                onClick={toggleColorMode}
                title={
                  persist.theme.colorMode === 'light'
                    ? 'Alternar para Modo Noturno'
                    : 'Alternar para Modo Claro'
                }
                aria-label="Alternar modo claro e noturno"
                className="flex h-8 w-8 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-amber-300 transition hover:border-amber-300/60"
              >
                {persist.theme.colorMode === 'light' ? (
                  <Moon className="h-4 w-4 text-slate-700" />
                ) : (
                  <Sun className="h-4 w-4 text-amber-300" />
                )}
              </button>

              {/* Botão Verdinho Rápido (abre Pop-up Login/UID se deslogado, ou Sync se conectado) */}
              <button
                type="button"
                onClick={() => {
                  if (!profile && !cloudUserId) {
                    setAuthModalOpen(true);
                  } else {
                    setSyncInitialMode('uid');
                    setSyncModalOpen(true);
                  }
                }}
                className="flex items-center gap-1.5 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="max-w-[125px] truncate sm:max-w-none">
                  {loadingProfile
                    ? 'Sincronizando...'
                    : profile
                      ? `${profile.nickname} · Sync`
                      : 'Entrar / UID'}
                </span>
              </button>
            </div>
          </div>
        </header>

        <main
          key={activeTab}
          className={`nexus-view-enter mx-auto w-full flex-1 px-3 py-4 sm:px-4 sm:py-5 ${
            persist.theme.layoutDensity === 'expanded' ? 'max-w-none' : 'max-w-[1360px]'
          }`}
        >
          {activeTab === 'overview' && (
            <OverviewView
              profile={profile}
              loadingProfile={loadingProfile}
              profileError={profileError}
              selectedChar={activeChar}
              onSelectChar={setSelectedCharId}
              goals={persist.goals}
              wishes={persist.wishes}
              activeBanner={persist.activeBanner}
              guaranteed={persist.guaranteed}
              resin={profile?.realtimeNote?.currentResin ?? null}
              sections={persist.theme.homeSections}
              onOpenCharacterDetail={(charId) => {
                setSelectedCharId(charId);
                setShowcaseMode('detail');
                setActiveTab('showcase');
              }}
              onNavigateTab={handleNavigateTab}
              onOpenSyncModal={(mode = 'uid') => {
                setSyncInitialMode(mode);
                setSyncModalOpen(true);
              }}
            />
          )}

          {activeTab === 'showcase' && (
            <ShowcaseView
              characters={profile?.characters || []}
              selectedCharId={selectedCharId}
              nickname={profile?.nickname}
              uid={profile?.uid}
              mode={showcaseMode}
              onChangeMode={setShowcaseMode}
              onSelectChar={setSelectedCharId}
              onHoverChar={setHoveredGalleryChar}
              goals={persist.goals}
              theme={persist.theme}
              onOpenThemeStudio={() => setThemeStudioOpen(true)}
              onNavigateTab={handleNavigateTab}
            />
          )}

          {activeTab === 'goals' && (
            <GoalsView
              goals={persist.goals}
              characters={profile?.characters || []}
              onAddGoal={(goal) => {
                setPersist((p) => ({ ...p, goals: [goal, ...p.goals] }));
                notify(`Meta para ${goal.characterName} adicionada!`);
              }}
              onDeleteGoal={(id) => {
                setPersist((p) => ({
                  ...p,
                  goals: p.goals.filter((g) => g.id !== id)
                }));
                notify('Meta removida.');
              }}
              onUpdateMaterial={(goalId, matId, delta) => {
                setPersist((p) => ({
                  ...p,
                  goals: p.goals.map((g) =>
                    g.id !== goalId
                      ? g
                      : {
                          ...g,
                          materials: g.materials.map((m) =>
                            m.id !== matId
                              ? m
                              : {
                                  ...m,
                                  have: Math.max(0, Math.min(m.need, m.have + delta))
                                }
                          )
                        }
                  )
                }));
              }}
            />
          )}

          {activeTab === 'rankings' && (
            <RankingsView characters={profile?.characters || []} />
          )}

          {activeTab === 'wishes' && (
            <WishesView
              activeBanner={persist.activeBanner}
              onChangeBanner={(b) => setPersist((p) => ({ ...p, activeBanner: b }))}
              wishes={persist.wishes}
              guaranteed={persist.guaranteed}
              onToggleGuaranteed={(b) =>
                setPersist((p) => ({
                  ...p,
                  guaranteed: { ...p.guaranteed, [b]: !p.guaranteed[b] }
                }))
              }
              onAddWish={(banner, entries) => {
                setPersist((p) => ({
                  ...p,
                  wishes: {
                    ...p.wishes,
                    [banner]: [...entries, ...(p.wishes[banner] || [])]
                  }
                }));
                notify('Desejo registrado no histórico!');
              }}
              onClearBanner={(banner) => {
                setPersist((p) => ({
                  ...p,
                  wishes: { ...p.wishes, [banner]: [] }
                }));
                notify('Histórico deste banner limpo.');
              }}
            />
          )}

          {activeTab === 'exploration' && (
            <ExplorationView
              profile={profile}
              activeChar={activeChar}
              onOpenSyncModal={(mode = 'cookies') => {
                setSyncInitialMode(mode);
                setSyncModalOpen(true);
              }}
            />
          )}

          {activeTab === 'account' && (
            <AccountView
              profile={profile}
              cloudUserEmail={cloudUserEmail}
              cloudAuthBusy={cloudAuthBusy}
              cloudAuthError={cloudAuthError}
              cloudAuthNotice={cloudAuthNotice}
              cloudConfigured={isSupabaseConfigured}
              cloudAccounts={cloudAccounts}
              onSignIn={handleCloudSignIn}
              onSignUp={handleCloudSignUp}
              onSignOut={handleCloudSignOut}
              onRefreshCloud={async () => {
                if (cloudUserId) await hydrateFromCloud(cloudUserId);
              }}
              domainDone={persist.domainDone}
              onToggleDomain={(id) =>
                setPersist((p) => ({
                  ...p,
                  domainDone: { ...p.domainDone, [id]: !p.domainDone[id] }
                }))
              }
              onOpenSyncModal={(mode = 'uid') => {
                setSyncInitialMode(mode);
                setSyncModalOpen(true);
              }}
              theme={persist.theme}
              onToggleAnimations={toggleAnimations}
              onToggleColorMode={toggleColorMode}
              onOpenThemeStudio={() => setThemeStudioOpen(true)}
              onUpdateTheme={(patch) =>
                setPersist((p) => ({ ...p, theme: { ...p.theme, ...patch } }))
              }
            />
          )}
        </main>

        <footer className="border-t border-white/10 px-4 pb-24 pt-4 text-xs text-slate-500 lg:pb-4">
          <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-2">
            <span>✧ TEYVAT NEXUS · Dados Reais Verificados</span>
            <span>Sua Jornada. Seu Arquivo.</span>
          </div>
        </footer>
      </div>

      {/* Barra Fixa Inferior no Mobile (estilo app nativo — sempre acessível com o polegar) */}
      <nav
        aria-label="Navegação mobile fixa"
        style={{ transform: 'translate3d(0, 0, 0)' }}
        className="nx-mobile-bottom-nav fixed bottom-0 left-0 right-0 z-50 border-t border-white/15 bg-[#070b14]/95 px-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl lg:hidden"
      >
        <div className="mx-auto grid max-w-md grid-cols-5 gap-1">
          {(
            [
              { key: 'overview' as MainTab, label: 'Início', icon: Home },
              { key: 'showcase' as MainTab, label: 'Cards', icon: UserSquare2 },
              { key: 'rankings' as MainTab, label: 'Builds', icon: Award },
              { key: 'exploration' as MainTab, label: 'Mapa', icon: Compass }
            ]
          ).map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleNavigateTab(key)}
                className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
                  active
                    ? 'bg-amber-400/15 text-amber-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon
                  className="h-4 w-4"
                  style={active ? { color: 'var(--nx-accent)' } : undefined}
                />
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className={`flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition ${
              activeTab === 'goals' || activeTab === 'wishes' || activeTab === 'account'
                ? 'bg-amber-400/15 text-amber-300'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Menu className="h-4 w-4" />
            <span>Mais</span>
          </button>
        </div>
      </nav>

      <ThemeStudioDrawer
        open={themeStudioOpen}
        onClose={() => setThemeStudioOpen(false)}
        theme={persist.theme}
        onChangeTheme={(nextTheme) =>
          setPersist((p) => ({ ...p, theme: nextTheme }))
        }
        onResetTheme={() =>
          setPersist((p) => ({ ...p, theme: DEFAULT_THEME_CONFIG }))
        }
        activeCharacter={activeChar}
      />

      <SyncModal
        open={syncModalOpen}
        initialMode={syncInitialMode}
        onClose={() => setSyncModalOpen(false)}
        onProfileLoaded={(nextProfile, msg) => {
          setProfile(nextProfile);
          setProfileError(null);
          setSelectedCharId(nextProfile.characters[0]?.id || '');
          setPersist((p) => ({
            ...p,
            lastUid: nextProfile.uid,
            lastProfile: nextProfile,
            resin: nextProfile.realtimeNote?.currentResin ?? p.resin
          }));
          notify(msg);
        }}
      />

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        characters={profile?.characters || []}
        isLightMode={isLightMode}
        onSelectCharacter={(id) => {
          setSelectedCharId(id);
          setActiveTab('showcase');
          setShowcaseMode('detail');
        }}
        onNavigateTab={handleNavigateTab}
        onToggleThemeMode={toggleColorMode}
        onOpenThemeStudio={() => setThemeStudioOpen(true)}
        onOpenSync={() => {
          setSyncInitialMode('uid');
          setSyncModalOpen(true);
        }}
      />

      <OnboardingTour
        open={tourOpen}
        hasProfile={Boolean(profile)}
        supabaseConfigured={isSupabaseConfigured}
        cloudAuthBusy={cloudAuthBusy}
        cloudAuthError={cloudAuthError}
        cloudAuthNotice={cloudAuthNotice}
        loadingUid={loadingProfile}
        onClose={closeTour}
        onOpenUidModal={() => {
          setTourOpen(false);
          setAuthModalOpen(true);
        }}
        onSubmitUid={(uid) => fetchRealUid(uid, persist.lastProfile)}
        onSignIn={handleCloudSignIn}
        onSignUp={handleCloudSignUp}
        onNavigateTab={handleNavigateTab}
        onOpenThemeStudio={() => setThemeStudioOpen(true)}
      />

      <WelcomeAuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        supabaseConfigured={isSupabaseConfigured}
        cloudAuthBusy={cloudAuthBusy}
        cloudAuthError={cloudAuthError}
        cloudAuthNotice={cloudAuthNotice}
        loadingUid={loadingProfile}
        onSubmitUid={(uid) => fetchRealUid(uid, persist.lastProfile)}
        onSignIn={async (email, password) => {
          await handleCloudSignIn(email, password);
          setAuthModalOpen(false);
        }}
        onSignUp={handleCloudSignUp}
      />

      {toastMsg && (
        <div
          role="status"
          className="nexus-glass fixed right-4 top-16 z-50 rounded-xl border border-amber-300/40 px-4 py-2.5 text-xs font-medium text-white shadow-xl"
        >
          {toastMsg}
        </div>
      )}
    </div>
  );
}
