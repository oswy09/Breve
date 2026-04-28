<script setup lang="ts">
const authStore = useAuthStore();
const { signOut } = useAuth();
const route = useRoute();

const theme = ref<"light" | "dark">("light");
const user = computed(() => authStore.user);
const signingOut = ref(false);
const isAuthPage = computed(() => route.path === "/login" || route.path === "/auth/callback");
const userAvatar = computed(() => {
  const avatar = user.value?.user_metadata?.avatar_url;
  return typeof avatar === "string" && avatar.length > 0 ? avatar : null;
});
const userInitial = computed(() => {
  const name =
    typeof user.value?.user_metadata?.full_name === "string" && user.value.user_metadata.full_name.length > 0
      ? user.value.user_metadata.full_name
      : user.value?.email ?? "PB";

  return name.charAt(0).toUpperCase();
});

function applyTheme(nextTheme: "light" | "dark") {
  theme.value = nextTheme;
  document.documentElement.classList.remove("light", "dark");
  document.documentElement.classList.add(nextTheme);
  localStorage.setItem("theme", nextTheme);
}

function toggleTheme() {
  applyTheme(theme.value === "light" ? "dark" : "light");
}

async function handleSignOut() {
  signingOut.value = true;
  try {
    await signOut();
    await navigateTo("/login", { replace: true });
    if (typeof window !== "undefined") {
      window.location.href = "/login";
    }
  } finally {
    signingOut.value = false;
  }
}

onMounted(() => {
  const savedTheme = localStorage.getItem("theme");
  if (savedTheme === "light" || savedTheme === "dark") {
    applyTheme(savedTheme);
    return;
  }

  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  applyTheme(prefersDark ? "dark" : "light");
});
</script>

<template>
  <div class="app-shell min-h-screen" :class="isAuthPage ? '' : 'md:pl-72'">
    <aside v-if="!isAuthPage" class="app-header fixed inset-y-0 left-0 hidden w-72 border-r px-8 py-8 backdrop-blur md:flex md:flex-col">
      <div class="mb-10 flex items-center gap-3">
        <div class="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-400 font-black text-slate-950">PB</div>
        <div>
          <p class="app-text text-xl font-black tracking-tight">Polla Breve</p>
          <p class="label-mono text-emerald-300">Modo torneo</p>
        </div>
      </div>

      <nav class="space-y-2">
        <NuxtLink to="/" class="app-nav-link block rounded-2xl px-4 py-3 font-bold transition">Inicio</NuxtLink>
        <NuxtLink to="/normas" class="app-nav-link block rounded-2xl px-4 py-3 font-bold transition">Guia y Normas</NuxtLink>
        <NuxtLink to="/rankings" class="app-nav-link block rounded-2xl px-4 py-3 font-bold transition">Leaderboard</NuxtLink>
        <NuxtLink to="/history" class="app-nav-link block rounded-2xl px-4 py-3 font-bold transition">Resultados</NuxtLink>
        <NuxtLink to="/profile" class="app-nav-link block rounded-2xl px-4 py-3 font-bold transition">Mi Perfil</NuxtLink>
      </nav>

      <div class="mt-auto space-y-4">
        <button class="app-panel app-border flex w-full items-center justify-between rounded-2xl border px-4 py-3 font-bold transition hover:opacity-90" @click="toggleTheme">
          <span>{{ theme === 'light' ? 'Modo oscuro' : 'Modo claro' }}</span>
          <span class="text-xl">{{ theme === 'light' ? '🌙' : '☀️' }}</span>
        </button>

        <div v-if="user" class="game-card space-y-3 p-4">
          <div class="flex items-center gap-3">
          <div v-if="userAvatar" class="app-avatar h-12 w-12">
            <img :src="userAvatar" alt="Avatar del usuario" class="h-full w-full object-cover" />
          </div>
          <div v-else class="app-avatar h-12 w-12">{{ userInitial }}</div>
          <div class="min-w-0">
            <p class="app-text truncate text-sm font-black">{{ user.user_metadata?.full_name || user.email }}</p>
            <p class="app-muted truncate text-xs">Sesion activa</p>
          </div>
          </div>

          <button
            class="w-full rounded-xl border border-slate-200/70 bg-white/90 px-3 py-2 text-xs font-bold uppercase tracking-[0.12em] text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-60"
            :disabled="signingOut"
            @click="handleSignOut"
          >
            {{ signingOut ? 'Saliendo...' : 'Cerrar sesión' }}
          </button>
        </div>

        <div class="game-card p-5">
        <p class="label-mono mb-2">Balance</p>
          <p class="app-text text-3xl font-black">1,420 <span class="text-sm text-emerald-300">PTS</span></p>
        </div>
      </div>
    </aside>

    <header v-if="!isAuthPage" class="app-header border-b px-4 py-4 backdrop-blur md:hidden">
      <div class="flex items-center justify-between">
        <NuxtLink to="/" class="app-text text-xl font-black tracking-tight">Polla Breve</NuxtLink>
        <div class="flex items-center gap-2">
          <NuxtLink to="/normas" class="app-panel app-border rounded-xl border px-3 py-2 text-sm font-semibold">Guia</NuxtLink>
          <button class="app-panel app-border rounded-xl border px-3 py-2 text-sm font-semibold" @click="toggleTheme">
            {{ theme === 'light' ? 'Dark' : 'Light' }}
          </button>
          <NuxtLink v-if="!user" to="/login" class="app-panel app-border rounded-xl border px-3 py-2 text-sm font-semibold">Login</NuxtLink>
        </div>
      </div>
    </header>

    <main class="mx-auto" :class="isAuthPage ? 'max-w-none px-0 py-0' : 'max-w-7xl px-4 py-8 md:px-10 md:py-12'">
      <slot />
    </main>
  </div>
</template>

