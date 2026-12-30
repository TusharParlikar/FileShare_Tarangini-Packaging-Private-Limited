/* Data logic only: JSON text in, story model out. No page code here.
   Runs in the browser (window.Story) and in Node (require).
   Sentences are arrays of plain strings and {v: text, r: record index} values;
   the page turns each value into a link to its source filing. */
(function (root) {
  'use strict';

  const UNITS = { rupee: 1, thousand: 1e3, lakh: 1e5, crore: 1e7 };
  const FAR = 20;   // this many times away from a nearby year looks wrong
  const NEAR = 5;   // a different unit must land within this many times of both sides
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // ---------- formatting ----------
  function inr(n) { // exact rupees, Indian grouping
    return (n < 0 ? '-' : '') + '₹' + Math.abs(n).toLocaleString('en-IN');
  }
  function money(n) { // ₹18.40 L, ₹2.15 Cr
    const a = Math.abs(n), sign = n < 0 ? '-' : '';
    const two = x => x.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    if (a < 1e5) return inr(n);
    if (Math.round(a / 1e3) >= 1e4) return sign + '₹' + two(Math.round(a / 1e5) / 100) + ' Cr';
    return sign + '₹' + two(Math.round(a / 1e3) / 100) + ' L';
  }
  function showDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return d + ' ' + MONTHS[m - 1] + ' ' + y;
  }
  const fy = y => 'FY' + y;
  function list(items, max = 8) { // "a, b and c", works on strings and values, returns an array
    const cut = items.length > max ? [...items.slice(0, max), (items.length - max) + ' more'] : items;
    return cut.flatMap((x, i) => i === 0 ? [x] : [i === cut.length - 1 ? ' and ' : ', ', x]);
  }
  const plural = (n, one, many) => n.toLocaleString('en-IN') + ' ' + (n === 1 ? one : many || one + 's');

  // ---------- reading single fields ----------
  function readDate(text) {
    if (typeof text !== 'string') return { iso: null };
    let y, m, d, unsure = false, iso = false, t = text.trim(), p;
    if ((p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t))) { [y, m, d] = p.slice(1).map(Number); iso = true; }
    else if ((p = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(t))) {
      [d, m, y] = p.slice(1).map(Number);
      if (m > 12) [d, m] = [m, d];                       // can only be month first
      else unsure = d <= 12 && d !== m;                  // could be either: read day first, and say so
    } else return { iso: null };
    const real = new Date(Date.UTC(y, m - 1, d));
    if (y < 1900 || y > 2100 || real.getUTCMonth() !== m - 1 || real.getUTCDate() !== d) return { iso: null };
    return { iso: real.toISOString().slice(0, 10), restyled: !iso, unsure };
  }
  function readYear(text) { // "2023-24" -> 2024
    const p = typeof text === 'string' && /^(\d{4})-(\d{2}|\d{4})$/.exec(text.trim());
    if (!p) return null;
    const end = Number(p[1]) + 1;
    return end >= 1901 && end <= 2100 && String(end).endsWith(p[2]) ? end : null;
  }
  const yearOfDate = iso => Number(iso.slice(0, 4)) + (Number(iso.slice(5, 7)) >= 4 ? 1 : 0);
  function readUnit(text) {
    const u = typeof text === 'string' ? text.trim().toLowerCase().replace(/s$/, '') : '';
    return Object.hasOwn(UNITS, u) ? u : null;
  }
  const isNum = x => typeof x === 'number' && Number.isFinite(x);
  const isText = x => typeof x === 'string' && x.trim() !== '';

  // ---------- step 1: check every record ----------
  function readRecord(raw, i) {
    const r = { i, raw, issues: [], used: true };
    const drop = why => { r.used = false; r.issues.push(why); return r; };
    r.id = raw && (isText(raw.id) || isNum(raw.id)) ? String(raw.id) : 'No number';
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return drop('it is not a filing record');
    if (!isText(raw.form)) return drop('it has no form name');
    r.form = raw.form.trim();
    r.kind = r.form.toLowerCase();
    if (r.id === 'No number') r.issues.push('it has no filing number');
    Object.assign(r, readDate(raw.filed));
    r.dateText = raw.filed === undefined || raw.filed === null ? '' : String(raw.filed);
    if (!r.iso) r.issues.push(r.dateText ? 'the filed date "' + r.dateText + '" cannot be read' : 'it has no filed date');
    r.fy = readYear(raw.financial_year);
    const badYear = raw.financial_year !== null && raw.financial_year !== undefined && !r.fy;
    if (r.kind === 'accounts') {
      if (!r.fy) return drop('its financial year is missing or cannot be read');
      r.unit = readUnit(raw.unit);
      if (!r.unit) return drop(isText(raw.unit) ? 'its unit "' + raw.unit + '" is not one we know' : 'it does not give a unit');
      const amount = (key, ok) => {
        if (ok) return Math.round(raw[key] * UNITS[r.unit]);
        r.issues.push('its ' + key + ' is missing or is not a valid number');
        return null;
      };
      r.revenue = amount('revenue', isNum(raw.revenue) && raw.revenue >= 0);
      r.profit = amount('profit', isNum(raw.profit));
      if (r.revenue === null && r.profit === null) return drop('so neither figure can be used');
      return r;
    }
    if (badYear) r.issues.push('its financial year "' + String(raw.financial_year) + '" cannot be read');
    const need = (key, ok) => { if (ok) return raw[key]; r.issues.push('its ' + key.replace('_inr', '').replace('_', ' ') + ' is missing or not valid'); return null; };
    if (r.kind === 'incorporation') {
      r.capital = need('capital_inr', isNum(raw.capital_inr) && raw.capital_inr >= 0);
      r.directors = need('directors', Array.isArray(raw.directors) && raw.directors.every(isText)) || [];
    } else if (r.kind === 'share allotment') {
      r.shares = need('shares', isNum(raw.shares) && raw.shares > 0);
      r.amount = need('raised_inr', isNum(raw.raised_inr) && raw.raised_inr >= 0);
    } else if (r.kind === 'loan registered' || r.kind === 'loan repaid') {
      r.lender = need('lender', isText(raw.lender));
      r.amount = need('amount_inr', isNum(raw.amount_inr) && raw.amount_inr > 0);
    } else if (r.kind === 'director left' || r.kind === 'director joined') {
      r.name = need('name', isText(raw.name));
    } else if (r.kind === 'annual return') {
      r.shareholders = need('shareholders', Number.isInteger(raw.shareholders) && raw.shareholders >= 0);
      if (!r.fy) return drop('its financial year is missing or cannot be read');
    }
    return r;
  }

  const val = (text, r) => ({ v: text, r: r.i });
  const idOf = r => val(r.id, r);
  const filedOn = r => r.iso ? 'filed ' + showDate(r.iso) : 'with no readable filed date';
  const asStated = (r, key) => key + ' ' + r.raw[key] + ' ' + r.raw.unit;

  function read(text) {
    if (typeof text !== 'string' || !text.trim()) return { error: 'This file is empty. There is nothing in it to read.' };
    let data;
    try { data = JSON.parse(text); } catch { return { error: 'This file is not valid JSON, so it cannot be read. It may be cut short or have a typing mistake in it.' }; }
    if (!data || typeof data !== 'object' || !Array.isArray(data.filings)) return { error: 'This file has no "filings" list, so there is no story to tell from it.' };
    if (!data.filings.length) return { error: 'This file has a "filings" list, but the list is empty.' };
    const records = data.filings.map(readRecord);
    if (!records.some(r => r.used)) return { error: 'None of the ' + plural(records.length, 'record') + ' in this file can be used.' };
    return build(data, records);
  }

  // ---------- steps 2 and 3: find problems, build years ----------
  function build(data, records) {
    const problems = [];
    // status: reading = we changed how a figure is read, open = cannot be settled, tidy = handled, no doubt left
    const add = (kind, status, title, says, did, why) => problems.push({ kind, status, title, says, did, why });

    // the same record twice
    const seen = new Map();
    for (const r of records.filter(r => r.used)) {
      const same = Object.keys(r.raw).sort().map(k => [k, k === 'filed' && r.iso ? r.iso : r.raw[k]]);
      const key = JSON.stringify(same);
      if (seen.has(key)) { r.used = false; r.copyOf = seen.get(key); (r.copyOf.copies ||= []).push(r); } else seen.set(key, r);
    }
    for (const r of seen.values()) if (r.copies) {
      const texts = [...new Set([r, ...r.copies].map(c => c.dateText))];
      add('duplicate', 'tidy', 'Filing ' + r.id + ' appears ' + (r.copies.length === 1 ? 'twice' : r.copies.length + 1 + ' times'),
        [idOf(r), ' (' + r.form + (r.fy ? ', ' + fy(r.fy) : '') + ') is listed ' + (r.copies.length + 1) + ' times with the same details.',
          ...(texts.length > 1 ? [' Only the way the date is written differs: ' + list(texts).join('') + '.'] : [])],
        ['Counted it once. ' + (r.copies.length === 1 ? 'Both records stay' : 'Every record stays') + ' in the filings list.'],
        ['Every detail matches' + (texts.length > 1 ? ', and the dates are the same day' : '') + ', so this is one filing repeated.']);
    }
    const used = records.filter(r => r.used);

    // one number on different filings
    const byId = Map.groupBy(used.filter(r => r.id !== 'No number'), r => r.id);
    for (const [id, rs] of byId) if (rs.length > 1)
      add('sameid', 'open', 'Number ' + id + ' is used for ' + rs.length + ' different filings',
        ['The details differ: ', ...list(rs.map(r => val(r.form + (r.iso ? ', filed ' + showDate(r.iso) : ''), r))), '.'],
        ['Kept them all as separate filings.'], ['The details do not match, so we cannot treat them as one filing repeated.']);

    // choose one set of accounts per year
    const accounts = new Map();
    for (const [y, rs] of Map.groupBy(used.filter(r => r.kind === 'accounts'), r => r.fy)) {
      const late = (a, b) => (b.iso || '').localeCompare(a.iso || '');
      const revised = rs.filter(r => /revis/i.test(String(r.raw.note || ''))).sort(late);
      const pick = revised[0] || [...rs].sort(late)[0];
      accounts.set(y, { rec: pick, revenue: pick.revenue, profit: pick.profit, reading: false });
      if (rs.length > 1) {
        rs.forEach(r => { if (r !== pick) r.replacedBy = pick; });
        const line = r => [idOf(r), ' (' + filedOn(r) + (r === pick && revised.length ? ', marked "' + r.raw.note + '"' : '') + ') gives revenue of ' +
          (r.revenue === null ? 'no usable figure' : money(r.revenue)) + ' and profit of ' + (r.profit === null ? 'no usable figure' : money(r.profit)) + '. '];
        add('versions', revised.length ? 'tidy' : 'open', fy(y) + ' has ' + rs.length + ' sets of accounts',
          rs.slice(0, 5).flatMap(line).concat(rs.length > 5 ? [(rs.length - 5) + ' more are in the filings list.'] : []),
          ['Used ', idOf(pick), revised.length ? ', the revised filing.' : ', the one filed last.'],
          [revised.length ? 'A revised filing replaces the earlier one. The earlier figures stay in the filings list.'
            : 'Neither is marked as revised, so using the last one is our choice, not something the file states.']);
      }
    }

    // units: compare each year with the nearest years that have revenue
    const accYears = [...accounts.keys()].sort((a, b) => a - b);
    const withRev = accYears.filter(y => accounts.get(y).revenue > 0);
    const gapTimes = (a, b) => Math.max(a / b, b / a);
    const fixes = [];
    withRev.forEach((y, k) => {
      const a = accounts.get(y), before = withRev[k - 1], after = withRev[k + 1];
      if (!before || !after) return;
      const sides = [accounts.get(before).revenue, accounts.get(after).revenue];
      const allLow = sides.every(s => s / a.revenue >= FAR), allHigh = sides.every(s => a.revenue / s >= FAR);
      if (!allLow && !allHigh) return;
      // units are 100 times apart, so at most one can fit
      const unit = Object.keys(UNITS).find(u => u !== a.rec.unit && sides.every(s => gapTimes(a.rec.raw.revenue * UNITS[u], s) <= NEAR));
      if (unit) fixes.push({ y, a, before, after, unit });
    });
    for (const { y, a, before, after, unit } of fixes) {
      const stated = a.revenue;
      const conv = k => a[k] === null ? null : Math.round(a.rec.raw[k] * UNITS[unit]);
      a.revenue = conv('revenue'); a.profit = conv('profit'); a.reading = true; a.unit = unit + 's'; a.stated = stated;
      a.rec.readAs = unit + 's';
      const b = accounts.get(before), c = accounts.get(after);
      a.why = () => ['Revenue was ', val(money(b.revenue), b.rec), ' in ' + fy(before) + ' and ', val(money(c.revenue), c.rec), ' in ' + fy(after) + '. ',
        'Read as ' + unit + 's, ' + fy(y) + ' fits between those years. Read as ' + a.rec.raw.unit + ', it would be ' + money(stated) +
        ', at least ' + Math.floor(Math.min(gapTimes(stated, b.revenue), gapTimes(stated, c.revenue))) + ' times ' + (stated < b.revenue ? 'smaller' : 'larger') + ' than either.'];
    }
    for (const { y, a, unit } of fixes)
      add('unit', 'reading', fy(y) + ' looks like it was filed in the wrong unit',
        [idOf(a.rec), ' gives ' + asStated(a.rec, 'revenue') + (a.profit === null ? '' : ' and ' + asStated(a.rec, 'profit')) + '.'],
        ['Read ' + (a.profit === null ? 'it' : 'both') + ' as ' + unit + 's: revenue ', val(money(a.revenue), a.rec), ...(a.profit === null ? [] : [', profit ', val(money(a.profit), a.rec)]),
          '. This is our reading, not what the filing says, and it is marked wherever it appears.'], a.why());
    // still far apart after that: say so, change nothing
    withRev.forEach((y, k) => {
      if (!k) return;
      const p = withRev[k - 1], a = accounts.get(y), b = accounts.get(p), t = gapTimes(a.revenue, b.revenue);
      if (t >= FAR) add('jump', 'open', 'Revenue changes about ' + Math.round(t) + ' times between ' + fy(p) + ' and ' + fy(y),
        [val(money(b.revenue), b.rec), ' in ' + fy(p) + ', then ', val(money(a.revenue), a.rec), ' in ' + fy(y) + '.'],
        ['Changed nothing. Both figures are shown as filed.'], ['It could be a real change or a wrong unit. The years around it do not settle which.']);
    });

    // loans: match each repayment to a registration by lender and amount
    const loans = [], loanKey = r => String(r.lender).toLowerCase().trim() + '|' + r.amount;
    const byDate = (a, b) => (a.iso || '9').localeCompare(b.iso || '9') || a.i - b.i;
    for (const r of used.filter(r => r.kind === 'loan registered').sort(byDate)) loans.push({ rec: r, lender: r.lender, amount: r.amount, status: 'open' });
    for (const r of used.filter(r => r.kind === 'loan repaid').sort(byDate)) {
      const match = loans.filter(l => !l.paid && l.rec && r.lender && r.amount && loanKey(l.rec) === loanKey(r));
      const good = match.find(l => !(r.iso && l.rec.iso) || l.rec.iso <= r.iso);
      const l = good || match[0];
      if (!l) {
        loans.push({ rec: null, paid: r, lender: r.lender, amount: r.amount, status: 'repaid' });
        add('loan', 'open', 'A loan repayment has no matching loan', [idOf(r), ' says a loan was repaid, but no loan with the same lender and amount is registered in this file.'],
          ['Showed the repayment and did not add a loan.'], ['The registration may be missing from this file, or the details may differ.']);
        continue;
      }
      l.paid = r; l.status = 'repaid';
      if (good) continue;
      l.unclear = true; r.dateUnclear = true;
      const days = Math.round((Date.parse(l.rec.iso) - Date.parse(r.iso)) / 864e5);
      add('loan', 'open', 'The ' + r.lender + ' loan is repaid, but the repayment date is unclear',
        [idOf(r), ' says the ' + money(r.amount) + ' loan was repaid and is dated ' + showDate(r.iso) + '. ', idOf(l.rec), ' registered that loan on ' + showDate(l.rec.iso) + ', ' + plural(days, 'day') + ' later than that.'],
        ['Showed the loan as repaid, with the date unclear. The repayment is kept out of the yearly order.'],
        ['A repayment should be filed after the loan is registered, so at least one of the two dates looks wrong. The file does not say which, and we have not guessed.']);
    }

    // directors
    const board = new Map(), hasStart = used.some(r => r.kind === 'incorporation' && r.directors.length);
    for (const r of used.filter(r => r.kind === 'incorporation' || /^director (left|joined)$/.test(r.kind)).sort(byDate)) {
      if (r.kind === 'incorporation') r.directors.forEach(n => board.set(n.trim(), r));
      else if (r.name && r.kind === 'director joined') board.set(r.name.trim(), r);
      else if (r.name && !board.delete(r.name.trim()) && hasStart)
        add('director', 'open', 'A director left who was not listed as joining', [idOf(r), ' says ' + r.name + ' left. No earlier filing here shows them as a director.'],
          ['Showed the exit as filed.'], ['The filing that appointed them may be missing from this file.']);
    }

    // place events in years
    const events = new Map(), unplaced = [];
    for (const r of used) {
      if (r.kind === 'accounts') continue;
      const y = r.dateUnclear ? null : r.fy || (r.iso ? yearOfDate(r.iso) : null);
      if (!y) { unplaced.push(r); continue; }
      r.placed = y;
      if (!events.has(y)) events.set(y, []);
      events.get(y).push(r);
    }
    events.forEach(rs => rs.sort(byDate));

    // build the years, gaps included
    const known = [...accYears, ...events.keys()], first = Math.min(...known), last = Math.max(...known);
    const years = [];
    const begun = used.find(r => r.kind === 'incorporation' && r.iso);
    let prev = null, everProfit = false, topRev = 0, topProfit = 0;
    if (known.length) for (let y = first; y <= last; y++) {
      const a = accounts.get(y) || null;
      const Y = { y, label: fy(y), accounts: a, events: events.get(y) || [], tags: [], growth: null, missing: !a && y > accYears[0] && y < accYears.at(-1) };
      if (a) {
        a.partYear = !!begun && yearOfDate(begun.iso) === y && !begun.iso.endsWith('-04-01');
        const p = prev && prev.accounts;
        if (p && prev.y === y - 1 && p.revenue > 0 && a.revenue !== null) Y.growth = (a.revenue / p.revenue - 1) * 100;
        if (p && a.profit !== null && p.profit !== null) {
          if (p.profit >= 0 && a.profit < 0) Y.tags.push(['down', 'Fell into a loss']);
          if (p.profit < 0 && a.profit > 0) Y.tags.push(['up', everProfit ? 'Back in profit' : 'First profit']);
        }
        if (Y.growth !== null && Y.growth < 0) Y.tags.push(['down', 'Revenue fell']);
        if (p) for (const [name, now, top] of [['Revenue', a.revenue, topRev], ['Profit', a.profit, topProfit]]) {
          const step = [1e10, 1e9, 1e8, 1e7].find(s => now >= s && top < s);
          if (step) Y.tags.push(['mark', name + ' above ₹' + (step / 1e7).toLocaleString('en-IN') + ' Cr']);
        }
        if (a.profit > 0) everProfit = true;
        topRev = Math.max(topRev, a.revenue || 0); topProfit = Math.max(topProfit, a.profit || 0);
        Y.prev = prev; prev = Y;
      }
      years.push(Y);
    }

    // years with nothing filed
    const gaps = years.filter(Y => Y.missing);
    if (gaps.length) add('missing', 'open', 'No accounts for ' + list(gaps.map(Y => Y.label), 6).join(''),
      ['This file has accounts from ' + fy(accYears[0]) + ' to ' + fy(accYears.at(-1)) + ', but no usable accounts for ' + list(gaps.map(Y => Y.label), 20).join('') + '.'],
      ['Left ' + (gaps.length === 1 ? 'a gap' : 'gaps') + ' in the charts and the story. No growth rate is given across a gap.'],
      ['Any figure we put there would be a guess. The accounts may exist outside this file.']);

    // tidying that touches many records
    const inUnits = Map.groupBy(records.filter(r => r.kind === 'accounts' && r.unit), r => r.raw.unit.trim().toLowerCase());
    if (inUnits.size > 1) add('units', 'tidy', 'Accounts are filed in different units',
      ['Units used: ' + list([...inUnits.keys()]).join('') + '.'],
      ['Turned every amount into rupees, then showed it in lakhs (L) or crores (Cr). Exact rupees are in the filings list.'],
      ['Years can only be compared in the same unit. 1 crore is 100 lakhs.']);
    const restyled = records.filter(r => r.restyled), unsure = restyled.filter(r => r.unsure);
    if (restyled.length) add('dates', unsure.length ? 'open' : 'tidy', plural(restyled.length, 'date') + ' written in a different style',
      list(restyled.map(r => val(r.id + ' says "' + r.dateText + '"', r)), 5).concat('. The usual style in this file is year-month-day.'),
      ['Read ' + (restyled.length === 1 ? 'it' : 'them') + ' as ', ...list(restyled.map(r => showDate(r.iso)), 5), '. The original text stays in the filings list.'],
      [unsure.length ? 'Day and month could be swapped in ' + list(unsure.map(r => '"' + r.dateText + '"'), 5).join('') + '. We read the day first, as is usual in India.'
        : 'Only one reading gives a real date, because there is no month above 12.']);
    let lastIso = '';
    const early = records.filter(r => { if (!r.iso) return false; const e = r.iso < lastIso; if (!e) lastIso = r.iso; return e; });
    if (early.length) add('order', 'tidy', 'Records are not in date order',
      [...list(early.map(r => val(r.id + ' (' + showDate(r.iso) + ')', r)), 5), (early.length === 1 ? ' comes' : ' come') + ' after a filing with a later date.'],
      ['Used the filed dates, not the order of the list. The filings list below keeps the original order.'], ['The order of the list is not a reliable guide to what happened first.']);
    const returns = new Set(used.filter(r => r.kind === 'annual return').map(r => r.fy));
    const noReturn = accYears.length ? years.filter(Y => Y.y >= accYears[0] && Y.y <= accYears.at(-1) && !returns.has(Y.y)) : [];
    if (noReturn.length) add('returns', 'open', 'Annual returns are not in this file for ' + plural(noReturn.length, 'year'),
      ['There is no annual return here for ' + list(noReturn.map(Y => Y.label), 20).join('') + '.'],
      ['Gave shareholder numbers only for years that have a return.'], ['This file may be incomplete. It does not show whether the returns were filed.']);
    const hurried = used.filter(r => r.kind === 'accounts' && r.iso && r.iso <= r.fy + '-03-31');
    for (const r of hurried) add('early', 'open', fy(r.fy) + ' accounts are dated before the year ended',
      [idOf(r), ' covers the year to 31 Mar ' + r.fy + ' but is dated ' + showDate(r.iso) + '.'], ['Used the figures as filed.'], ['The date or the year may be wrong. The file does not say which.']);

    const bad = records.filter(r => r.issues.length && !r.copyOf);
    for (const r of bad) add('record', r.used ? 'open' : 'left', (r.used ? 'Part of record ' : 'Record ') + (r.i + 1) + (r.used ? ' cannot be read' : ' was left out'),
      [val(r.id === 'No number' ? 'Record ' + (r.i + 1) : r.id, r), ': ' + r.issues.join('; ') + '.'],
      [r.used ? 'Used the parts that can be read.' : 'Left the whole record out of the story. It stays in the filings list.'],
      [r.used ? 'We do not guess what the rest was meant to say.' : 'Using it would mean guessing what was meant.']);
    if (!isText(data.company)) add('company', 'open', 'The company name is missing', ['The file does not give a usable company name.'], ['Used "Unnamed company".'], ['We do not make up a name.']);

    // most important first; sort is stable
    const rank = ['unit', 'loan', 'missing', 'versions', 'jump', 'company', 'record', 'sameid', 'duplicate', 'early', 'director', 'returns', 'units', 'dates', 'order'];
    problems.sort((a, b) => rank.indexOf(a.kind) - rank.indexOf(b.kind));

    return {
      company: isText(data.company) ? data.company.trim() : 'Unnamed company',
      note: isText(data.note) ? data.note.trim() : '',
      records, years, problems, loans, unplaced, directors: [...board.keys()], board,
      used, returnsAbsent: noReturn.map(Y => Y.label)
    };
  }

  root.Story = { read, money, inr, showDate, fy, list, plural, readDate, readYear };
  if (typeof module !== 'undefined') module.exports = root.Story;
})(typeof window !== 'undefined' ? window : globalThis);
