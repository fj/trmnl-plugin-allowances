/**
 * Allowances — Google Sheet setup for the TRMNL Allowances plugin.
 *
 * Run setup() once from the Apps Script editor. It creates three tabs:
 *
 *   Ledger   — you maintain this. One row per transaction.
 *              Columns: date (yyyy-mm-dd), kid, description, amount.
 *              Positive amounts are deposits (allowance, gifts, refunds);
 *              negative amounts are withdrawals (purchases).
 *
 *   Kids     — you maintain this. One row per kid (just a name). The order
 *              of names sets the order on the TRMNL display.
 *
 *   Display  — auto-computed. One row per kid, with current balance, the
 *              last 5 transactions, and 10 sparkline points (running
 *              balance, oldest → newest). This is the tab TRMNL polls
 *              as a CSV.
 *
 * After running setup(), share the spreadsheet "Anyone with the link → Viewer"
 * and use this URL pattern in your TRMNL plugin's Polling URL field:
 *
 *   https://docs.google.com/spreadsheets/d/<SHEET_ID>/export?format=csv&gid=<DISPLAY_GID>
 *
 * The Display tab's gid is shown in the browser's address bar when that tab
 * is active (the trailing ?gid=...).
 */

const DISPLAY_HEADERS = [
  'name', 'balance',
  't1_date', 't1_desc', 't1_amount',
  't2_date', 't2_desc', 't2_amount',
  't3_date', 't3_desc', 't3_amount',
  't4_date', 't4_desc', 't4_amount',
  't5_date', 't5_desc', 't5_amount',
  's1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10',
];

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  setupLedger_(ss);
  setupKids_(ss);
  setupDisplay_(ss);

  const sheet1 = ss.getSheetByName('Sheet1');
  if (sheet1 && ss.getSheets().length > 1) ss.deleteSheet(sheet1);

  ss.setActiveSheet(ss.getSheetByName('Ledger'));

  SpreadsheetApp.getUi().alert(
    'Allowances setup complete.\n\n' +
    'Next steps:\n' +
    '  1. Edit the Kids tab with your kids’ names.\n' +
    '  2. Replace the example rows in Ledger with your transactions.\n' +
    '  3. File → Share → share with "Anyone with the link → Viewer".\n' +
    '  4. Open the Display tab and copy the gid=... value from the URL bar.\n' +
    '  5. In TRMNL, create a Private Plugin with Strategy=Polling and URL:\n' +
    '       https://docs.google.com/spreadsheets/d/<SHEET_ID>/export?format=csv&gid=<DISPLAY_GID>'
  );
}

function setupLedger_(ss) {
  const sheet = ss.getSheetByName('Ledger') || ss.insertSheet('Ledger');
  sheet.clear();
  sheet.getRange(1, 1, 1, 4)
    .setValues([['date', 'kid', 'description', 'amount']])
    .setFontWeight('bold');

  const tz = ss.getSpreadsheetTimeZone();
  const today = new Date();
  const day = (offsetDays) => {
    const d = new Date(today.getTime() + offsetDays * 86400000);
    return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  };

  sheet.getRange(2, 1, 6, 4).setValues([
    [day(-21), 'Alice', 'Weekly allowance',  5.00],
    [day(-21), 'Bob',   'Weekly allowance',  5.00],
    [day(-14), 'Alice', 'Weekly allowance',  5.00],
    [day(-14), 'Bob',   'Weekly allowance',  5.00],
    [day(-7),  'Alice', 'Book',             -8.99],
    [day(-7),  'Bob',   'Weekly allowance',  5.00],
  ]);

  sheet.getRange('A:A').setNumberFormat('yyyy-mm-dd');
  sheet.getRange('D:D').setNumberFormat('0.00');
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, 4);
}

function setupKids_(ss) {
  const sheet = ss.getSheetByName('Kids') || ss.insertSheet('Kids');
  sheet.clear();
  sheet.getRange(1, 1).setValue('name').setFontWeight('bold');
  sheet.getRange(2, 1, 3, 1).setValues([['Alice'], ['Bob'], ['Carol']]);
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, 1);
}

