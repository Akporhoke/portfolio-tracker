// Freedom Number card. Load AFTER app.js (uses API_BASE, state, showToast, formatNumber, escapeHtml).
(() => {
    let data = null;
    const naira = n => `₦${formatNumber(n)}`;
    const url = () => `${API_BASE}/freedom/${state.userId}`;
    
    function card() {
        let el = document.getElementById('freedomCard');
        if (el) return el;
        const home = document.getElementById('homeTab');
        if (!home) return null;
        el = document.createElement('div');
        el.id = 'freedomCard';
        el.style.cssText = 'background:var(--bg-card);box-shadow:var(--shadow-sm);border-radius:12px;padding:16px;margin-bottom:16px';
        home.prepend(el);
        return el;
    }
    
    const button = label =>
        `<button type="button" data-act="edit" style="margin-top:10px;padding:10px 14px;border:0;border-radius:10px;background:var(--primary);color:#fff;font:inherit;font-weight:600">${label}</button>`;
    
    function show() {
        const el = card();
        if (!el) return;
        const r = data && data.result;
        
        if (!r) {
            el.innerHTML = `<strong>Your Freedom Number</strong><p>See how much of your monthly bills your money could cover.</p>${button('Calculate')}`;
        } else {
            const missing = data.missingPrices.map(escapeHtml).join(', ');
            const stale = data.stalePrices.map(escapeHtml).join(', ');
            el.innerHTML = `
                <strong>You are ${r.percent}% free</strong>
                <progress max="100" value="${Math.min(r.percent, 100)}" style="width:100%"></progress>
                <p>${naira(r.saved)} of ${naira(r.target)}</p>
                <p>Covers about ${naira(r.coversMonthly)} of your ${naira(data.profile.monthlySpend)} monthly bills.</p>
                ${r.nextMilestone ? `<p>${naira(r.amountToNext)} more to reach ${r.nextMilestone}%.</p>` : ''}
                ${data.profile.debt > 0 ? `<p>Debt to pay off: ${naira(data.profile.debt)}</p>` : ''}
                ${missing ? `<p>Not counted (no price): ${missing}</p>` : ''}
                ${stale ? `<p>Price may be old: ${stale}</p>` : ''}
                <small>Estimate, assuming ${Math.round(data.profile.rate * 1000) / 10}% a year after inflation.</small><br>
                ${button('Update')}`;
        }
        el.querySelector('[data-act="edit"]').onclick = edit;
    }
    
    function edit() {
        const el = card();
        const p = (data && data.profile) || {};
        const field = (name, label, value) =>
            `<label style="display:block;margin-bottom:10px">${label}
             <input name="${name}" type="number" inputmode="decimal" min="0" step="any" value="${value ?? ''}"
              style="display:block;width:100%;box-sizing:border-box;padding:10px;font:inherit"></label>`;
        
        el.innerHTML = `
            ${field('monthlySpend', 'Monthly spending (₦)', p.monthlySpend)}
            ${field('outsideSavings', 'Savings not listed in Gaze (₦)', p.outsideSavings ?? 0)}
            ${field('debt', 'Debt (₦)', p.debt ?? 0)}
            ${field('percentRate', 'Yearly return after inflation (%, 1 to 10)', p.rate ? p.rate * 100 : 3)}
            ${button('Save').replace('"edit"', '"save"')}`;
        
        el.querySelector('[data-act="save"]').onclick = async () => {
            const read = n => Number(el.querySelector(`[name="${n}"]`).value);
            const body = {
                monthlySpend: read('monthlySpend'),
                outsideSavings: read('outsideSavings'),
                debt: read('debt'),
                rate: read('percentRate') / 100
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
        const el = card();
        if (!el) return;
        data = null;
        if (!window.GazeAuth?.getUser()) { el.innerHTML = '';
            el.style.display = 'none'; return; }
        el.style.display = '';
        try {
            const res = await fetch(url());
            if (!res.ok) throw new Error(res.status);
            data = await res.json();
            show();
        } catch (e) {
            el.textContent = `Freedom Number could not load (${e.message})`;
        }
    }
    
    document.querySelectorAll('.tab-btn[data-tab="home"]')
        .forEach(b => b.addEventListener('click', load));
    if (window.GazeAuth) window.GazeAuth.ready.then(load, load);
    else load();
})();