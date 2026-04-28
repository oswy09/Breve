export default defineNuxtPlugin(() => {
  const authStore = useAuthStore();
  const supabase = useSupabaseClient();
  const isCallbackRoute =
    typeof window !== "undefined" && window.location.pathname === "/auth/callback";

  let lastSyncedUserId: string | null = null;

  function buildDefaultUsername(user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> }) {
    const candidates = [
      user.user_metadata?.user_name,
      user.user_metadata?.preferred_username,
      user.user_metadata?.full_name,
      user.email?.split("@")[0],
    ];

    for (const candidate of candidates) {
      if (typeof candidate === "string") {
        const normalized = candidate.toLowerCase().replace(/[^a-z0-9_]/g, "_").replace(/_+/g, "_").slice(0, 20);
        if (normalized.length >= 3) {
          return `${normalized}_${user.id.slice(0, 6)}`;
        }
      }
    }

    return `user_${user.id.slice(0, 12)}`;
  }

  async function ensureProfile(user: {
    id: string;
    email?: string | null;
    user_metadata?: Record<string, unknown>;
  }) {
    if (lastSyncedUserId === user.id) {
      return;
    }

    const username = buildDefaultUsername(user);
    const avatarUrl =
      typeof user.user_metadata?.avatar_url === "string"
        ? user.user_metadata.avatar_url
        : null;

    const { error } = await (supabase.from("perfiles") as any).upsert(
        {
          id: user.id,
          username,
          avatar_url: avatarUrl,
        },
        { onConflict: "id" },
      );

    if (error) {
      console.error("Error syncing perfil:", error.message);
      return;
    }

    lastSyncedUserId = user.id;
  }

  if (!isCallbackRoute) {
    supabase.auth.getUser().then(async ({ data }) => {
      authStore.setUser(data.user ?? null);

      if (data.user) {
        await ensureProfile(data.user);
      }

      authStore.setInitialized(true);
    });
  }

  supabase.auth.onAuthStateChange(async (_event, session) => {
    authStore.setUser(session?.user ?? null);

    if (session?.user) {
      await ensureProfile(session.user);
      authStore.setInitialized(true);
      return;
    }

    lastSyncedUserId = null;
    authStore.setInitialized(true);
  });
});
