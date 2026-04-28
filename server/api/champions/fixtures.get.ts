type ChampionsFixture = {
  id: string;
  stage: string;
  homeTeam: string;
  awayTeam: string;
  homeLogo?: string;
  awayLogo?: string;
  kickoff: string;
  status: "programado" | "en_juego" | "finalizado";
  widgetUrl?: string;
};

type ApiFootballFixture = {
  fixture?: {
    id?: number;
    date?: string;
    status?: {
      short?: string;
      long?: string;
    };
  };
  league?: {
    round?: string;
  };
  teams?: {
    home?: { name?: string; logo?: string };
    away?: { name?: string; logo?: string };
  };
};

type ApiFootballResponse = {
  response?: ApiFootballFixture[];
};

type SportmonksFixture = {
  id?: number;
  starting_at?: string;
  name?: string;
  participants?: Array<{ name?: string }>;
  localTeam?: { data?: { name?: string } };
  visitorTeam?: { data?: { name?: string } };
};

type SportmonksResponse = {
  data?: SportmonksFixture[];
};

const fallbackFixtures: ChampionsFixture[] = [
  {
    id: "ucl-sf-1",
    stage: "Semifinal Ida",
    homeTeam: "PSG",
    awayTeam: "Bayern Munich",
    homeLogo: "https://media.api-sports.io/football/teams/85.png",
    awayLogo: "https://media.api-sports.io/football/teams/157.png",
    kickoff: "2026-04-28T19:00:00.000Z",
    status: "programado",
  },
  {
    id: "ucl-sf-2",
    stage: "Semifinal Ida",
    homeTeam: "Atletico Madrid",
    awayTeam: "Arsenal",
    homeLogo: "https://media.api-sports.io/football/teams/530.png",
    awayLogo: "https://media.api-sports.io/football/teams/42.png",
    kickoff: "2026-04-29T19:00:00.000Z",
    status: "programado",
  },
  {
    id: "ucl-sf-3",
    stage: "Semifinal Vuelta",
    homeTeam: "Arsenal",
    awayTeam: "Atletico Madrid",
    homeLogo: "https://media.api-sports.io/football/teams/42.png",
    awayLogo: "https://media.api-sports.io/football/teams/530.png",
    kickoff: "2026-05-05T19:00:00.000Z",
    status: "programado",
  },
  {
    id: "ucl-sf-4",
    stage: "Semifinal Vuelta",
    homeTeam: "Bayern Munich",
    awayTeam: "PSG",
    homeLogo: "https://media.api-sports.io/football/teams/157.png",
    awayLogo: "https://media.api-sports.io/football/teams/85.png",
    kickoff: "2026-05-06T19:00:00.000Z",
    status: "programado",
  },
  {
    id: "ucl-final",
    stage: "Final",
    homeTeam: "Ganador SF1",
    awayTeam: "Ganador SF2",
    kickoff: "2026-05-31T19:00:00.000Z",
    status: "programado",
  },
];

function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function normalizeStatus(statusShort: string | undefined): ChampionsFixture["status"] {
  if (!statusShort) {
    return "programado";
  }

  const liveStatuses = ["1H", "HT", "2H", "ET", "P", "LIVE"];
  const finishedStatuses = ["FT", "AET", "PEN", "CANC", "AWD", "WO"];

  if (liveStatuses.includes(statusShort)) {
    return "en_juego";
  }

  if (finishedStatuses.includes(statusShort)) {
    return "finalizado";
  }

  return "programado";
}

function normalizeStage(round: string | undefined, homeName: string, awayName: string) {
  const value = (round ?? "").toLowerCase();

  if (value.includes("semi-finals") || value.includes("semifinals") || value.includes("semi final")) {
    if (value.includes("1st") || value.includes("first") || value.includes("ida")) {
      return "Semifinal Ida";
    }
    if (value.includes("2nd") || value.includes("second") || value.includes("vuelta")) {
      return "Semifinal Vuelta";
    }
    return "Semifinal";
  }

  if (value.includes("final")) {
    return "Final";
  }

  if (normalizeName(homeName).includes("ganador sf") || normalizeName(awayName).includes("ganador sf")) {
    return "Final";
  }

  return "Semifinal";
}

function extractTeamsFromSportmonksFixture(fixture: SportmonksFixture) {
  const local = fixture.localTeam?.data?.name ?? fixture.participants?.[0]?.name ?? "";
  const visitor = fixture.visitorTeam?.data?.name ?? fixture.participants?.[1]?.name ?? "";
  return {
    local: String(local),
    visitor: String(visitor),
  };
}

function buildSportmonksWidgetUrl(fixtureId: number, base: string) {
  const sanitizedBase = base.endsWith("/") ? base.slice(0, -1) : base;
  return `${sanitizedBase}/${fixtureId}`;
}