function setupDisplay_(ss) {
  const sheet = ss.getSheetByName('Display') || ss.insertSheet('Display');
  sheet.clear();
  sheet.getRange(1, 1, 1, DISPLAY_HEADERS.length)
    .setValues([DISPLAY_HEADERS])
    .setFontWeight('bold');
  sheet.getRange(2, 1).setValue('=ALLOWANCES()');
  sheet.setFrozenRows(1);
}

/**
 * Custom spreadsheet function. Returns a 2D array, one row per kid listed
 * in the Kids tab, in the order they appear there. Cell A2 of the Display
 * tab calls this; everything else flows from there.
 *
 * Columns match DISPLAY_HEADERS:
 *   name, balance,
 *   t1_date, t1_desc, t1_amount, ... t5_date, t5_desc, t5_amount,
 *   s1, s2, ..., s10  (running balance oldest → newest)
 *
 * @customfunction
 */
function ALLOWANCES() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const ledger = ss.getSheetByName('Ledger');
  const kids = ss.getSheetByName('Kids');
  if (!ledger || !kids) return [['Run setup() first.']];

  const tz = ss.getSpreadsheetTimeZone();
  const fmtDate = (v) => {
    if (v instanceof Date) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
    const s = String(v == null ? '' : v).trim();
    return s;
  };

  const kidRows = kids.getRange(2, 1, Math.max(kids.getLastRow() - 1, 0), 1).getValues();
  const kidNames = kidRows.map((r) => String(r[0] || '').trim()).filter(Boolean);

  const ledgerRows = ledger.getRange(2, 1, Math.max(ledger.getLastRow() - 1, 0), 4).getValues();
  const transactions = ledgerRows
    .map((r, i) => ({
      date: fmtDate(r[0]),
      kid: String(r[1] || '').trim(),
      description: String(r[2] || '').trim(),
      amount: Number(r[3]) || 0,
      rowIndex: i, // tie-breaker so multiple txs on the same date keep sheet order
    }))
    .filter((t) => t.date && t.kid);

  const out = [];
  for (const name of kidNames) {
    const txns = transactions
      .filter((t) => t.kid === name)
      .sort((a, b) => {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return b.rowIndex - a.rowIndex;
      });

    const balance = round2_(txns.reduce((s, t) => s + t.amount, 0));

    const row = [name, balance.toFixed(2)];
    for (let i = 0; i < 5; i++) {
      const t = txns[i];
      row.push(t ? t.date : '');
      row.push(t ? t.description : '');
      row.push(t ? round2_(t.amount).toFixed(2) : '');
    }

    const sparkline = buildSparkline_(balance, txns);
    for (const v of sparkline) row.push(v);

    out.push(row);
  }

  if (out.length === 0) return [['Add at least one name to the Kids tab.']];
  return out;
}

/**
 * Returns 10 numbers: running balance, oldest → newest.
 *   sparkline[9] = current balance
 *   sparkline[8] = balance just before the most recent transaction
 *   ...
 * If fewer than 10 transactions exist, leading positions are padded with the
 * earliest known balance (so the line starts flat).
 */
function buildSparkline_(balance, txnsDescending) {
  const recent = txnsDescending.slice(0, 10); // newest first
  let bal = balance;
  const afterTxNewestFirst = [];
  for (let i = 0; i < recent.length; i++) {
    afterTxNewestFirst.push(bal);
    bal = round2_(bal - recent[i].amount); // undo this tx to get prior balance
  }
  const chronological = afterTxNewestFirst.slice().reverse();

  if (chronological.length === 0) {
    return [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }
  const pad = chronological[0];
  while (chronological.length < 10) chronological.unshift(pad);
  return chronological.map(round2_);
}

function round2_(n) {
  return Math.round(n * 100) / 100;
}
