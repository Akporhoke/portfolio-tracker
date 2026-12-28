const mongoose = require('mongoose');

// Optional "when did you buy it?" date, kept apart from the Portfolio model
const schema = new mongoose.Schema({
    userId: { type: String, required: true },
    market: { type: String, required: true, enum: ['NGX', 'US'] },
    ticker: { type: String, required: true, uppercase: true, trim: true },
    boughtOn: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }
});
schema.index({ userId: 1, market: 1, ticker: 1 }, { unique: true });

module.exports = mongoose.model('HoldingDate', schema);
