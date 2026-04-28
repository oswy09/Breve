export default defineNuxtConfig({
  compatibilityDate: "2026-04-24",
  devtools: { enabled: true },

  experimental: {
    appManifest: false,
  },

  modules: ["@nuxtjs/tailwindcss", "@nuxtjs/supabase", "@pinia/nuxt"],

  alias: {
    cookie: "cookie-es",
  },

  css: ["~/assets/css/main.css"],

  typescript: {
    strict: true,
    typeCheck: false,
  },

  runtimeConfig: {
    entryFee: Number(process.env.ENTRY_FEE ?? 50000),
    apiFootballKey: process.env.NUXT_API_FOOTBALL_KEY,
    sportmonksApiToken: process.env.NUXT_SPORTMONKS_API_TOKEN,
    apiFootballSeason: Number(process.env.NUXT_API_FOOTBALL_SEASON ?? 2025),
    public: {
      appName: "Polla Breve",
      entryFee: Number(process.env.NUXT_PUBLIC_ENTRY_FEE ?? 50000),
      supabaseUrl: process.env.NUXT_PUBLIC_SUPABASE_URL,
      apiFootballSeason: Number(process.env.NUXT_PUBLIC_API_FOOTBALL_SEASON ?? 2025),
      sportmonksWidgetBase:
        process.env.NUXT_PUBLIC_SPORTMONKS_WIDGET_BASE ??
        "https://widgets.sportmonks.com/football/fixtures",
    },
  },

  supabase: {
    url: process.env.NUXT_PUBLIC_SUPABASE_URL,
    key: process.env.NUXT_PUBLIC_SUPABASE_ANON_KEY,
    redirect: false,
  },

  app: {
    head: {
      title: "Polla Breve",
      meta: [
        {
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        },
        {
          name: "description",
          content: "Polla Breve - pronosticos y ranking en tiempo real.",
        },
      ],
    },
  },

  nitro: {
    preset: "netlify",
  },
});
