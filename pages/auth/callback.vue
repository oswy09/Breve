<script setup lang="ts">
const supabase = useSupabaseClient();
const errorMessage = ref<string | null>(null);

function isRecoverableLockError(message: string) {
  const normalized = message.toLowerCase();
  return normalized.includes("lock") && normalized.includes("stole it");
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string) {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]);
}

async function waitForSession(maxAttempts = 12, intervalMs = 250) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const { data, error } = await withTimeout<{
      data: { session: unknown | null };
      error: Error | null;
    }>(
      supabase.auth.getSession(),
      6000,
      "Timeout consultando la sesion.",
    );
    if (error) {
      throw error;
    }

    if (data.session) {
      return data.session;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  return null;
}

onMounted(async () => {
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("code");

    if (!code) {
      errorMessage.value = "No llego el codigo de autenticacion en el callback.";
      return;
    }

    const { error } = await withTimeout<{ error: Error | null }>(
      supabase.auth.exchangeCodeForSession(code),
      12000,
      "Timeout completando autenticacion.",
    );
    if (error && !isRecoverableLockError(error.message)) {
      errorMessage.value = error.message;
      await navigateTo("/login", { replace: true });
      return;
    }

    const session = await waitForSession();
    if (!session) {
      // Si la sesion no aparece aqui, forzamos salida del callback para evitar quedarse colgado.
      await navigateTo("/", { replace: true });
      return;
    }

    await navigateTo("/", { replace: true });
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : "Error completando autenticacion.";
    await navigateTo("/login", { replace: true });
  }
});
</script>

<template>
  <div class="rounded-xl border border-slate-800 bg-slate-900 p-6">
    <p v-if="!errorMessage" class="text-slate-300">Completando autenticacion...</p>
    <p v-else class="text-rose-300">{{ errorMessage }}</p>
  </div>
</template>
