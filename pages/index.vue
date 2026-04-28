<script setup lang="ts">
const authStore = useAuthStore();
const supabase = useSupabaseClient();
const { signOut } = useAuth();
const config = useRuntimeConfig();
const { getTeamCrest, hasTeamCrest } = useTeamCrests();

type MatchStatus = "upcoming" | "live" | "finished";

type MatchRow = {
  id: string;
  stage: string;
  homeTeam: {
    code: string;
    name: string;
    flag: string;
  };
  awayTeam: {
    code: string;
    name: string;
    flag: string;
  };
  dateLabel: string;
  status: MatchStatus;
  widgetUrl?: string;
};

type ChampionsApiFixture = {
  id: string;
  stage: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  kickoff: string;
  status: "programado" | "en_juego" | "finalizado";
  widgetUrl?: string;
};

type SavedPrediction = {
  homeScore: number;
  awayScore: number;
  savedAt: string;
};

const user = computed(() => authStore.user);
const authInitialized = computed(() => authStore.initialized);
const activeTab = ref<"mundial" | "champions">("champions");
const loadingMatches = ref(false);
const matchesError = ref<string | null>(null);
const loadingOverview = ref(false);
const overviewError = ref<string | null>(null);
const signingOut = ref(false);
const subscriberCount = ref(0);
const overviewRetries = ref(0);
const savedPredictions = ref<Record<string, SavedPrediction>>({});
const activeParticipants = ref<Array<{id: string, username: string | null, avatar_url: string | null}>>([]);
const participantCount = computed(() => (user.value ? Math.max(subscriberCount.value, 1) : subscriberCount.value));
const entryFee = computed(() => Number(config.public.entryFee || 0));
const totalCollected = computed(() => participantCount.value * entryFee.value);
let loginRedirectTimer: ReturnType<typeof setTimeout> | null = null;

const demoChampionsMatches: MatchRow[] = [
  {
    id: "ucl-demo-1",
    stage: "Semifinal Ida",
    homeTeam: { code: "PSG", name: "PSG", flag: "" },
    awayTeam: { code: "BAY", name: "Bayern Munich", flag: "" },
    dateLabel: "Semifinal Ida · 28 abr · 21:00",
    status: "upcoming",
  },
  {
    id: "ucl-demo-2",
    stage: "Semifinal Ida",
    homeTeam: { code: "ATM", name: "Atletico Madrid", flag: "" },
    awayTeam: { code: "ARS", name: "Arsenal", flag: "" },
    dateLabel: "Semifinal Ida · 29 abr · 21:00",
    status: "upcoming",
  },
  {
    id: "ucl-demo-3",
    stage: "Semifinal Vuelta",
    homeTeam: { code: "ARS", name: "Arsenal", flag: "" },
    awayTeam: { code: "ATM", name: "Atletico Madrid", flag: "" },
    dateLabel: "Semifinal Vuelta · 05 may · 21:00",
    status: "upcoming",
  },
  {
    id: "ucl-demo-4",
    stage: "Semifinal Vuelta",
    homeTeam: { code: "BAY", name: "Bayern Munich", flag: "" },
    awayTeam: { code: "PSG", name: "PSG", flag: "" },
    dateLabel: "Semifinal Vuelta · 06 may · 21:00",
    status: "upcoming",
  },
  {
    id: "ucl-demo-final",
    stage: "Final",
    homeTeam: { code: "SF1", name: "Ganador SF1", flag: "" },
    awayTeam: { code: "SF2", name: "Ganador SF2", flag: "" },
    dateLabel: "Final · 31 may · 21:00",
    status: "upcoming",
  },
];

const matchesByTab = ref<{
  mundial: MatchRow[];
  champions: MatchRow[];
}>({
  mundial: [],
  champions: [...demoChampionsMatches],
});

const matches = computed<MatchRow[]>(() => matchesByTab.value.champions);

const semifinalMatches = computed(() => matches.value.filter((match: MatchRow) => match.stage.toLowerCase().includes("semifinal")));
const finalMatch = computed(() => matches.value.filter((match: MatchRow) => match.stage.toLowerCase() === "final"));

