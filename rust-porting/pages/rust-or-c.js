// meta: {"title": "Rust or C", "desc": "What a port is worth in Rust and in C, for each starting language, and how much extra testing C can carry before Rust wins."}
const PAGE = {
  controls: [
    {id: 'work', type: 'pick', label: 'Kind of work', def: 'mixed', opts: Object.fromEntries(Object.entries(WORK).map(([k, n]) => [k, `${n}: ${EG[k]}`]))},
    {id: 'bill', type: 'log', label: 'Yearly server bill', min: 1e4, max: 1e8, def: 1e6, fmt: usd},
    {id: 'kloc', type: 'log', label: 'Size, in lines of code', min: 5, max: 1000, def: 50, fmt: lines},
    {id: 'soak', type: 'lin', label: 'Extra testing C needs, a year', min: 0, max: 5000, step: 100, def: 0, fmt: v => usd(v) + ' / 1,000 lines', help: 'Soak tests, fuzzing and memory-safety reviews that Rust’s compiler saves you.'},
    {id: 'closec', type: 'lin', label: 'C’s safety gap with Rust halves every', min: 0, max: 12, step: 1, def: 0, fmt: v => v ? `${v} AI doubling${v > 1 ? 's' : ''}` : 'never', help: 'How fast agents get good enough at proving C safe that its extra checking and memory bugs fade. Never is today’s evidence; any other setting is a bet.'},
    {id: 'year', type: 'lin', label: 'Port in', min: 2027, max: 2034, def: 2028, fmt: v => v},
    {id: 'months', type: 'lin', label: 'AI doubles its reach every', min: 2, max: 18, step: 0.1, def: 2.8, fmt: v => v + ' months'},
    {id: 'knows', type: 'check', label: 'The team already knows Rust or C', def: false}],
  how: '<h2>What separates them</h2><p>C runs about 5% leaner on CPU and 10% on memory. Against that, its compiler catches fewer mistakes, so agents’ code takes more checking, and the memory bugs that slip through cost more to live with: the model charges about $300 a year per 1,000 exposed lines for C against $30 for Rust. At an enormous bill the leaner running wins. Everywhere else the checking does.</p><p>The default charges nothing extra for soak-testing C. Move that slider to what it would cost your team.</p><h2>When C could take over</h2><p>Rust is the short path: nearly all of C’s saving, with the compiler doing the safety checks. If agents get cheap enough at proving C safe, that gap closes and C’s leaner running wins at ever smaller bills. The safety-gap slider sets how fast that happens, in doublings of AI reach. At four doublings (about 11 months at today’s pace) C overtakes Rust for a $1M Java service ported in 2028, and for almost any bill by 2030. Nothing yet measures that pace, so the default is never.</p>',
  draw(W) {
    const S = pace(V.months, true, undefined, V.closec), S2 = new Map(), keep = P.G.reg_penalty_c; P.G.reg_penalty_c = V.soak;
    const L = Object.keys(LANGS), v = L.map(lang => { const s = Object.assign(shape(V.work), {lang, kloc: V.kloc, spend: V.bill, exposure: 0.5, life: 6, growth: 0.1, newTeam: !V.knows});
      return ['rust', 'c'].map(tgt => M.npv(Object.assign({tgt}, s), 1, V.year, S, S2)); });
    P.G.reg_penalty_c = keep;
    const mx = Math.max(...v.flat(), 1), mn = Math.min(...v.flat(), 0), x0 = 70 + (mn < 0 ? 70 : 0), x1 = W - 76, sx = q => x0 + (q - mn) / (mx - mn) * (x1 - x0);
    let b = R(0, 2, 12, 12, 'blue', 2) + T(18, 13, 'Port to Rust', {c: 'mute'}) + R(120, 2, 12, 12, 'or', 2) + T(138, 13, 'Port to C', {c: 'mute'}) + T(0, 48, 'Leaving', {c: 'mute', w: 600}) + T(x0 + 8, 48, 'What the port is worth, after its cost', {c: 'mute', w: 600}), y = 62;
    L.forEach((l, i) => { b += T(0, y + 29, LANGS[l], {z: 16, w: 800});
      v[i].forEach((q, j) => { const a = Math.min(sx(0), sx(q)), w = Math.abs(sx(q) - sx(0)), win = q === Math.max(...v[i]) && q > 0;
        b += R(a, y, Math.max(w, 1.5), 20, j ? 'or' : 'blue') + T(q < 0 ? a - 6 : a + w + 8, y + 15, usd(q), {z: 15, a: q < 0 ? 'end' : 'start', w: win ? 800 : 400, c: win ? 'ink' : 'mute'}); y += 23; }); y += 18; });
    b += `<line x1="${sx(0)}" x2="${sx(0)}" y1="56" y2="${y - 12}" stroke="var(--ink)"/>`;
    const worth = v.filter(q => Math.max(...q) > 0), rw = worth.filter(q => q[0] >= q[1]).length;
    const title = !worth.length ? 'No port pays here, in Rust or in C' : rw === worth.length ? 'Leaving your language is the prize, and Rust keeps more of it than C' : rw === 0 ? 'At this bill C comes out ahead, but leaving your language is still most of the prize' : 'Leaving your language is the prize. Rust or C is close.';
    return {title, sub: `What porting a whole service is worth over six years, by the language it leaves. ${WORK[V.work]}${V.work === 'mixed' ? ' work' : ''}, ${usd(V.bill)} of servers a year, ported in ${V.year}.`,
      foot: `${lines(V.kloc)} lines, after the cost of the port. ${V.soak ? `C is charged ${usd(V.soak)} a year per 1,000 lines for extra testing.` : 'C is charged nothing for extra soak-testing, which flatters it.'}${V.closec ? ` C’s safety gap with Rust halves every ${V.closec} AI doubling${V.closec > 1 ? 's' : ''}.` : ''}`,
      svg: svg(W, y, b, L.map((l, i) => `${LANGS[l]}: Rust ${usd(v[i][0])}, C ${usd(v[i][1])}`).join('; '))};
  }
};
