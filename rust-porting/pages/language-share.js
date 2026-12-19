// meta: {"title": "What your language wastes", "desc": "Of every $100 you spend on servers, how much a full port to Rust would save, by language and kind of work."}
const PAGE = {
  controls: [
    {id: 'lang', type: 'pick', label: 'Written in', def: 'java', opts: LANGS},
    {id: 'work', type: 'pick', label: 'Kind of work', def: 'memory_bound', opts: Object.fromEntries(Object.entries(WORK).map(([k, n]) => [k, `${n}: ${EG[k]}`]))},
    {id: 'bill', type: 'log', label: 'Yearly server bill', min: 1e3, max: 5e7, def: 4e5, fmt: usd},
    {id: 'comp', type: 'lin', label: 'Share of it that is machines running your code', min: 10, max: 100, step: 5, def: 70, fmt: v => v + '%', help: 'The rest is storage, network and managed services. Rust doesn’t touch it.'},
    {id: 'mem', type: 'lin', label: 'Machines sized by memory, not CPU', min: 0, max: 100, step: 5, def: 75, fmt: v => v + '%'}],
  onset(k) { if (k === 'work') { const s = shape(V.work); V.comp = s.compute * 100; V.mem = s.mem_bound * 100; } },
  how: '<h2>Where the numbers come from</h2><p>Each language has a running cost against C, for CPU and for memory. Java uses about 1.8 times the CPU and 4 times the memory; Rust about 1.05 and 1.1. Only part of your bill is machines running your own code, only part of their work is code you would port, and only about 70% of the saving on paper turns up on the invoice. What is left is the number shown.</p><p>Python’s CPU work is far slower than Java’s in plain loops, but most Python services already spend their time in databases and C libraries, so the saving is smaller than the headline speed gap.</p>',
  draw(W) {
    const L = Object.keys(LANGS), share = (lang, s) => M.saving(Object.assign({lang, tgt: 'rust'}, s), FAST) * 100;
    const mine = share(V.lang, Object.assign(shape(V.work), {compute: V.comp / 100, mem_bound: V.mem / 100}));
    const cw = W / L.length; let y = 44, b = T(0, 15, 'Kind of work ↓', {c: 'mute', w: 600}) + T(W / 2, 15, 'Language it’s written in', {c: 'mute', w: 600, a: 'middle'});
    L.forEach((l, i) => b += T(cw * (i + .5), 39, LANGS[l], {z: 16, w: 600, a: 'middle'}));
    for (const w of Object.keys(WORK)) { b += `<text x="0" y="${y + 22}" font-size="16" font-weight="800" fill="var(--ink)">${WORK[w]}<tspan dx="10" font-size="14" font-weight="400" fill="var(--mute)">${EG[w]}</tspan></text>`; y += 32;
      L.forEach((l, i) => { const v = share(l, shape(w)), sel = !still && l === V.lang && w === V.work, dark = false;
        b += `<rect x="${(cw * i + 2).toFixed(1)}" y="${y}" width="${(cw - 4).toFixed(1)}" height="46" rx="5" fill="var(--blue)" fill-opacity="${Math.min(0.06 + v / 60, 1).toFixed(2)}"${sel ? ' stroke="var(--ink)" stroke-width="3"' : ''}/>`;
        b += `<text x="${(cw * (i + .5)).toFixed(1)}" y="${y + 31}" font-size="22" font-weight="800" text-anchor="middle" fill="${dark ? '#fff' : 'var(--ink)'}">$${Math.round(v)}</text>`; });
      y += 52; }
    return {title: still ? 'Of every $100 you spend on servers, this much goes on the language' : `${LANGS[V.lang]} wastes $${Math.round(mine)} of every $100 here: ${usd(V.bill * mine / 100)} a year`,
      sub: 'What a full port to Rust would take off each $100 of server bill, by language and by what the service spends its time on.',
      foot: 'Model estimates for typical services. The rest of the bill is storage, network, managed services and work any language has to do.',
      svg: svg(W, y + 4, b, Object.keys(WORK).map(w => `${WORK[w]}: ` + L.map(l => `${LANGS[l]} $${Math.round(share(l, shape(w)))}`).join(', ')).join('; '))};
  }
};
