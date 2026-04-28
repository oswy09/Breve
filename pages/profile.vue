<script setup lang="ts">
const authStore = useAuthStore();
const supabase = useSupabaseClient();

const fileInputRef = ref<HTMLInputElement | null>(null);
const uploadedAvatarUrl = ref<string | null>(null);
const storedAvatarUrl = ref<string | null>(null);
const uploadingAvatar = ref(false);
const avatarMessage = ref<string | null>(null);
const profileUsername = ref("");
const savingUsername = ref(false);
const usernameMessage = ref<string | null>(null);

const user = computed(() => authStore.user);
const googleAvatar = computed(() => {
  const avatar = user.value?.user_metadata?.avatar_url;
  return typeof avatar === "string" && avatar.length > 0 ? avatar : null;
});

const displayAvatar = computed(() => uploadedAvatarUrl.value ?? storedAvatarUrl.value ?? googleAvatar.value);

const fullName = computed(() => {
  const metadataName = user.value?.user_metadata?.full_name;
  if (typeof metadataName === "string" && metadataName.length > 0) {
    return metadataName;
  }

  return "Sin nombre";
});

const usernameFallback = computed(() => {
  const preferred = user.value?.user_metadata?.preferred_username;
  if (typeof preferred === "string" && preferred.length > 0) {
    return preferred;
  }

  const email = user.value?.email;
  if (!email) {
    return "invitado";
  }

  return email.split("@")[0];
});

const currentUsername = computed(() => profileUsername.value || normalizeUsername(usernameFallback.value));

const provider = computed(() => {
  const appMetadataProvider = user.value?.app_metadata?.provider;
  if (typeof appMetadataProvider === "string" && appMetadataProvider.length > 0) {
    return appMetadataProvider;
  }
  return "email";
});

const initial = computed(() => {
  const source = fullName.value !== "Sin nombre" ? fullName.value : user.value?.email ?? "PB";
  return source.charAt(0).toUpperCase();
});

const createdAtLabel = computed(() => {
  if (!user.value?.created_at) {
    return "Sin dato";
  }

  return new Date(user.value.created_at).toLocaleDateString("es-CO", {
    year: "numeric",
    month: "long",
    day: "2-digit",
  });
});

function openFilePicker() {
  fileInputRef.value?.click();
}

function normalizeUsername(value: string) {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 20);

  return normalized;
}

function onAvatarSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) {
    return;
  }

  input.value = "";
  void uploadAvatar(file);
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string) {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(message)), timeoutMs);
    }),
  ]);
}

async function loadStoredAvatar() {
  if (!user.value?.id) {
    storedAvatarUrl.value = null;
    profileUsername.value = "";
    return;
  }

  const { data, error } = await (supabase.from("perfiles") as any)
    .select("avatar_url, username")
    .eq("id", user.value.id)
    .maybeSingle();

  if (error) {
    avatarMessage.value = "No se pudo cargar la imagen guardada del perfil.";
    return;
  }

  storedAvatarUrl.value = typeof data?.avatar_url === "string" && data.avatar_url.length > 0 ? data.avatar_url : null;
  profileUsername.value =
    typeof data?.username === "string" && data.username.length > 0
      ? data.username
      : normalizeUsername(usernameFallback.value);
}

async function uploadAvatar(file: File) {
  if (!user.value?.id) {
    avatarMessage.value = "Debes iniciar sesion para subir imagen.";
    return;
  }

  if (!file.type.startsWith("image/")) {
    avatarMessage.value = "El archivo debe ser una imagen valida.";
    return;
  }

  if (file.size > 3 * 1024 * 1024) {
    avatarMessage.value = "La imagen supera 3MB. Usa una mas liviana.";
    return;
  }

  uploadingAvatar.value = true;
  avatarMessage.value = null;

  try {
    const extension = file.name.split(".").pop()?.toLowerCase() || "jpg";
    const safeExtension = extension.replace(/[^a-z0-9]/g, "") || "jpg";
    const path = `${user.value.id}/avatar-${Date.now()}.${safeExtension}`;

    const uploadResult = await withTimeout<{
      data: { path: string } | null;
      error: Error | null;
    }>(
      supabase.storage
        .from("avatars")
        .upload(path, file, { upsert: true, contentType: file.type, cacheControl: "3600" }),
      20000,
      "Tiempo de espera agotado subiendo la imagen.",
    );

    const { error: uploadError } = uploadResult;

    if (uploadError) {
      throw uploadError;
    }

    const { data: publicUrlData } = supabase.storage.from("avatars").getPublicUrl(path);
    const publicUrl = publicUrlData.publicUrl;

    const profileResult = await withTimeout<{ error: Error | null }>(
      (supabase.from("perfiles") as any)
        .upsert({ id: user.value.id, username: currentUsername.value, avatar_url: publicUrl }, { onConflict: "id" }),
      12000,
      "No se pudo guardar el avatar en el perfil a tiempo.",
    );

    const { error: profileError } = profileResult;

    if (profileError) {
      throw profileError;
    }

    await supabase.auth.updateUser({ data: { avatar_url: publicUrl } });

    storedAvatarUrl.value = publicUrl;
    uploadedAvatarUrl.value = publicUrl;
    avatarMessage.value = "Imagen actualizada y guardada correctamente.";
  } catch (error) {
    avatarMessage.value =
      error instanceof Error
        ? `No fue posible subir la imagen: ${error.message}`
        : "No fue posible subir la imagen.";
  } finally {
    uploadingAvatar.value = false;
  }
}

