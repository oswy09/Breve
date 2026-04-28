<script setup lang="ts">
const supabase = useSupabaseClient();
const authStore = useAuthStore();

type RankingRow = {
  id: string;
  name: string;
  avatarUrl: string;
  points: number;
  me: boolean;
};

const loading = ref(false);
const loadingError = ref<string | null>(null);
const rankings = ref<RankingRow[]>([]);
const retriedSingleRow = ref(false);

function shuffleRows<T>(rows: T[]) {
  const copy = [...rows];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

function orderRankings(rows: RankingRow[]) {
  const grouped = new Map<number, RankingRow[]>();

  for (const row of rows) {
    const bucket = grouped.get(row.points) ?? [];
    bucket.push(row);
    grouped.set(row.points, bucket);
  }

  return Array.from(grouped.entries())
    .sort((a, b) => b[0] - a[0])
    .flatMap(([points, group]) => (points === 0 ? shuffleRows(group) : group.sort((a, b) => a.name.localeCompare(b.name))));
}

function formatName(username: string | null | undefined, id: string) {
  if (typeof username === "string" && username.trim().length > 0) {
    return username;
  }
  return `Jugador ${id.slice(0, 6)}`;
}

function currentUserRankingRow() {
  const user = authStore.user;
  if (!user?.id) {
    return null;
  }

  const preferredName =
    typeof user.user_metadata?.preferred_username === "string" && user.user_metadata.preferred_username.length > 0
      ? user.user_metadata.preferred_username
      : typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.length > 0
        ? user.user_metadata.full_name
        : user.email ?? "Jugador";

  return {
    id: user.id,
    name: preferredName,
    avatarUrl: typeof user.user_metadata?.avatar_url === "string" ? user.user_metadata.avatar_url : "",
    points: 0,
    me: true,
  } satisfies RankingRow;
}

async function ensureCurrentProfile() {
  const user = authStore.user;
  if (!user?.id) {
    return;
  }

  const fallbackName =
    typeof user.user_metadata?.preferred_username === "string" && user.user_metadata.preferred_username.length > 0
      ? user.user_metadata.preferred_username
      : typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.length > 0
        ? user.user_metadata.full_name
        : user.email?.split("@")[0] ?? `user_${user.id.slice(0, 6)}`;

  const base = fallbackName
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 13) || "user";
  const normalizedUsername = `${base}_${user.id.slice(0, 6)}`;

  try {
    await (supabase.from("perfiles") as any).upsert(
      {
        id: user.id,
        username: normalizedUsername,
        avatar_url: typeof user.user_metadata?.avatar_url === "string" ? user.user_metadata.avatar_url : null,
        puntos_globales: 0,
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
  } catch {
    // Si no se puede crear el perfil, continúa igual
  }
}

async function loadRankings() {
  loading.value = true;
  loadingError.value = null;

  try {
    await ensureCurrentProfile();

    const response = await $fetch<{
      rows: Array<{
        id: string;
        username: string | null;
        avatar_url: string | null;
        puntos_globales: number | null;
      }>;
    }>("/api/perfiles/list");

    let data = response.rows ?? [];

    const currentUserId = authStore.user?.id ?? "";

    // Si el SELECT respondió antes del upsert del usuario actual, reintenta una vez.
    if (currentUserId && !(data ?? []).some((row) => row.id === currentUserId)) {
      const secondTry = await $fetch<{ rows: typeof data }>("/api/perfiles/list");
      data = secondTry.rows ?? data;
    }

    const mappedRows = ((data ?? []) as Array<{
      id: string;
      username: string | null;
      avatar_url: string | null;
      puntos_globales: number | null;
    }>).map((row) => ({
      id: row.id,
      name: formatName(row.username, row.id),
      avatarUrl: typeof row.avatar_url === "string" ? row.avatar_url : "",
      points: Number(row.puntos_globales ?? 0),
      me: row.id === currentUserId,
    }));

    const currentRow = currentUserRankingRow();
    const mergedRows = currentRow && !mappedRows.some((row) => row.id === currentRow.id)
      ? [currentRow, ...mappedRows]
      : mappedRows;

    rankings.value = orderRankings(mergedRows);

    // Si acaba de iniciar otro usuario y solo llega 1 fila, reintenta una vez.
    if (rankings.value.length <= 1 && !retriedSingleRow.value) {
      retriedSingleRow.value = true;
      setTimeout(() => {
        void loadRankings();
      }, 1800);
    } else if (rankings.value.length > 1) {
      retriedSingleRow.value = false;
    }
  } catch (error) {
    const errMsg =
      error instanceof Error
        ? error.message
        : error && typeof error === "object" && "message" in error
          ? String((error as { message: unknown }).message)
          : "No se pudo cargar la tabla de posiciones.";
    loadingError.value = errMsg;
    const currentRow = currentUserRankingRow();
    rankings.value = currentRow ? [currentRow] : [];
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  await loadRankings();
});

watch(
  () => authStore.user?.id,
  () => {
    void loadRankings();
  },
);
</script>

<template>
  <section class="space-y-8">
    <div class="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        <p class="label-mono mb-2 text-violet-300">Tabla global</p>
        <h1 class="app-text text-5xl font-black italic tracking-[-0.05em]">LEADERBOARD</h1>
        <p class="app-muted mt-3">Los maestros del pronóstico en tiempo real.</p>
      </div>
      <div class="flex gap-3">
        <div class="rounded-xl border border-violet-400/30 bg-violet-400/10 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-violet-300">Global</div>
        <div class="app-panel app-border app-muted rounded-xl border px-4 py-2 text-xs font-bold uppercase tracking-[0.18em]">Amigos</div>
      </div>
    </div>

    <p v-if="loadingError" class="rounded-lg border border-rose-300 bg-rose-50 px-4 py-2 text-sm text-rose-700">
      {{ loadingError }}
    </p>

    <div class="game-card overflow-hidden">
      <div class="ranking-header grid grid-cols-[100px_1fr_120px] border-b px-6 py-4">
        <span class="label-mono">Rank</span>
        <span class="label-mono">Jugador</span>
        <span class="label-mono text-right">Puntos</span>
      </div>

      <div>
        <div v-if="loading" class="px-6 py-5 app-muted">Cargando posiciones...</div>
        <div v-else-if="rankings.length === 0" class="px-6 py-5 app-muted">Aun no hay jugadores en la tabla.</div>
        <div
          v-for="(player, index) in rankings"
          :key="player.id"
          class="ranking-row grid grid-cols-[100px_1fr_120px] items-center gap-3 border-b px-6 py-5 last:border-b-0"
          :class="player.me ? 'bg-violet-400/5' : ''"
        >
          <div class="rank-number">#{{ index + 1 }}</div>
          <div class="flex items-center gap-4">
            <div class="rank-avatar">
              <img
                v-if="player.avatarUrl"
                :src="player.avatarUrl"
                :alt="`Avatar de ${player.name}`"
                class="h-full w-full object-cover"
              />
              <span v-else>{{ player.name.charAt(0) }}</span>
            </div>
            <div>
              <div class="flex items-center gap-2">
                <p class="rank-name">{{ player.name }}</p>
                <span v-if="player.me" class="rounded-full bg-violet-500 px-2 py-1 text-[10px] font-black uppercase tracking-[0.18em] text-white">Tú</span>
              </div>
              <p class="rank-role">Master Scout</p>
            </div>
          </div>
          <div class="rank-points">{{ player.points }}</div>
        </div>
      </div>
    </div>
  </section>
</template>
