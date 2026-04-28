<script setup lang="ts">
const { signInWithGoogle } = useAuth();
const config = useRuntimeConfig();
const route = useRoute();

const loading = ref(false);
const loginError = ref<string | null>(null);

const googleDirectAuthUrl = computed(() => {
  const base = config.public.supabaseUrl;
  if (!base) return "";
  if (typeof window === "undefined") return "";
  const redirectTo = encodeURIComponent(`${window.location.origin}/auth/callback`);
  return `${base}/auth/v1/authorize?provider=google&redirect_to=${redirectTo}`;
});

const oauthQueryError = computed(() => {
  const desc = route.query.error_description;
  if (typeof desc === "string" && desc.length > 0) return decodeURIComponent(desc);
  const err = route.query.error;
  if (typeof err === "string" && err.length > 0) return err;
  return null;
});

async function handleGoogleLogin() {
  loading.value = true;
  loginError.value = null;
  try {
    await signInWithGoogle();
  } catch (error) {
    loginError.value =
      typeof error === "object" && error !== null && "message" in error && typeof error.message === "string"
        ? error.message
        : "No se pudo iniciar sesión con Google.";
    loading.value = false;
  }
}
</script>

<template>
  <section class="relative flex min-h-screen items-center justify-center overflow-hidden px-4">
    <div class="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top_left,#ede9fe,transparent_55%),radial-gradient(ellipse_at_bottom_right,#dbeafe,transparent_50%)]"></div>

    <div class="w-full max-w-sm">
      <div class="mb-10 text-center">
        <p class="label-mono mb-3 text-violet-500">UEFA Champions League 2026</p>
        <h1 class="text-4xl font-black italic tracking-tight text-slate-900">
          Polla <span class="text-violet-600">Breve</span>
        </h1>
        <p class="mt-3 text-sm text-slate-500">Pronostica, compite y gana la bolsa.</p>
      </div>

      <div class="rounded-[28px] border border-white/80 bg-white/90 p-8 shadow-[0_24px_80px_rgba(15,23,42,0.12)] backdrop-blur">
        <p class="mb-6 text-center text-sm font-medium text-slate-500">Entra con tu cuenta de Google para participar</p>

        <p v-if="oauthQueryError" class="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700">
          {{ oauthQueryError }}
        </p>

        <p v-if="loginError" class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {{ loginError }}
        </p>

        <button
          class="flex w-full items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-base font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60"
          :disabled="loading"
          @click="handleGoogleLogin"
        >
          <svg class="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.3-1.5 3.9-5.4 3.9-3.2 0-5.9-2.7-5.9-6s2.7-6 5.9-6c1.8 0 3 .8 3.7 1.4l2.5-2.4C16.7 3.6 14.6 2.7 12 2.7A9.3 9.3 0 0 0 2.7 12 9.3 9.3 0 0 0 12 21.3c6.8 0 9.1-4.8 9.1-7.3 0-.5-.1-.9-.2-1.3z" />
            <path fill="#4285F4" d="M2.7 7.3l3.2 2.3A5.6 5.6 0 0 1 12 6c1.8 0 3 .8 3.7 1.4l2.5-2.4C16.7 3.6 14.6 2.7 12 2.7c-3.6 0-6.8 2.1-8.3 4.6z" />
            <path fill="#FBBC05" d="M2.7 16.7l3.2-2.5A5.6 5.6 0 0 0 12 18c2.3 0 4.2-1.2 5.1-2.9l-3.9-3c-.5.3-1 .5-1.2.5-3.2 0-5.9-2.7-5.9-6 0-.7.1-1.3.4-1.9z" />
            <path fill="#34A853" d="M12 21.3c2.5 0 4.7-.8 6.3-2.3l-3.1-2.5c-.8.6-1.9 1-3.2 1-2.5 0-4.6-1.7-5.4-4l-3.2 2.5c1.5 3 4.7 5.3 8.6 5.3z" />
          </svg>
          <span>{{ loading ? 'Redirigiendo...' : 'Continuar con Google' }}</span>
        </button>

        <a
          v-if="googleDirectAuthUrl && !loading"
          :href="googleDirectAuthUrl"
          class="mt-3 block text-center text-xs text-violet-500 underline-offset-2 hover:underline"
        >
          ¿No abrió nada? Haz clic aquí
        </a>
      </div>

      <p class="mt-8 text-center text-xs text-slate-400">Solo participantes invitados · Polla Breve</p>
    </div>
  </section>
</template>