const predictionsList = computed(() => {
  return (Object.entries(savedPredictions.value) as [string, SavedPrediction][])
    .map(([matchId, prediction]) => {
      const match = matches.value.find((item: MatchRow) => item.id === matchId);
      if (!match) {
        return null;
      }

      return {
        matchId,
        homeTeamCode: match.homeTeam.code,
        awayTeamCode: match.awayTeam.code,
        homeTeamName: match.homeTeam.name,
        awayTeamName: match.awayTeam.name,
        homeTeamCrest: match.homeTeam.flag || getTeamCrest(match.homeTeam.name),
        awayTeamCrest: match.awayTeam.flag || getTeamCrest(match.awayTeam.name),
        homeTeamHasCrest: Boolean(match.homeTeam.flag) || hasTeamCrest(match.homeTeam.name),
        awayTeamHasCrest: Boolean(match.awayTeam.flag) || hasTeamCrest(match.awayTeam.name),
        homeScore: prediction.homeScore,
        awayScore: prediction.awayScore,
        stage: match.stage,
        savedAt: prediction.savedAt,
      };
    })
    .filter(
      (
        item,
      ): item is {
        matchId: string;
        homeTeamCode: string;
        awayTeamCode: string;
        homeTeamName: string;
        awayTeamName: string;
        homeTeamCrest: string;
        awayTeamCrest: string;
        homeTeamHasCrest: boolean;
        awayTeamHasCrest: boolean;
        homeScore: number;
        awayScore: number;
        stage: string;
        savedAt: string;
      } => item !== null,
    )
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt));
});

const userAvatar = computed(() => {
  const avatar = user.value?.user_metadata?.avatar_url;
  return typeof avatar === "string" && avatar.length > 0 ? avatar : null;
});

const userDisplayName = computed(() => {
  const fullName = user.value?.user_metadata?.full_name;
  if (typeof fullName === "string" && fullName.length > 0) {
    return fullName;
  }

  return user.value?.email ?? "Invitado";
});

const userInitial = computed(() => userDisplayName.value.charAt(0).toUpperCase());

function formatCurrency(value: number) {
  return new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(value);
}

