type PerfilRow = {
  id: string;
  username: string | null;
  avatar_url: string | null;
  puntos_globales: number | null;
};

export default defineEventHandler(async () => {
  const config = useRuntimeConfig();
  const supabaseUrl = config.public.supabaseUrl;
  const anonKey = process.env.NUXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl || !anonKey) {
    throw createError({ statusCode: 500, statusMessage: "Supabase no configurado." });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    setResponseHeaders(event, {
      "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
      "Pragma": "no-cache",
      "Expires": "0",
    });

    const timestamp = Date.now();
    const url = `${supabaseUrl}/rest/v1/perfiles?select=id,username,avatar_url,puntos_globales&order=puntos_globales.desc.nullslast&limit=200&_t=${timestamp}`;
    const response = await fetch(url, {
      method: "GET",
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      const detail = await response.text();
      throw createError({
        statusCode: response.status,
        statusMessage: `No se pudo consultar perfiles: ${detail}`,
      });
    }

    const rows = (await response.json()) as PerfilRow[];
    return {
      count: rows.length,
      rows,
    };
  } finally {
    clearTimeout(timeout);
  }
});
