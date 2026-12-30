import type { GlpmHubUpcomingMatch, GlpmHubWeather } from "@/lib/glpm/hub-types";

export type FeaturesShowcaseMatch = {
  leagueName: string;
  match: GlpmHubUpcomingMatch;
};

function showcaseWeather(args: {
  venueName: string;
  cityName: string;
  tempC: number;
  condition: string;
  weatherCode: number;
}): GlpmHubWeather {
  return {
    status: "available",
    condition: args.condition,
    tempC: args.tempC,
    weatherCode: args.weatherCode,
    source: "open-meteo",
    venueName: args.venueName,
    cityName: args.cityName,
  };
}

function showcaseMatch(args: {
  matchSmId: number;
  homeName: string;
  awayName: string;
  homeTeamSmId: number;
  awayTeamSmId: number;
  date: string;
  kickoffAt: string;
  venue: string;
  weather: GlpmHubWeather;
  prediction: NonNullable<GlpmHubUpcomingMatch["prediction"]>;
}): GlpmHubUpcomingMatch {
  return {
    matchSmId: args.matchSmId,
    homeName: args.homeName,
    awayName: args.awayName,
    homeTeamSmId: args.homeTeamSmId,
    awayTeamSmId: args.awayTeamSmId,
    date: args.date,
    kickoffAt: args.kickoffAt,
    venue: args.venue,
    gameweek: null,
    prediction: args.prediction,
    predictionPriorSeason: null,
    predictionSeasonLabel: null,
    predictionPriorSeasonLabel: null,
    predictionSource: "cx",
    weather: args.weather,
  };
}

/**
 * Permanent /features showcase fixtures. Teams and sample markets stay fixed
 * so the marketing page never swaps in the live weekly slate.
 */
export const FEATURES_SHOWCASE_MATCHES: FeaturesShowcaseMatch[] = [
  {
    leagueName: "Eerste Divisie",
    match: showcaseMatch({
      matchSmId: -9104,
      homeName: "NAC Breda",
      awayName: "Heracles",
      homeTeamSmId: 637,
      awayTeamSmId: 1403,
      date: "2027-05-23",
      kickoffAt: "2027-05-23T18:00:00.000Z",
      venue: "Rat Verlegh Stadion",
      weather: showcaseWeather({
        venueName: "Rat Verlegh Stadion",
        cityName: "Breda",
        tempC: 5,
        condition: "Overcast",
        weatherCode: 3,
      }),
      prediction: {
        homeWin: 0.399025,
        draw: 0.208511,
        awayWin: 0.392464,
        homeXg: 1.6872,
        awayXg: 1.6733,
        over25: 0.652579,
        bttsYes: 0.605483,
      },
    }),
  },
  {
    leagueName: "Premier League",
    match: showcaseMatch({
      matchSmId: -9101,
      homeName: "Manchester City",
      awayName: "Arsenal",
      homeTeamSmId: 9,
      awayTeamSmId: 19,
      date: "2027-05-23",
      kickoffAt: "2027-05-23T15:30:00.000Z",
      venue: "Etihad Stadium",
      weather: showcaseWeather({
        venueName: "Etihad Stadium",
        cityName: "Manchester",
        tempC: 7,
        condition: "Overcast",
        weatherCode: 3,
      }),
      prediction: {
        homeWin: 0.487882,
        draw: 0.235854,
        awayWin: 0.276264,
        homeXg: 1.5,
        awayXg: 1.0746,
        over25: 0.467924,
        bttsYes: 0.461376,
      },
    }),
  },
  {
    leagueName: "La Liga",
    match: showcaseMatch({
      matchSmId: -9102,
      homeName: "Real Madrid",
      awayName: "FC Barcelona",
      homeTeamSmId: 3468,
      awayTeamSmId: 83,
      date: "2027-05-23",
      kickoffAt: "2027-05-23T19:00:00.000Z",
      venue: "Estadio Santiago Bernabéu",
      weather: showcaseWeather({
        venueName: "Estadio Santiago Bernabéu",
        cityName: "Madrid",
        tempC: 9,
        condition: "Partly cloudy",
        weatherCode: 2,
      }),
      prediction: {
        homeWin: 0.40693,
        draw: 0.222207,
        awayWin: 0.370863,
        homeXg: 1.4828,
        awayXg: 1.407,
        over25: 0.540009,
        bttsYes: 0.505628,
      },
    }),
  },
  {
    leagueName: "Eredivisie",
    match: showcaseMatch({
      matchSmId: -9103,
      homeName: "Ajax",
      awayName: "PSV",
      homeTeamSmId: 629,
      awayTeamSmId: 682,
      date: "2027-05-23",
      kickoffAt: "2027-05-23T12:30:00.000Z",
      venue: "Johan Cruijff Arena",
      weather: showcaseWeather({
        venueName: "Johan Cruijff Arena",
        cityName: "Amsterdam",
        tempC: 6,
        condition: "Overcast",
        weatherCode: 3,
      }),
      prediction: {
        homeWin: 0.248877,
        draw: 0.187712,
        awayWin: 0.563411,
        homeXg: 1.4606,
        awayXg: 2.1631,
        over25: 0.704663,
        bttsYes: 0.652894,
      },
    }),
  },
];
