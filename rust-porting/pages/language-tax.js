// meta: {"title": "Language tax", "desc": "Work out what a service's language costs it each year per 1,000 lines, and see when that clears the falling bar for a port to Rust."}
const PAGE = {
  controls: [
    {id: 'lang', type: 'pick', label: 'Written in', def: 'java', opts: LANGS},
    {id: 'work', type: 'pick', label: 'Kind of work', def: 'memory_bound', opts: Object.fromEntries(Object.entries(WORK).map(([k, n]) => [k, `${n}: ${EG[k]}`]))},
    {id: 'bill', type: 'log', label: 'Yearly server bill', min: 1e3, max: 5e7, def: 4e5, fmt: usd},
    {id: 'kloc', type: 'log', label: 'Size, in lines of code', min: 5, max: 1000, def: 80, fmt: lines, help: 'Your own code only, not libraries.'},
    {id: 'life', type: 'lin', label: 'Years it will still be running', min: 2, max: 12, def: 6, fmt: v => v + ' years', help: 'Counted from whenever the port starts.'},
    {id: 'fixed', type: 'check', label: 'It is switched off on a fixed date', def: false},
    {id: 'retire', type: 'lin', label: 'Switched off at the end of', min: 2028, max: 2040, def: 2032, fmt: v => String(v), help: 'Used when it is switched off on a fixed date. Later starts then have fewer years to pay back.'},
    {id: 'slow', type: 'lin', label: 'If AI slows, it doubles every', min: 4, max: 18, step: 0.5, def: 12, fmt: v => v + ' months', help: 'Today’s pace is every 2.8 months.'},
    {id: 'knows', type: 'check', label: 'The team already knows Rust', def: false},
    {id: 'hot', type: 'check', label: 'Also show porting only the busiest code', def: false}],
  how: '<h2>How to read it</h2><p><b>Language tax</b> is the part of your server bill that exists only because of the language, spread over the size of the code: yearly bill, times the share a full port to Rust would cut, divided by thousands of lines. A port costs money per line, so the tax per line is the number to hold against it.</p><p><b>The bar</b> is the tax at which a full port earns back its own cost over the years the service has left. The port’s cost counts engineers’ time, agents, running old and new side by side, escaped bugs and the chance it is abandoned. All of those fall as agents improve, which is why the bar falls. The model assumes they keep falling in step with AI; if they stop, so does the bar. Engineers’ time is costed at $110 an hour (range $80–160), a fully loaded senior US engineer, about $200,000 a year over 1,800 hours, with an 8% premium for Rust that falls 10% a year as more engineers learn it.</p><p>The bar is the port’s price less the maintenance and security work Rust saves. Late on, those savings pay for most of what is left, so the bar comes close to zero; the port’s own price never does.</p><p><b>A fixed date.</b> By default the service runs the same number of years from whenever the port starts. Tick “switched off on a fixed date” to count them down instead, as Table 7 in the article does. The page then gives two dates: when a port first pays, and the best time to start, when the port, counted in today’s money, is worth the most. Waiting lowers the price, but gives up a year of savings and a year to pay back.</p>',
  draw(W) {
    const base = Object.assign(shape(V.work), {lang: V.lang, tgt: 'rust', kloc: V.kloc, spend: V.bill, exposure: 0.5, life: V.life, growth: 0.1, newTeam: !V.knows});
    const share = M.saving(base, FAST), tax = M.tax(base, FAST), RT = V.retire + 0.96, fx = V.fixed;   // RT: December of the retirement year
    const END = fx ? Math.max(2035, V.retire + 1) : 2035, ys = []; for (let y = NOW; y <= END; y += 0.25) ys.push(y);
    // Fixed date: years left = RT − start, and the bar is in today's bill (the bill grows 10% a year), so it
    // crosses the tax where timing.ts says the port first pays. Rolling: the same years left at every start.
    const curve = (S, part) => { const c = new Map(); return ys.map(y => !fx ? M.breakeven(base, y, S, c, part) * share / V.kloc
      : y > RT - 1 + 1e-9 ? NaN : M.breakeven({...base, life: RT - y}, y, S, c, part) / (1 + base.growth) ** (y - NOW) * share / V.kloc); };
    const tm = fx ? [FAST, pace(V.slow)].map(S => M.timing(base, RT, S, false, new Map())) : null, th = fx && V.hot ? M.timing(base, RT, FAST, true, new Map()) : null;
    const sets = [{c: 'blue', v: curve(FAST, false)}, {c: 'or', v: curve(pace(V.slow), false)}];
    if (V.hot) sets.push({c: 'blue', v: curve(FAST, true), dash: 1}, {c: 'or', v: curve(pace(V.slow), true), dash: 1});
    const cross = v => { const i = v.findIndex(q => q <= tax); if (i < 1) return i ? null : ys[0];
      const a = Math.log(v[i - 1]), z = Math.log(Math.max(v[i], 1)); return isFinite(a) ? ys[i - 1] + 0.25 * (a - Math.log(tax)) / (a - z) : ys[i]; };
    const f = fx ? tm[0].first ?? null : cross(sets[0].v), s = fx ? tm[1].first ?? null : cross(sets[1].v);
    const lo = 100, peak = Math.max(tax, ...sets.map(q => isFinite(q.v[0]) ? q.v[0] : 2e4)), hi = [200, 500, 1e3, 2e3, 5e3, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6].find(v => v >= peak * 1.1) || 1e6, x0 = 80, x1 = W - 18, top = 22, bot = 362, lg = Math.log10;
    const sx = y => x0 + (y - NOW) / (END - NOW) * (x1 - x0), sy = v => bot - (lg(v) - 2) / (lg(hi) - 2) * (bot - top);
    let b = '<defs><clipPath id="cp"><rect x="' + x0 + '" y="' + top + '" width="' + (x1 - x0 + 6) + '" height="' + (bot - top) + '"/></clipPath></defs>';
    b += TV(14, (top + bot) / 2, '$ a year, per 1,000 lines of code', {c: 'mute', w: 600});
    for (const v of [100, 200, 500, 1e3, 2e3, 5e3, 1e4, 2e4, 5e4, 1e5, 2e5, 5e5, 1e6].filter(v => v <= hi)) b += `<line x1="${x0}" x2="${x1}" y1="${sy(v)}" y2="${sy(v)}" stroke="var(--${v === 100 ? 'ink' : 'rule'})"/>` + T(x0 - 8, sy(v) + 5, v >= 1e6 ? '$1M' : v >= 1e3 ? `$${v / 1e3}k` : `$${v}`, {a: 'end', c: 'mute'});
    for (let y = NOW; y <= END; y += W < 500 ? 2 : 1) b += T(sx(y), bot + 22, y === NOW ? 'Now' : y, {a: 'middle', c: 'mute'});
    { const zy = sy(Math.min(Math.max(tax, lo), hi)); b += `<rect x="${x0}" y="${zy}" width="${x1 - x0}" height="${bot - zy}" fill="var(--panel)"/>`; }
    for (const q of sets) { const pts = []; for (let i = 0; i < ys.length && !isNaN(q.v[i]); i++) { const v = Math.min(Math.max(q.v[i], 1), 1e7); pts.push(`${sx(ys[i]).toFixed(1)},${sy(v).toFixed(1)}`); if (q.v[i] <= 0) break; }
      b += `<polyline clip-path="url(#cp)" points="${pts.join(' ')}" fill="none" stroke="var(--${q.c})" stroke-width="${q.dash ? 2 : 3.5}"${q.dash ? ' stroke-dasharray="6 5"' : ''} stroke-linejoin="round"/>`; }
    b += T((x0 + x1) / 2, bot + 50, 'Year the port starts', {a: 'middle', c: 'mute', w: 600});
    const ty = sy(Math.min(Math.max(tax, lo), hi));
    b += `<line x1="${x0}" x2="${x1}" y1="${ty}" y2="${ty}" stroke="var(--ink)" stroke-width="3" stroke-dasharray="1 7" stroke-linecap="round"/>` + T(x1, ty - 10, `Lost to the language, every year: ${usd(tax, tax >= 1e4 ? 3 : 2)}`, {a: 'end', w: 800, z: 16});
    // The shaded-area note: lower right, or with a fixed date in the empty years after the switch-off, if they leave room.
    const nx = fx ? sx(RT) + 12 : x1 - 8, na = fx ? 'start' : 'end';
    if (W >= 500 && bot - ty > 90 && (!fx || x1 - nx > 170)) { const my = (ty + bot) / 2 - 20; b += T(nx, my, 'In the shaded area,', {a: na, c: 'mute', w: 600, z: 15}) + T(nx, my + 19, 'a port pays for itself', {a: na, c: 'mute', w: 600, z: 15}); }
    // Label each bar where it leaves room: today's pace to the left of its fall, slowdown above its line.
    const lab = (v, c, l1, at) => { const i = ys.findIndex(y => y >= at), vv = Math.min(Math.max(v[i], lo), hi); return T(sx(at) + 10, sy(vv) - 10, l1, {c, w: 600, z: 15}); };
    const ol = W < 500 ? 'Port price, if AI slows' : 'Price of a full port, if AI slows';
    if (!fx) b += lab(sets[1].v, 'ortx', ol, NOW + 2.3);
    else { const i = sets[1].v.findIndex(v => isNaN(v)) - 1, j = i < 0 ? ys.length - 1 : i;   // fixed date: at the end of the orange line
      b += T(sx(ys[j]) + 10, Math.max(sy(Math.min(Math.max(sets[1].v[j], lo), hi)) - 8, top + 36), ol, {c: 'ortx', w: 600, z: 15}); }
    { const iz = sets[0].v.findIndex(v => v < 125), z = Math.min(ys[iz < 0 ? ys.length - 1 : iz], END - 4.5);
      b += T(sx(z) + 12, bot - 10, W < 500 ? 'Port price, today’s pace' : 'Price of a full port, at today’s pace', {c: 'blue', w: 600, z: 15}); }
    if (fx) { const rx = sx(RT); b += `<line x1="${rx}" x2="${rx}" y1="${top}" y2="${bot}" stroke="var(--mute)" stroke-dasharray="4 4"/>` + T(rx - 6, ty - top < 44 ? ty + 24 : top + 14, 'Switched off', {a: 'end', c: 'mute', w: 600});
      const bb = tm[0].best; if (bb !== undefined) { const i = Math.min(Math.round((bb - NOW) * 4), ys.length - 1), by = sy(Math.min(Math.max(sets[0].v[i], lo), hi));
        b += `<circle cx="${sx(bb).toFixed(1)}" cy="${by.toFixed(1)}" r="7" fill="var(--bg)" stroke="var(--blue)" stroke-width="3"/>` + T(sx(bb), by + 26, 'Best time', {a: 'middle', c: 'blue', w: 800, z: 15}); } }
    for (const [y, c] of [[f, 'blue'], [s, 'or']]) if (y !== null) b += `<circle cx="${sx(y).toFixed(1)}" cy="${ty}" r="6.5" fill="var(--${c})" stroke="var(--bg)" stroke-width="2"/>`;
    const pct = Math.round(share * 100);
    const tt = fx ? (f === null ? `A full port of this service never pays before it is switched off${th && th.first !== undefined ? `; its busiest code pays from ${when(th.first)}` : ''}`
      : `A full port of this service pays ${f <= NOW ? 'now' : 'from ' + when(f)}, and the best time to start is ${when(tm[0].best)} (${tm[1].best === undefined ? 'never' : when(tm[1].best)} if AI slows)`)
      : f === null ? 'A full port of this service never pays' : f <= NOW && s !== null && s <= NOW ? 'A full port of this service already pays' : `A full port of this service pays ${f <= NOW ? 'now' : 'from ' + when(f)}${s === null ? `, but not before ${END} if AI slows` : s <= NOW ? '' : `, or ${when(s)} if AI slows`}`;
    return {title: tt, sub: `A ${V.work === 'mixed' ? 'mixed-work' : V.work === 'io_bound' ? 'mostly waiting' : WORK[V.work].replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())} ${LANGS[V.lang]} service: ${usd(V.bill)} of servers a year × ${pct}% lost to the language ÷ ${V.kloc} thousand lines = ${usd(tax, tax >= 1e4 ? 3 : 2)} a year for every 1,000 lines.`,
      foot: `The dotted line is what the language costs this service each year; it doesn’t fall. The colored lines are the price of a full port to Rust, less the maintenance and security work Rust saves, spread over the years it has to pay back. They fall as AI agents do more of the work; late on, those other savings cover most of what’s left, but the port’s own price never reaches zero. Once a line drops into the shaded area below the dotted line, the port pays for itself (dots). ${fx ? `Switched off at the end of ${V.retire}, so each later start has fewer years to pay back and the line turns up near the end; the best time is when the port, counted in today’s money, is worth the most.` : `${V.life} years left to run from whenever the port starts.`} ${V.knows ? 'Team knows Rust' : 'Team new to Rust'}.${V.hot ? ` Dashed: the same for porting only the busiest code${th ? `, which ${th.first === undefined ? 'never pays' : th.first <= NOW ? 'pays now' : 'pays from ' + when(th.first)}` : ''}.` : ''}`,
      svg: svg(W, bot + 58, b, tt)};
  }
};
