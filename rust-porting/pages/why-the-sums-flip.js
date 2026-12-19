// meta: {"title": "Why the sums flip", "desc": "The lifetime cost of a new service in its usual language and in Rust, split into people and servers, by the year it starts."}
const MEAN = {internal_service: 25e3, customer_api: 3e5, data_pipeline: 7e5, infra_component: 1.6e6};
const PAGE = {
  ask: 'Your new project',
  controls: [
    {id: 'proj', type: 'pick', label: 'What are you starting?', def: 'customer_api', opts: {internal_service: 'Internal business service', customer_api: 'Customer-facing API', data_pipeline: 'Data or stream pipeline', infra_component: 'Infrastructure (proxy, queue, storage)'}},
    {id: 'lang', type: 'pick', label: 'Language you would normally use', def: 'java', opts: LANGS},
    {id: 'kloc', type: 'log', label: 'Size, in lines of code', min: 5, max: 200, def: 40, fmt: lines},
    {id: 'bill', type: 'log', label: 'Server bill a year, once busy', min: 5e3, max: 1e7, def: 3e5, fmt: usd},
    {id: 'months', type: 'lin', label: 'AI doubles its reach every', min: 2, max: 18, step: 0.1, def: 2.8, fmt: v => v + ' months', help: '2.8 months is today’s pace. Try 12 for a slowdown.'},
    {id: 'knows', type: 'check', label: 'The team already knows Rust', def: false}],
  onset(k) { if (k === 'proj') { const p = P.PROJECTS[V.proj]; V.lang = p.lang; V.kloc = p.kloc; V.bill = MEAN[V.proj]; } },
  how: '<h2>What it adds up</h2><p>People: building the service, then 15% of that effort again each year in upkeep, plus security work. Agents take over a growing share, so this part shrinks with every start year. Engineers’ time is costed at $110 an hour (range $80–160), a fully loaded senior US engineer, about $200,000 a year over 1,800 hours, with an 8% premium for Rust that falls 10% a year as more engineers learn it. Servers: the yearly bill over the service’s life, with Rust’s smaller bill set by how much of the work is computing or memory. Later years count for less (8% a year), and some projects are shut down after two years.</p><p>This compares two ways to start. It leaves out starting in the usual language and porting later, which the article covers.</p>',
  draw(W) {
    const S = pace(V.months), cache = new Map(), name = LANGS[V.lang];
    const proj = Object.assign({}, P.PROJECTS[V.proj], {lang: V.lang, kloc: V.kloc, newTeam: !V.knows});
    const at = y => M.project(proj, 'rust', V.bill, y, S, cache), yrs = [2024, 2027, 2028, 2030], d = yrs.map(at);
    let flip = null; for (let y = NOW; y <= 2040; y++) { const r = at(y); if (r.target.total < r.usual.total) { flip = y; break; } }
    const max = Math.max(...d.flatMap(r => [r.usual.total, r.target.total])), x0 = 62, x1 = W - 74, sx = v => x0 + v / max * (x1 - x0), row = 28;
    let b = R(0, 2, 12, 12, 'blue', 2) + T(18, 13, 'People: building, upkeep, security', {c: 'mute'}), y = 34;
    if (W > 420) b += R(258, 2, 12, 12, 'grey', 2) + T(276, 13, 'Servers', {c: 'mute'}); else { b += R(0, 24, 12, 12, 'grey', 2) + T(18, 35, 'Servers', {c: 'mute'}); y = 54; }
    b += T(x0, y + 4, 'Lifetime cost, in today’s money', {c: 'mute', w: 600}); y += 18;
    yrs.forEach((yr, i) => {
      b += T(0, y + 15, yr === NOW ? 'Starting now' : yr < NOW ? `Started in ${yr}` : `Starting in ${yr}`, {z: 16, w: 800}); y += 24;
      for (const k of ['usual', 'target']) { const r = d[i][k], win = r.total <= Math.min(d[i].usual.total, d[i].target.total);
        b += T(0, y + 17, k === 'usual' ? name : 'Rust', {z: 15, w: win ? 600 : 400, c: win ? 'ink' : 'mute'});
        b += R(x0, y, sx(r.people) - x0 - 1, 23, 'blue') + R(sx(r.people) + 1, y, sx(r.total) - sx(r.people) - 1, 23, 'grey');
        b += T(sx(r.total) + 8, y + 17, usd(r.total), {z: 15, w: win ? 800 : 400, c: win ? 'ink' : 'mute'}); y += row; }
      y += 16; });
    const cut = Math.round(d[1].cut * 100);
    return {title: flip === null ? `AI shrinks the people cost, but ${name} stays cheaper for this one` : flip <= NOW ? 'Rust is already the cheaper start for this one' : `AI shrinks the people cost. The server bill stays, so Rust wins from ${flip}.`,
      sub: `Lifetime cost of a new ${({internal_service: 'internal service', customer_api: 'customer API', data_pipeline: 'data pipeline', infra_component: 'infrastructure component'})[V.proj]}, by the year it starts. The cheaper one is in bold.`,
      foot: `${lines(V.kloc)} lines, ${usd(V.bill)} a year of servers once busy. Rust cuts ${cut}% of that bill. ${V.knows ? 'Team knows Rust' : 'Team new to Rust'}; ${V.months === 2.8 ? 'today’s pace of AI' : `AI doubling every ${V.months} months`}.`,
      svg: svg(W, y - 10, b, yrs.map((yr, i) => `${yr}: ${name} ${usd(d[i].usual.total)}, Rust ${usd(d[i].target.total)}`).join('; '))};
  }
};
