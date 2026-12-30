# A company's story from its filings

One page that turns a made-up company's filings into a year-by-year story, and explains every problem found in the data.

## Run it
    python -m http.server 8000
Then open http://localhost:8000. There is nothing to install or build.

## How the parts connect
`filings.json` → `story.js` checks each record, finds problems and builds the years → `app.js` draws the page → `style.css` styles it.

- `story.js` holds all the data rules and no page code, so it can be tested on its own.
- Problems are found by general rules, never by filing number or company name.
- `examples/` has the empty, broken, partly bad and very long files used at the bottom of the page.

## One example, from input to result
S1239 gives FY2024 revenue as 8.91 lakhs. FY2023 is ₹6.38 Cr and FY2025 is ₹11.25 Cr, so 8.91 lakhs is over 70 times smaller than both. Read as crores it fits, so the page shows ₹8.91 Cr, marks it "Our reading" and explains why.

A limit of this rule: it needs a trusted year on both sides. With only one, or with two wrong years in a row, the page flags the jump and changes nothing.

## Tests
    node --test tests/story.test.js
    python tests/check_page.py
The first tests the rules, including a second company with answers worked out by hand. The second opens the page in Chrome, recalculates every figure separately from `filings.json`, and checks screen sizes, keyboard use, contrast and bad files. It needs `pip install playwright` and Chrome.
