<script setup lang="ts">
const authStore = useAuthStore();
const supabase = useSupabaseClient();
const { getTeamCrest, hasTeamCrest } = useTeamCrests();

type GoalEvent = {
  player: string;
  minute: string;
};

type PredictionEntry = {
  user: string;
  predicted: string;
  hitType: "Exacto" | "Ganador" | "Sin acierto" | "Pendiente";
  points: number;
};

type ResultItem = {
  id: string;
  stage: string;
  kickoffLabel: string;
  matchDate: string;
  home: { name: string; code: string; crest?: string };
  away: { name: string; code: string; crest?: string };
  final: string;
  status: "finalizado" | "programado";
  homeGoals: GoalEvent[];
  awayGoals: GoalEvent[];
  predictions: PredictionEntry[];
  widgetUrl?: string;
};

type FixtureStage = {
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  kickoff?: string;
  stage: string;
  widgetUrl?: string;
};

type RawMatch = {
  id: number;
  equipo_local: string;
  equipo_visitante: string;
  fecha: string;
  goles_local: number | null;
  goles_visitante: number | null;
  estado_partido: "programado" | "en_juego" | "finalizado";
};

type RawPrediction = {
  partido_id: number;
  user_id: string;
  goles_local_pred: number;
  goles_visitante_pred: number;
  puntos_ganados: number;
};

const user = computed(() => authStore.user);
const loading = ref(false);
const loadingError = ref<string | null>(null);
const resultsSource = ref<"supabase" | "simulated">("simulated");

const demoResults: ResultItem[] = [
  {
    id: "demo-1",
    stage: "Semifinal Ida",
    kickoffLabel: "29 abr · 14:00",
    matchDate: "2026-04-29T14:00:00.000Z",
    home: { name: "Real Madrid", code: "RMA" },
    away: { name: "Bayern", code: "BAY" },
    final: "2 - 1",
    status: "finalizado",
    homeGoals: [
      { player: "Saka", minute: "21'" },
      { player: "Havertz", minute: "74'" },
    ],
    awayGoals: [{ player: "Dembele", minute: "63'" }],
    predictions: [
      { user: "oscar_87", predicted: "2 - 1", hitType: "Exacto", points: 5 },
      { user: "ana_goal", predicted: "1 - 1", hitType: "Ganador", points: 3 },
    ],
  },
  {
    id: "demo-2",
    stage: "Semifinal Ida",
    kickoffLabel: "30 abr · 14:00",
    matchDate: "2026-04-30T14:00:00.000Z",
    home: { name: "PSG", code: "PSG" },
    away: { name: "Borussia Dortmund", code: "BVB" },
    final: "Pendiente",
    status: "programado",
    homeGoals: [],
    awayGoals: [],
    predictions: [
      { user: "oscar_87", predicted: "2 - 0", hitType: "Pendiente", points: 0 },
      { user: "ana_goal", predicted: "1 - 2", hitType: "Pendiente", points: 0 },
    ],
  },
];

const results = ref<ResultItem[]>([...demoResults]);

const roundTabs = [
  { id: "all", label: "Todo" },
  { id: "semifinal-ida", label: "Semifinal Ida" },
  { id: "semifinal-vuelta", label: "Semifinal Vuelta" },
  { id: "final", label: "Final" },
] as const;

const activeRound = ref<(typeof roundTabs)[number]["id"]>("all");
const selectedResultId = ref<string | null>(results.value[0]?.id ?? null);
const selectedUser = ref("Todos");
const sortMode = ref<"fecha" | "puntos">("fecha");

const userOptions = computed(() => {
  const users = new Set<string>();
  for (const item of results.value) {
    for (const prediction of item.predictions) {
      users.add(prediction.user);
    }
  }

  return ["Todos", ...Array.from(users).sort((a, b) => a.localeCompare(b))];
});

const titleText = computed(() =>
  resultsSource.value === "supabase" ? "Resultados Champions" : "Simulacion de Resultados",
);

const subtitleText = computed(() =>
  resultsSource.value === "supabase"
    ? "Datos reales cargados desde partidos y predicciones en Supabase."
    : "Vista simulada mientras no existan datos reales en la base.",
);

function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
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

