/**
 * 賽程表的純邏輯（零依賴，可用 node --test 直接測）。
 *
 * - 淘汰賽：補到最接近的 2 的次方，輪空平均分散到第一輪不同場次；
 *   輪空隊伍直接晉級下一輪（名單上會同時顯示在第 1 輪「輪空」與第 2 輪座位上）。
 * - 循環賽：圓圈法（circle method），每隊與其他每隊各打一場；奇數隊時每輪一隊輪空。
 */

export type RandomInt = (maxExclusive: number) => number;
export type TournamentFormat = "elimination" | "round-robin";

export const TOURNAMENT_MIN_TEAMS = 2;
export const TOURNAMENT_MAX_TEAMS = 32;
export const TOURNAMENT_MAX_TEAM_NAME_LENGTH = 24;

export type BracketEntrant =
  | { kind: "team"; name: string }
  | { kind: "bye" }
  | { kind: "pending" };

export type EliminationMatch = {
  id: string;
  round: number;
  index: number;
  home: BracketEntrant;
  away: BracketEntrant;
};

export type EliminationRound = {
  round: number;
  label: string;
  matches: EliminationMatch[];
};

export type EliminationBracket = {
  teamCount: number;
  size: number;
  byeCount: number;
  rounds: EliminationRound[];
};

export type RoundRobinMatch = { home: string; away: string };
export type RoundRobinRound = { round: number; byes: string[]; matches: RoundRobinMatch[] };

export type BracketLayoutBox = {
  matchId: string;
  round: number;
  index: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type BracketLayout = {
  width: number;
  height: number;
  columns: { round: number; label: string; x: number }[];
  boxes: BracketLayoutBox[];
  connectors: string[];
  compact: boolean;
};

export function secureRandomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) throw new Error("亂數範圍必須大於 0");
  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  const buffer = new Uint32Array(1);
  do {
    crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % maxExclusive;
}

function shuffleWith<T>(items: T[], randomInt: RandomInt): T[] {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = randomInt(index + 1);
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
}

