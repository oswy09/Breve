<script setup lang="ts">
interface MatchCardMatch {
  id: string;
  homeTeam: {
    code: string;
    name: string;
    flag?: string;
  };
  awayTeam: {
    code: string;
    name: string;
    flag?: string;
  };
  dateLabel: string;
  status: string;
  widgetUrl?: string;
}

interface InitialPrediction {
  homeScore: number;
  awayScore: number;
}

const props = defineProps<{
  match: MatchCardMatch;
  initialPrediction?: InitialPrediction | null;
}>();

const emit = defineEmits<{
  predict: [payload: { matchId: string; homeScore: number; awayScore: number }];
}>();

const { getTeamCrest, hasTeamCrest } = useTeamCrests();

const homeScore = ref(props.initialPrediction?.homeScore ?? 0);
const awayScore = ref(props.initialPrediction?.awayScore ?? 0);

const homePrimaryLogoFailed = ref(false);
const awayPrimaryLogoFailed = ref(false);

const homeFallbackCrest = computed(() =>
  hasTeamCrest(props.match.homeTeam.name) ? getTeamCrest(props.match.homeTeam.name) : "",
);
const awayFallbackCrest = computed(() =>
  hasTeamCrest(props.match.awayTeam.name) ? getTeamCrest(props.match.awayTeam.name) : "",
);

const homeTeamCrest = computed(() => {
  if (!homePrimaryLogoFailed.value && props.match.homeTeam.flag) {
    return props.match.homeTeam.flag;
  }
  return homeFallbackCrest.value;
});

const awayTeamCrest = computed(() => {
  if (!awayPrimaryLogoFailed.value && props.match.awayTeam.flag) {
    return props.match.awayTeam.flag;
  }
  return awayFallbackCrest.value;
});

const homeTeamHasCrest = computed(() => homeTeamCrest.value.length > 0);
const awayTeamHasCrest = computed(() => awayTeamCrest.value.length > 0);
const hasPrediction = computed(() => props.initialPrediction !== null && props.initialPrediction !== undefined);

watch(
  () => props.initialPrediction,
  (prediction: InitialPrediction | null | undefined) => {
    homeScore.value = prediction?.homeScore ?? 0;
    awayScore.value = prediction?.awayScore ?? 0;
  },
  { immediate: true },
);

function submitPrediction() {
  emit("predict", {
    matchId: props.match.id,
    homeScore: homeScore.value,
    awayScore: awayScore.value,
  });
}

function onHomeCrestError() {
  homePrimaryLogoFailed.value = true;
}

function onAwayCrestError() {
  awayPrimaryLogoFailed.value = true;
}
</script>

<template>
  <article class="game-card p-5 md:p-6 flex flex-col gap-6 relative overflow-hidden">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-2">
        <span class="h-2 w-2 rounded-full" :class="match.status === 'live' ? 'bg-rose-500 animate-pulse' : 'bg-slate-300'"></span>
        <p class="label-mono">{{ match.dateLabel }}</p>
      </div>
      <span
        class="rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wider"
        :class="hasPrediction ? 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300' : 'bg-violet-500/10 text-violet-700 dark:text-violet-300'"
      >
        {{ hasPrediction ? 'Completado' : 'Por crear marcador' }}
      </span>
    </div>

    <div class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 md:gap-4">
      <div class="flex min-w-0 flex-col items-center gap-3 text-center">
        <div class="team-crest-container">
          <img v-if="homeTeamHasCrest" :src="homeTeamCrest" :alt="match.homeTeam.name" @error="onHomeCrestError" />
          <span v-else class="text-2xl font-black text-slate-400">{{ match.homeTeam.code }}</span>
        </div>
        <div class="space-y-1">
          <p class="text-base font-black tracking-tight leading-none">{{ match.homeTeam.code }}</p>
          <p class="app-soft text-[10px] font-bold uppercase tracking-widest truncate max-w-[74px]">{{ match.homeTeam.name }}</p>
        </div>
      </div>

      <div class="flex flex-col items-center gap-3">
        <div class="flex items-center gap-2 md:gap-3">
          <input v-model.number="homeScore" min="0" max="99" type="number" class="score-input" />
          <span class="text-xl font-black text-slate-300 italic">VS</span>
          <input v-model.number="awayScore" min="0" max="99" type="number" class="score-input" />
        </div>
      </div>

      <div class="flex min-w-0 flex-col items-center gap-3 text-center">
        <div class="team-crest-container">
          <img v-if="awayTeamHasCrest" :src="awayTeamCrest" :alt="match.awayTeam.name" @error="onAwayCrestError" />
          <span v-else class="text-2xl font-black text-slate-400">{{ match.awayTeam.code }}</span>
        </div>
        <div class="space-y-1">
          <p class="text-base font-black tracking-tight leading-none">{{ match.awayTeam.code }}</p>
          <p class="app-soft text-[10px] font-bold uppercase tracking-widest truncate max-w-[74px]">{{ match.awayTeam.name }}</p>
        </div>
      </div>
    </div>

    <div class="flex items-center justify-center gap-3">
      <button 
        class="game-button-primary group/btn min-w-[210px] md:min-w-[230px]" 
        @click="submitPrediction"
      >
        <span class="relative z-10">{{ hasPrediction ? 'Actualizar Pronóstico' : 'Crear Pronóstico' }}</span>
        <div class="absolute inset-0 bg-gradient-to-r from-white/0 via-white/20 to-white/0 -translate-x-full group-hover/btn:translate-x-full transition-transform duration-1000"></div>
      </button>

      <a
        v-if="match.widgetUrl"
        :href="match.widgetUrl"
        target="_blank"
        rel="noopener noreferrer"
        class="flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-slate-100 hover:bg-slate-50 transition-colors dark:border-slate-800 dark:hover:bg-slate-800"
        title="Estadísticas"
      >
        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
      </a>
    </div>
  </article>
</template>
