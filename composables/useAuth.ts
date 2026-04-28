export function useAuth() {
  const supabase = useSupabaseClient();

  function withTimeout<T>(promise: Promise<T>, timeoutMs: number, message: string) {
    return Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(message)), timeoutMs);
      }),
    ]);
  }

  function normalizeUsername(value: string) {
    return value
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 20);
  }

  function buildDefaultUsername(user: { id: string; email?: string | null; user_metadata?: Record<string, unknown> }) {
    const candidates = [
      user.user_metadata?.preferred_username,
      user.user_metadata?.full_name,
      user.email?.split("@")[0],
    ];

    for (const candidate of candidates) {
      if (typeof candidate === "string") {
        const normalized = normalizeUsername(candidate);
        if (normalized.length >= 3) {
          return `${normalized}_${user.id.slice(0, 6)}`;
        }
      }
    }

    return `user_${user.id.slice(0, 12)}`;
  }

  async function sendPasswordReset(email: string) {
    const redirectTo = `${window.location.origin}/login`;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    if (error) {
      throw error;
    }
  }

  async function signInWithEmail(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      throw error;
    }
  }

  async function signUpWithEmail(email: string, password: string, fullName: string) {
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name: fullName,
        },
        emailRedirectTo: redirectTo,
      },
    });

    if (error) {
      throw error;
    }

    if (data.user) {
      await (supabase.from("perfiles") as any).upsert(
        {
          id: data.user.id,
          username: buildDefaultUsername(data.user),
          avatar_url:
            typeof data.user.user_metadata?.avatar_url === "string"
              ? data.user.user_metadata.avatar_url
              : null,
          puntos_globales: 0,
        },
        { onConflict: "id" },
      );
    }
  }

  async function signInWithGoogle() {
    const redirectTo = `${window.location.origin}/auth/callback`;
    const { data, error } = await withTimeout(
      supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      }),
      10000,
      "Timeout iniciando autenticacion con Google.",
    );

    if (error) {
      throw error;
    }

    if (!data?.url) {
      throw new Error("Supabase no devolvio URL de autenticacion para Google.");
    }

    window.location.href = data.url;
  }

  async function signOut() {
    try {
      const { error } = await withTimeout(
        supabase.auth.signOut(),
        1500,
        "Timeout cerrando sesion.",
      );

      if (error) {
        throw error;
      }
    } catch {
      // Fallback local para evitar que la UI se quede bloqueada.
      try {
        await supabase.auth.signOut({ scope: "local" });
      } catch (e) {
        // Ignorar error de fallback
      }
    }
  }

  return {
    sendPasswordReset,
    signInWithEmail,
    signUpWithEmail,
    signInWithGoogle,
    signOut,
  };
}
