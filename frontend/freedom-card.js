// Freedom Number card. Load AFTER app.js (uses API_BASE, state, showToast, formatNumber, escapeHtml).
(() => {
    let data = null;
    const naira = n => `₦${formatNumber(n)}`;
    const url = () => `${API_BASE}/freedom/${state.userId}`;

    // ---- The popup, built from the site's own modal styles ----
    function card() {
        let body = document.getElementById('freedomBody');
        if (body) return body;

        const style = document.createElement('style');
        style.textContent = `
            #freedomModal { z-index: 10001; }
            #toastContainer { z-index: 10002; }
            #avatar { cursor: pointer; }
            #avatar[data-score] { font-size: 0; }
            #avatar[data-score]::after { content: attr(data-score); font-size: 12px; font-weight: 800; }`;
        document.head.appendChild(style);

        const modal = document.createElement('div');
        modal.id = 'freedomModal';
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content modal-small">
                <div class="modal-header">
                    <h2>Freedom Score</h2>
                    <button type="button" class="close-modal" aria-label="Close"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
                </div>
                <div class="modal-body" id="freedomBody"></div>
            </div>`;
        document.body.appendChild(modal);
        modal.querySelector('.close-modal').onclick = close;
        modal.onclick = e => { if (e.target === modal) close(); };
        return document.getElementById('freedomBody');
    }

    function open() {
        if (!window.GazeAuth?.getUser()) return showToast('Log in to see your score', 'warning');
        card();
        document.getElementById('freedomModal').classList.add('active');
        trackModalOpen('freedomModal'); // phone Back button closes it
        load();
    }

    function close() {
        document.getElementById('freedomModal').classList.remove('active');
        trackModalClose('freedomModal');
    }

    // Score in the circle beside your name (the initial shows until there is one)
    function badge() {
        const avatar = document.getElementById('avatar');
        if (!avatar) return;
        const r = data && data.result;
        if (r) {
            const score = Math.min(r.percent / 10, 10).toFixed(1);
            avatar.dataset.score = score;
            avatar.title = `Freedom score ${score} out of 10`;
        } else {
            delete avatar.dataset.score;
            avatar.title = 'Freedom score';
        }
    }

    const button = label =>
        `<button type="button" class="btn-primary" data-act="edit" style="margin-top:10px">${label}</button>`;

    const STEPS = [1, 3, 6, 12, 24, 36, 60, 120, 240];
    const span = m => m < 12 ? `${m} month${m === 1 ? '' : 's'}`
        : `${Math.floor(m / 12)} year${m < 24 ? '' : 's'}`;

    function show() {
        const el = card();
        const r = data && data.result;
        badge();

        if (!r) {
            el.innerHTML = `<strong>How free are you?</strong>
                <div>See how much of your bills your money can already cover.</div>${button('Find out')}`;
        } else {
            const spend = data.profile.monthlySpend;
            const savings = data.profile.outsideSavings || 0;
            const months = r.saved / spend;
            const next = STEPS.find(m => m > months);
            const have = months >= 1 ? span(Math.floor(months)) : `${Math.floor(months * 30)} days`;
            const gain = data.stocksGain;
            const change = gain ? ` (${gain > 0 ? 'up' : 'down'} ${naira(Math.abs(gain))} since you bought)` : '';
            const skipped = data.missingPrices.map(escapeHtml).join(', ');
            const rate = Math.round(data.profile.rate * 1000) / 10;

            const prev = [...STEPS].reverse().find(m => m <= months) || 0;
            const fill = next ? Math.max(1, (months - prev) / (next - prev) * 478) : 478;
            const big = months >= 24 ? Math.floor(months / 12) : months >= 1 ? Math.floor(months) : Math.floor(months * 30);
            const unit = months >= 24 ? 'years covered' : months >= 1 ? `month${big === 1 ? '' : 's'} covered` : 'days covered';

            const score = Math.min(r.percent / 10, 10).toFixed(1);

            el.innerHTML = `
                <div style="text-align:center">
                    <div style="font-size:40px;font-weight:800;color:var(--text-primary)">${score}<span style="font-size:16px;color:var(--text-secondary)"> / 10</span></div>
                    <svg viewBox="0 0 200 190" style="width:100%;max-width:200px" role="img" aria-label="${have} of bills covered">
                        <circle cx="100" cy="95" r="76" fill="none" stroke="rgba(128,128,128,.18)" stroke-width="12"/>
                        <circle cx="100" cy="95" r="76" fill="none" stroke="#087F73" stroke-width="12"
                            stroke-dasharray="${fill} 478" transform="rotate(-90 100 95)"/>
                        <text x="100" y="100" text-anchor="middle" style="fill:var(--text-primary);font-size:44px;font-weight:800">${big}</text>
                        <text x="100" y="124" text-anchor="middle" style="fill:var(--text-secondary);font-size:14px;font-weight:600">${unit}</text>
                    </svg>
                    ${next ? `<div style="font-size:16px;font-weight:700">${naira(Math.ceil(next * spend - r.saved))} to reach ${span(next)}</div>` : ''}
                    <div data-div style="margin-top:12px;font-size:14px"></div>
                    ${skipped ? `<small>Not counted (no price): ${skipped}</small>` : ''}
                </div>
                <details style="margin:14px 0;font-size:14px"><summary>Details</summary>
                    ${data.stocksValue ? `<div>Stocks: ${naira(data.stocksValue)}${change}</div>` : ''}
                    <div>Savings: ${naira(savings)}</div>
                    <div>Months: your money ÷ ${naira(spend)} a month.</div>
                    <div>Score: your money ÷ ${naira(r.target)}, out of 10. It assumes ${rate}% a year after inflation. An estimate, not a promise.</div>
                </details>
                ${button('Update')}`;
        }
        el.querySelector('[data-act="edit"]').onclick = edit;
        if (r) loadDividends(el);
    }

    const day = d => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

    async function loadDividends(el) {
        try {
            const res = await fetch(`${url()}/upcoming`);
            if (!res.ok) return;
            const { today, items } = await res.json();
            const box = el.querySelector('[data-div]');
            if (!box || !items.length) return;

            const line = i => {
                const money = `${i.currency === 'USD' ? '$' : '₦'}${formatNumber(i.amount)}`;
                const when = !i.paymentDate ? '(date not announced)'
                    : i.paymentDate === today ? 'due today' : `on ${day(i.paymentDate)}`;
                const hold = i.holdUntil ? `, if you still hold on ${day(i.holdUntil)}` : '';
                return `<div>${escapeHtml(i.symbol)}: about <strong>${money}</strong> ${when}${hold}</div>`;
            };
            const rest = items.slice(1);
            box.innerHTML = `<small>Coming up (expected, after estimated tax)</small>${line(items[0])}` +
                (rest.length ? `<details><summary>${rest.length} more</summary>${rest.map(line).join('')}</details>` : '');
        } catch (e) {
            console.error('[freedom] dividends', e);
        }
    }

    function edit() {
        const el = card();
        const p = (data && data.profile) || {};
        const field = (name, label, value) =>
            `<label style="display:block;margin-bottom:10px">${label}
             <input name="${name}" type="number" inputmode="decimal" min="0" step="any" value="${value ?? ''}"
              style="display:block;width:100%;box-sizing:border-box;padding:10px;font:inherit"></label>`;

        el.innerHTML = `
            ${field('monthlySpend', 'What do you spend in a month? (₦)', p.monthlySpend)}
            ${field('outsideSavings', 'Savings outside Gaze (₦)', p.outsideSavings ?? 0)}
            ${button('Save').replace('"edit"', '"save"')}`;

        el.querySelector('[data-act="save"]').onclick = async () => {
            const read = n => Number(el.querySelector(`[name="${n}"]`).value);
            const body = {
                monthlySpend: read('monthlySpend'),
                outsideSavings: read('outsideSavings')
            };
            try {
                const res = await fetch(url(), {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok) return showToast(json.error || `Could not save (${res.status})`, 'error');
                data = json;
                show();
            } catch (e) {
                showToast('Network error. Try again.', 'error');
            }
        };
    }

    async function load() {
        card();
        data = null;
        if (!window.GazeAuth?.getUser()) { badge(); return; }
        try {
            const res = await fetch(url());
            if (!res.ok) throw new Error(res.status);
            data = await res.json();
            show();
        } catch (e) {
            badge();
            card().textContent = `Freedom Score could not load (${e.message})`;
        }
    }

    // ---- Per-stock history inside the NGX / US portfolio popup ----
    const cash = (currency, n) => `${currency === 'USD' ? '$' : '₦'}${formatNumber(n)}`;
    const fullDay = d => new Date(`${d}T12:00:00`)
        .toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

    function heldFor(start, today) {
        const days = Math.max(0, Math.round((Date.parse(today) - Date.parse(start)) / 86400000));
        if (days < 31) return plural(days, 'day');
        const months = Math.floor(days / 30.44) || 1;
        if (months < 12) return plural(months, 'month');
        const rest = months % 12;
        return plural(Math.floor(months / 12), 'year') + (rest ? ` ${plural(rest, 'month')}` : '');
    }

    async function addHistory(market) {
        try {
            const res = await fetch(`${url()}/holdings`);
            if (!res.ok) return;
            const { today, items } = await res.json();
            const rows = document.querySelectorAll('#marketStockList .stock-item');
            const stocks = (state.portfolio.stocks || []).filter(s => s.market === market);

            stocks.forEach((stock, i) => {
                const h = items.find(x => x.ticker === stock.ticker && x.market === market);
                const info = rows[i] && rows[i].querySelector('.stock-info');
                if (!h || !info || info.querySelector('[data-history]')) return;

                const box = document.createElement('div');
                box.dataset.history = '1';
                box.style.cssText = 'font-size:12px;margin-top:6px';
                const paid = h.paid.map(p => cash(p.currency, p.amount)).join(' + ');

                box.innerHTML = `
                    <div>${h.userGaveDate ? 'Held' : 'In Gaze for'} ${heldFor(h.start, today)}</div>
                    ${paid ? `<div>Dividends: about ${paid}${h.recordsFrom ? ` (records from ${fullDay(h.recordsFrom)})` : ''}</div>` : ''}
                    ${h.next ? `<div>Next: about ${cash(h.next.currency, h.next.amount)}${h.next.paymentDate ? ` on ${fullDay(h.next.paymentDate)}` : ''}</div>` : ''}
                    <button type="button" style="border:0;background:none;padding:4px 0;color:var(--primary);font:inherit;text-decoration:underline">
                        ${h.userGaveDate ? 'Change buy date' : 'When did you buy it?'}</button>`;

                // keep taps here from opening the stock popup behind
                box.onclick = e => e.stopPropagation();

                box.querySelector('button').onclick = e => {
                    const input = document.createElement('input');
                    input.type = 'date';
                    input.max = today;
                    input.min = '1990-01-01';
                    input.style.cssText = 'display:block;width:100%;padding:8px;font:inherit';
                    const save = document.createElement('button');
                    save.type = 'button';
                    save.textContent = 'Save date';
                    e.target.replaceWith(input, save);

                    save.onclick = async () => {
                        if (!input.value) return showToast('Pick a date', 'warning');
                        try {
                            const out = await fetch(`${url()}/bought`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ ticker: stock.ticker, market, boughtOn: input.value })
                            });
                            if (!out.ok) return showToast('Could not save the date', 'error');
                            window.renderMarketStockList(market);
                            load();
                        } catch (err) {
                            showToast('Network error. Try again.', 'error');
                        }
                    };
                };
                info.appendChild(box);
            });
        } catch (err) {
            console.error('[freedom] history', err);
        }
    }

    const originalList = window.renderMarketStockList;
    if (originalList) {
        window.renderMarketStockList = market => {
            originalList(market);
            addHistory(market);
        };
    }

    const avatar = document.getElementById('avatar');
    if (avatar) {
        avatar.setAttribute('role', 'button');
        avatar.tabIndex = 0;
        avatar.addEventListener('click', open);
        avatar.addEventListener('keydown', e => { if (e.key === 'Enter') open(); });
    }

    document.querySelectorAll('.tab-btn[data-tab="home"]')
        .forEach(b => b.addEventListener('click', load));
    if (window.GazeAuth) {
        window.GazeAuth.ready.then(load, load);
        window.GazeAuth.onChange(load); // log in or out updates the circle
    } else {
        load();
    }
})();
