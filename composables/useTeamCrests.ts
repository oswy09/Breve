const countryFlagMap: Record<string, string> = {
  argentina: "ar",
  brasil: "br",
  colombia: "co",
  espana: "es",
  españa: "es",
  francia: "fr",
  alemania: "de",
  portugal: "pt",
  uruguay: "uy",
};

const clubCrestMap: Record<string, string> = {
  arsenal: "https://media.api-sports.io/football/teams/42.png",
  psg: "https://media.api-sports.io/football/teams/85.png",
  "paris saint germain": "https://media.api-sports.io/football/teams/85.png",
  barcelona: "https://upload.wikimedia.org/wikipedia/en/4/47/FC_Barcelona_%28crest%29.svg",
  "inter milan": "https://upload.wikimedia.org/wikipedia/commons/0/05/FC_Internazionale_Milano_2021.svg",
  inter: "https://upload.wikimedia.org/wikipedia/commons/0/05/FC_Internazionale_Milano_2021.svg",
  "real madrid": "https://upload.wikimedia.org/wikipedia/en/5/56/Real_Madrid_CF.svg",
  "manchester city": "https://upload.wikimedia.org/wikipedia/en/e/eb/Manchester_City_FC_badge.svg",
  "borussia dortmund": "https://upload.wikimedia.org/wikipedia/commons/6/67/Borussia_Dortmund_logo.svg",
  liverpool: "https://upload.wikimedia.org/wikipedia/en/0/0c/Liverpool_FC.svg",
  "manchester united": "https://upload.wikimedia.org/wikipedia/en/7/7a/Manchester_United_FC_crest.svg",
  bayern: "https://media.api-sports.io/football/teams/157.png",
  "bayern munich": "https://media.api-sports.io/football/teams/157.png",
  "atletico madrid": "https://media.api-sports.io/football/teams/530.png",
  atletico: "https://media.api-sports.io/football/teams/530.png",
  juventus: "https://upload.wikimedia.org/wikipedia/commons/1/15/Juventus_FC_2017_logo.svg",
  "ac milan": "https://upload.wikimedia.org/wikipedia/commons/d/d0/Logo_of_AC_Milan.svg",
  chelsea: "https://upload.wikimedia.org/wikipedia/en/c/cc/Chelsea_FC.svg",
};

const teamEmojiFallback: Record<string, string> = {
  argentina: "🇦🇷",
  brasil: "🇧🇷",
  colombia: "🇨🇴",
  españa: "🇪🇸",
  espana: "🇪🇸",
  francia: "🇫🇷",
  alemania: "🇩🇪",
  portugal: "🇵🇹",
  uruguay: "🇺🇾",
  "real madrid": "⚪",
  "manchester city": "🔵",
  barcelona: "🔴",
  "borussia dortmund": "🟡",
  arsenal: "🔴",
  liverpool: "❤️",
  "manchester united": "🔴",
  "ganador sf1": "🏁",
  "ganador sf2": "🏁",
  "paris saint germain": "🔴",
  psg: "🔴",
  bayern: "🔴",
  "bayern munich": "🔴",
  "atletico madrid": "🔴",
  atletico: "🔴",
  juventus: "⚫",
  "inter milan": "🔵",
  inter: "🔵",
  "ac milan": "❤️",
  chelsea: "🔵",
};

const teamDataCache = new Map<string, { crestUrl: string; lastFetch: number }>();
const CACHE_DURATION = 7 * 24 * 60 * 60 * 1000; // 7 days

function normalizeTeamName(teamName: string) {
  return teamName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function buildFlagUrl(countryCode: string) {
  return `https://flagcdn.com/w80/${countryCode}.png`;
}

export const useTeamCrests = () => {
  const getTeamCrest = (teamName: string): string => {
    const normalized = normalizeTeamName(teamName);
    const clubCrest = clubCrestMap[normalized];
    const countryCode = countryFlagMap[normalized];

    if (clubCrest) {
      return clubCrest;
    }

    if (countryCode) {
      return buildFlagUrl(countryCode);
    }

    return teamEmojiFallback[normalized] ?? "⚽";
  };

  const getTeamEmoji = (teamName: string): string => {
    const normalized = normalizeTeamName(teamName);
    return teamEmojiFallback[normalized] ?? "⚽";
  };

  const hasTeamCrest = (teamName: string): boolean => {
    const normalized = normalizeTeamName(teamName);
    return Boolean(clubCrestMap[normalized] || countryFlagMap[normalized]);
  };

  const fetchTeamFromAPI = async (teamName: string): Promise<string | null> => {
    const apiKey = useRuntimeConfig().public.footballDataApiKey;
    if (!apiKey) return null;

    const cacheKey = normalizeTeamName(teamName);
    const cached = teamDataCache.get(cacheKey);

    if (cached && Date.now() - cached.lastFetch < CACHE_DURATION) {
      return cached.crestUrl;
    }

    try {
      return null;
    } catch (error) {
      console.warn(`Failed to fetch team data for ${teamName}:`, error);
      return null;
    }
  };

  const getAllTeamCrests = (): Record<string, string> => {
    return {
      ...Object.fromEntries(
        Object.entries(countryFlagMap).map(([teamName, countryCode]) => [teamName, buildFlagUrl(countryCode)]),
      ),
      ...clubCrestMap,
    };
  };

  return {
    getTeamCrest,
    getTeamEmoji,
    hasTeamCrest,
    fetchTeamFromAPI,
    getAllTeamCrests,
  };
};
