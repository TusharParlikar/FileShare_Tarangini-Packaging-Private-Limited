# A company's story from its filings

One web page that turns a company's official filings into a story a business owner can understand in about a minute. It is written for business owners, chartered accountants (CAs) and lawyers.

A raw list of filings is hard to read, and it can hide mistakes: the wrong unit, repeated records, missing years, dates that cannot both be right. This page tells the story year by year, and for every problem it shows what the filing says, what we did and why.

The company, Tarangini Packaging Private Limited, and all its figures are made up.

## Run it

You need Python 3, or any other static file server. There is nothing to install or build.

```
python -m http.server 8000
```

Open http://localhost:8000. Opening `index.html` directly from the folder will not work, because browsers do not let a page opened that way load `filings.json`.

## Features

### The story
- **Overview:** a headline, the main events in short points, and two cards of key facts such as revenue, profit margin, directors, loan and shareholders.
- **Revenue and profit charts:** columns on wide screens and rows on phones. Losses go below zero, years without accounts stay as gaps, and figures we read differently from the filing are striped.
- **Year by year:** each year's result and events. Coloured edges and labels mark turning points and milestones, such as "Fell into a loss" or "Revenue above ₹10 Cr".
- **Problems found:** one card for each problem, marked Our reading, Open question, Left out or Handled.
- **All filings:** a drop-down list of every record in its original order and wording, with exact rupees beside it.
- **Links to the source:** clicking a purple value opens the filing it came from.
- **Download:** saves the original JSON file, byte for byte.

### Opening another file
- Choose your own JSON file. It is read in the browser and is not uploaded.
- Or try the empty, broken, partly bad and very long examples.
- A file that cannot be read shows a message, and the current story stays. A button brings back the first company.
- Long files show part of each list first, with a button for more. Files over 5 MB are refused.

### On every screen
- On tablets and phones, the "On this page" menu is a drop-down. It opens on hover with a mouse and on tap with a finger. Escape closes it.
- Everything works from the keyboard, with a visible focus outline and a link that skips to the story.
- Body text is 14px on phones, and nothing scrolls sideways.

## How it works

```mermaid
flowchart LR
  A[filings.json or a chosen file] --> B[story.js: check each record]
  B --> C[story.js: find problems]
  C --> D[story.js: build the years]
  D --> E[app.js: draw the page]
  B -- cannot be read --> F[app.js: show a message, keep the current story]
```

*How a file becomes a story.*

| File | What it does |
|---|---|
| `filings.json` | The original data. It is never edited |
| `story.js` | All the data rules, with no page code, so they can be tested alone |
| `app.js` | Draws the page, opens files, runs the menu and links |
| `index.html`, `style.css` | Page structure and design |
| `examples/` | The four example files |
| `tests/` | Data tests, page checks and a second company |
| `plan.md` | The approved plan, with a box ticked for each tested requirement |

### One example, from input to result
1. Filing S1239 gives FY2024 revenue as 8.91 lakhs.
2. The nearest years are ₹6.38 Cr (FY2023) and ₹11.25 Cr (FY2025). Both are over 70 times larger.
3. Read as crores, 8.91 fits between them.
4. The page shows ₹8.91 Cr, marks it "Our reading" and adds a card explaining the change. The filings list still shows the original 8.91 lakhs.

## Data rules

Problems are found by general rules, never by filing number or company name.

| What the rule finds | What the page does |
|---|---|
| Revenue at least 20 times away from the years on both sides, where another unit fits within 5 times of both | Uses the unit that fits and marks it as our reading |
| A jump of 20 times or more that the first rule cannot settle | Flags it and changes nothing |
| The same record listed twice | Counts it once |
| One filing number on different filings | Keeps them all and flags the number |
| Several sets of accounts for one year | Uses the one marked "Revised", or else the last one filed, and says which |
| Loan repayment dated before the loan was registered | Shows the loan as repaid with the date unclear, outside the yearly order |
| Loan repayment with no matching loan | Shows the repayment and flags it |
| Director who left but was never listed as joining | Shows the exit and flags it |
| No accounts for a year between other accounts | Leaves a gap and gives no growth rate across it |
| No annual return for a year | Says it is not in this file, not that it was never filed |
| Accounts dated before their year ended | Uses the figures and flags the date |
| Different units: rupees, thousands, lakhs or crores | Converts to rupees, then shows L or Cr |
| Dates in another style | Reads them and shows the original text. If day and month could be swapped, reads the day first and says so |
| Records out of date order | Uses the filed dates |
| Records that are partly or wholly unreadable | Uses the readable parts, or leaves the record out and gives the reason |
| Missing company name | Shows "Unnamed company" |

Other choices:
- Accounts go in the year they describe. FY2025 means the year ended 31 March 2025.
- An event with no financial year goes in the year of its filed date.
- Amounts are rounded to two decimals on the page. Exact rupees are in the filings list.

## Workflows

### Reading the story
1. Start with the overview.
2. Look at the charts, then the years.
3. Click a purple value to see its filing.
4. Read "Problems found" to see what is uncertain.

### Telling another company's story
1. Prepare a JSON file with a `company` name and a `filings` list, laid out like the download.
2. Choose it under "Open another file".
3. Check "Problems found" for anything left out.

Accounts need `form`, `filed`, `financial_year` (such as `2024-25`), `unit`, `revenue` and `profit`. The other forms the page understands are Incorporation, Annual return, Share allotment, Loan registered, Loan repaid, Director joined and Director left. Any other form is listed by name.

### Changing a data rule
1. Work out the expected answer by hand and add it to `tests/`.
2. Change `story.js`.
3. Run both sets of tests.
4. Look at the page as well. During the build, tests once passed while every chart bar was flat.

## Tests

```
node --test tests/story.test.js
python tests/check_page.py
```

- **Data tests** (Node 21 or later) check the rules on both companies, plus bad input. The answers in `tests/second-company.expected.json` were worked out by hand before the code was run on that file.
- **Page checks** (`pip install playwright`, and Chrome) recalculate every figure from `filings.json` in separate Python code and compare it with the page. They also cover two phone sizes, a tablet and a laptop, keyboard use, text contrast, the menu and opening files. They start their own server and save screenshots in `tests/screenshots/`.
- To run only some page checks, name them: `python tests/check_page.py figures files`.

`tests/filings.sha256` holds a fingerprint of `filings.json`, so any edit to the data fails the checks.

## Limits
- The unit rule needs a trusted year on both sides. The first year, the last year, or two wrong years in a row are only flagged.
- The dates are filing dates, which can be later than the event itself.
- A gap means the record is not in this file. It does not prove that nothing was filed.
- The page does not judge whether a filing was late.
- It needs a recent browser, because it uses newer JavaScript such as `Map.groupBy`. It has been tested only in Chrome.
- This is not legal or financial advice.
