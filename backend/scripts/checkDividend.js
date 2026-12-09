/**
 * backend/scripts/checkDividend.js
 *
 * Read-only check of one stock. Makes NO Kobo requests.
 *
 * Usage (run from backend/):
 *   node scripts/checkDividend.js OKOMUOIL
 *   node scripts/checkDividend.js ZENITHBANK NGX
 */
require('dotenv').config();
const mongoose = require('mongoose');
const Stock = require('../models/Stock');
const Dividend = require('../models/Dividend');
const DividendSyncState = require('../models/DividendSyncState');

(async () => {
  const symbol = (process.argv[2] || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const market = (process.argv[3] || 'NGX').toUpperCase();
  if (!symbol) throw new Error('Usage: node scripts/checkDividend.js SYMBOL [NGX|US]');
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set');

  await mongoose.connect(process.env.MONGODB_URI);

  const stock = await Stock.findOne({ ticker: symbol, market }).lean();
  console.log(`\n${symbol} (${market})`);
  console.log('In Stock directory:', stock ? `yes (active: ${stock.active})` : 'NO');

  if (!stock) {
    const similar = await Stock.find({ ticker: new RegExp('^' + symbol.slice(0, 4), 'i') })
      .select('ticker market active -_id').limit(10).lean();
    console.log('Similar tickers in Stock:', similar.length ? JSON.stringify(similar) : 'none');
  }

  const state = await DividendSyncState.findOne({ symbol, market }).lean();
  console.log('Sync state:', state
    ? `${state.status || 'unknown'}, last success ${state.lastSuccessAt || 'never'}, next check ${state.nextCheckAt || 'n/a'}`
    : 'never synced');

  const rows = await Dividend.find({ symbol, market })
    .sort({ exDividendDate: -1 })
    .select('exDividendDate recordDate paymentDate dividendPerShare dividendType financialPeriod -_id')
    .limit(10).lean();

  console.log(`Saved dividend records: ${rows.length ? '(newest first, up to 10)' : 'none'}`);
  rows.forEach((r) =>
    console.log(`  ex ${r.exDividendDate || '-'} | record ${r.recordDate || '-'} | pay ${r.paymentDate || '-'} | ${r.dividendPerShare ?? '-'} | ${r.dividendType || ''} ${r.financialPeriod || ''}`));

  await mongoose.disconnect();
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});