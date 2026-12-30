const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const S = require('../story.js');
const file = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
const main = S.read(file('filings.json'));
const flat = x => x.map(s => typeof s === 'string' ? s : s.v).join('');
const kinds = m => m.problems.map(p => p.kind);

test('main company: figures match the hand-worked plan table', () => {
  const want = { FY2017: [1840000, -310000], FY2018: [9640000, 410000], FY2019: [21470000, 1820000], FY2020: [19830000, -2260000], FY2021: null,
    FY2022: [41290000, 2980000], FY2023: [63800000, 5400000], FY2024: [89100000, 7700000], FY2025: [112460000, 10230000] };
  const got = Object.fromEntries(main.years.map(Y => [Y.label, Y.accounts && [Y.accounts.revenue, Y.accounts.profit]]));
  assert.deepEqual(got, want);
  assert.deepEqual(main.years.filter(Y => Y.accounts?.reading).map(Y => Y.label), ['FY2024']);
  assert.deepEqual(main.years.map(Y => Y.growth === null ? null : +Y.growth.toFixed(1)), [null, 423.9, 122.7, -7.6, null, null, 54.5, 39.7, 26.2]);
});
test('main company: problems, loan, directors', () => {
  assert.deepEqual(kinds(main), ['unit', 'loan', 'missing', 'versions', 'duplicate', 'returns', 'units', 'dates', 'order']);
  assert.equal(main.loans.length, 1);
  assert.ok(main.loans[0].status === 'repaid' && main.loans[0].unclear);
  assert.match(flat(main.problems[1].says), /204 days later than that/);
  assert.ok(!main.years.some(Y => Y.events.some(r => r.kind === 'loan repaid')));
  assert.deepEqual(main.directors, ['Meera Joshi', 'Farah Khan']);
  assert.deepEqual(main.returnsAbsent, ['FY2019', 'FY2020', 'FY2021', 'FY2022', 'FY2024', 'FY2025']);
});
test('second company matches hand-worked answers', () => {
  const m = S.read(file('tests/second-company.json')), want = JSON.parse(file('tests/second-company.expected.json'));
  const got = Object.fromEntries(m.years.map(Y => [Y.label, Y.accounts && { revenue: Y.accounts.revenue, profit: Y.accounts.profit, from: Y.accounts.rec.id,
    reading: Y.accounts.reading, growth: Y.growth === null ? null : +Y.growth.toFixed(1), shown: [S.money(Y.accounts.revenue), S.money(Y.accounts.profit)] }]));
  assert.deepEqual(got, want.years);
  assert.deepEqual(Object.fromEntries(m.years.filter(Y => Y.events.length).map(Y => [Y.label, Y.events.map(r => r.id)])), want.events);
  assert.deepEqual(m.loans.map(l => [l.lender, l.status]), want.loans);
  assert.deepEqual(m.directors, want.directors);
  assert.deepEqual(kinds(m).sort(), want.problems.sort());
  assert.deepEqual(m.returnsAbsent, want.annual_returns_absent);
});
test('money and dates', () => {
  assert.equal(S.money(9999999), '₹1.00 Cr'); assert.equal(S.money(99999), '₹99,999'); assert.equal(S.money(-310000), '-₹3.10 L');
  assert.equal(S.money(12345678900), '₹1,234.57 Cr'); assert.equal(S.money(0), '₹0');
  assert.equal(S.readDate('29/10/2019').iso, '2019-10-29'); assert.equal(S.readDate('10/29/2019').iso, '2019-10-29');
  assert.ok(S.readDate('05/06/2019').unsure); assert.equal(S.readDate('2019-02-31').iso, null);
  assert.equal(S.readYear('1999-00'), 2000); assert.equal(S.readYear('2019-21'), null);
});
test('unit rule flags, and does not change, a year with only one side', () => {
  const acc = (y, revenue, unit) => ({ id: 'x' + y, form: 'Accounts', filed: (y + 1) + '-10-01', financial_year: y + '-' + String(y + 1).slice(2), unit, revenue, profit: 1 });
  const m = S.read(JSON.stringify({ company: 'a', filings: [acc(2019, 5, 'crores'), acc(2020, 6, 'lakhs')] }));
  assert.ok(kinds(m).includes('jump') && !m.years[1].accounts.reading);
});
test('empty, broken and hostile input give an error or a model, never a crash', () => {
  for (const t of ['', '  ', '{', '[]', 'null', '{"filings":[]}', '{"filings":{}}', '{"filings":[null,5,{}]}']) assert.ok(S.read(t).error, t);
  const odd = [null, 1, 'x', [], {}, true, -1], forms = ['Accounts', 'Annual return', 'Incorporation', 'Loan registered', 'Loan repaid', 'Director left', 'Share allotment', 'Mystery'];
  const good = { id: 1, form: 'Incorporation', filed: '2020-01-01', capital_inr: 1, directors: ['A'] };
  for (const form of forms) for (const o of odd)
    assert.ok(!S.read(JSON.stringify({ filings: [good, { id: o, form, filed: o, financial_year: o, unit: o, revenue: o, profit: o, name: o, lender: o, amount_inr: o, directors: o, note: o }] })).error);
});
test('no filing number or company name in the code', () => {
  for (const f of ['story.js', 'app.js']) if (fs.existsSync(path.join(__dirname, '..', f)))
    assert.doesNotMatch(file(f), /S1\d{3}|Tarangini|Sample Bank|Arvind|Farah|Meera/);
});