function formatKickoffLabel(isoDate: string) {
  const date = new Date(isoDate);
  return date.toLocaleString("es-CO", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function inferStage(match: RawMatch, index: number, fixtureStages: FixtureStage[]) {
  const homeNorm = normalizeName(match.equipo_local);
  const awayNorm = normalizeName(match.equipo_visitante);

  const fixture = fixtureStages.find(
    (item) => normalizeName(item.homeTeam) === homeNorm && normalizeName(item.awayTeam) === awayNorm,
  );

  if (fixture?.stage) {
    return fixture.stage;
  }

  if (homeNorm.includes("ganador sf") || awayNorm.includes("ganador sf")) {
    return "Final";
  }

  return index < 2 ? "Semifinal Ida" : index < 4 ? "Semifinal Vuelta" : "Final";
}

function hitTypeFromScores(
  status: "finalizado" | "programado",
  finalHome: number | null,
  finalAway: number | null,
  predHome: number,
  predAway: number,
): PredictionEntry["hitType"] {
  if (status !== "finalizado" || finalHome === null || finalAway === null) {
    return "Pendiente";
  }

  if (finalHome === predHome && finalAway === predAway) {
    return "Exacto";
  }

  const finalOutcome = Math.sign(finalHome - finalAway);
  const predOutcome = Math.sign(predHome - predAway);
  return finalOutcome === predOutcome ? "Ganador" : "Sin acierto";
}

function pointsFromHitType(hitType: PredictionEntry["hitType"]) {
  if (hitType === "Exacto") {
    return 5;
  }
  if (hitType === "Ganador") {
    return 3;
  }
  return 0;
}

function userLabel(userId: string, usernameMap: Map<string, string>) {
  const username = usernameMap.get(userId);
  if (username && username.length > 0) {
    return username;
  }
  return userId.slice(0, 8);
}

function teamCrestUrl(teamName: string, crest?: string) {
  if (typeof crest === "string" && crest.length > 0) {
    return crest;
  }
  return hasTeamCrest(teamName) ? getTeamCrest(teamName) : "";
}

function hasResolvedTeamCrest(teamName: string, crest?: string) {
  return teamCrestUrl(teamName, crest).length > 0;
}

async function loadFromSupabase() {
  loading.value = true;
  loadingError.value = null;

  try {
    const fixturePromise = $fetch<{ fixtures: FixtureStage[] }>(
      "/api/champions/fixtures",
    ).catch(() => ({ fixtures: [] }));

    const [matchesResult, predictionsResult, profilesResult, fixtureResponse] = await Promise.all([
      (supabase.from("partidos") as any)
        .select("id,equipo_local,equipo_visitante,fecha,goles_local,goles_visitante,estado_partido")
        .order("fecha", { ascending: true }),
      (supabase.from("predicciones") as any)
        .select("partido_id,user_id,goles_local_pred,goles_visitante_pred,puntos_ganados"),
      (supabase.from("perfiles") as any).select("id,username"),
      fixturePromise,
    ]);

    if (matchesResult.error) {
      throw matchesResult.error;
    }
    if (predictionsResult.error) {
      throw predictionsResult.error;
    }
    if (profilesResult.error) {
      throw profilesResult.error;
    }

    const matches = (matchesResult.data ?? []) as RawMatch[];
    const predictions = (predictionsResult.data ?? []) as RawPrediction[];
    const profiles = (profilesResult.data ?? []) as { id: string; username: string }[];
    const fixtureStages = fixtureResponse.fixtures ?? [];

    if (matches.length === 0) {
      resultsSource.value = "simulated";
      results.value = [...demoResults];
      selectedResultId.value = results.value[0]?.id ?? null;
      return;
    }

    const usernameMap = new Map<string, string>(profiles.map((profile) => [profile.id, profile.username]));

    const mapped: ResultItem[] = matches.map((match, index) => {
      const status: "finalizado" | "programado" =
        match.estado_partido === "finalizado" ? "finalizado" : "programado";

      const final =
        status === "finalizado" && match.goles_local !== null && match.goles_visitante !== null
          ? `${match.goles_local} - ${match.goles_visitante}`
          : "Pendiente";

      const rowPredictions = predictions
        .filter((prediction) => Number(prediction.partido_id) === Number(match.id))
        .map((prediction) => {
          const hitType = hitTypeFromScores(
            status,
            match.goles_local,
            match.goles_visitante,
            prediction.goles_local_pred,
            prediction.goles_visitante_pred,
          );

          const computedPoints = pointsFromHitType(hitType);
          const points =
            typeof prediction.puntos_ganados === "number" && prediction.puntos_ganados > 0
              ? prediction.puntos_ganados
              : computedPoints;

          return {
            user: userLabel(String(prediction.user_id), usernameMap),
            predicted: `${prediction.goles_local_pred} - ${prediction.goles_visitante_pred}`,
            hitType,
            points,
          } satisfies PredictionEntry;
        })
        .sort((a, b) => b.points - a.points || a.user.localeCompare(b.user));

      if (rowPredictions.length === 0 && user.value) {
        rowPredictions.push({
          user: userLabel(user.value.id, usernameMap),
          predicted: "-",
          hitType: status === "finalizado" ? "Sin acierto" : "Pendiente",
          points: 0,
        });
      }

      const matchedFixture = fixtureStages.find((fixture) => {
        const sameTeams =
          normalizeName(fixture.homeTeam) === normalizeName(match.equipo_local) &&
          normalizeName(fixture.awayTeam) === normalizeName(match.equipo_visitante);

        if (!sameTeams) {
          return false;
        }

        if (!fixture.kickoff) {
          return true;
        }

        return fixture.kickoff.slice(0, 10) === match.fecha.slice(0, 10);
      });

      return {
        id: String(match.id),
        stage: inferStage(match, index, fixtureStages),
        kickoffLabel: formatKickoffLabel(match.fecha),
        matchDate: match.fecha,
        home: {
          name: match.equipo_local,
          code: pickTeamCode(match.equipo_local),
          crest: matchedFixture?.homeLogo,
        },
        away: {
          name: match.equipo_visitante,
          code: pickTeamCode(match.equipo_visitante),
          crest: matchedFixture?.awayLogo,
        },
        final,
        status,
        homeGoals: [],
        awayGoals: [],
        predictions: rowPredictions,
        widgetUrl: matchedFixture?.widgetUrl,
      };
    });

    resultsSource.value = "supabase";
    results.value = mapped;
    selectedResultId.value = mapped[0]?.id ?? null;
  } catch (error) {
    loadingError.value = error instanceof Error ? error.message : "No se pudieron cargar resultados reales.";
    resultsSource.value = "simulated";
    results.value = [...demoResults];
    selectedResultId.value = results.value[0]?.id ?? null;
  } finally {
    loading.value = false;
  }
}

function getDisplayedPrediction(item: ResultItem) {
  if (selectedUser.value === "Todos") {
    return item.predictions[0] ?? null;
  }

  return item.predictions.find((entry) => entry.user === selectedUser.value) ?? null;
}

const visibleResults = computed(() => {
  const filteredByRound = results.value.filter((item: ResultItem) => {
    if (activeRound.value === "all") {
      return true;
    }

    if (activeRound.value === "semifinal-ida") {
      return item.stage.toLowerCase() === "semifinal ida";
    }

    if (activeRound.value === "semifinal-vuelta") {
      return item.stage.toLowerCase() === "semifinal vuelta";
    }

    return item.stage.toLowerCase() === "final";
  });

  return [...filteredByRound].sort((a, b) => {
    if (sortMode.value === "puntos") {
      const aPoints = getDisplayedPrediction(a)?.points ?? -1;
      const bPoints = getDisplayedPrediction(b)?.points ?? -1;
      if (bPoints !== aPoints) {
        return bPoints - aPoints;
      }
    }

    return new Date(b.matchDate).getTime() - new Date(a.matchDate).getTime();
  });
});

const summary = computed(() => {
  const rows = visibleResults.value;
  let played = 0;
  let exact = 0;
  let winner = 0;
  let points = 0;

  for (const item of rows) {
    const prediction = getDisplayedPrediction(item);
    if (!prediction) {
      continue;
    }

    if (item.status === "finalizado") {
      played += 1;
    }

    if (prediction.hitType === "Exacto") {
      exact += 1;
    }

    if (prediction.hitType === "Ganador") {
      winner += 1;
    }

    points += prediction.points;
  }

  return { played, exact, winner, points };
});

function hitTypeClass(hitType: PredictionEntry["hitType"]) {
  if (hitType === "Exacto") {
    return "result-chip result-chip-exacto";
  }
  if (hitType === "Ganador") {
    return "result-chip result-chip-ganador";
  }
  if (hitType === "Sin acierto") {
    return "result-chip result-chip-fallo";
  }

  return "result-chip result-chip-pendiente";
}

function isExpanded(id: string) {
  return selectedResultId.value === id;
}

function toggleResult(id: string) {
  selectedResultId.value = selectedResultId.value === id ? null : id;
}

function minuteToNumber(minute: string) {
  return Number(minute.replace(/[^0-9]/g, "")) || 0;
}

function matchTimeline(item: ResultItem) {
  const merged = [
    ...item.homeGoals.map((goal) => ({ ...goal, side: "home" as const })),
    ...item.awayGoals.map((goal) => ({ ...goal, side: "away" as const })),
  ];

  return merged.sort((a, b) => minuteToNumber(a.minute) - minuteToNumber(b.minute));
}

function topPredictionsByMatch(item: ResultItem) {
  return [...item.predictions]
    .sort((a, b) => b.points - a.points || a.user.localeCompare(b.user))
    .slice(0, 7);
}

onMounted(async () => {
  await loadFromSupabase();
});
</script>

<template>
  <div class="space-y-6">
    <section class="space-y-2">
      <p class="label-mono text-violet-300">Resultados</p>
      <h1 class="app-text compact-title font-bold">{{ titleText }}</h1>
      <p class="app-muted text-sm md:text-base">{{ subtitleText }}</p>
    </section>

    <p v-if="loadingError" class="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-sm text-amber-700">
      {{ loadingError }}
    </p>

    <section class="game-card p-4">
      <div class="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div class="flex flex-wrap gap-2">
          <button
            v-for="tab in roundTabs"
            :key="tab.id"
            class="result-filter-btn"
            :class="activeRound === tab.id ? 'result-filter-btn-active' : ''"
            @click="activeRound = tab.id"
          >
            {{ tab.label }}
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <label class="label-mono">Usuario</label>
          <select v-model="selectedUser" class="result-select">
            <option v-for="option in userOptions" :key="option" :value="option">{{ option }}</option>
          </select>

          <label class="label-mono">Orden</label>
          <select v-model="sortMode" class="result-select">
            <option value="fecha">Fecha</option>
            <option value="puntos">Puntos</option>
          </select>
        </div>
      </div>
    </section>

    <section class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <article class="game-card p-4">
        <p class="label-mono mb-1">Partidos jugados</p>
        <p class="app-text text-3xl font-black">
          <span v-if="loading">...</span>
          <span v-else>{{ summary.played }}</span>
        </p>
      </article>
      <article class="game-card p-4">
        <p class="label-mono mb-1">Aciertos exactos</p>
        <p class="app-text text-3xl font-black text-indigo-500">{{ summary.exact }}</p>
      </article>
      <article class="game-card p-4">
        <p class="label-mono mb-1">Acierto ganador</p>
        <p class="app-text text-3xl font-black">{{ summary.winner }}</p>
      </article>
      <article class="game-card p-4">
        <p class="label-mono mb-1">Puntos acumulados</p>
        <p class="app-text text-3xl font-black">{{ summary.points }}</p>
      </article>
    </section>

    <section class="game-card overflow-hidden">
      <div class="ranking-header hidden grid-cols-[1.5fr_auto_auto_auto] gap-3 border-b px-4 py-3 md:grid">
        <p class="label-mono">Partido</p>
        <p class="label-mono">Pronóstico</p>
        <p class="label-mono">Resultado real</p>
        <p class="label-mono">Puntos obtenidos</p>
      </div>

      <div v-if="visibleResults.length === 0" class="px-4 py-5 text-sm app-muted">
        No hay partidos para mostrar con los filtros actuales.
      </div>

      <div v-for="item in visibleResults" :key="item.id" class="border-b last:border-b-0 ranking-row">
        <article
          class="result-row-clickable grid grid-cols-1 gap-3 px-4 py-3 md:grid-cols-[1.5fr_minmax(120px,0.8fr)_minmax(140px,0.9fr)_110px] md:items-start md:gap-4"
          @click="toggleResult(item.id)"
        >
          <template v-if="getDisplayedPrediction(item)">
            <div class="space-y-2">
              <div class="flex items-center gap-2">
                <div class="prediction-crest-mini" v-if="hasResolvedTeamCrest(item.home.name, item.home.crest)">
                  <img :src="teamCrestUrl(item.home.name, item.home.crest)" :alt="`${item.home.name} crest`" loading="lazy" />
                </div>
                <span v-else class="prediction-code-mini">{{ item.home.code }}</span>

                <span class="app-text text-sm font-bold">{{ item.home.code }}</span>
                <span class="app-muted text-sm">vs</span>
                <span class="app-text text-sm font-bold">{{ item.away.code }}</span>

                <div class="prediction-crest-mini" v-if="hasResolvedTeamCrest(item.away.name, item.away.crest)">
                  <img :src="teamCrestUrl(item.away.name, item.away.crest)" :alt="`${item.away.name} crest`" loading="lazy" />
                </div>
                <span v-else class="prediction-code-mini">{{ item.away.code }}</span>
              </div>
              <p class="app-muted text-xs">{{ item.stage }} · {{ item.kickoffLabel }} · Pronostico de @{{ getDisplayedPrediction(item)?.user }}</p>
            </div>

            <div class="result-table-cell">
              <p class="app-text text-sm font-bold md:text-base">{{ getDisplayedPrediction(item)?.predicted }}</p>
            </div>
            <div class="result-table-cell md:items-end md:text-right">
              <p class="app-text text-sm font-bold md:text-base">{{ item.final }}</p>
              <span :class="hitTypeClass(getDisplayedPrediction(item)?.hitType || 'Pendiente')">
                {{ getDisplayedPrediction(item)?.hitType }}
              </span>
            </div>

            <div class="result-table-cell md:items-end md:text-right">
              <p class="app-text text-left text-lg font-bold md:text-right md:text-xl" :class="(getDisplayedPrediction(item)?.points || 0) > 0 ? 'text-indigo-500' : 'app-muted'">
              {{ getDisplayedPrediction(item)?.points }}
              </p>
            </div>
          </template>

          <template v-else>
            <div class="space-y-2">
              <p class="app-text text-sm font-bold">{{ item.home.code }} vs {{ item.away.code }}</p>
              <p class="app-muted text-xs">{{ item.stage }} · {{ item.kickoffLabel }}</p>
            </div>
            <div class="result-table-cell"><p class="app-muted text-sm">-</p></div>
            <div class="result-table-cell"><p class="app-muted text-sm">Sin pronostico del usuario</p></div>
            <div class="result-table-cell"><p class="app-muted text-lg">-</p></div>
          </template>
        </article>

        <section v-if="isExpanded(item.id)" class="result-details">
          <div class="result-scoreboard">
            <div class="result-side">
              <div class="prediction-crest-mini" v-if="hasResolvedTeamCrest(item.home.name, item.home.crest)">
                <img :src="teamCrestUrl(item.home.name, item.home.crest)" :alt="`${item.home.name} crest`" loading="lazy" />
              </div>
              <span v-else class="prediction-code-mini">{{ item.home.code }}</span>
              <p class="app-text text-sm font-bold">{{ item.home.name }}</p>
            </div>

            <div class="result-center-score">
              <p class="app-text text-4xl font-bold">{{ item.final }}</p>
              <p class="app-muted text-xs uppercase">{{ item.status }}</p>
              <a
                v-if="item.widgetUrl"
                :href="item.widgetUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="result-filter-btn mt-2 inline-flex !text-[10px]"
                @click.stop
              >
                Ver widget
              </a>
            </div>

            <div class="result-side">
              <div class="prediction-crest-mini" v-if="hasResolvedTeamCrest(item.away.name, item.away.crest)">
                <img :src="teamCrestUrl(item.away.name, item.away.crest)" :alt="`${item.away.name} crest`" loading="lazy" />
              </div>
              <span v-else class="prediction-code-mini">{{ item.away.code }}</span>
              <p class="app-text text-sm font-bold">{{ item.away.name }}</p>
            </div>
          </div>

          <div class="grid gap-4 md:grid-cols-2">
            <article class="space-y-2">
              <p class="label-mono">Top 7 pronosticos del partido</p>
              <div class="space-y-2">
                <div
                  v-for="(prediction, index) in topPredictionsByMatch(item)"
                  :key="`${item.id}-${prediction.user}-${prediction.predicted}`"
                  class="goal-item"
                >
                  <div class="min-w-0">
                    <p class="app-text truncate text-sm font-semibold">{{ index + 1 }}. @{{ prediction.user }}</p>
                    <p class="app-muted text-xs">Pronóstico: {{ prediction.predicted }} · Puntos: {{ prediction.points }}</p>
                  </div>
                  <span :class="hitTypeClass(prediction.hitType)">{{ prediction.hitType }}</span>
                </div>
                <p v-if="topPredictionsByMatch(item).length === 0" class="app-muted text-sm">
                  Aun no hay pronosticos registrados para este partido.
                </p>
              </div>
            </article>

            <article v-if="item.status === 'finalizado' && matchTimeline(item).length > 0" class="space-y-2">
              <p class="label-mono">Linea de tiempo de goles</p>
              <div class="timeline-track">
                <div
                  v-for="goal in matchTimeline(item)"
                  :key="`${item.id}-${goal.side}-${goal.player}-${goal.minute}`"
                  class="timeline-event"
                  :class="goal.side === 'home' ? 'timeline-event-home' : 'timeline-event-away'"
                >
                  <span class="timeline-minute">{{ goal.minute }}</span>
                  <span class="timeline-player">{{ goal.side === 'home' ? item.home.code : item.away.code }} · {{ goal.player }}</span>
                </div>
              </div>
            </article>

            <article v-else class="space-y-2">
              <p class="label-mono">Detalle del partido</p>
              <p class="app-muted text-sm">
                No hay eventos de goleadores disponibles en base para este partido.
              </p>
            </article>
          </div>
        </section>
      </div>
    </section>
  </div>
</template>
