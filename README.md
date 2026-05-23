# trmnl-plugin-allowances

A [TRMNL](https://usetrmnl.com) private plugin that turns a Google Sheet into a
family allowance "bank statement" display: each kid's name, current balance,
their last five transactions, and a small running-balance sparkline.

```
┌──────────────────┬──────────────────┬──────────────────┐
│  Alice           │  Bob             │  Carol           │
│  $25.43          │  $42.00          │  $11.50          │
│   ‾‾\___/‾‾\__   │  ___/‾‾‾‾\___    │  ‾‾\____/‾‾‾\    │
│  2026-05-08  Book│  2026-05-08  Allo│  2026-05-08  Allo│
│       -$8.99     │      +$5.00      │      +$5.00      │
│  ...             │  ...             │  ...             │
└──────────────────┴──────────────────┴──────────────────┘
```

The actual ledger lives in your Google Sheet — no real bank, no API keys.
TRMNL polls the sheet's published CSV on its normal refresh schedule.

## How it works

1. You keep one Google Sheet with a `Ledger` tab (one row per transaction) and
   a `Kids` tab (one row per kid).
2. A `Display` tab — built by a single Apps Script custom function — pivots
   that ledger into one row per kid with everything the screen needs:
   current balance, last 5 transactions, and 10 sparkline points (running
   balance, oldest to newest).
3. You publish the `Display` tab as CSV and paste the URL into a TRMNL
   private plugin configured with the Polling strategy.
4. TRMNL re-fetches on each playlist refresh; the Liquid template lays out
   one card per kid.

The number of kids is whatever you list in the `Kids` tab — add or remove
rows freely; the markup adapts.

## Setup

### 1. Set up the Google Sheet

1. Create a new Google Sheet.
2. **Extensions → Apps Script.**
3. Replace the default `Code.gs` contents with [`sheet/setup.gs`](sheet/setup.gs).
4. Save (disk icon), then in the function dropdown pick **`setup`** and click
   **Run**. Grant the permissions it asks for — it only touches this one
   sheet. You may need to click "Advanced → Go to (unsafe)" the first time;
   that warning is shown for any Apps Script not verified by Google.
5. The script creates three tabs:
   - **`Ledger`** — sample rows. Replace with your own transactions.
   - **`Kids`** — sample names. Edit to match your kids.
   - **`Display`** — auto-computed. Don't edit; this is what TRMNL reads.

The ledger format is:

| date         | kid    | description       | amount  |
|--------------|--------|-------------------|---------|
| `2026-04-01` | Alice  | Weekly allowance  |  `5.00` |
| `2026-04-08` | Alice  | Book              | `-8.99` |
| `2026-04-15` | Alice  | Birthday from Gma | `20.00` |

Positive amounts are deposits, negative amounts are withdrawals. Dates are
`yyyy-mm-dd`. The `kid` column must match a name in the `Kids` tab exactly.

### 2. Publish the Display tab

1. **File → Share → Share with others.** Set "General access" to
   **Anyone with the link → Viewer**. (This is required for TRMNL to fetch
   the CSV without authentication. The link is unguessable but treat it as
   semi-public.)
2. Click the **Display** tab to make it active.
3. Look at your browser's address bar. The URL ends with `…/edit?gid=XXXXXXX`.
   Copy that `XXXXXXX` number — that's the Display tab's `gid`.
4. Also grab the spreadsheet ID — the long string between `/d/` and `/edit`
   in the same URL.

Your TRMNL polling URL is:

```
https://docs.google.com/spreadsheets/d/<SPREADSHEET_ID>/export?format=csv&gid=<DISPLAY_GID>
```

You can test it by opening that URL in a browser — it should download a CSV
file with one row per kid.

### 3. Create the TRMNL private plugin

1. In TRMNL, **Plugins → Private Plugin → Add new**.
2. **Strategy:** Polling
3. **Polling URL:** the URL from step 2 above.
4. **Polling Headers:** leave blank.
5. Save the plugin so it can fetch data once; then go to its **Markup**
   editor.
6. For each of the four screen sizes, paste the matching file from
   [`trmnl/`](trmnl/) into the corresponding markup slot:
   - `markup-full.html`            → **Full**
   - `markup-half-horizontal.html` → **Half horizontal**
   - `markup-half-vertical.html`   → **Half vertical**
   - `markup-quadrant.html`        → **Quadrant**
7. Add the plugin to a playlist on your TRMNL.

## Customising

- **Change currency symbol:** search for `$` in the four `markup-*.html` files
  and replace it. The `cur` span in each template is the currency glyph.
- **More or fewer recent transactions:** the `Display` tab carries the last
  5. Change the `5` in `setup.gs` (`ALLOWANCES()` builds the row) and the
  `(0..4)` range in `markup-full.html` to match.
- **Sparkline length:** the `10` in `buildSparkline_` and the `(17..26)` range
  in the templates must match. If you change one, change the other and update
  `DISPLAY_HEADERS` accordingly.
- **Layout:** the templates use plain HTML/CSS inside TRMNL's `screen`/`view`
  wrappers. Edit freely — the live preview in TRMNL's markup editor will show
  changes immediately.

## Why a `Display` tab?

TRMNL's CSV polling gives the Liquid template access to the parsed rows as an
array of arrays, with no real aggregation or grouping support in Liquid.
Doing the pivot inside the spreadsheet means the template stays simple:
loop over kid rows, pull cells by index.

The `ALLOWANCES()` custom function is the only piece of logic — everything
the screen shows is derived from your `Ledger` and `Kids` tabs.

## Privacy

The sheet must be "Anyone with the link → Viewer" for TRMNL to read it
without authentication. The link is long and unguessable, but it isn't a
secret in the strong sense. Don't put bank account numbers, addresses, or
anything genuinely sensitive in this sheet. Allowance balances and a few
purchase descriptions are about the right level.

## Licence

MIT — see [LICENSE](LICENSE).
