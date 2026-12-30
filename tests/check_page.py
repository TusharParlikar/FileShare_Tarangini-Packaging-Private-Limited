"""Opens the real page in Chrome and checks it. Shares no code with story.js.
Needs: pip install playwright, and Chrome. It starts its own local server.
Runs its parts side by side. To run some of them: python tests/check_page.py figures files"""
import functools, hashlib, http.server, json, re, subprocess, sys, threading, time
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.stdout.reconfigure(encoding='utf-8')
ROOT = Path(__file__).resolve().parent.parent
PARTS = ['figures', 'phone-360', 'phone-390', 'tablet-768', 'laptop-1366', 'files', 'keyboard']
SHOTS = ROOT / 'tests' / 'screenshots'; SHOTS.mkdir(exist_ok=True)
fails = []
if len(sys.argv) != 2:  # run each part in its own process, then add up
    began, todo = time.time(), sys.argv[1:] or PARTS
    def run(n):
        j = subprocess.run([sys.executable, __file__, n], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding='utf-8', errors='replace')
        return n, j.stdout, j.returncode
    with ThreadPoolExecutor(4) as pool: outs = list(pool.map(run, todo))  # at most four browsers at once
    for n, out, code in outs: print(f'== {n}: ' + (f"{out.count('ok    ')} passed" if not code else 'FAILED\n' + '\n'.join(l for l in out.splitlines() if not l.startswith('ok '))))
    print(f"{sum(o.count('ok    ') for _, o, _ in outs)} checks passed in {time.time() - began:.0f} seconds")
    sys.exit(any(c for *_, c in outs))
PART = sys.argv[1]
assert PART in PARTS, PARTS
class Server(http.server.ThreadingHTTPServer): request_queue_size = 64
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = Server(('127.0.0.1', 0), functools.partial(Quiet, directory=str(ROOT)))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{server.server_port}/'
def check(name, ok, info=''):
    print(('ok    ' if ok else 'FAIL  ') + name + ('' if ok else f'  -> {info}'))
    if not ok: fails.append(name)

raw = (ROOT / 'filings.json').read_bytes()
# ---- made-up files to open: empty, broken, partly bad, very long ----
def filing(id, form, filed, fy=None, **more): return {'id': id, 'form': form, 'filed': filed, 'financial_year': fy, **more}
def accounts(id, filed, fy, unit, revenue, profit): return filing(id, 'Accounts', filed, fy, unit=unit, revenue=revenue, profit=profit)
partly = [
    filing('P1', 'Incorporation', '2019-06-10', directors=['Kavya Nair', 'Imran Sheikh'], capital_inr=200000),
    accounts('P2', '2020-11-05', '2019-20', 'lakhs', 32.5, -2.4), 'this is not a record',
    accounts('P3', '2021-10-20', '2020-21', 'bags', 41, 1.5), accounts('P4', '2022-10-18', '2021-22', 'lakhs', 'sixty', 3.9),
    filing('P5', 'Loan registered', '2022-13-45', lender='Example Bank', amount_inr=1500000),
    {'form': 'Annual return', 'filed': '2022-11-20', 'financial_year': '2021-22', 'shareholders': 3},
    accounts('P7', '2023-10-21', '2022-23', 'lakhs', 88.2, 7.1), {'id': 'P8', 'filed': '2023-12-01'},
    filing('P9', 'Director joined', '2024-02-14', name='<img src=x onerror=alert(1)>')]
long = [filing('L0', 'Incorporation', '1965-05-03', directors=['Asha Verma', 'Rohan Das'], capital_inr=500000)]
for i, y in enumerate(range(1966, 2026)):
    fy = f'{y - 1}-{y % 100:02}'
    if i % 15 != 7: long.append(accounts(f'A{y}', f'{y}-10-07', fy, 'lakhs', round(12.48 * 1.1 ** i, 2), round((-1 if i % 9 == 5 else 1) * 1.1 ** i, 2)))
    long.append(filing(f'R{y}', 'Annual return', f'{y}-11-07', fy, shareholders=8 + i))
    for m in range(1, 8): long += [filing(f'J{y}{m}', 'Director joined', f'{y}-{m:02}-10', name=f'Director {y} {m}'), filing(f'E{y}{m}', 'Director left', f'{y}-{m:02}-11', name=f'Director {y} {m}')]
    if i % 5 == 0: long += [filing(f'G{y}', 'Loan registered', f'{y}-08-01', lender=f'Bank {y}', amount_inr=1000000 + i), filing(f'H{y}', 'Loan repaid', f'{y}-12-01', lender=f'Bank {y}', amount_inr=1000000 + i)]
