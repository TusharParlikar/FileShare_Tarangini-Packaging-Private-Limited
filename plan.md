# Plan: Tarangini Packaging, a company's story

## Context
FileSure's take-home asks for one page that turns 19 raw filing records into a story a business owner understands in a minute, and that is open about the problems in the data. Readers are CAs, lawyers and business owners. The deadline is Friday 1 January, 11:59 pm India time.

**First step after approval:** save this as `plan.md` in the project. A box is ticked only after its test passes.

## What the data says (worked out by hand, to be checked by separate code)

| Year | Revenue | Profit | Source | Note |
|---|---|---|---|---|
| FY2017 | ₹18.40 L | -₹3.10 L | S1014 | Filed in rupees; company began in July 2016, so not a full year |
| FY2018 | ₹96.40 L | ₹4.10 L | S1042 | First profit |
| FY2019 | ₹2.15 Cr | ₹18.20 L | S1081 | Filing appears twice, counted once |
| FY2020 | ₹1.98 Cr | -₹22.60 L | S1129 | Revenue down 7.6%, loss; filed 12 Jan 2021 |
| FY2021 | gap | gap | none | No accounts in the file |
| FY2022 | ₹4.13 Cr | ₹29.80 L | S1171 | Revised filing used; original said ₹4.03 Cr and ₹31.50 L |
| FY2023 | ₹6.38 Cr | ₹54.00 L | S1204 | Up 54.5%; filed in crores |
| FY2024 | ₹8.91 Cr | ₹77.00 L | S1239 | **Our reading**; filing says lakhs |
| FY2025 | ₹11.25 Cr | ₹1.02 Cr | S1266 | Up 26.2% on our FY2024 reading |

Other events: incorporation (₹1.00 L capital, 2 directors), 15,000 shares for ₹45.00 L, ₹1.20 Cr Sample Bank loan, Arvind Rao left and Farah Khan joined (both filed 2 Dec 2020), shareholders 2 in FY2018 and 5 in FY2023.

## Problems and the general rule for each

| Problem | Rule | What we do |
|---|---|---|
| FY2024 unit | Revenue is at least 20 times away from the years on **both** sides, and another known unit fits both | Use the unit that fits and label it "Our reading" everywhere. With only one side to compare, flag it and do not change it |
| S1081 twice | Every field matches once dates are read | Count once, show both records |
| FY2022 twice | Several accounts for one year | Use the one marked Revised, show both. If none is marked, use the latest filed and say so |
| Loan dates | Repayment is filed before the same lender and amount is registered | Say "Repaid, date unclear" (filed 204 days before registration). Keep it out of the year-by-year order |
| FY2021 missing | Year absent between first and last accounts | Leave a gap; no growth rate across it |
| Mixed units | More than one unit used | Convert to rupees, then show L or Cr |
| Mixed date styles | Date is not YYYY-MM-DD | Show the original text and our reading. Flag it if day and month could be swapped |
| Records out of date order | A filed date is earlier than the one before it | Sort by date and say so |
| Annual returns absent (FY2019 to FY2022, FY2024, FY2025) | Year has no annual return | Say "not in this file", never "not filed" |

Every problem card has three parts: **What the filing says / What we did / Why**.

## Decisions to check
1. **FY2020 accounts are not called late.** They were filed in January 2021, but as I recall, AGM deadlines were extended that year because of Covid. The page states the date only.
2. **Dates are filing dates.** The page says "filed 2 Dec 2020", not "left on 2 Dec 2020". Events with no financial year go in the year of their filing date, and the page says so.
3. **Rounding.** Amounts show two decimals (₹2.147 Cr shows as ₹2.15 Cr). Exact rupees appear in the filings table, and the page explains this.
4. **`tests/second-company.json` does not exist yet.** I will write it with different problems and work out its answers by hand before running the code on it.
5. **Local only for now.** I will create a local git repository and commit, but not push or publish until you say so.
6. **Your screenshot** stays out of git unless you want it public.

## Files
- `index.html`, `style.css`
- `story.js`: data logic only, no page code. Runs in the browser and in Node
- `app.js`: draws the page and handles opening files
- `filings.json`: never edited
- `examples/`: `empty.json`, `broken.json`, `partly-bad.json`, `very-long.json`
- `tests/`: `story.test.js` (Node's built-in runner), `second-company.json`, `second-company.expected.json`, `check_page.py` (Python and Playwright, both already installed)
- `README.md`: short; how to run it and how the parts connect

Flow: JSON text → check records → find problems → build years and events → draw page.

## Checklist

### 1. Data logic (before any design)
- [x] Git repository uses your identity; no AI attribution
- [x] `filings.json` checksum recorded and unchanged at the end
- [x] All amounts converted to rupees, then shown as L or Cr
- [x] Accounts placed in the year they describe
- [x] FY2021 is a gap, with nothing estimated
- [x] Every rule in the table above works, with no filing number or company name in the code
- [x] FY2024 read as crores and marked as our reading
- [x] Loan shown as repaid, date conflict stated, no date guessed
- [x] Second company matches its hand-worked answers

### 2. Page
- [x] Company bar with initials, name and "made-up company" note; no logo, CIN or status
- [x] "On this page" menu: Overview, Revenue and profit, Year by year, Problems found, All filings, Open another file. Folds up on phones
- [x] Overview tells the story in under a minute, with key amounts highlighted
- [x] White cards of label and value rows; purple values link to the source filing
- [x] Years written as FY2025 everywhere
- [x] Revenue and profit charts: columns on wide screens, rows on phones; losses below zero, gap visible, FY2024 marked
- [x] Year-by-year story with important events and turning points highlighted
- [x] Problem cards with the three parts
- [x] Notes on units, rounding and date styles, so no change is silent
- [x] Download gives the original JSON, byte for byte
- [x] Wording is consistent and no two statements contradict

### 3. Open another file
- [x] File picker plus four example buttons
- [x] Empty or broken file: clear message, current story stays
- [x] Partly bad file: good records used, each skipped record listed with its reason
- [x] Very long file: page stays quick, filings table shows 50 rows at a time, long names wrap
- [x] File text is shown as plain text, so it cannot run code
- [x] Button to return to the original company

### 4. Final checks
- [x] Separate Python code recomputes every figure from `filings.json` and compares it with the page
- [x] Phone (360, 390), tablet (768) and laptop (1366) tested; no sideways scrolling; 14px body text on phones
- [x] Screenshots at each size looked at, not only tested
- [x] Keyboard: every control reachable, focus visible, skip link works
- [x] Text contrast at least 4.5 to 1
- [x] Full read-through for contradictions
- [x] Running on localhost and link given to you

### Corrections after the first version
- [x] All filings is a drop-down, closed at first; purple values open it at the right row
- [x] On tablet and phone the menu is a drop-down: hover with a mouse, tap with a finger

### 5. For you to send (assessment requirements)
- [ ] Put online on a free host; I can help once you approve
- [x] Public GitHub repository
- [ ] Full, unedited AI chats exported as Markdown into `ai-chats/`, including this one. The brief says not to have the AI write them out
- [ ] Video, about 5 minutes. I will keep a true list of what I got wrong, for the "what the AI got wrong" part

## How to verify
1. `node --test tests/story.test.js` checks the data logic and the second company.
2. `python -m http.server 8000`, then open `http://localhost:8000`.
3. `python tests/check_page.py` compares figures, tests sizes, keyboard, contrast and all four examples, and saves screenshots for review.
