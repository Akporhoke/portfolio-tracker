/* ============================================
   GAZE — DIVIDEND DATA FOR THE MARKET CALENDAR
   Load BEFORE market-calendar.js
   Reads only from Gaze's own API: /api/dividends
   Filters run in the browser on the month already loaded,
   so they never limit which stocks the calendar covers.
   ============================================ */

(function () {
    'use strict';

    const pad = (n) => String(n).padStart(2, '0');

    const esc = (s) =>
        String(s == null ? '' : s)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');

    function apiBase() {
        return (typeof API_BASE !== 'undefined') ? API_BASE : '/api';
    }

    function fmtDate(key) {
        if (!key) return null;
        const [y, m, d] = key.split('-').map(Number);
        return new Date(y, m - 1, d).toLocaleDateString('en-GB',
            { day: 'numeric', month: 'short', year: 'numeric' });
    }

    function fmtAmount(rec) {
        if (rec.dividendPerShare == null) return 'Amount not reported';
        const n = Number(rec.dividendPerShare);
        if (!Number.isFinite(n)) return 'Amount not reported';
        const sign = rec.currency === 'USD' ? '$' : '₦';
        return `${sign}${n.toLocaleString('en-US',
            { minimumFractionDigits: 2, maximumFractionDigits: 4 })} per share`;
    }

    function typeLabel(t) {
        if (t === 'interim') return 'Interim dividend';
        if (t === 'final') return 'Final dividend';
        return 'Dividend';
    }

    function flag(market) {
        return market === 'US' ? '🇺🇸' : '🇳🇬';
    }

    const EVENT_LABELS = {
        'ex-dividend': 'Ex-dividend date',
        record: 'Record date',
        payment: 'Payment date'
    };

    /* ---------- Filters (browser only) ---------- */

    const FILTER_DEFAULTS = { market: 'ALL', event: 'ALL', type: 'ALL', q: '', min: '' };
    const ALLOWED = {
        market: ['ALL', 'NGX', 'US'],
        event: ['ALL', 'ex-dividend', 'record', 'payment'],
        type: ['ALL', 'interim', 'final', 'unknown']
    };
    const filters = { ...FILTER_DEFAULTS };

    function setFilter(name, value) {
        if (ALLOWED[name]) {
            if (ALLOWED[name].includes(value)) filters[name] = value;
        } else if (name === 'q') {
            filters.q = String(value || '').slice(0, 40);
        } else if (name === 'min') {
            const v = String(value || '').trim();
            filters.min = (v === '' || (/^\d*\.?\d*$/.test(v) && v.length <= 10)) ? v : filters.min;
        }
    }

    function resetFilters() {
        Object.assign(filters, FILTER_DEFAULTS);
    }

    function filtersActive() {
        return Object.keys(FILTER_DEFAULTS).some((k) => filters[k] !== FILTER_DEFAULTS[k]);
    }

    function matches(e) {
        if (filters.market !== 'ALL' && (e.market || 'NGX') !== filters.market) return false;
        if (filters.event !== 'ALL' && e.eventType !== filters.event) return false;
        if (filters.type !== 'ALL' && (e.dividendType || 'unknown') !== filters.type) return false;

        if (filters.min !== '') {
            const min = Number(filters.min);
            if (Number.isFinite(min) && min > 0) {
                const amt = Number(e.dividendPerShare);
                if (!Number.isFinite(amt) || amt < min) return false;
            }
        }

        const q = filters.q.trim().toLowerCase();
        if (q) {
            const hay = `${e.symbol || ''} ${e.companyName || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    }

    function applyFilters(list) {
        return Array.isArray(list) ? list.filter(matches) : [];
    }

    function countText(byDate) {
        let total = 0;
        let shown = 0;
        Object.values(byDate || {}).forEach((list) => {
            if (!Array.isArray(list)) return;
            total += list.length;
            shown += list.filter(matches).length;
        });
        if (total === 0) return '';
        if (shown === 0) return 'No dividend dates match your filters this month.';
        return filtersActive()
            ? `Showing ${shown} of ${total} dividend dates this month`
            : `${total} dividend dates this month`;
    }

    function filterBarHtml(byDate) {
        const chip = (id, label) =>
            `<button type="button" class="dv-chip${filters.market === id ? ' active' : ''}"
                     data-dv-market="${id}" aria-pressed="${filters.market === id}">${label}</button>`;
        const opt = (group, value, label) =>
            `<option value="${value}"${filters[group] === value ? ' selected' : ''}>${label}</option>`;
        const count = countText(byDate);

        return `
            <div class="dv-filters">
                <input type="search" class="dv-input" data-dv-q placeholder="Search symbol or company"
                       value="${esc(filters.q)}" maxlength="40" autocomplete="off"
                       aria-label="Search dividends by symbol or company">
                <div class="dv-chip-row">
                    ${chip('ALL', 'All')}
                    ${chip('NGX', '🇳🇬 NGX')}
                    ${chip('US', '🇺🇸 US')}
                </div>
                <div class="dv-select-row">
                    <select class="dv-input" data-dv-event aria-label="Date type">
                        ${opt('event', 'ALL', 'All dates')}
                        ${opt('event', 'ex-dividend', 'Ex-dividend only')}
                        ${opt('event', 'record', 'Record date only')}
                        ${opt('event', 'payment', 'Payment date only')}
                    </select>
                    <select class="dv-input" data-dv-type aria-label="Dividend type">
                        ${opt('type', 'ALL', 'Any type')}
                        ${opt('type', 'interim', 'Interim')}
                        ${opt('type', 'final', 'Final')}
                        ${opt('type', 'unknown', 'Type not stated')}
                    </select>
                    <input type="text" inputmode="decimal" class="dv-input" data-dv-min
                           placeholder="Min / share" value="${esc(filters.min)}" maxlength="10"
                           aria-label="Minimum dividend per share">
                </div>
                ${count || filtersActive() ? `
                <p class="dv-count">${esc(count)}${filtersActive()
                    ? ' <button type="button" class="dv-clear" data-dv-clear>Clear filters</button>' : ''}</p>` : ''}
            </div>`;
    }

    /* ---------- Data ---------- */

    async function fetchMonth(y, m) {
        const res = await fetch(`${apiBase()}/dividends?month=${y}-${pad(m + 1)}`);
        if (!res.ok) throw new Error(`Dividends HTTP ${res.status}`);
        const data = await res.json();
        if (!data.success || !Array.isArray(data.events)) {
            throw new Error(data.error || 'Unexpected dividends response');
        }
        const byDate = {};
        data.events.forEach((e) => {
            if (!e.date) return;
            if (!byDate[e.date]) byDate[e.date] = [];
            byDate[e.date].push(e);
        });
        return byDate;
    }

    async function fetchHistory(symbol, market) {
        const res = await fetch(
            `${apiBase()}/dividends/${encodeURIComponent(symbol)}?market=${encodeURIComponent(market || 'NGX')}`
        );
        if (!res.ok) throw new Error(`History HTTP ${res.status}`);
        const data = await res.json();
        if (!data.success || !Array.isArray(data.records)) {
            throw new Error(data.error || 'Unexpected history response');
        }
        return data.records;
    }

    /* ---------- Rendering pieces ---------- */

    function markHtml(list) {
        const shown = applyFilters(list);
        return shown.length
            ? '<span class="dv-mark" title="Dividend event"></span>'
            : '';
    }

    function ariaText(list) {
        const shown = applyFilters(list);
        if (!shown.length) return '';
        return `, ${shown.length} dividend event${shown.length > 1 ? 's' : ''}`;
    }

    /* ---------- Quick actions (need app.js helpers; hidden if missing) ---------- */

    function actionsHtml(symbol, market) {
        const sym = esc(symbol);
        const mk = esc(market || 'NGX');
        const canAdd = typeof window.addToWatchlistFromCalendar === 'function';
        const watched = canAdd && typeof window.isOnWatchlist === 'function'
            && window.isOnWatchlist(symbol, market || 'NGX');
        const canAlert = typeof window.openAlertForStock === 'function';

        return `
            <div class="dv-actions">
                <button type="button" class="dv-link" data-history="${sym}" data-market="${mk}">
                    Dividend history
                </button>
                ${canAdd
                    ? (watched
                        ? '<span class="dv-watched">✓ On watchlist</span>'
                        : `<button type="button" class="dv-link" data-dv-watch="${sym}" data-market="${mk}">+ Watchlist</button>`)
                    : ''}
                ${canAlert
                    ? `<button type="button" class="dv-link" data-dv-alert="${sym}" data-market="${mk}">Set alert</button>`
                    : ''}
            </div>`;
    }

    function eventCardHtml(e) {
        const meta = [fmtAmount(e), typeLabel(e.dividendType), e.financialPeriod]
            .filter(Boolean).join(' · ');
        const dates = [
            `Ex-dividend: ${fmtDate(e.exDividendDate) || 'not reported'}`,
            `Record: ${fmtDate(e.recordDate) || 'not reported'}`,
            `Payment: ${fmtDate(e.paymentDate) || 'not reported'}`
        ].join(' · ');

        return `
            <div class="mc-market-card dv-card">
                <div class="mc-market-head">
                    <span class="mc-market-name">${flag(e.market)} ${esc(e.symbol)}</span>
                    <span class="dv-tag">${esc(EVENT_LABELS[e.eventType] || 'Event')}</span>
                </div>
                ${e.companyName ? `<p class="mc-reason">${esc(e.companyName)}</p>` : ''}
                <p class="dv-meta">${esc(meta)}</p>
                <p class="mc-type">${esc(dates)}</p>
                ${e.rawDeclaredText ? `<p class="mc-type">Provider note: ${esc(e.rawDeclaredText)}</p>` : ''}
                ${actionsHtml(e.symbol, e.market)}
            </div>`;
    }

    function sectionHtml(list, failed) {
        if (failed) {
            return `<div class="dv-section">
                        <h4 class="dv-heading">Dividends</h4>
                        <p class="dv-empty">Dividend data is unavailable right now.</p>
                    </div>`;
        }
        const shown = applyFilters(list);
        if (!shown.length) return '';
        return `<div class="dv-section">
                    <h4 class="dv-heading">Dividends</h4>
                    ${shown.map(eventCardHtml).join('')}
                </div>`;
    }

    function historyHtml(symbol, records, loading, failed, market) {
        let body;
        if (loading) {
            body = '<p class="mc-status-msg">Loading dividend history…</p>';
        } else if (failed) {
            body = '<p class="mc-status-msg">Could not load the dividend history.</p>';
        } else if (!records || !records.length) {
            body = '<p class="mc-status-msg">No dividend history recorded for this company yet.</p>';
        } else {
            body = records.map((r) => {
                const meta = [typeLabel(r.dividendType), r.financialPeriod]
                    .filter(Boolean).join(' · ');
                return `
                    <div class="mc-market-card dv-card">
                        <div class="mc-market-head">
                            <span class="mc-market-name">${esc(fmtDate(r.exDividendDate) || 'Date not reported')}</span>
                            <span class="dv-tag">${esc(fmtAmount(r))}</span>
                        </div>
                        <p class="dv-meta">${esc(meta)}</p>
                        <p class="mc-type">Ex-dividend date · Payment: ${esc(fmtDate(r.paymentDate) || 'not reported')}</p>
                    </div>`;
            }).join('');
        }

        return `
            <div class="mc-header">
                <button type="button" class="dv-back" data-history-back>‹ Calendar</button>
                <h3 class="mc-title">${esc(symbol)}</h3>
                <span style="width:36px"></span>
            </div>
            ${actionsHtml(symbol, market).replace(/<button[^>]*data-history[^>]*>[\s\S]*?<\/button>/, '')}
            ${body}
            <p class="dv-note">Dividend data comes from third-party providers (Kobo Terminal for NGX, Alpha Vantage for US) and may be incomplete or change. Confirm dates with the company or your broker.</p>`;
    }

    window.GazeDividends = {
        fetchMonth,
        fetchHistory,
        markHtml,
        ariaText,
        sectionHtml,
        historyHtml,
        filterBarHtml,
        setFilter,
        resetFilters
    };
})();