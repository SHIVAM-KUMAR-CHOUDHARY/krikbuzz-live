// Rows arrive in ascending (round, seq) order from the compound index.
export function completedMatches(rows) {
  const rounds = new Map();
  for (const b of rows) {
    if (!rounds.has(b.round)) rounds.set(b.round, []);
    rounds.get(b.round).push(b);
  }
  const results = [];
  for (const [round, balls] of rounds) {
    const first = balls.find((b) => b.innings === 1 && b.end);
    const second = balls.at(-1);
    if (!first || second.innings !== 2 || !second.end) continue;
    const diff = first.total - second.total;
    const winner = diff > 0 ? first.team : diff < 0 ? second.team : null;
    const margin = diff > 0 ? diff : 10 - second.wickets;
    const unit = diff > 0 ? "run" : "wicket";
    const result = winner
      ? winner + " won by " + margin + " " + unit + (margin === 1 ? "" : "s")
      : "Match tied";
    results.push({ round, first, second, winner, result, balls });
  }
  return results.reverse().slice(0, 10);
}
