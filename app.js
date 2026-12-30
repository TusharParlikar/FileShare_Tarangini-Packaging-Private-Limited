/* Draws the page from the model in story.js, and opens files.
   All file text goes in as text nodes, never as HTML. */
(function () {
  'use strict';
  const S = window.Story, $ = q => document.querySelector(q);
  const part = name => $('[data-part=' + name + ']');
  const { money, inr, showDate, list, plural } = S;

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== false && v !== undefined) k === 'on' ? el.addEventListener('click', v) : el.setAttribute(k, v);
    el.append(...kids.flat(Infinity).filter(k => k !== null && k !== undefined && k !== false && k !== ''));
    return el;
  }
  // a value is purple and links to its source filing
  const cls = t => /^-?₹/.test(t) ? 'val amt' : 'val'; // amounts never break across lines
  const val = (text, r) => h('a', { class: cls(text), href: '#f-' + r.i, title: 'See filing ' + r.id }, text);
  const seg = parts => parts.map(p => p && p.v !== undefined && !(p instanceof Node) ? h('a', { class: cls(p.v), href: '#f-' + p.r, title: 'See the source filing' }, p.v) : p);
  const chip = (cls, text) => h('span', { class: 'chip ' + cls }, text);
  const rows = items => h('dl', { class: 'rows' }, items.filter(Boolean).map(([k, ...v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))));

  // show the first n items, with a button for the rest
  function limited(box, items, n, draw, noun, step) {
    let shown = 0;
    const btn = h('button', { class: 'btn', on: () => { const at = shown; grow(shown + (step || items.length)); const el = box.children[at]; if (el) { el.tabIndex = -1; el.focus({ preventScroll: true }); } } });
    const foot = h('div', { class: 'more' }, btn);
    function grow(to) {
      to = Math.min(to, items.length);
      while (shown < to) box.append(draw(items[shown], shown++));
      foot.hidden = shown >= items.length;
      const next = Math.min(step || Infinity, items.length - shown);
      btn.textContent = 'Show ' + next.toLocaleString('en-IN') + ' more ' + noun + ' (' + shown.toLocaleString('en-IN') + ' of ' + items.length.toLocaleString('en-IN') + ' shown)';
    }
    grow(n);
    return { foot, grow };
  }

  const pct = x => Math.abs(x).toFixed(1) + '%';
  function moved(g) { // words for a revenue change against the year before
    if (Math.abs(g) < 0.05) return 'stayed level at ';
    if (g < 0) return 'fell ' + pct(g) + ' to ';
    return g >= 100 ? 'rose to ' + (1 + g / 100).toFixed(1) + ' times the year before, reaching ' : 'grew ' + pct(g) + ' to ';
  }
  const result = a => a.profit === null ? ['profit is not known'] : a.profit < 0 ? ['a loss of ', val(money(-a.profit), a.rec)] : a.profit === 0 ? ['no profit or loss'] : ['a profit of ', val(money(a.profit), a.rec)];
  const mark = a => a.reading ? [' ', chip('reading', 'Our reading')] : [];
  const loanState = l => l.status === 'open' ? 'no repayment in this file' : l.unclear ? 'repaid, date unclear' : 'repaid' + (l.paid.iso ? ', filed ' + showDate(l.paid.iso) : '');
  const loanName = l => (l.lender || 'lender not readable');

  // ---------- overview ----------
  function overview(m) {
    const box = part('overview'), acc = m.years.filter(Y => Y.accounts), rev = acc.filter(Y => Y.accounts.revenue !== null), pro = acc.filter(Y => Y.accounts.profit !== null);
    const out = [h('p', { class: 'sub' }, 'A one-page story from ' + plural(m.records.length, 'filing record') + '. Each purple value links to the filing it came from.')];
    const say = [];
    if (rev.length > 1) {
      const a = rev[0], b = rev.at(-1), up = b.accounts.revenue > a.accounts.revenue;
      const lastP = b.accounts;
      say.push(h('p', { class: 'big' }, 'Revenue ' + (up ? 'grew' : b.accounts.revenue === a.accounts.revenue ? 'was the same,' : 'fell') + ' from ', val(money(a.accounts.revenue), a.accounts.rec), ' in ' + a.label + ' to ', val(money(b.accounts.revenue), b.accounts.rec), ' in ' + b.label + ', with ', result(lastP), ' that year.'));
    } else if (rev.length) say.push(h('p', { class: 'big' }, 'Revenue was ', val(money(rev[0].accounts.revenue), rev[0].accounts.rec), ' in ' + rev[0].label + ', the only year with a usable figure.'));
    else say.push(h('p', { class: 'big' }, 'This file has no usable revenue figures, so the story below covers events only.'));

    const pts = [], start = m.used.find(r => r.kind === 'incorporation');
    if (start) pts.push(h('li', {}, h('strong', {}, 'The start. '), 'Incorporation ' + (start.iso ? 'filed ' + showDate(start.iso) : 'filed, date not readable'),
      start.directors.length ? ' with ' + list(start.directors, 4).join('') + ' as director' + (start.directors.length > 1 ? 's' : '') : '', start.capital ? [' and ', val(money(start.capital), start), ' of capital'] : '', '.'));
    const loss = pro.filter(Y => Y.accounts.profit < 0), gain = pro.filter(Y => Y.accounts.profit > 0);
    const fall = pro.filter(Y => Y.tags.some(t => t[1] === 'Fell into a loss'));
    if (fall.length) {
      const Y = fall.at(-1), p = Y.prev;
      pts.push(h('li', { class: 'down' }, h('strong', {}, (fall.length > 1 ? 'Latest setback, ' : 'The setback, ') + Y.label + '. '),
        Y.growth !== null ? ['Revenue ', moved(Y.growth), val(money(Y.accounts.revenue), Y.accounts.rec), '. '] : '',
        'A profit of ', val(money(p.accounts.profit), p.accounts.rec), ' in ' + p.label + ' turned into a loss of ', val(money(-Y.accounts.profit), Y.accounts.rec), '.'));
      const back = pro.find(B => B.y > Y.y && B.accounts.profit > 0);
      if (back) pts.push(h('li', {}, h('strong', {}, 'The recovery. '), 'Back in profit in ' + back.label + ', at ', val(money(back.accounts.profit), back.accounts.rec), '.',
        back.y - back.prev.y > 1 ? ' There are no accounts here for ' + (back.y - back.prev.y === 2 ? 'FY' + (back.y - 1) : 'the years between') + ', so the turn may have come earlier.' : ''));
    }
    if (pro.length > 1) pts.push(h('li', {}, h('strong', {}, 'Profit and loss. '), loss.length
      ? 'It made a loss in ' + list(loss.map(Y => Y.label), 5).join('') + ' and a profit in ' + (gain.length === pro.length - loss.length ? 'the other ' : '') + plural(gain.length, 'year') + ' with accounts.'
      : 'It made ' + (gain.length === pro.length ? 'a profit' : 'no loss') + ' in every year with accounts.'));
    const raised = m.used.filter(r => r.kind === 'share allotment' && r.amount);
    const money2 = [];
    if (raised.length) money2.push('New shares raised ', ...list(raised.map(r => val(money(r.amount), r)), 3), '. ');
    if (m.loans.length) money2.push(m.loans.length === 1 ? 'The ' : 'Loans: ', ...list(m.loans.map(l => h('span', {}, l.amount ? val(money(l.amount), l.rec || l.paid) : 'amount not readable', ' ' + loanName(l) + ' loan ' + (m.loans.length === 1 ? 'is ' : '(') + (l.status === 'open' ? (m.loans.length === 1 ? 'registered, with no repayment in this file' : 'no repayment in this file') : loanState(l)) + (m.loans.length === 1 ? '' : ')'))), 3), '.');
    if (money2.length) pts.push(h('li', {}, h('strong', {}, 'Outside money. '), money2));
    const read = acc.filter(Y => Y.accounts.reading);
    if (read.length) pts.push(h('li', { class: 'flag' }, h('strong', {}, 'Handle with care. '), list(read.map(Y => Y.label), 5).join('') + (read.length > 1 ? ' figures are' : ' is') + ' our reading, because the unit in the filing looks wrong. ', h('a', { href: '#problems' }, 'See why'), '.'));
    out.push(h('div', { class: 'card pad lead' }, say, h('ul', {}, pts)));

    const L = acc.at(-1), left = [], right = [];
    if (L) {
      const a = L.accounts;
      if (a.revenue !== null) left.push(['Revenue', val(money(a.revenue), a.rec), ' · ' + L.label + (L.growth !== null ? ' · ' + (L.growth < 0 ? 'down ' + pct(L.growth) : L.growth >= 100 ? (1 + L.growth / 100).toFixed(1) + ' times the year before' : 'up ' + pct(L.growth)) + (L.prev.accounts.reading || a.reading ? ' on our ' + (a.reading ? L.label : L.prev.label) + ' reading' : '') : ''), mark(a)]);
      if (a.profit !== null) left.push([a.profit < 0 ? 'Loss' : 'Profit', val(money(Math.abs(a.profit)), a.rec), ' · ' + L.label, mark(a)]);
      if (a.revenue > 0 && a.profit !== null) left.push(['Profit margin', val((a.profit / a.revenue * 100).toFixed(1) + '%', a.rec), ' · profit as a share of revenue, ' + L.label]);
    }
    const best = rev.length > 1 && rev.reduce((a, b) => b.accounts.revenue > a.accounts.revenue ? b : a);
    if (best) left.push(['Highest revenue', val(money(best.accounts.revenue), best.accounts.rec), ' · ' + best.label, mark(best.accounts)]);
    const worst = loss.length && loss.reduce((a, b) => b.accounts.profit < a.accounts.profit ? b : a);
    if (worst) left.push(['Largest loss', val(money(-worst.accounts.profit), worst.accounts.rec), ' · ' + worst.label, mark(worst.accounts)]);
    if (m.directors.length) right.push(['Directors', ...list([...m.board].map(([n, r]) => val(n, r)), 5), ' · as shown by these filings']);
    if (raised.length) right.push(['Shares issued', ...list(raised.map(r => h('span', {}, val(money(r.amount), r), r.shares ? ' for ' + plural(r.shares, 'share') : '')), 3)]);
    if (m.loans.length) right.push([m.loans.length === 1 ? 'Loan' : 'Loans', ...list(m.loans.map(l => h('span', {}, l.amount ? val(money(l.amount), l.rec || l.paid) : 'Amount not readable', ' · ' + loanName(l) + ' · ' + loanState(l))), 3)]);
    const ret = m.used.filter(r => r.kind === 'annual return' && r.shareholders !== null).sort((a, b) => a.fy - b.fy).at(-1);
    if (ret) right.push(['Shareholders', val(ret.shareholders.toLocaleString('en-IN'), ret), ' · FY' + ret.fy + ' annual return, the latest in this file']);
    right.push(['Problems found', h('a', { class: 'val', href: '#problems' }, String(m.problems.length)), m.problems.length ? ' · each one explained below' : ' · nothing unusual in this file']);
    out.push(h('div', { class: left.length ? 'two' : '' }, left.length ? h('div', { class: 'card' }, rows(left)) : null, h('div', { class: 'card' }, rows(right))));
    box.replaceChildren(...out);
  }

  // ---------- charts ----------
  function chart(m, key, title, about) {
    const span = m.years.filter(Y => Y.accounts || Y.missing), vals = span.map(Y => Y.accounts && Y.accounts[key]).filter(v => v !== null);
    const max = Math.max(0, ...vals), min = Math.min(0, ...vals), range = max - min || 1, z = -min / range;
    const many = span.length > 12, box = h('ol', { class: 'chart' + (many ? ' many' : ''), 'aria-label': title + ' for each year' });
    const more = limited(box, many ? [...span].reverse() : span, 15, Y => {
      const a = Y.accounts, v = a ? a[key] : null;
      if (v === null) return h('li', { class: 'gap' }, h('span', { class: 'yr' }, Y.label), h('span', { class: 'plot' }), h('span', { class: 'num none' }, a ? 'Not readable' : 'No accounts'));
      const size = Math.abs(v) / range, s = v < 0 ? z - size : z;
      return h('li', { style: `--z:${z};--s:${s};--a:${size}`, title: Y.label + ': ' + inr(v) + (a.reading ? ' (our reading)' : '') },
        h('span', { class: 'yr' }, Y.label, a.reading ? '*' : ''),
        h('span', { class: 'plot' }, h('span', { class: 'bar-m' + (v < 0 ? ' loss' : a.reading ? ' reading' : '') })),
        h('span', { class: 'num' + (v < 0 ? ' neg' : '') }, val(money(v), a.rec)));
    }, 'years');
    const anyRead = span.some(Y => Y.accounts && Y.accounts.reading && Y.accounts[key] !== null);
    return h('div', { class: 'card pad chartcard' }, h('h3', {}, title), h('p', { class: 'key' },
      h('span', {}, about + (many ? ' Latest year first.' : '')),
      key === 'profit' && min < 0 ? [h('span', {}, h('i'), 'Profit'), h('span', {}, h('i', { class: 'loss' }), 'Loss')] : null,
      anyRead ? h('span', {}, h('i', { class: 'reading' }), '* Our reading') : null), box, more.foot);
  }
  function moneyPart(m) {
    const acc = m.years.filter(Y => Y.accounts), box = part('money');
    if (!acc.length) return box.replaceChildren(h('p', { class: 'sub' }, 'There are no usable accounts in this file, so there is nothing to chart.'));
    box.replaceChildren(h('p', { class: 'sub' }, 'FY2025 means the year ended 31 March 2025. Accounts are shown in the year they describe, not the year they were filed. L is lakhs and Cr is crores.'),
      chart(m, 'revenue', 'Revenue', 'Money earned from sales.'), chart(m, 'profit', 'Profit and loss', 'What was left after costs.'));
  }

  // ---------- year by year ----------
  function eventText(r, m) {
    const amt = r.amount ? val(money(r.amount), r) : 'an unreadable amount';
    switch (r.kind) {
      case 'incorporation': return ['Company incorporated', r.capital !== null ? [' with ', val(money(r.capital), r), ' of capital'] : '', r.directors.length ? '. Directors: ' + list(r.directors, 6).join('') : '', '.'];
      case 'share allotment': return ['Raised ', amt, ' by issuing ' + (r.shares ? plural(r.shares, 'new share') : 'new shares'), r.shares && r.amount ? ', which works out to ' + inr(Math.round(r.amount / r.shares * 100) / 100) + ' a share' : '', '.'];
      case 'loan registered': { const l = m.loans.find(l => l.rec === r); return ['Loan of ', amt, ' from ' + loanName(r) + ' registered.', l && l.unclear ? ' It is repaid, but the date is unclear.' : '']; }
      case 'loan repaid': return ['Loan of ', amt, ' from ' + loanName(r) + ' repaid', r.dateUnclear ? ['. The filing is dated ' + showDate(r.iso) + ', before the loan was registered. ', h('a', { href: '#problems' }, 'See the problem')] : '', '.'];
      case 'director left': return [val(r.name || 'A director (name not readable)', r), ' left as director.'];
      case 'director joined': return [val(r.name || 'A director (name not readable)', r), ' joined as director.'];
      case 'annual return': return ['Annual return', r.shareholders !== null ? [' shows ', val(plural(r.shareholders, 'shareholder'), r)] : '', '.'];
      default: return [val(r.form, r), ' filed.'];
    }
  }
  const eventRow = (r, m) => h('li', {}, h('span', { class: 'when' }, r.iso ? 'Filed ' + showDate(r.iso) : 'Date not readable'), h('span', {}, eventText(r, m)));
  function year(Y, m) {
    const a = Y.accounts, body = [], tags = Y.tags.map(([c, t]) => chip(c, t));
    if (a && a.reading) tags.push(chip('reading', 'Our reading'));
    if (Y.missing) tags.push(chip('open', 'No accounts'));
    if (tags.length) body.push(h('div', { class: 'chips' }, tags));
    if (a) {
      const R = a.revenue === null ? ['Revenue is not known'] : ['Revenue ', Y.growth === null ? 'was ' : moved(Y.growth), val(money(a.revenue), a.rec)];
      body.push(h('p', { class: 'say' }, R, a.profit === null ? ', and ' : ', with ', result(a), '.'));
      const notes = [];
      if (a.partYear) notes.push('Not a full year: incorporation was filed on ' + showDate(m.used.find(r => r.kind === 'incorporation' && r.iso).iso) + '.');
      if (Y.prev && Y.prev.accounts.partYear && Y.growth !== null) notes.push('The year before was not a full year, so the two are not like for like.');
      if (Y.prev && Y.y - Y.prev.y > 1) notes.push('No growth rate is given, because the year before has no accounts here.');
      if (Y.prev && Y.prev.y === Y.y - 1 && Y.growth === null && a.revenue !== null) notes.push('No growth rate is given, because there is no usable revenue for the year before.');
      if (a.reading) notes.push('The filing says ' + a.rec.raw.unit + '. We read it as ' + a.unit + '.');
      else if (Y.growth !== null && Y.prev.accounts.reading) notes.push('Growth is measured from our ' + Y.prev.label + ' reading.');
      const old = m.used.filter(r => r.replacedBy === a.rec);
      if (old.length) notes.push(/revis/i.test(String(a.rec.raw.note || '')) ? 'These are the revised accounts.' : 'More than one set was filed. These are the last filed.');
      notes.push('Accounts ' + (a.rec.iso ? 'filed ' + showDate(a.rec.iso) : 'have no readable filed date') + '.');
      body.push(h('p', { class: 'aside' }, notes.join(' ')));
    } else body.push(h('p', { class: 'say' }, 'There are no usable accounts for this year in this file, so revenue and profit are not known.'));
    if (Y.events.length) { const ul = h('ul', { class: 'events' }); const more = limited(ul, Y.events, 8, r => eventRow(r, m), 'events'); body.push(ul, more.foot); }
    const turn = Y.tags.length ? ' turn' + (Y.tags.some(t => t[0] === 'down') ? ' down' : '') : '';
    return h('li', { class: 'year' + turn }, h('h3', {}, Y.label), h('div', {}, body));
  }
  function yearsPart(m) {
    const box = h('ol', { class: 'card' }), more = limited(box, m.years, 12, Y => year(Y, m), 'years');
    const out = [h('p', { class: 'sub' }, 'Dates are the dates on the filings, which can be later than the event itself. A coloured edge marks a turning point or milestone.')];
    if (m.years.length) out.push(box, more.foot); else out.push(h('p', {}, 'No filing in this file can be placed in a year.'));
    if (m.unplaced.length) {
      const ul = h('ul', { class: 'events' }), rest = limited(ul, m.unplaced, 8, r => eventRow(r, m), 'events');
      out.push(h('div', { class: 'card pad', style: 'margin-top:16px' }, h('h3', {}, 'Not placed in a year'), h('p', { class: 'aside' }, 'The date is unclear or missing, so we have not guessed where ' + (m.unplaced.length === 1 ? 'this belongs.' : 'these belong.')), ul, rest.foot));
    }
    part('years').replaceChildren(...out);
  }

  // ---------- problems ----------
  const STATUS = { reading: 'Our reading', open: 'Open question', left: 'Left out', tidy: 'Handled' };
  function problemsPart(m) {
    const box = h('div'), more = limited(box, m.problems, 12, p => h('article', { class: 'card prob' }, h('header', {}, h('h3', {}, p.title), chip(p.status, STATUS[p.status])),
      rows([['What the filing says', seg(p.says)], ['What we did', seg(p.did)], ['Why', seg(p.why)]])), 'problems', 50);
    const n = s => m.problems.filter(p => p.status === s).length;
    const about = { reading: 'we changed how a figure is read', open: 'the file cannot settle it', left: 'record not used', tidy: 'dealt with, no doubt left' };
    const how = h('div', { class: 'card how' }, h('h3', {}, 'How we show things'), rows([
      ['Amounts', 'Turned into rupees first, then shown in lakhs (L) or crores (Cr) and rounded to two decimals. Amounts under ₹1 lakh stay in rupees. Exact rupees are in the filings list.'],
      ['Years', 'The filings write 2024-25. We write FY2025. Events with no financial year go in the year of their filed date.'],
      ['Dates', 'Written as 30 Oct 2025 on this page. The filings list keeps the original text beside them.'],
      ['The file', 'The download is the original file. Nothing in it has been changed.']]));
    part('problems').replaceChildren(h('p', { class: 'sub' }, m.problems.length ? 'What looked wrong or incomplete in the filings, what we did about it, and why.' : 'No problems were found in this file.'),
      m.problems.length ? h('ul', { class: 'counts' }, Object.keys(STATUS).filter(n).map(s => h('li', {}, chip(s, n(s) + ' ' + STATUS[s].toLowerCase() + (s === 'open' && n(s) > 1 ? 's' : '')), ' ' + about[s]))) : '', box, more.foot, how);
  }

  // ---------- all filings ----------
  let table = null;
  const show = v => typeof v === 'string' ? v : v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : Array.isArray(v) ? v.map(show).join(', ') : String(v);
  function filingRow(r) {
    const raw = r.raw && typeof r.raw === 'object' && !Array.isArray(r.raw) ? r.raw : { record: r.raw }, skip = ['id', 'form', 'filed', 'financial_year'];
    const says = Object.keys(raw).filter(k => !skip.includes(k)).map(k => k.replace(/_/g, ' ') + ': ' + show(raw[k])).join('; ');
    const exact = [];
    if (r.kind === 'accounts' && r.unit) {
      const f = { lakhs: 1e5, crores: 1e7, rupees: 1, thousands: 1e3 }[r.readAs];
      for (const k of ['revenue', 'profit']) if (typeof r[k] === 'number') exact.push(k + ' ' + inr(f ? Math.round(raw[k] * f) : r[k]));
    } else for (const k of ['capital', 'amount']) if (typeof r[k] === 'number') exact.push(k + ' ' + inr(r[k]));
    const state = r.copyOf ? 'Repeat of the same filing, not counted' : !r.used ? 'Left out: ' + r.issues.join('; ') : r.replacedBy ? 'Not used: another filing for this year was chosen' : r.readAs ? 'Our reading: ' + r.readAs + ', not ' + raw.unit : '';
    const cell = (l, ...k) => h('td', { 'data-l': l }, h('div', {}, k));
    const same = r.iso && r.dateText === r.iso;
    return h('tr', { id: 'f-' + r.i, tabindex: '-1', class: r.used && !r.replacedBy ? null : 'off' },
      cell('Filing', h('b', {}, r.id), state ? h('span', { class: 'aside' }, state) : ''),
      cell('Form', show(raw.form === undefined ? 'Not given' : raw.form)),
      cell('Filed', r.dateText || 'Not given', r.iso && !same ? h('span', { class: 'aside' }, 'read as ' + showDate(r.iso)) : r.iso ? h('span', { class: 'aside' }, showDate(r.iso)) : ''),
      cell('Year', raw.financial_year ? show(raw.financial_year) : 'Not given', r.fy ? h('span', { class: 'aside' }, 'FY' + r.fy) : ''),
      cell('As filed', says || 'No details'),
      cell('In rupees', exact.length ? exact.join('; ') : 'No amounts'));
  }
  function filingsPart(m) {
    const body = h('tbody');
    table = limited(body, m.records, 50, filingRow, 'filings', 50);
    part('filings').replaceChildren(h('p', { class: 'sub' }, 'Every record in the file, in its original order and wording, with our reading beside it.'),
      h('details', { class: 'card fold' }, h('summary', {}, (m.records.length === 1 ? 'The 1 filing' : 'All ' + plural(m.records.length, 'filing')) + ' in this file'), h('table', {}, h('thead', {}, h('tr', {}, ['Filing', 'Form', 'Filed', 'Year', 'As filed', 'In rupees'].map(t => h('th', { scope: 'col' }, t)))), body), table.foot));
  }

  // ---------- page state ----------
  let home = null, current = null, url = null, turn = 0;
  function draw(m, blob, name) {
    current = m;
    document.title = m.company.slice(0, 80) + ': the story from its filings';
    $('#company').textContent = m.company; $('#company').title = m.company;
    $('#initials').textContent = m.company.split(/\s+/).slice(0, 2).map(w => [...w][0]).join('').toUpperCase();
    $('#note').textContent = m.note;
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    const d = $('#download'); d.href = url; d.download = name; d.hidden = false;
    d.replaceChildren('Download', h('span', {}, ' filings (JSON)')); d.setAttribute('aria-label', 'Download filings (JSON)');
    overview(m); moneyPart(m); yearsPart(m); problemsPart(m); filingsPart(m);
    const away = $('#away');
    away.hidden = !home || m === home.m;
    if (!away.hidden) away.replaceChildren('You are reading ' + name + '. ', h('div', {}, h('button', { class: 'btn', on: goHome }, 'Back to ' + home.m.company)));
  }
  function goHome() { turn++; draw(home.m, home.blob, home.name); $('#result').replaceChildren(); $('#file').value = ''; $('#overview').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: 'instant' }); }
  const fail = text => { $('#result').replaceChildren(h('p', { class: 'msg bad' }, h('strong', {}, 'This file was not opened. '), text, ' The page still shows ' + (current ? current.company : 'nothing') + '.')); $('#result').scrollIntoView({ block: 'nearest', behavior: 'instant' }); };

  async function open(getBlob, name) {
    const mine = ++turn;
    $('#result').replaceChildren(h('p', { class: 'msg' }, 'Opening ' + name + '…'));
    try {
      const blob = await getBlob();
      if (blob.size > 5e6) { if (mine === turn) fail('It is larger than 5 MB, the most this page will read.'); return; }
      const text = await blob.text();
      if (mine !== turn) return; // a newer choice was made
      const m = S.read(text);
      if (m.error) return fail(m.error);
      try { draw(m, blob, name); } catch (e) { console.error(e); draw(home.m, home.blob, home.name); return fail('Something in it could not be shown.'); }
      const left = m.records.filter(r => !r.used && !r.copyOf).length;
      $('#result').replaceChildren(h('p', { class: 'msg' }, 'Opened ' + name + ': ' + plural(m.records.length, 'record') + (left ? ', ' + left + ' left out' : '') + '. '));
      $('#overview').focus({ preventScroll: true }); scrollTo({ top: 0, behavior: 'instant' });
    } catch (e) { console.error(e); if (mine === turn) fail('It could not be loaded. Check your connection and try again.'); }
  }
  const get = path => async () => { const r = await fetch(path); if (!r.ok) throw new Error(path + ' ' + r.status); return r.blob(); };

  $('#file').addEventListener('change', e => { const f = e.target.files[0]; if (f) open(async () => f, f.name); });
  document.querySelectorAll('[data-example]').forEach(b => b.addEventListener('click', () => { $('#file').value = ''; open(get('examples/' + b.dataset.example + '.json'), b.dataset.example + '.json'); }));

  // links to a filing: make sure its row is drawn, then move there
  function toFiling(hash) {
    const p = /^#f-(\d+)$/.exec(hash);
    if (!p || !table) return;
    table.grow(+p[1] + 1);
    const row = document.getElementById('f-' + p[1]);
    if (!row) return;
    document.querySelectorAll('tr.here').forEach(t => t.classList.remove('here'));
    row.closest('details').open = true; // the list starts folded
    row.classList.add('here'); row.focus({ preventScroll: true }); row.scrollIntoView({ block: 'center' });
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#f-"]');
    if (a) { e.preventDefault(); if (location.hash !== a.hash) history.pushState(null, '', a.hash); toFiling(a.hash); }
  });
  addEventListener('popstate', () => toFiling(location.hash));

  // menu: always open on wide screens, folded on small ones
  const wide = matchMedia('(min-width:1001px)'), menu = $('#menu'), fold = () => { menu.open = wide.matches; };
  wide.addEventListener('change', fold); fold();
  // small screens: opens on hover with a mouse, on tap with a finger, on Enter from the keyboard
  const nav = $('nav'), mouse = e => e.pointerType === 'mouse' && !wide.matches;
  let hovered = false;
  nav.addEventListener('pointerenter', e => { if (mouse(e)) menu.open = hovered = true; });
  nav.addEventListener('pointerleave', e => { if (mouse(e)) menu.open = hovered = false; });
  menu.addEventListener('click', e => {
    if (wide.matches) return;
    if (e.target.closest('a')) menu.open = false;
    else if (hovered && e.detail && e.target.closest('summary')) e.preventDefault(); // a click must not shut what hover opened
  });
  document.addEventListener('pointerdown', e => { if (!wide.matches && !nav.contains(e.target)) menu.open = false; });
  nav.addEventListener('focusout', e => { if (!wide.matches && !hovered && e.relatedTarget && !nav.contains(e.relatedTarget)) menu.open = false; });
  nav.addEventListener('keydown', e => { if (e.key === 'Escape' && !wide.matches && menu.open) { menu.open = false; $('#menu summary').focus(); } });
  const links = [...document.querySelectorAll('nav li a')], secs = links.map(a => $(a.getAttribute('href')));
  function spy() {
    const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
    let k = secs.findLastIndex(s => s.getBoundingClientRect().top < innerHeight * 0.35);
    if (end) { // the last sections share the screen here: keep the one that was chosen
      const chosen = links.findIndex(a => a.hash === location.hash);
      k = chosen >= k ? chosen : secs.length - 1;
    }
    links.forEach((a, i) => i === Math.max(k, 0) ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  }
  addEventListener('scroll', spy, { passive: true });
  addEventListener('hashchange', spy);

  get('filings.json')().then(async blob => {
    const m = S.read(await blob.text());
    if (m.error) throw new Error(m.error);
    home = { m, blob, name: 'filings.json' }; draw(m, blob, home.name); spy(); toFiling(location.hash);
  }).catch(e => {
    console.error(e); $('#company').textContent = 'Filings not loaded';
    part('overview').replaceChildren(h('p', { class: 'msg bad' }, 'The filings could not be loaded. Check your connection and reload the page.'));
    document.querySelectorAll('#money,#years,#problems,#filings,#open').forEach(s => { s.hidden = true; });
  });
})();