function pickTeamCode(teamName: string) {
  const tokens = teamName
    .split(" ")
    .map((token) => token.trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((token) => token[0]?.toUpperCase() ?? "");

  return tokens.join("") || teamName.slice(0, 3).toUpperCase();
}

function normalizeStatus(status: ChampionsApiFixture["status"]): MatchStatus {
  if (status === "en_juego") {
    return "live";
  }
  if (status === "finalizado") {
    return "finished";
  }
  return "upcoming";
}

function formatDateLabel(stage: string, isoDate: string) {
  const date = new Date(isoDate);
  const dateText = date.toLocaleString("es-ES", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  return `${stage} · ${dateText}`;
}

async function loadChampionsFixtures() {
  loadingMatches.value = true;
  matchesError.value = null;

  try {
    const response = await $fetch<{ fixtures: ChampionsApiFixture[] }>("/api/champions/fixtures");

    const mapped = (response.fixtures ?? []).map((fixture) => ({
      id: fixture.id,
      stage: fixture.stage,
      homeTeam: {
        code: pickTeamCode(fixture.homeTeam),
        name: fixture.homeTeam,
        flag: typeof fixture.homeLogo === "string" ? fixture.homeLogo : "",
      },
      awayTeam: {
        code: pickTeamCode(fixture.awayTeam),
        name: fixture.awayTeam,
        flag: typeof fixture.awayLogo === "string" ? fixture.awayLogo : "",
      },
      dateLabel: formatDateLabel(fixture.stage, fixture.kickoff),
      status: normalizeStatus(fixture.status),
      widgetUrl: typeof fixture.widgetUrl === "string" ? fixture.widgetUrl : undefined,
    }));

    if (mapped.length > 0) {
      matchesByTab.value.champions = mapped;
    }
  } catch (error) {
    matchesError.value = error instanceof Error ? error.message : "No se pudieron cargar los cruces de Champions.";
  } finally {
    loadingMatches.value = false;
  }
}

async function ensureCurrentProfileForCount() {
  const u = user.value;
  if (!u?.id) return;

  const rawName =
    (typeof u.user_metadata?.preferred_username === "string" && u.user_metadata.preferred_username.length > 0
      ? u.user_metadata.preferred_username
      : typeof u.user_metadata?.full_name === "string" && u.user_metadata.full_name.length > 0
        ? u.user_metadata.full_name
        : u.email?.split("@")[0]) ?? `user_${u.id.slice(0, 6)}`;

  const base =
    rawName
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 13) || "user";
  const normalizedUsername = `${base}_${u.id.slice(0, 6)}`;

  try {
    await (supabase.from("perfiles") as any).upsert(
      {
        id: u.id,
        username: normalizedUsername,
        avatar_url: typeof u.user_metadata?.avatar_url === "string" ? u.user_metadata.avatar_url : null,
        puntos_globales: 0,
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
  } catch {
    // Si falla la creación del perfil, continúa con el conteo
  }
}

async function loadOverviewStats() {
  loadingOverview.value = true;
  overviewError.value = null;

  try {
    await ensureCurrentProfileForCount();

    const timestamp = Date.now();
    const response = await $fetch<{ count: number; rows: Array<{id: string, username: string | null, avatar_url: string | null}> }>(`/api/perfiles/list?t=${timestamp}`);
    subscriberCount.value = Number(response.count ?? 0);
    activeParticipants.value = response.rows ?? [];
    overviewRetries.value = 0;
  } catch (error) {
    subscriberCount.value = user.value ? Math.max(subscriberCount.value, 1) : subscriberCount.value;
    activeParticipants.value = [];
    overviewError.value = error instanceof Error ? error.message : String(error);

    // Reintento en segundo plano cuando Supabase está lento/cold start.
    if (overviewRetries.value < 3) {
      overviewRetries.value += 1;
      setTimeout(() => {
        void loadOverviewStats();
      }, 1800);
    }
  } finally {
    loadingOverview.value = false;
  }
}

async function handleSignOut() {
  signingOut.value = true;
  try {
    await signOut();
    await navigateTo("/login", { replace: true });
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
  } catch {
    overviewError.value = "No se pudo cerrar sesión.";
  } finally {
    signingOut.value = false;
  }
}

watch(
  () => user.value?.id,
  () => {
    if (user.value && subscriberCount.value < 1) {
      subscriberCount.value = 1;
    }
    void loadOverviewStats();
  },
);

function setTab(tab: "mundial" | "champions") {
  if (tab === "mundial") {
    return;
  }

  activeTab.value = tab;
  if (typeof window !== "undefined") {
    localStorage.setItem("inicio-tab", tab);
  }
}

function jumpToMatches() {
  const target = document.getElementById("champions-matches");
  if (!target) {
    return;
  }

  target.scrollIntoView({ behavior: "smooth", block: "start" });
}

function savePrediction(payload: { matchId: string; homeScore: number; awayScore: number }) {
  savedPredictions.value = {
    ...savedPredictions.value,
    [payload.matchId]: {
      homeScore: payload.homeScore,
      awayScore: payload.awayScore,
      savedAt: new Date().toISOString(),
    },
  };

  localStorage.setItem("predicciones-champions", JSON.stringify(savedPredictions.value));
}

onMounted(async () => {
  if (!user.value && authInitialized.value) {
    loginRedirectTimer = setTimeout(() => {
      void navigateTo("/login");
    }, 2500);
  }

  const savedTab = localStorage.getItem("inicio-tab");
  if (savedTab === "champions") {
    activeTab.value = savedTab;
  }

  const storedPredictions = localStorage.getItem("predicciones-champions");
  if (storedPredictions) {
    try {
      savedPredictions.value = JSON.parse(storedPredictions) as Record<string, SavedPrediction>;
    } catch {
      savedPredictions.value = {};
    }
  }

  await Promise.all([loadChampionsFixtures(), loadOverviewStats()]);
});

watch([user, authInitialized], ([nextUser, initialized]: [typeof user.value, boolean]) => {
  if (loginRedirectTimer) {
    clearTimeout(loginRedirectTimer);
    loginRedirectTimer = null;
  }

  if (!nextUser && initialized) {
    loginRedirectTimer = setTimeout(() => {
      void navigateTo("/login");
    }, 2500);
  }
});

onBeforeUnmount(() => {
  if (loginRedirectTimer) {
    clearTimeout(loginRedirectTimer);
  }
});
</script>

<template>
  <div class="space-y-12 pb-20 animate-entrance">
    <header class="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between pt-8">
      <div class="space-y-4">
        <div class="flex items-center gap-3">
          <span class="h-1 w-12 rounded-full bg-indigo-500"></span>
          <p class="label-mono !text-indigo-500">UEFA Champions League 2026</p>
        </div>
        <h1 class="title-xl gradient-text">
          Recta <span class="text-indigo-600">Final</span>
        </h1>
        <p class="app-muted max-w-xl text-lg font-medium leading-relaxed">
          Los mejores equipos de Europa se enfrentan por la gloria eterna. Registra tus pronósticos y compite por la gran bolsa.
        </p>
      </div>

      <div class="glass-panel rounded-[2.5rem] p-6 min-w-[320px] shadow-2xl relative overflow-hidden group">
        <div class="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-indigo-500/10 blur-3xl group-hover:bg-indigo-500/20 transition-all duration-700"></div>
        <p class="label-mono mb-4">Tu Sesión</p>
        <div v-if="user" class="flex items-center gap-4">
          <div v-if="userAvatar" class="app-avatar h-16 w-16">
            <img :src="userAvatar" alt="Avatar" class="h-full w-full object-cover" />
          </div>
          <div v-else class="app-avatar h-16 w-16 text-xl font-bold">{{ userInitial }}</div>

          <div class="min-w-0 flex-1">
            <p class="app-text truncate text-lg font-black">{{ userDisplayName }}</p>
            <p class="app-muted truncate text-sm">{{ user.email }}</p>
          </div>

          <button
            class="rounded-full border border-slate-200/70 bg-white/90 px-4 py-2 text-xs font-bold uppercase tracking-[0.12em] text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            :disabled="signingOut"
            @click="handleSignOut"
          >
            {{ signingOut ? 'Saliendo...' : 'Salir' }}
          </button>
        </div>
        <div v-else class="space-y-4">
          <p class="text-slate-500 font-medium text-sm">Inicia sesión para guardar tus marcadores y participar.</p>
          <NuxtLink to="/login" class="game-button-primary w-full inline-flex items-center justify-center">
            Acceder ahora
          </NuxtLink>
        </div>
      </div>
    </header>

    <div class="grid gap-6 md:grid-cols-3">
      <article class="game-card p-8 group">
        <div class="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 transition-transform group-hover:scale-110">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></svg>
        </div>
        <div class="flex items-start justify-between">
          <div>
            <p class="label-mono mb-2">Participantes</p>
            <p class="app-text text-4xl font-black">
              {{ participantCount }}
              <span v-if="loadingOverview" class="ml-2 inline-block animate-pulse text-base align-middle text-slate-400">...</span>
            </p>
            <p class="app-muted mt-2 text-sm font-medium">Usuarios activos</p>
          </div>
          
          <div v-if="activeParticipants.length > 0" class="flex -space-x-3 overflow-hidden p-1">
            <div 
              v-for="p in activeParticipants.slice(0, 5)" 
              :key="p.id"
              class="inline-block h-10 w-10 rounded-full ring-2 ring-white dark:ring-slate-900 bg-indigo-100 flex items-center justify-center text-xs font-bold text-indigo-600 overflow-hidden relative group"
              :title="p.username || 'Usuario'"
            >
              <img v-if="p.avatar_url" :src="p.avatar_url" :alt="p.username || 'User'" class="h-full w-full object-cover" />
              <span v-else>{{ (p.username || 'U').charAt(0).toUpperCase() }}</span>
            </div>
            <div v-if="activeParticipants.length > 5" class="inline-block h-10 w-10 rounded-full ring-2 ring-white dark:ring-slate-900 bg-slate-100 flex items-center justify-center text-xs font-bold text-slate-600">
              +{{ activeParticipants.length - 5 }}
            </div>
          </div>
        </div>
        <p v-if="overviewError" class="mt-4 text-xs font-bold text-red-500 bg-red-50 p-2 rounded-lg break-all">Error: {{ overviewError }}</p>
      </article>

      <article class="game-card p-8 group">
        <div class="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-violet-50 dark:bg-violet-900/30 text-violet-600 transition-transform group-hover:scale-110">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        </div>
        <p class="label-mono mb-2">Inscripción</p>
        <p class="app-text text-4xl font-black text-violet-500">{{ formatCurrency(entryFee) }}</p>
        <p class="app-muted mt-2 text-sm font-medium">Aporte por persona</p>
      </article>

      <article class="game-card p-8 group">
        <div class="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-fuchsia-50 dark:bg-fuchsia-900/30 text-fuchsia-600 transition-transform group-hover:scale-110">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></svg>
        </div>
        <p class="label-mono mb-2">Bolsa Total</p>
        <p class="app-text text-4xl font-black">{{ formatCurrency(totalCollected) }}</p>
        <p class="app-muted mt-2 text-sm font-medium">Premio estimado</p>
      </article>
    </div>

    <section class="game-card overflow-hidden bg-gradient-to-r from-indigo-600 to-violet-700 border-none !rounded-[3rem]">
      <div class="grid gap-8 px-8 py-10 md:grid-cols-[1fr_auto_auto] md:items-center md:px-12">
        <div class="space-y-2">
          <p class="label-mono !text-indigo-100 opacity-80">Evento Principal</p>
          <h2 class="text-4xl font-black text-white italic tracking-tight uppercase">Camino a Estambul</h2>
          <p class="text-indigo-100/80 font-medium">Las semifinales comienzan mañana. ¡Asegura tu puesto!</p>
        </div>
        <div class="flex items-center gap-6">
          <div class="text-center">
            <div class="text-4xl filter drop-shadow-lg">🏆</div>
            <div class="label-mono !text-white mt-2">5 PARTIDOS</div>
          </div>
        </div>
        <button class="bg-white text-indigo-600 rounded-2xl px-10 py-4 font-black uppercase tracking-widest hover:scale-105 transition-transform shadow-xl" @click="jumpToMatches">
          Pronosticar
        </button>
      </div>
    </section>

    <div class="flex items-center gap-4 overflow-x-auto pb-2 no-scrollbar">
      <button
        v-for="tab in ['champions', 'mundial']"
        :key="tab"
        class="whitespace-nowrap rounded-2xl px-8 py-3 text-sm font-bold uppercase tracking-widest transition-all duration-300"
        :class="activeTab === tab 
          ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30' 
          : 'bg-white/50 text-slate-500 hover:bg-white dark:bg-slate-800/50 dark:hover:bg-slate-800'"
        :disabled="tab === 'mundial'"
        @click="setTab(tab === 'champions' ? 'champions' : 'mundial')"
      >
        {{ tab }} {{ tab === 'mundial' ? '(Próximamente)' : '' }}
      </button>
    </div>

    <section id="champions-matches" class="grid gap-4 lg:grid-cols-[minmax(0,1.8fr)_minmax(300px,1fr)] lg:items-start">
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <p class="label-mono">Partidos disponibles</p>
          <p class="app-muted text-xs font-semibold md:text-sm">
            <span v-if="loadingMatches">Cargando cruces...</span>
            <span v-else>{{ matches.length }} encuentros abiertos</span>
          </p>
        </div>

        <article class="game-card p-3 lg:hidden">
          <div class="mb-2 flex items-center justify-between">
            <p class="label-mono">Mis marcadores</p>
            <p class="app-muted text-xs">{{ predictionsList.length }}</p>
          </div>

          <p v-if="predictionsList.length === 0" class="app-muted text-xs">
            Guarda un marcador y aparecera aqui.
          </p>

          <div v-else class="flex gap-2 overflow-x-auto pb-1">
            <article
              v-for="item in predictionsList"
              :key="`${item.matchId}-mobile`"
              class="prediction-chip"
            >
              <div class="prediction-row">
                <div class="prediction-team-mini">
                  <div v-if="item.homeTeamHasCrest" class="prediction-crest-mini">
                    <img :src="item.homeTeamCrest" :alt="`${item.homeTeamName} crest`" loading="lazy" />
                  </div>
                  <span v-else class="prediction-code-mini">{{ item.homeTeamCode }}</span>
                </div>
                <p class="app-text text-sm font-black">{{ item.homeScore }} - {{ item.awayScore }}</p>
                <div class="prediction-team-mini">
                  <div v-if="item.awayTeamHasCrest" class="prediction-crest-mini">
                    <img :src="item.awayTeamCrest" :alt="`${item.awayTeamName} crest`" loading="lazy" />
                  </div>
                  <span v-else class="prediction-code-mini">{{ item.awayTeamCode }}</span>
                </div>
              </div>
              <p class="app-muted text-[10px]">{{ item.stage }}</p>
            </article>
          </div>
        </article>

        <div class="grid gap-4 md:grid-cols-2">
          <MatchCard
            v-for="match in matches"
            :key="match.id"
            :match="match"
            :initial-prediction="savedPredictions[match.id]"
            @predict="savePrediction"
          />
        </div>
      </div>

      <aside class="sticky-panel space-y-4">
        <article class="game-card p-4">
          <div class="mb-3 flex items-center justify-between">
            <p class="label-mono">Tus marcadores</p>
            <p class="app-muted text-xs md:text-sm">{{ predictionsList.length }} guardados</p>
          </div>

          <p v-if="predictionsList.length === 0" class="app-muted text-xs md:text-sm">
            Aun no registras resultados. Guarda uno para verlo aqui de inmediato.
          </p>

          <div v-else class="max-h-[50vh] space-y-2 overflow-auto pr-1">
            <article
              v-for="item in predictionsList"
              :key="item.matchId"
              class="rounded-xl border app-border px-3 py-2"
            >
              <div class="prediction-row">
                <div class="prediction-team-mini">
                  <div v-if="item.homeTeamHasCrest" class="prediction-crest-mini">
                    <img :src="item.homeTeamCrest" :alt="`${item.homeTeamName} crest`" loading="lazy" />
                  </div>
                  <span v-else class="prediction-code-mini">{{ item.homeTeamCode }}</span>
                </div>
                <p class="app-text text-base font-black">{{ item.homeScore }} - {{ item.awayScore }}</p>
                <div class="prediction-team-mini">
                  <div v-if="item.awayTeamHasCrest" class="prediction-crest-mini">
                    <img :src="item.awayTeamCrest" :alt="`${item.awayTeamName} crest`" loading="lazy" />
                  </div>
                  <span v-else class="prediction-code-mini">{{ item.awayTeamCode }}</span>
                </div>
              </div>
              <p class="app-muted mt-1 text-xs">{{ item.stage }}</p>
            </article>
          </div>
        </article>

        <article class="game-card p-4">
          <p class="label-mono mb-2">Resumen rapido</p>
          <div class="grid grid-cols-2 gap-2 text-center">
            <div class="rounded-xl border app-border px-2 py-2">
              <p class="label-mono">Semis</p>
              <p class="app-text text-2xl font-black">{{ semifinalMatches.length }}</p>
            </div>
            <div class="rounded-xl border app-border px-2 py-2">
              <p class="label-mono">Final</p>
              <p class="app-text text-2xl font-black">{{ finalMatch.length }}</p>
            </div>
          </div>
        </article>
      </aside>
    </section>
  </div>
</template>