def sample(name, body): return {'name': name + '.json', 'mimeType': 'application/json', 'buffer': body if isinstance(body, bytes) else json.dumps(body).encode()}
SAMPLES = {'empty': sample('empty', b''), 'broken': sample('broken', raw[:900]),
    'partly-bad': sample('partly-bad', {'company': 'Half Good Traders Private Limited', 'filings': partly}),
    'very-long': sample('very-long', {'company': 'The Extraordinarily Long And Carefully Worded Name Of A Packaging, Printing, Logistics, Warehousing And General Trading Company Of Northern And Western India (Formerly Known By Another Equally Long Name) Private Limited', 'filings': long})}
assert len(long) > 900

# ---- figures worked out again, straight from filings.json ----
F = json.loads(raw, parse_float=D, parse_int=D)['filings']
X = {'rupees': D(1), 'lakhs': D(100000), 'crores': D(10000000)}
def group(n):
    s = str(n); head, tail = s[:-3], s[-3:]
    while head: tail = head[-2:] + ',' + tail; head = head[:-2]
    return tail
def show(r):
    a = abs(r); sign = '-' if r < 0 else ''
    if a < 100000: return sign + '₹' + group(int(a))
    div, u = (X['crores'], 'Cr') if a >= X['crores'] else (X['lakhs'], 'L')
    return f"{sign}₹{(a / div).quantize(D('0.01'), ROUND_HALF_UP)} {u}"
exact = lambda r: ('-' if r < 0 else '') + '₹' + group(int(abs(r)))
years, allowed = {}, set()
for f in F:
    if f['form'] == 'Accounts':
        fy = 'FY' + str(int(f['financial_year'][:4]) + 1)
        unit = 'crores' if fy == 'FY2024' else f['unit']          # the agreed reading
        years[fy] = (f['revenue'] * X[unit], f['profit'] * X[unit])  # a later filing (Revised) replaces the earlier one
        for v in (*years[fy], f['revenue'] * X[f['unit']]): allowed |= {show(v), show(abs(v)), exact(v)}
    for k in ('capital_inr', 'raised_inr', 'amount_inr'):
        if k in f: allowed |= {show(f[k]), exact(f[k])}
allowed |= {'₹300', '₹1 Cr', '₹10 Cr', '₹1'}  # price per share 45,00,000 / 15,000; milestones; "under ₹1 lakh"
pct = lambda a, b: f"{abs((b / a - 1) * 100).quantize(D('0.1'), ROUND_HALF_UP)}%"
R = {y: v[0] for y, v in years.items()}
pcts = {pct(R['FY2019'], R['FY2020']), pct(R['FY2022'], R['FY2023']), pct(R['FY2023'], R['FY2024']), pct(R['FY2024'], R['FY2025']),
        f"{(years['FY2025'][1] / R['FY2025'] * 100).quantize(D('0.1'), ROUND_HALF_UP)}%"}

CONTRAST = """() => { const c=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 const rgb=s=>{c.clearRect(0,0,1,1);c.fillStyle=s;c.fillRect(0,0,1,1);return [...c.getImageData(0,0,1,1).data]};
 const lum=p=>{const f=p.slice(0,3).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return .2126*f[0]+.7152*f[1]+.0722*f[2]};
 const bad=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;
 while(n=w.nextNode()){if(!n.data.trim())continue;const e=n.parentElement;if(['SCRIPT','NOSCRIPT','STYLE'].includes(e.tagName)||!e.checkVisibility())continue;
  let b=e,bg=[255,255,255,255];while(b){const x=rgb(getComputedStyle(b).backgroundColor);if(x[3]>0){bg=x;break}b=b.parentElement}
  const a=lum(rgb(getComputedStyle(e).color)),z=lum(bg),k=(Math.max(a,z)+.05)/(Math.min(a,z)+.05);if(k<4.5)bad.push([n.data.slice(0,40),k.toFixed(2)])}
 return bad }"""
OVER = "() => (document.querySelector('#filings details').open = true, [document.documentElement.scrollWidth - document.documentElement.clientWidth, [...document.querySelectorAll('body *')].filter(e=>e.checkVisibility()&&!e.matches('.skip,thead,thead *')&&(e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<-1)).slice(0,5).map(e=>e.tagName+'.'+e.className+':'+e.textContent.slice(0,30))])"
LABELS = """() => { const r=[...document.querySelectorAll('.chart .num,.chart .yr')].filter(e=>e.checkVisibility()).map(e=>{const g=document.createRange();g.selectNodeContents(e);const b=g.getBoundingClientRect();return [e.textContent,b.left,b.top,b.right,b.bottom]});
 const hit=[];for(let i=0;i<r.length;i++)for(let j=i+1;j<r.length;j++){const a=r[i],b=r[j];if(a[1]<b[3]&&b[1]<a[3]&&a[2]<b[4]&&b[2]<a[4])hit.push(a[0]+' / '+b[0])}return hit }"""