async function fetchFromApiFootball(apiKey: string, season: number): Promise<ChampionsFixture[]> {
  const response = await $fetch<ApiFootballResponse>("https://v3.football.api-sports.io/fixtures", {
    headers: {
      "x-apisports-key": apiKey,
    },
    query: {
      league: 2,
      season,
    },
    timeout: 12000,
  });

  const rows = (response.response ?? [])
    .map((row) => {
      const id = row.fixture?.id;
      const kickoff = row.fixture?.date;
      const homeTeam = row.teams?.home?.name;
      const awayTeam = row.teams?.away?.name;
      if (!id || !kickoff || !homeTeam || !awayTeam) {
        return null;
      }

      const stage = normalizeStage(row.league?.round, homeTeam, awayTeam);
      if (!(stage.startsWith("Semifinal") || stage === "Final")) {
        return null;
      }

      return {
        id: String(id),
        stage,
        homeTeam,
        awayTeam,
        homeLogo: row.teams?.home?.logo,
        awayLogo: row.teams?.away?.logo,
        kickoff,
        status: normalizeStatus(row.fixture?.status?.short),
      } satisfies ChampionsFixture;
    })
    .filter((row): row is ChampionsFixture => row !== null)
    .sort((a, b) => new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime());

  return rows;
}

async function fetchSportmonksFixtures(
  apiToken: string,
  season: number,
): Promise<SportmonksFixture[]> {
  const response = await $fetch<SportmonksResponse>("https://api.sportmonks.com/v3/football/fixtures", {
    query: {
      api_token: apiToken,
      "filters[season_id]": season,
      "filters[league_id]": 2,
      include: "participants",
      per_page: 100,
    },
    timeout: 12000,
  });

  return response.data ?? [];
}

function enrichWithSportmonksWidgets(
  fixtures: ChampionsFixture[],
  sportmonksFixtures: SportmonksFixture[],
  widgetBase: string,
) {
  if (sportmonksFixtures.length === 0) {
    return fixtures;
  }

  return fixtures.map((fixture) => {
    const targetHome = normalizeName(fixture.homeTeam);
    const targetAway = normalizeName(fixture.awayTeam);
    const targetDay = new Date(fixture.kickoff).toISOString().slice(0, 10);

    const found = sportmonksFixtures.find((row) => {
      const teams = extractTeamsFromSportmonksFixture(row);
      const rowHome = normalizeName(teams.local);
      const rowAway = normalizeName(teams.visitor);
      const rowDay = String(row.starting_at ?? "").slice(0, 10);

      return rowDay === targetDay && rowHome === targetHome && rowAway === targetAway;
    });

    if (!found?.id) {
      return fixture;
    }

    return {
      ...fixture,
      widgetUrl: buildSportmonksWidgetUrl(found.id, widgetBase),
    };
  });
}

export default defineEventHandler(async () => {
  const config = useRuntimeConfig();
  const apiFootballKey = String(config.apiFootballKey ?? "").trim();
  const sportmonksToken = String(config.sportmonksApiToken ?? "").trim();
  const widgetBase = String(config.public.sportmonksWidgetBase ?? "https://widgets.sportmonks.com/football/fixtures").trim();

  const preferredSeason = Number(config.apiFootballSeason ?? config.public.apiFootballSeason ?? 2025);
  const seasonsToTry = [preferredSeason, preferredSeason - 1].filter((value, idx, arr) =>
    Number.isFinite(value) && value > 2000 && arr.indexOf(value) === idx,
  );

  try {
    let fixtures: ChampionsFixture[] = [];
    let source: "api-football" | "champions-mock" = "champions-mock";

    if (apiFootballKey.length > 0) {
      for (const season of seasonsToTry) {
        const fetched = await fetchFromApiFootball(apiFootballKey, season);
        if (fetched.length > 0) {
          fixtures = fetched;
          source = "api-football";
          break;
        }
      }
    }

    if (fixtures.length === 0) {
      fixtures = [...fallbackFixtures];
      source = "champions-mock";
    }

    if (fixtures.length > 0 && sportmonksToken.length > 0) {
      for (const season of seasonsToTry) {
        try {
          const sportmonksFixtures = await fetchSportmonksFixtures(sportmonksToken, season);
          if (sportmonksFixtures.length > 0) {
            fixtures = enrichWithSportmonksWidgets(fixtures, sportmonksFixtures, widgetBase);
            break;
          }
        } catch {
          // Ignore Sportmonks errors: fixtures data still comes from API-Football/fallback.
        }
      }
    }

    return {
      source,
      widgetSource: sportmonksToken.length > 0 ? "sportmonks" : "none",
      updatedAt: new Date().toISOString(),
      fixtures,
    };
  } catch (error) {
    return {
      source: "champions-mock",
      widgetSource: "none",
      updatedAt: new Date().toISOString(),
      error: error instanceof Error ? error.message : "No se pudieron cargar fixtures remotos.",
      fixtures: [...fallbackFixtures],
    };
  }
});