async function saveUsername() {
  if (!user.value?.id) {
    usernameMessage.value = "Debes iniciar sesion para editar el usuario.";
    return;
  }

  const normalized = normalizeUsername(profileUsername.value);
  if (normalized.length < 3) {
    usernameMessage.value = "El usuario debe tener al menos 3 caracteres validos.";
    return;
  }

  savingUsername.value = true;
  usernameMessage.value = null;

  try {
    const { error } = await (supabase.from("perfiles") as any)
      .update({ username: normalized })
      .eq("id", user.value.id);

    if (error) {
      throw error;
    }

    profileUsername.value = normalized;
    await supabase.auth.updateUser({ data: { preferred_username: normalized } });
    usernameMessage.value = "Usuario actualizado.";
  } catch (error) {
    usernameMessage.value =
      error instanceof Error
        ? `No fue posible guardar el usuario: ${error.message}`
        : "No fue posible guardar el usuario.";
  } finally {
    savingUsername.value = false;
  }
}

watch(
  () => user.value?.id,
  () => {
    avatarMessage.value = null;
    void loadStoredAvatar();
  },
  { immediate: true },
);
</script>

<template>
  <div class="space-y-6">
    <section class="space-y-2">
      <p class="label-mono text-emerald-300">Perfil</p>
      <h1 class="app-text compact-title font-black italic">TU FICHA DE JUGADOR</h1>
      <p class="app-muted text-sm md:text-base">
        Aqui se muestra tu foto de Google o una imagen que subas para personalizar el perfil.
      </p>
    </section>

    <section v-if="user" class="grid gap-6 lg:grid-cols-[280px_1fr]">
      <article class="game-card p-5">
        <p class="label-mono mb-3">Imagen de perfil</p>
        <div class="mx-auto h-40 w-40 overflow-hidden rounded-full border app-border bg-white/70">
          <img v-if="displayAvatar" :src="displayAvatar" alt="Avatar de perfil" class="h-full w-full object-cover" />
          <div v-else class="flex h-full w-full items-center justify-center text-4xl font-black app-muted">{{ initial }}</div>
        </div>

        <input
          ref="fileInputRef"
          class="hidden"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          @change="onAvatarSelected"
        />

        <div class="mt-4 grid gap-2">
          <button class="game-button-primary" :disabled="uploadingAvatar" @click="openFilePicker">
            {{ uploadingAvatar ? 'Subiendo...' : 'Subir imagen' }}
          </button>
          <p class="app-muted text-xs">Si no subes una nueva, se usa la foto de Google automáticamente.</p>
          <p v-if="avatarMessage" class="app-muted text-xs">{{ avatarMessage }}</p>
        </div>
      </article>

      <article class="game-card p-5">
        <p class="label-mono mb-4">Datos de cuenta</p>
        <div class="grid gap-3 md:grid-cols-2">
          <div class="rounded-xl border app-border px-4 py-3">
            <p class="label-mono">Nombre completo</p>
            <p class="app-text mt-2 text-2xl font-black">{{ fullName }}</p>
          </div>

          <div class="rounded-xl border app-border px-4 py-3">
            <p class="label-mono">Usuario</p>
            <div class="mt-2 flex items-center gap-2">
              <span class="app-muted text-sm">@</span>
              <input
                v-model="profileUsername"
                type="text"
                maxlength="20"
                class="w-full rounded-lg border app-border bg-white/70 px-3 py-2 text-sm font-bold text-slate-900 outline-none focus:border-emerald-400"
              />
            </div>
            <div class="mt-2 flex items-center gap-2">
              <button class="game-button-primary !px-3 !py-1 !text-[11px]" :disabled="savingUsername" @click="saveUsername">
                {{ savingUsername ? 'Guardando...' : 'Guardar' }}
              </button>
              <p class="app-muted text-xs">Solo letras, numeros y guion bajo.</p>
            </div>
            <p v-if="usernameMessage" class="app-muted mt-2 text-xs">{{ usernameMessage }}</p>
          </div>

          <div class="rounded-xl border app-border px-4 py-3">
            <p class="label-mono">Correo</p>
            <p class="app-muted mt-2 text-sm break-all">{{ user.email || 'Sin correo' }}</p>
          </div>

          <div class="rounded-xl border app-border px-4 py-3">
            <p class="label-mono">Proveedor</p>
            <p class="app-text mt-2 text-xl font-black uppercase">{{ provider }}</p>
          </div>

          <div class="rounded-xl border app-border px-4 py-3">
            <p class="label-mono">Miembro desde</p>
            <p class="app-muted mt-2 text-sm">{{ createdAtLabel }}</p>
          </div>

          <div class="rounded-xl border app-border px-4 py-3">
            <p class="label-mono">ID de jugador</p>
            <p class="app-muted mt-2 text-xs break-all">{{ user.id }}</p>
          </div>
        </div>
      </article>
    </section>

    <section v-else class="game-card p-6 text-center">
      <p class="label-mono mb-2">Perfil</p>
      <p class="app-muted">Inicia sesion para ver y personalizar tu ficha de jugador.</p>
      <NuxtLink to="/login" class="game-button-outline mt-4 inline-flex items-center justify-center">Ir a login</NuxtLink>
    </section>
  </div>
</template>