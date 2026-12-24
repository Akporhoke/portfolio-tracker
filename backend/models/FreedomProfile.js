const mongoose = require('mongoose');

const money = { type: Number, default: 0, min: 0, max: 1e12 };

module.exports = mongoose.model('FreedomProfile', new mongoose.Schema({
    userId: { type: String, required: true, unique: true },
    monthlySpend: { type: Number, required: true, min: 1, max: 1e12 },
    debt: money,
    outsideSavings: money,
    monthlyInvest: money,
    targetYear: { type: Number, min: 2027, max: 2100 },
    rate: { type: Number, default: 0.03, min: 0.01, max: 0.1 },
    lastConfirmedAt: { type: Date, default: Date.now }
}));