/** 一行一隊；去空白行與頭尾空格。 */
export function parseTournamentTeams(rawText: string): string[] {
  return rawText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

export function ensureTournamentTeams(teamNames: string[]): string[] {
  const teams = teamNames.map((name) => name.trim()).filter(Boolean);
  if (teams.length < TOURNAMENT_MIN_TEAMS) {
    throw new Error(`至少需要 ${TOURNAMENT_MIN_TEAMS} 隊（目前 ${teams.length} 隊）`);
  }
  if (teams.length > TOURNAMENT_MAX_TEAMS) {
    throw new Error(`最多 ${TOURNAMENT_MAX_TEAMS} 隊（目前 ${teams.length} 隊）`);
  }
  const seen = new Set<string>();
  for (const team of teams) {
    if (team.length > TOURNAMENT_MAX_TEAM_NAME_LENGTH) {
      throw new Error(`隊名「${team.slice(0, 12)}…」太長（上限 ${TOURNAMENT_MAX_TEAM_NAME_LENGTH} 字）`);
    }
    if (seen.has(team)) throw new Error(`隊名重複：「${team}」— 請區分隊名`);
    seen.add(team);
  }
  return teams;
}

/** 隨機抽籤：只打亂順序，不改隊名。 */
export function shuffleTeamOrder(teamNames: string[], randomInt: RandomInt = secureRandomInt): string[] {
  return shuffleWith(teamNames.map((name) => name.trim()).filter(Boolean), randomInt);
}

function evenByeMatchIndexes(matchCount: number, byeCount: number): Set<number> {
  const indexes = new Set<number>();
  if (byeCount <= 0) return indexes;
  for (let index = 0; index < byeCount; index += 1) {
    let pick = Math.round(((index + 0.5) * matchCount) / byeCount - 0.5);
    pick = Math.min(matchCount - 1, Math.max(0, pick));
    while (indexes.has(pick)) pick = (pick + 1) % matchCount;
    indexes.add(pick);
  }
  return indexes;
}

export function buildEliminationBracket(
  teamNames: string[],
  randomInt: RandomInt = secureRandomInt,
): EliminationBracket {
  const teams = ensureTournamentTeams(teamNames);
  const teamCount = teams.length;
  const size = 2 ** Math.ceil(Math.log2(teamCount));
  const byeCount = size - teamCount;
  const firstMatchCount = size / 2;
  const shuffled = shuffleWith(teams, randomInt);
  const byeIndexes = evenByeMatchIndexes(firstMatchCount, byeCount);

  const firstRound: EliminationMatch[] = [];
  const advancedFromFirst: (string | null)[] = [];
  let cursor = 0;
  for (let index = 0; index < firstMatchCount; index += 1) {
    if (byeIndexes.has(index)) {
      const team = shuffled[cursor++];
      firstRound.push({
        id: `r1-m${index + 1}`,
        round: 1,
        index,
        home: { kind: "team", name: team },
        away: { kind: "bye" },
      });
      advancedFromFirst.push(team);
    } else {
      const home = shuffled[cursor++];
      const away = shuffled[cursor++];
      firstRound.push({
        id: `r1-m${index + 1}`,
        round: 1,
        index,
        home: { kind: "team", name: home },
        away: { kind: "team", name: away },
      });
      advancedFromFirst.push(null);
    }
  }

  const roundsCount = Math.log2(size);
  const rounds: EliminationRound[] = [];
  let previousAdvanced: (string | null)[] = advancedFromFirst;

  for (let round = 1; round <= roundsCount; round += 1) {
    const roundLabel = round === roundsCount ? "決賽" : `${size / 2 ** (round - 1)} 強`;
    if (round === 1) {
      rounds.push({ round, label: roundLabel, matches: firstRound });
      continue;
    }
    const matchCount = size / 2 ** round;
    const matches: EliminationMatch[] = Array.from({ length: matchCount }, (_, index) => {
      const homeName = previousAdvanced[index * 2];
      const awayName = previousAdvanced[index * 2 + 1];
      return {
        id: `r${round}-m${index + 1}`,
        round,
        index,
        home: homeName ? { kind: "team", name: homeName } : { kind: "pending" },
        away: awayName ? { kind: "team", name: awayName } : { kind: "pending" },
      };
    });
    rounds.push({ round, label: roundLabel, matches });
    previousAdvanced = Array.from({ length: matchCount }, () => null);
  }

  return { teamCount, size, byeCount, rounds };
}

export function buildRoundRobinSchedule(teamNames: string[]): RoundRobinRound[] {
  const teams = ensureTournamentTeams(teamNames);
  const hasBye = teams.length % 2 === 1;
  const slots: (string | null)[] = hasBye ? [...teams, null] : [...teams];
  const slotCount = slots.length;
  const rawRounds: { round: number; byes: string[]; pairs: [string, string][] }[] = [];

  for (let roundIndex = 0; roundIndex < slotCount - 1; roundIndex += 1) {
    const pairs: [string, string][] = [];
    const byes: string[] = [];
    for (let index = 0; index < slotCount / 2; index += 1) {
      const first = slots[index];
      const second = slots[slotCount - 1 - index];
      if (first === null || second === null) {
        const resting = first ?? second;
        if (resting) byes.push(resting);
        continue;
      }
      pairs.push([first, second]);
    }
    rawRounds.push({ round: roundIndex + 1, byes, pairs });
    const last = slots.pop()!;
    slots.splice(1, 0, last);
  }

  // 主客場盡量平均：每場先讓主場次數較少的那隊當主隊；次數相同時用輪次與場序輪流。
  const homeCount = new Map<string, number>(teams.map((team) => [team, 0]));
  return rawRounds.map((raw, roundIndex) => ({
    round: raw.round,
    byes: raw.byes,
    matches: raw.pairs.map(([first, second], matchIndex) => {
      const firstHome = homeCount.get(first) ?? 0;
      const secondHome = homeCount.get(second) ?? 0;
      let home: string;
      let away: string;
      if (firstHome < secondHome) {
        home = first;
        away = second;
      } else if (secondHome < firstHome) {
        home = second;
        away = first;
      } else if ((roundIndex + matchIndex) % 2 === 1) {
        home = second;
        away = first;
      } else {
        home = first;
        away = second;
      }
      homeCount.set(home, (homeCount.get(home) ?? 0) + 1);
      return { home, away };
    }),
  }));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** 給 SVG 版面用：算出每一場的位置與連接線路徑（淘汰賽）。 */
export function layoutEliminationBracket(bracket: EliminationBracket): BracketLayout {
  const compact = bracket.rounds[0].matches.length > 8; // 超過 16 隊就壓縮，塞進一張 A4 橫式
  const boxW = compact ? 172 : 190;
  const boxH = compact ? 44 : 56;
  const rowGap = compact ? 5 : 12;
  const colGap = compact ? 38 : 54;
  const padTop = 36;
  const padBottom = 12;
  const roundsCount = bracket.rounds.length;
  const firstCount = bracket.rounds[0].matches.length;
  // 小比賽（2–8 隊）不要把 SVG 拉成滿版：保留最小寬度並置中，列印時字才不會被放得怪。
  const contentWidth = roundsCount * boxW + (roundsCount - 1) * colGap;
  const width = Math.max(contentWidth + 32, 720);
  const padX = (width - contentWidth) / 2;

  const columns = bracket.rounds.map((round, index) => ({
    round: round.round,
    label: round.label,
    x: padX + index * (boxW + colGap),
  }));

  const boxes: BracketLayoutBox[] = [];
  const centersByRound: number[][] = [];
  for (let roundIndex = 0; roundIndex < roundsCount; roundIndex += 1) {
    const matches = bracket.rounds[roundIndex].matches;
    const centers: number[] = [];
    matches.forEach((match, index) => {
      let centerY: number;
      if (roundIndex === 0) {
        centerY = padTop + boxH / 2 + index * (boxH + rowGap);
      } else {
        const previous = centersByRound[roundIndex - 1];
        centerY = (previous[index * 2] + previous[index * 2 + 1]) / 2;
      }
      centers.push(centerY);
      boxes.push({
        matchId: match.id,
        round: roundIndex + 1,
        index,
        x: columns[roundIndex].x,
        y: centerY - boxH / 2,
        w: boxW,
        h: boxH,
      });
    });
    centersByRound.push(centers);
  }

  const connectors: string[] = [];
  for (let roundIndex = 1; roundIndex < roundsCount; roundIndex += 1) {
    const matches = bracket.rounds[roundIndex].matches;
    matches.forEach((_, index) => {
      const prevXRight = columns[roundIndex - 1].x + boxW;
      const currentXLeft = columns[roundIndex].x;
      const midX = prevXRight + colGap / 2;
      const targetY = centersByRound[roundIndex][index];
      for (const feeder of [index * 2, index * 2 + 1]) {
        const fromY = centersByRound[roundIndex - 1][feeder];
        connectors.push(`M ${prevXRight} ${round2(fromY)} H ${round2(midX)} V ${round2(targetY)} H ${currentXLeft}`);
      }
    });
  }

  const height = padTop + firstCount * boxH + (firstCount - 1) * rowGap + padBottom;
  return { width, height, columns, boxes, connectors, compact };
}

/** 淘汰賽場數（不含輪空）= 隊數 − 1；給頁面統計與測試用。 */
export function eliminationPlayedMatchCount(bracket: EliminationBracket): number {
  return bracket.rounds.reduce(
    (total, round) => total + round.matches.filter((match) => !(match.home.kind === "team" && match.away.kind === "bye")).length,
    0,
  );
}
