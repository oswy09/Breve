type WorldCupApiTeam = {
  country?: string;
  name?: string;
  group_letter?: string;
  group_points?: number;
};

type WorldCupApiGroup = {
  letter?: string;
  teams?: WorldCupApiTeam[];
};

type WorldCupApiResponse = {
  groups?: WorldCupApiGroup[];
};

export default defineEventHandler(async () => {
  try {
    const response = await $fetch<WorldCupApiResponse>("https://worldcupjson.net/teams", {
      timeout: 8000,
    });

    const groups = (response.groups ?? [])
      .filter((group) => group.letter && Array.isArray(group.teams))
      .map((group) => ({
        letter: String(group.letter),
        teams: (group.teams ?? []).map((team) => ({
          code: String(team.country ?? "N/A"),
          name: String(team.name ?? "Equipo"),
          points: Number(team.group_points ?? 0),
          groupLetter: String(team.group_letter ?? group.letter ?? ""),
        })),
      }));

    return {
      source: "worldcupjson.net",
      updatedAt: new Date().toISOString(),
      groups,
    };
  } catch (error) {
    throw createError({
      statusCode: 502,
      statusMessage: error instanceof Error ? error.message : "No se pudieron cargar los grupos del Mundial.",
    });
  }
});