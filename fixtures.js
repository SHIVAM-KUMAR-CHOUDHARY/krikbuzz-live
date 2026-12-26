// The order is part of the schedule. The first entry in each fixture bats first.
export const clubs = {
  Kolkata: ["KOL", "#653d90"],
  Mumbai: ["MUM", "#185ca6"],
  Chennai: ["CHE", "#905500"],
  Delhi: ["DEL", "#af2445"],
  Bengaluru: ["BLR", "#a62723"],
  Hyderabad: ["HYD", "#bd4700"],
  Jaipur: ["JAI", "#af2268"],
  Ahmedabad: ["AMD", "#00645c"],
  Lucknow: ["LKO", "#036489"],
  Chandigarh: ["CHD", "#784634"],
};
const cities = Object.keys(clubs);
const pairs = [];
// Circle method: keep Kolkata fixed and rotate the other nine teams.
const ring = [...cities.slice(2), cities[1]];
for (let day = 0; day < ring.length; day++) {
  const order = [cities[0], ...ring];
  for (let i = 0; i < order.length / 2; i++) {
    const pair = [order[i], order.at(-1 - i)];
    pairs.push((day + i) % 2 ? pair.reverse() : pair);
  }
  ring.unshift(ring.pop());
}

export function fixture(round) {
  const index = (round - 1) % (2 * pairs.length);
  const pair = pairs[index % pairs.length];
  return index < pairs.length ? [...pair] : [...pair].reverse();
}

// Pre-upgrade deliveries lack a fixture. Finish their round with the original teams.
export function teamsFor(ball) {
  return ball?.teams || ["Kolkata", "Mumbai"];
}

export function upcoming(round) {
  return Array.from({ length: 10 }, (_, i) => {
    const next = round + i + 1;
    return { round: next, teams: fixture(next) };
  });
}