with sync_playwright() as p:
    br = p.chromium.launch(channel='chrome')
    def page(w, h, **k):
        g = br.new_context(viewport={'width': w, 'height': h}, accept_downloads=True, **k).new_page()
        g.set_default_timeout(8000); g.errors = []; g.on('pageerror', lambda e: g.errors.append(str(e))); g.on('dialog', lambda d: (g.errors.append('dialog'), d.dismiss()))
        g.goto(URL); g.wait_for_selector('#f-0', state='attached'); g.evaluate("document.querySelector('#filings details').open = true"); return g

    if PART == 'figures':
        g = page(1366, 768)
        check('filings.json is unchanged', hashlib.sha256(raw).hexdigest() == (ROOT / 'tests/filings.sha256').read_text().split()[0])
        for n, key in enumerate(('revenue', 'profit')):
            got = g.locator('.chart').nth(n).locator('li').evaluate_all("ls=>ls.map(l=>[l.querySelector('.yr').textContent,l.querySelector('.num').textContent])")
            want = [[f'FY{y}' + ('*' if y == 2024 else ''), show(years[f'FY{y}'][n]) if f'FY{y}' in years else 'No accounts'] for y in range(2017, 2026)]
            check(f'{key} chart matches filings.json', got == want, got)
            sizes = g.locator('.chart').nth(n).locator('li:not(.gap)').evaluate_all("ls=>ls.map(l=>l.querySelector('.bar-m').getBoundingClientRect().height)")
            v = [float(abs(years[y][n])) for y in sorted(years)]
            check(f'{key} chart is tall enough to read', max(sizes) > 120, sizes)
            check(f'{key} bar heights are in proportion', all(abs(a / max(sizes) - max(b / max(v), 2 / max(sizes))) < .01 for a, b in zip(sizes, v)), sizes)
        for y, (rev, pro) in years.items():
            t = g.locator('.year', has=g.locator('h3', has_text=y)).locator('.say').inner_text()
            check(f'{y} story figures', show(rev) in t and ('loss of ' if pro < 0 else 'profit of ') + show(abs(pro)) in t, t)
        text = g.inner_text('body')
        check('no raw links, stray commas or empty values in the text', not re.search(r'http|,,| ,|undefined|null|NaN|\[object', text), re.findall(r'.{20}(?:http|,,| ,|undefined|null|NaN|\[object).{20}', text)[:4])
        seen = set(re.findall(r'-?₹[\d,]+(?:\.\d+)?(?: (?:L|Cr)\b)?', text))
        check(f'all {len(seen)} different rupee figures on the page trace to filings.json', seen <= allowed, seen - allowed)
        seen = set(re.findall(r'[\d.]+%', text))
        check(f'all {len(seen)} percentages are right', seen == pcts, seen ^ pcts)
        check('no raw financial_year style outside the filings list', not re.search(r'20\d\d-\d\d\b', re.sub(r'(?s)\nAll filings\n.*?Open another file', '', text).replace('write 2024-25', '').replace('2019-10-29', '')), 'found')
        for i, f in enumerate(F):
            t = g.inner_text(f'#f-{i}')
            check(f"row {i} {f['id']} shows the original text", f['id'] in t and f['filed'] in t and all(str(v) in t for k, v in f.items() if k in ('revenue', 'profit', 'unit', 'name', 'lender', 'shares')), t)
        with g.expect_download() as d: g.click('#download')
        check('download is the original, byte for byte', Path(d.value.path()).read_bytes() == raw and d.value.suggested_filename == 'filings.json')
        g.reload(); g.wait_for_selector('#f-0', state='attached')
        check('filings list starts folded', not g.is_visible('#f-0'))
        g.click('#filings summary'); check('filings list opens on click', g.is_visible('#f-0')); g.click('#filings summary')
        g.locator('.year a.val', has_text='₹8.91 Cr').first.click()
        check('a purple value opens the folded list', g.is_visible('#f-17'))
        check('a purple value moves to its filing', g.evaluate("document.activeElement.innerText").startswith('S1239') or 'S1239' in g.evaluate("document.activeElement.innerText"))
        links = g.evaluate("[...document.querySelectorAll('main a[href^=\"#\"]')].filter(a=>!document.getElementById(a.hash.slice(1))).length")
        check('every link on the page has a target', links == 0, links)

        # each accounts value links to the right filing
        bad = g.evaluate("[...document.querySelectorAll('.chart li:not(.gap)')].map(l=>[l.querySelector('.yr').textContent.replace('*',''),document.querySelector(l.querySelector('a').hash).innerText])")
        check('chart values link to a filing of that year', all(y in t for y, t in bad), bad)

    # ---- sizes ----
    for name, w, h, touch in (('phone-360', 360, 740, True), ('phone-390', 390, 844, True), ('tablet-768', 768, 1024, True), ('laptop-1366', 1366, 768, False)):
        if name != PART: continue
        q = page(w, h, has_touch=touch, is_mobile=touch)
        if w < 1000:
            link, y = q.locator('nav li a').first, q.evaluate("document.querySelector('#overview').getBoundingClientRect().top")
            check(f'{name}: menu starts closed', not link.is_visible())
            q.tap('nav summary'); check(f'{name}: menu opens on tap', link.is_visible())
            check(f'{name}: menu does not push the page down', y == q.evaluate("document.querySelector('#overview').getBoundingClientRect().top"))
            o = q.evaluate(OVER); check(f'{name}: open menu fits the screen', o[0] <= 0 and not o[1], o)
            q.screenshot(path=SHOTS / f'{name}-menu.png')
            q.tap('nav summary'); check(f'{name}: menu closes on a second tap', not link.is_visible())
            q.tap('nav summary'); q.tap('header .name'); check(f'{name}: menu closes on a tap outside', not link.is_visible())
            u = page(w, h); link = u.locator('nav li a').first
            u.hover('nav summary'); check(f'{name}: menu opens on hover', link.is_visible())
            u.click('nav summary'); check(f'{name}: a click does not shut the hovered menu', link.is_visible())
            u.hover('nav li a >> nth=3'); check(f'{name}: menu stays open while choosing', link.is_visible())
            u.click('nav li a >> nth=3'); check(f'{name}: choosing goes there and closes the menu', not link.is_visible() and u.evaluate('location.hash') == '#problems')
            u.hover('nav summary'); u.hover('header .name'); check(f'{name}: menu closes when the mouse leaves', not link.is_visible())
        o = q.evaluate(OVER); check(f'{name}: nothing scrolls sideways', o[0] <= 0 and not o[1], o)
        check(f'{name}: chart labels do not overlap', not q.evaluate(LABELS), q.evaluate(LABELS))
        if w < 500: check(f'{name}: body text is 14px', q.evaluate("getComputedStyle(document.body).fontSize") == '14px')
        check(f'{name}: contrast at least 4.5 to 1', not q.evaluate(CONTRAST), q.evaluate(CONTRAST)[:5])
        small = q.evaluate("[...document.querySelectorAll('button,.bar .btn,summary')].filter(e=>e.checkVisibility()&&e.getBoundingClientRect().height<40).length")
        check(f'{name}: buttons are at least 40px tall', small == 0, small)
        q.screenshot(path=SHOTS / f'{name}.png', full_page=True); q.screenshot(path=SHOTS / f'{name}-top.png')
        q.set_input_files('#file', SAMPLES['broken']); q.wait_for_selector('#result .bad')
        check(f'{name}: error message is on screen', q.evaluate("(b=>b.top>=0&&b.bottom<=innerHeight)(document.querySelector('#result .bad').getBoundingClientRect())"))
        for ex in ('partly-bad', 'very-long'):
            q.set_input_files('#file', SAMPLES[ex]); q.wait_for_selector('#away:not([hidden])'); q.wait_for_function(f"document.querySelector('#away').textContent.includes('{ex}')")
            check(f'{name}: {ex} opens at the top', q.evaluate('scrollY') == 0, q.evaluate('scrollY'))
            o = q.evaluate(OVER); check(f'{name}: {ex} does not scroll sideways', o[0] <= 0 and not o[1], o)
            if w in (390, 1366): q.screenshot(path=SHOTS / f'{name}-{ex}.png', full_page=True)
        check(f'{name}: no script errors', not q.errors, q.errors)

    if PART == 'files':
        g = page(1366, 768)
        # ---- opening files ----
        before = g.inner_text('[data-part=years]')
        for ex, words in (('empty', 'empty'), ('broken', 'not valid JSON')):
            g.set_input_files('#file', SAMPLES[ex]); g.wait_for_selector('#result .bad')
            check(f'{ex} file: clear message, story kept', words in g.inner_text('#result') and g.inner_text('[data-part=years]') == before, g.inner_text('#result'))
        g.set_input_files('#file', SAMPLES['partly-bad']); g.wait_for_selector('#away:not([hidden])')
        t = g.inner_text('#problems')
        check('partly bad: good records used', '₹88.20 L' in g.inner_text('#money') and '₹32.50 L' in g.inner_text('#money'))
        check('partly bad: bad records explained', all(s in t for s in ('"bags" is not one we know', 'not a filing record', 'has no form name', 'no filing number', '"2022-13-45" cannot be read', 'revenue is missing')), t)
        check('file text cannot become HTML', g.locator('main img').count() == 0 and '<img src=x' in g.inner_text('#years') and not g.errors, g.errors)
        g.click('#away button'); check('back to the first company', g.inner_text('[data-part=years]') == before and g.locator('#away').is_hidden())
        ms = g.evaluate("t=>{const a=performance.now();Story.read(t);return performance.now()-a}", SAMPLES['very-long']['buffer'].decode())
        check(f'very long: read in under half a second ({ms:.0f} ms)', ms < 500)
        g.set_input_files('#file', SAMPLES['very-long']); g.wait_for_selector('#away:not([hidden])')
        check('very long: 50 filings first', g.locator('#filings tbody tr').count() == 50)
        g.click('#filings summary'); g.click('#filings .more button'); check('very long: 50 more on request', g.locator('#filings tbody tr').count() == 100)
        g.set_input_files('#file', ROOT / 'tests/second-company.json'); g.wait_for_function("document.querySelector('#company').textContent.startsWith('Neelgiri')")
        want = json.loads((ROOT / 'tests/second-company.expected.json').read_text('utf-8'))['years']
        for y, v in want.items():
            t = g.locator('.year', has=g.locator('h3', has_text=y)).inner_text()
            ok = 'not known' in t if v is None else all(s.lstrip('-') in t for s in v['shown']) and (('Our reading' in t) == v['reading'])
            check(f'second company on the page: {y}', ok, t)
        (SHOTS / 'second.txt').write_text(g.inner_text('main'), 'utf-8')
        check('laptop: no script errors', not g.errors, g.errors)

    if PART == 'keyboard':
        # ---- keyboard ----
        k = page(1366, 768); k.evaluate("document.querySelector('#filings details').open = false")
        for i, a in enumerate(k.locator('nav li a').all_inner_texts()):
            k.click(f'nav li a >> nth={i}'); k.wait_for_timeout(900)
            check(f'menu highlights {a} when chosen', k.inner_text('nav [aria-current]') == a, k.inner_text('nav [aria-current]'))
        k = page(1366, 768); seen, unseen = [], []
        k.keyboard.press('Tab'); check('first Tab stop is the skip link', k.evaluate("document.activeElement.className") == 'skip' and k.evaluate("document.activeElement.getBoundingClientRect().left") >= 0)
        k.keyboard.press('Enter'); check('skip link moves to the story', k.evaluate("document.activeElement.id") == 'overview')
        k.reload(); k.wait_for_selector('#f-0', state='attached'); k.evaluate("history.replaceState(null,'','/')"); k.mouse.click(700, 5)
        total = k.evaluate("[...document.querySelectorAll('a[href],button,input,summary')].filter(e=>e.checkVisibility()).length")
        for _ in range(total + 5):
            k.keyboard.press('Tab')
            i = k.evaluate("(()=>{const e=document.activeElement;if(e===document.body)return null;const s=getComputedStyle(e);window.__s??=new Set();window.__s.add(e);return [s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2, e.outerHTML.slice(0,80)]})()")
            if i and not i[0]: unseen.append(i[1])
        n = k.evaluate("[...document.querySelectorAll('a[href],button,input,summary')].filter(e=>e.checkVisibility()&&!window.__s.has(e)).map(e=>e.outerHTML.slice(0,80))")
        check(f'all {total} controls reached with Tab', not n, n); check('focus is always visible', not unseen, unseen[:3])
        m = page(390, 844); m.focus('summary'); m.keyboard.press('Enter'); check('phone menu opens from the keyboard', m.locator('nav li a').first.is_visible()); m.keyboard.press('Escape'); check('Escape closes the phone menu', not m.locator('nav li a').first.is_visible())
        (SHOTS / 'main.txt').write_text(m.inner_text('main'), 'utf-8')
    br.close()
print(f'\n{len(fails)} failed' if fails else '\nEverything passed'); sys.exit(bool(fails))
