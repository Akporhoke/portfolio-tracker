 /* ============================================
   STATE MANAGEMENT
   ============================================ */

const state = {
    userId: 'user-1',
    userName: 'Guest',

    portfolio: {
        stocks: []
    },

    watchlist: {
        stocks: []
    },

    sold: {
        stocks: []
    },

    activity: [],

    settings: {
        goalAmount: 1000000
    },

    isOnline: navigator.onLine,
    lastUpdated: new Date(),
    currentTab: 'home',
    currentPeriod: '7',

    localActivity: [],
    activityClearedAt: null,

    exchangeRate: {
        usdToNgn: 1650,
        ngnToUsd: 0.000606,
        timestamp: new Date()
    },

    displayCurrency:
        localStorage.getItem('portfolioTrackerCurrency') || 'NGN',

    initialLoadComplete: false,

    portfolioSearch: '',
    portfolioSort: 'ticker-asc',

    watchlistSearch: '',
        watchlistSort: 'date-desc',
        favorites: [] // keys like "NGX:DANGCEM"
    };
    
    const MAX_FAVORITES = 3;


/* ============================================
   CONFIGURATION
   ============================================ */

const API_BASE = (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1'
)
    ? 'http://localhost:5000/api'
    : 'https://portfolio-tracker-plwj.onrender.com/api';

console.log('API_BASE:', API_BASE);

const REFRESH_INTERVAL = 300000;
const TOAST_DURATION = 3000;
const UNDO_TOAST_DURATION = 6000;

const API_COLORS = [
    'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
    'linear-gradient(135deg, #F093FB 0%, #F5576C 100%)',
    'linear-gradient(135deg, #4ECDC4 0%, #44A08D 100%)',
    'linear-gradient(135deg, #FA709A 0%, #FEE140 100%)',
    'linear-gradient(135deg, #30cfd0 0%, #330867 100%)'
];


/* ============================================
   INITIALIZATION
   ============================================ */
   
   const USER_DATA_KEYS = [
    'portfolioTrackerState',
    'portfolioTrackerLocalActivity',
    'portfolioTrackerActivityClearedAt',
    'portfolioTrackerActivityClearedAt',
    'gazeExpirySeen'
];

function clearUserData() {
    USER_DATA_KEYS.forEach(key => localStorage.removeItem(key));

    state.portfolio = { stocks: [] };
    state.watchlist = { stocks: [] };
    state.sold = { stocks: [] };
    state.activity = [];
    state.localActivity = [];
    state.activityClearedAt = null;
    state.userName = '';
    state.settings = { goalAmount: 1000000 };
    state.pricesFromServer = false;
        state.favorites = [];

    updateUI();
}

document.addEventListener('DOMContentLoaded', () => {
    initializeTime();
    setupEventListeners();
    setupTabNavigation();
    setupClearActivityButton();
    renderSkeletons();
    setupNetworkListeners();
    syncCurrencyToggleUI();
    ensureUxStyles();
setupWatchlistSwipe();

    const start = () => {
        if (window.GazeAuth?.getUser()) {
            loadFromLocalStorage();
            loadLocalActivity();
        } else {
            clearUserData();
        }
        fetchAllData();
    };

    if (window.GazeAuth) {
        window.GazeAuth.ready.then(start, start);
    } else {
        start();
    }

    setInterval(
        () => fetchAllData({ background: true }),
        REFRESH_INTERVAL
    );
});


/* ============================================
   TIME & NETWORK
   ============================================ */

function initializeTime() {
    const updateTime = () => {
        const el = document.getElementById('currentTime');

        if (!el) return;

        const now = new Date();

        const hours =
            String(now.getHours()).padStart(2, '0');

        const minutes =
            String(now.getMinutes()).padStart(2, '0');

        el.textContent =
            `${hours}:${minutes}`;
    };

    updateTime();

    setInterval(
        updateTime,
        60000
    );
}


function setupNetworkListeners() {
    window.addEventListener('online', () => {
        state.isOnline = true;

        const warning =
            document.getElementById('networkWarning');

        const banner =
            document.getElementById('offlineBanner');

        if (warning) {
            warning.classList.add('hidden');
        }

        if (banner) {
            banner.classList.add('hidden');
        }

        showToast(
            'Connection restored',
            'success'
        );

        fetchAllData();
    });

    window.addEventListener('offline', () => {
        state.isOnline = false;

        const warning =
            document.getElementById('networkWarning');

        const banner =
            document.getElementById('offlineBanner');

        if (warning) {
            warning.classList.remove('hidden');
        }

        if (banner) {
            banner.classList.remove('hidden');
        }

        showToast(
            'You are offline',
            'warning'
        );
    });
}


/* ============================================
   MODAL TAB SWITCHING
   ============================================ */

function setupModalTabs() {
    document
        .querySelectorAll('.modal-tab-btn')
        .forEach(btn => {

            btn.addEventListener(
                'click',
                e => {

                    const formType =
                        e.currentTarget.dataset.form;

                    document
                        .querySelectorAll(
                            '.modal-tab-btn'
                        )
                        .forEach(b =>
                            b.classList.remove(
                                'active'
                            )
                        );

                    e.currentTarget.classList.add(
                        'active'
                    );

                    document
                        .querySelectorAll(
                            '.modal-form'
                        )
                        .forEach(f =>
                            f.classList.remove(
                                'active'
                            )
                        );

                    const form =
                        document.getElementById(
                            `${formType}Form`
                        );

                    if (form) {
                        form.classList.add(
                            'active'
                        );
                    }
                }
            );
        });
}


/* ============================================
   EVENT LISTENERS
   ============================================ */

function setupEventListeners() {

    const addBtn =
        document.getElementById('addBtn');

    if (addBtn) {
        addBtn.addEventListener(
            'click',
            openAddStockModal
        );
    }


    const closeAddModal =
        document.getElementById('closeAddModal');

    if (closeAddModal) {
        closeAddModal.addEventListener(
            'click',
            closeAddStockModal
        );
    }


    const addPortfolio =
        document.getElementById('addToPortfolio');

    if (addPortfolio) {
        addPortfolio.addEventListener(
            'click',
            () => addStock('portfolio')
        );
    }


    const addWatchlist =
        document.getElementById('addToWatchlist');

    if (addWatchlist) {
        addWatchlist.addEventListener(
            'click',
            () => addStock('watchlist')
        );
    }


    const addTicker =
        document.getElementById('addTicker');

    if (addTicker) {
        addTicker.addEventListener(
            'input',
            e =>
                handleAutocomplete(
    e,
    'autocompleteDropdown',
    'addTicker',
    'addSector',
    'addMarket'
)
        );
    }


    const watchTicker =
        document.getElementById('watchTicker');

    if (watchTicker) {
        watchTicker.addEventListener(
            'input',
            e =>
   handleAutocomplete(
    e,
    'autocompleteDropdown2',
    'watchTicker',
    'watchSector',
    'watchMarket'
)
);
    }


    document
        .querySelectorAll('.duration-btn')
        .forEach(btn => {

            btn.addEventListener(
                'click',
                e => {

                    document
                        .querySelectorAll(
                            '.duration-btn'
                        )
                        .forEach(b =>
                            b.classList.remove(
                                'active'
                            )
                        );

                    e.currentTarget.classList.add(
                        'active'
                    );

                    const duration =
                        document.getElementById(
                            'watchDuration'
                        );

                    if (duration) {
                        duration.value =
                            e.currentTarget.dataset.duration;
                    }
                }
            );
        });


    const quantity =
        document.getElementById('addQuantity');

    if (quantity) {
        quantity.addEventListener(
            'input',
            validateQuantity
        );
    }


    const price =
        document.getElementById('addPrice');

    if (price) {
        price.addEventListener(
            'input',
            validatePrice
        );
    }


    const activityFilter =
        document.getElementById(
            'activityFilter'
        );

    if (activityFilter) {
        activityFilter.addEventListener(
            'change',
            filterActivity
        );
    }


    document
        .querySelectorAll('.toggle')
        .forEach(btn => {

            btn.addEventListener(
                'click',
                e => {

                    document
                        .querySelectorAll(
                            '.toggle'
                        )
                        .forEach(b =>
                            b.classList.remove(
                                'active'
                            )
                        );

                    e.currentTarget.classList.add(
                        'active'
                    );

                    state.currentPeriod =
                        e.currentTarget.dataset.period;

                }
            );
        });


    const closeMarket =
        document.getElementById(
            'closeMarketModal'
        );

    if (closeMarket) {
        closeMarket.addEventListener(
            'click',
            closeMarketModal
        );
    }


    const saveSetting =
        document.getElementById(
            'saveSetting'
        );

    if (saveSetting) {
        saveSetting.addEventListener(
            'click',
            saveSettings
        );
    }


    document
        .querySelectorAll('.currency-btn')
        .forEach(btn => {

            btn.addEventListener(
                'click',
                e => {

                    const currency =
                        e.currentTarget.dataset.currency;

                    if (
                        !currency ||
                        currency ===
                        state.displayCurrency
                    ) {
                        return;
                    }

                    state.displayCurrency =
                        currency;

                    localStorage.setItem(
                        'portfolioTrackerCurrency',
                        currency
                    );

                    syncCurrencyToggleUI();
                    updatePortfolioCard();
                }
            );
        });


    const confirmCancel =
        document.getElementById(
            'confirmCancel'
        );

    if (confirmCancel) {
        confirmCancel.addEventListener(
            'click',
            closeConfirmModal
        );
    }


    setupModalTabs();
    setupPortfolioCardListeners();
    setupSearchAndSortListeners();
}


/* ============================================
   SEARCH & SORT
   ============================================ */

function setupSearchAndSortListeners() {

    const pSearch =
        document.getElementById(
            'portfolioSearchInput'
        );

    const pSort =
        document.getElementById(
            'portfolioSortSelect'
        );

    const wSearch =
        document.getElementById(
            'watchlistSearchInput'
        );

    const wSort =
        document.getElementById(
            'watchlistSortSelect'
        );

    const wMarket =
        document.getElementById(
            'watchlistMarketSelect'
        );


    /*
     * PORTFOLIO SEARCH
     */
    if (pSearch) {

        pSearch.addEventListener(
            'input',
            e => {

                state.portfolioSearch =
                    e.target.value;

                renderPortfolio();
            }
        );
    }


    /*
     * PORTFOLIO SORT
     */
    if (pSort) {

        pSort.addEventListener(
            'change',
            e => {

                state.portfolioSort =
                    e.target.value;

                renderPortfolio();
            }
        );
    }


    /*
     * WATCHLIST SEARCH
     */
    if (wSearch) {

        wSearch.addEventListener(
            'input',
            e => {

                state.watchlistSearch =
                    e.target.value;

                renderWatchlist();
            }
        );
    }


    /*
     * WATCHLIST SORT
     */
    if (wSort) {

        wSort.addEventListener(
            'change',
            e => {

                state.watchlistSort =
                    e.target.value;

                renderWatchlist();
            }
        );
    }


    /*
     * WATCHLIST MARKET FILTER
     */
    if (wMarket) {

        wMarket.addEventListener(
            'change',
            e => {

                state.watchlistMarket =
                    e.target.value;

                renderWatchlist();
            }
        );
    }
}


function applyPortfolioSearchAndSort(stocks) {

    let result = [...stocks];

    const q =
        state.portfolioSearch
            .trim()
            .toUpperCase();

    if (q) {
        result =
            result.filter(
                s =>
                    String(
                        s.ticker || ''
                    )
                        .toUpperCase()
                        .includes(q)
            );
    }


    switch (state.portfolioSort) {

        case 'ticker-asc':

            result.sort(
                (a, b) =>
                    String(a.ticker)
                        .localeCompare(
                            String(b.ticker)
                        )
            );

            break;


        case 'value-desc':

            result.sort(
                (a, b) =>
                    (
                        (b.currentPrice || 0) *
                        (b.quantity || 0)
                    ) -
                    (
                        (a.currentPrice || 0) *
                        (a.quantity || 0)
                    )
            );

            break;


        case 'gain-desc': {

            const pct = s => {

                if (
                    !s.buyPrice ||
                    !s.currentPrice
                ) {
                    return 0;
                }

                return (
                    (
                        (s.currentPrice -
                        s.buyPrice) /
                        s.buyPrice
                    ) * 100
                );
            };

            result.sort(
                (a, b) =>
                    pct(b) - pct(a)
            );

            break;
        }
    }

    return result;
}


function applyWatchlistSearchAndSort(stocks) {

    let result = [...stocks];


    /*
     * SEARCH
     */
    const q =
        state.watchlistSearch
            .trim()
            .toUpperCase();


    if (q) {

        result =
            result.filter(
                s =>
                    String(
                        s.ticker || ''
                    )
                        .toUpperCase()
                        .includes(q)
            );
    }


    /*
     * MARKET FILTER
     *
     * Default = all markets
     */
    const market =
        state.watchlistMarket ||
        'all';


    if (market !== 'all') {

        result =
            result.filter(
                s =>
                    String(
                        s.market || ''
                    )
                        .toUpperCase() ===
                    market
            );
    }


    /*
     * SORT
     */
    switch (state.watchlistSort) {

        /*
         * NEWEST FIRST
         */
        case 'date-desc':

            result.sort(
                (a, b) =>
                    new Date(
                        b.dateAdded || 0
                    ) -
                    new Date(
                        a.dateAdded || 0
                    )
            );

            break;


        /*
         * TICKER A-Z
         */
        case 'ticker-asc':

            result.sort(
                (a, b) =>
                    String(
                        a.ticker || ''
                    ).localeCompare(
                        String(
                            b.ticker || ''
                        )
                    )
            );

            break;


        /*
         * CONFIDENCE HIGH → LOW
         *
         * Stocks with N/A confidence
         * always go to the bottom.
         */
        case 'confidence-desc':

            result.sort(
                (a, b) => {

                    const aScore =
                        Number(
                            a.confidenceLevel?.score
                        );

                    const bScore =
                        Number(
                            b.confidenceLevel?.score
                        );

                    const aValid =
                        Number.isFinite(
                            aScore
                        );

                    const bValid =
                        Number.isFinite(
                            bScore
                        );


                    if (
                        !aValid &&
                        !bValid
                    ) {
                        return 0;
                    }


                    if (!aValid) {
                        return 1;
                    }


                    if (!bValid) {
                        return -1;
                    }


                    return bScore - aScore;
                }
            );

            break;


        /*
         * CONFIDENCE LOW → HIGH
         *
         * N/A still stays at the bottom.
         */
        case 'confidence-asc':

            result.sort(
                (a, b) => {

                    const aScore =
                        Number(
                            a.confidenceLevel?.score
                        );

                    const bScore =
                        Number(
                            b.confidenceLevel?.score
                        );

                    const aValid =
                        Number.isFinite(
                            aScore
                        );

                    const bValid =
                        Number.isFinite(
                            bScore
                        );


                    if (
                        !aValid &&
                        !bValid
                    ) {
                        return 0;
                    }


                    if (!aValid) {
                        return 1;
                    }


                    if (!bValid) {
                        return -1;
                    }


                    return aScore - bScore;
                }
            );

            break;
    }


        return [         ...result.filter(isFavorite),         ...result.filter(s => !isFavorite(s))     ];
}


/* ============================================
   PULL TO REFRESH
   ============================================ */





/* ============================================
   PORTFOLIO CARD LISTENERS
   ============================================ */

function setupPortfolioCardListeners() {

    const nseCard =
        document.getElementById('nseCard');

    const usCard =
        document.getElementById('usCard');


    if (nseCard) {
        nseCard.addEventListener(
            'click',
            () => openMarketModal('NGX')
        );
    }


    if (usCard) {
        usCard.addEventListener(
            'click',
            () => openMarketModal('US')
        );
    }
}


function setupTabNavigation() {

    document
        .querySelectorAll('.tab-btn')
        .forEach(btn => {

            btn.addEventListener(
                'click',
                e => {

                    const tab =
                        e.currentTarget.dataset.tab;

                    if (tab) {
                        switchTab(tab);
                    }
                }
            );
        });
}

/* ============================================
   BACK BUTTON (HISTORY)
   ============================================ */

const modalStack = [];     // open popups, last = top-most
let ignorePops = 0;        // popstate events WE caused
let pendingBack = 0;       // history entries waiting to be removed
let backTimer = null;
let afterNav = [];         // pushes that must wait for a pending go(-n)

// True while our own history change is still in progress
function navBusy() {
    return backTimer !== null || ignorePops > 0;
}

function runAfterNav() {
    const queued = afterNav;
    afterNav = [];
    queued.forEach(item => item.fn());
}

function trackModalOpen(id) {
    if (modalStack.includes(id)) return;
    modalStack.push(id);

    const push = () => history.pushState({ modal: id }, '');

    // If entries are still being removed, wait, or the push would
    // be undone by the pending go(-n)
    if (navBusy()) afterNav.push({ id, fn: push });
    else push();
}

function trackModalClose(id) {
    const i = modalStack.lastIndexOf(id);
    if (i === -1) return;
    modalStack.splice(i, 1);

    // Closed before its history entry was even pushed: just cancel the push
    const q = afterNav.findIndex(item => item.id === id);
    if (q !== -1) {
        afterNav.splice(q, 1);
        return;
    }

    // Collect all closes from this moment into ONE history.go(-n)
    pendingBack++;
    if (backTimer === null) backTimer = setTimeout(flushBackSteps, 0);
}

function flushBackSteps() {
    backTimer = null;
    const n = pendingBack;
    pendingBack = 0;

    if (n < 1) {
        runAfterNav();
        return;
    }

    ignorePops++;          // go(-n) fires exactly one popstate
    history.go(-n);
}

function hideModalElement(id) {
    const el = document.getElementById(id);
    if (el) {
        el.classList.remove('active');
        if (id === 'confirmModal') el.style.zIndex = '';
        if (id === 'stockDetailModal') selectedStockForDetail = null;
        if (id === 'expiryModal') expiryDeferred = true;
        if (id === 'onboardingModal') markOnboardingDone();
    }
}

window.addEventListener('popstate', e => {
    if (ignorePops > 0) {
        ignorePops--;
        if (ignorePops === 0 && backTimer === null) runAfterNav();
        return;
    }

    if (modalStack.length) {
        hideModalElement(modalStack.pop());
        return;
    }

    switchTab((e.state && e.state.tab) || 'home', true);
});

/* ============================================
   TAB SWITCHING
   ============================================ */

function switchTab(tabName, fromHistory = false) {

    // Add a history entry only for real taps, not for Back presses
    if (!fromHistory && tabName !== state.currentTab) {
        history.pushState({ tab: tabName }, '');
    }

    state.currentTab =
        tabName;

    document
        .querySelectorAll('.tab-content')
        .forEach(t =>
            t.classList.remove(
                'active'
            )
        );


    const tab =
        document.getElementById(
            `${tabName}Tab`
        );


    if (tab) {
        tab.classList.add(
            'active'
        );
    }


    document
        .querySelectorAll('.tab-btn')
        .forEach(btn => {

            btn.classList.remove(
                'active'
            );

            if (
                btn.dataset.tab ===
                tabName
            ) {
                btn.classList.add(
                    'active'
                );
            }
        });


    if (tabName === 'watchlist') {

        renderWatchlist();

    } else if (tabName === 'portfolio') {

        renderPortfolio();

    } else if (tabName === 'sold') {

        renderSold();
    }
}


/* ============================================
   SECURITY
   ============================================ */

function escapeHtml(str) {

    if (
        str === null ||
        str === undefined
    ) {
        return '';
    }

    return String(str)
        .replace(/&/g, '&amp;')
        .replace(
            /</g,
            '&lt;'
        )
        .replace(
            />/g,
            '&gt;'
        )
        .replace(
            /"/g,
            '&quot;'
        )
        .replace(
            /'/g,
            '&#39;'
        );
}

function jsArg(value) {
    return escapeHtml(JSON.stringify(String(value ?? '')));
}


function sanitizeTicker(raw) {

    return String(raw || '')
        .toUpperCase()
        .replace(
            /[^A-Z0-9.]/g,
            ''
        );
}

/* ============================================
   STOCK LOGOS
   ============================================ */

// Tickers whose logo file was not found, so we stop asking for them
/* ============================================
   STOCK AVATAR (logos.js adds the logo)
   ============================================ */

function stockAvatarHtml(stock, index = 0) {
    const letter =
        escapeHtml(String(stock.ticker || '?')[0].toUpperCase());
    
    return `<div class="stock-avatar" style="background: ${API_COLORS[index % API_COLORS.length]}">${letter}</div>`;
}
/* ============================================
   CONFIDENCE SCORE HELPERS
   ============================================ */

function getConfidenceScore(stock) {

    if (
        !stock ||
        stock.confidenceLevel == null
    ) {
        return null;
    }


    if (
        typeof stock.confidenceLevel ===
            'object' &&
        stock.confidenceLevel.score != null
    ) {

        const score =
            Number(
                stock.confidenceLevel.score
            );

        return Number.isFinite(score)
            ? score
            : null;
    }


    if (
        typeof stock.confidenceLevel ===
            'number'
    ) {

        return Number.isFinite(
            stock.confidenceLevel
        )
            ? stock.confidenceLevel
            : null;
    }


    return null;
}


function getConfidenceSignal(stock) {

    if (
        !stock ||
        !stock.confidenceLevel
    ) {
        return null;
    }


    if (
        typeof stock.confidenceLevel ===
            'object' &&
        stock.confidenceLevel.signal
    ) {

        return stock.confidenceLevel.signal;
    }


    return null;
}


function getConfidenceBreakdown(stock) {

    if (
        !stock ||
        !stock.confidenceLevel ||
        typeof stock.confidenceLevel !==
            'object'
    ) {
        return null;
    }

    return (
        stock.confidenceLevel.breakdown ||
        null
    );
}


/* ============================================
   PRICE FRESHNESS
   ============================================ */

function ensurePriceFreshnessStyles() {

    if (document.getElementById('priceFreshnessStyles')) {
        return;
    }

    const style = document.createElement('style');
    style.id = 'priceFreshnessStyles';

    style.textContent = `
        .price-freshness {
            margin: 2px 0 0;
            font-size: 10px;
            line-height: 1.2;
            text-align: right;
            white-space: nowrap;
            color: #999;
        }

        .price-freshness.price-fresh {
            color: #059669;
        }

        .price-freshness.price-delayed {
            color: #d97706;
        }

        .price-freshness.price-stale,
        .price-freshness.price-unavailable {
            color: #dc2626;
        }

        .price-freshness.price-closed,
        .price-freshness.price-cached {
            color: #999;
        }
    `;

    document.head.appendChild(style);
}


function formatPriceAge(dateValue) {

    const time = new Date(dateValue).getTime();

    if (!Number.isFinite(time)) {
        return '';
    }

    const minutes =
        Math.max(0, Math.round((Date.now() - time) / 60000));

    if (minutes < 1) {
        return 'just now';
    }

    if (minutes < 60) {
        return `${minutes}m ago`;
    }

    const hours = Math.floor(minutes / 60);

    if (hours < 24) {
        return `${hours}h ago`;
    }

    return `${Math.floor(hours / 24)}d ago`;
}


function formatPriceTime(dateValue) {

    const d = new Date(dateValue);

    if (Number.isNaN(d.getTime())) {
        return '';
    }

    return d.toLocaleString(
        'en-US',
        {
            month: 'short',
            day: 'numeric',
            hour: 'numeric',
            minute: '2-digit'
        }
    );
}


// Small label shown under a price. Returns '' when the server did not
// send freshness information (for example an old saved copy).
function priceFreshnessHtml(stock) {

    if (!stock || !stock.priceStatus) {
        return '';
    }

    ensurePriceFreshnessStyles();

    const status = stock.priceStatus;

    const age =
        stock.priceAsOf
            ? formatPriceAge(stock.priceAsOf)
            : '';

    let cls = status;
    let text = '';

    if (!state.pricesFromServer) {

        // Showing prices saved on this device, not yet confirmed
        cls = 'cached';
        text = age ? `Saved · ${age}` : 'Saved price';

    } else if (status === 'fresh') {

        text = age ? `Updated ${age}` : 'Updated';

    } else if (status === 'delayed') {

        text = age ? `Delayed · ${age}` : 'Delayed';

    } else if (status === 'closed') {

        text = 'Market closed';

    } else if (status === 'stale') {

        text = age ? `Stale · ${age}` : 'Price may be out of date';

    } else if (status === 'unavailable') {

        text = 'Price unavailable';

    } else {

        return '';
    }

    const details = [];

    if (stock.priceSource) {
        details.push(`Source: ${stock.priceSource}`);
    }

    if (stock.priceAsOf) {
        details.push(`Fetched: ${formatPriceTime(stock.priceAsOf)}`);
    }

    if (stock.priceSourceTimestamp) {
        details.push(
            `Last trade: ${formatPriceTime(stock.priceSourceTimestamp)}`
        );
    }

    return `<p class="price-freshness price-${escapeHtml(cls)}" ` +
           `title="${escapeHtml(details.join(' | '))}">` +
           `${escapeHtml(text)}</p>`;
}


// True while the user has a panel or popup open (so an automatic refresh
// must not rebuild the lists underneath them)
function isUserInteractingWithLists() {

    if (document.querySelector('.watchlist-analysis.active')) {
        return true;
    }

    return [
        'addStockModal',
        'confirmModal',
        'marketModal',
        'stockDetailModal',
        'inputModal', 
        'expiryModal'
    ].some(id => {
        const el = document.getElementById(id);
        return Boolean(el && el.classList.contains('active'));
    });
}


// After a reply, the server may still be refreshing some prices.
// Check again shortly, twice at most, then wait for the regular refresh.
let priceFollowUpTimer = null;
let priceFollowUpCount = 0;

const PRICE_FOLLOW_UP_DELAYS = [8000, 20000];

function schedulePriceFollowUp(pending) {

    clearTimeout(priceFollowUpTimer);

    if (!pending || pending < 1 || document.hidden) {
        priceFollowUpCount = 0;
        return;
    }

    if (priceFollowUpCount >= PRICE_FOLLOW_UP_DELAYS.length) {
        return;
    }

    const delay = PRICE_FOLLOW_UP_DELAYS[priceFollowUpCount];

    priceFollowUpCount++;

    priceFollowUpTimer = setTimeout(
        () => {
            fetchAllData({ background: true, followUp: true });
        },
        delay
    );
}


// Coming back to the tab: refresh if the last refresh was over a minute ago
document.addEventListener(
    'visibilitychange',
    () => {

        if (document.hidden) {
            return;
        }

        const last =
            state.lastUpdated
                ? new Date(state.lastUpdated).getTime()
                : 0;

        if (Date.now() - last > 60000) {
            fetchAllData({ background: true });
        }
    }
);


/* ============================================
   API CALLS
   ============================================ */

let fetchInFlight = false;
let fetchQueued = false;

// fetch that gives up after `ms` (60s covers a Render cold start)
async function fetchWithTimeout(url, options = {}, ms = 60000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);

    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

async function fetchAllData(options = {}) {

    if (!state.isOnline) return;

    // A refresh is already running: remember to run once more after it
    if (fetchInFlight) {
        fetchQueued = true;
        return;
    }

    fetchInFlight = true;

    const isFollowUp = Boolean(options && options.followUp);
    const isBackground = Boolean(options && options.background);

    if (!isFollowUp) {
        priceFollowUpCount = 0;
        showSyncIndicator(true);
    }

    // Still loading after 6s: tell the user why
    const wakeTimer = (!isFollowUp && !isBackground)
        ? setTimeout(() => {
            showToast(
                'Waking up the server… this can take up to a minute',
                'warning',
                null,
                10000
            );
        }, 6000)
        : null;

    try {

        const portfolioRes =
            await fetchWithTimeout(`${API_BASE}/portfolio/${state.userId}`);

        if (portfolioRes.status === 401) {
            clearUserData();
            return;
        }

        if (!portfolioRes.ok) {
            throw new Error(`Portfolio request failed: ${portfolioRes.status}`);
        }

        const data = await portfolioRes.json();

        state.portfolio = {
            stocks: Array.isArray(data.portfolio) ? data.portfolio : []
        };

        state.watchlist = {
    stocks: (Array.isArray(data.watchlist) ? data.watchlist : [])
        .filter(s => !pendingWatchlistRemovals.has(favKey(s.ticker, s.market)))
};

        state.sold = {
            stocks: Array.isArray(data.sold) ? data.sold : []
        };

        state.activity =
            Array.isArray(data.activity) ? data.activity : [];

        state.settings =
            data.settings || { goalAmount: 1000000 };

        if (Array.isArray(data.favorites)) {

            const watchKeys = new Set(
                state.watchlist.stocks.map(s => favKey(s.ticker, s.market))
            );

            state.favorites = data.favorites
                .filter(k => watchKeys.has(k))
                .slice(0, MAX_FAVORITES);
        }

        if (data.exchangeRate) {
            state.exchangeRate = data.exchangeRate;
        }

        state.pricesFromServer = true;

        saveToLocalStorage();

        schedulePriceFollowUp(
            data.meta && data.meta.pricesRefreshing
        );

    } catch (err) {

        console.error('Error fetching portfolio:', err);

        if (!isFollowUp) {
            showToast(
                err.name === 'AbortError'
                    ? 'Server is taking too long. Please try again.'
                    : 'Failed to load portfolio data',
                'error'
            );
        }

    } finally {

        clearTimeout(wakeTimer);
        showSyncIndicator(false);
        fetchInFlight = false;

        state.initialLoadComplete = true;

        updateUI({
            skipListRender:
                isBackground && isUserInteractingWithLists()
        });

        state.lastUpdated = new Date();
        updateLastUpdatedTime();
        
        checkWatchlistExpiry();
        maybeShowOnboarding();

        // Something asked for a refresh while we were busy: do it now
        if (fetchQueued) {
            fetchQueued = false;
            fetchAllData({ background: true });
        }
    }
}


/* ============================================
   ADD STOCK
   ============================================ */

async function addStock(type) {

    let ticker;
    let quantity;
    let price;
    let sector;
    let notes;
    let watchingDuration;
    let market;


    /* ----------------------------------------
       PORTFOLIO
       ---------------------------------------- */

    if (type === 'portfolio') {

        ticker =
            sanitizeTicker(
                document.getElementById(
                    'addTicker'
                ).value
            );


        quantity =
            parseInt(
                document.getElementById(
                    'addQuantity'
                ).value
            );


        price =
            parseFloat(
                document.getElementById(
                    'addPrice'
                ).value
            );


        sector =
            document.getElementById(
                'addSector'
            ).value;


        market =
            document.getElementById(
                'addMarket'
            )?.value ||
            'NGX';


        notes =
            document.getElementById(
                'addNotes'
            ).value;


        if (
            !validateForm(
                ticker,
                quantity,
                price,
                sector,
                market
            )
        ) {
            return;
        }


        try {

            /*
             * FIX:
             * Backend route is:
             *
             * POST /portfolio/:userId/stocks
             *
             * NOT:
             * /add-stock
             */

            const res =
                await fetch(
                    `${API_BASE}/portfolio/${state.userId}/stocks`,
                    {
                        method: 'POST',

                        headers: {
                            'Content-Type':
                                'application/json'
                        },

                        body:
                            JSON.stringify({
                                ticker,
                                quantity,
                                buyPrice:
                                    price,
                                sector,
                                notes,
                                market
                            })
                    }
                );


            if (res.ok) {

                showToast(
                    `✓ ${ticker} added to ${market} portfolio`,
                    'success'
                );


                closeAddStockModal();
                clearForm();

                await fetchAllData();


            } else {

                const error =
                    await res
                        .json()
                        .catch(
                            () => ({})
                        );


                showToast(
                    error.message ||
                    error.error ||
                    'Failed to add stock',
                    'error'
                );
            }


        } catch (err) {

            console.error(
                'Error adding stock:',
                err
            );

            showToast(
                'Network error. Please try again.',
                'error'
            );
        }
    }


    /* ----------------------------------------
       WATCHLIST
       ---------------------------------------- */

    else if (type === 'watchlist') {

        ticker =
            sanitizeTicker(
                document.getElementById(
                    'watchTicker'
                ).value
            );


        sector =
            document.getElementById(
                'watchSector'
            ).value;


        watchingDuration =
            document.getElementById(
                'watchDuration'
            ).value;


        market =
            document.getElementById(
                'watchMarket'
            )?.value ||
            'NGX';


        notes =
            document.getElementById(
                'watchNotes'
            ).value;


        if (!ticker) {

            document.getElementById(
                'watchTickerError'
            ).textContent =
                'Please enter a ticker';

            return;
        }


        if (
            !market ||
            !['NGX', 'US'].includes(
                market
            )
        ) {

            document.getElementById(
                'watchMarketError'
            ).textContent =
                'Please select a market';

            return;
        }


        try {

            /*
             * FIX:
             *
             * Backend route:
             * POST /portfolio/:userId/watchlist
             */

           console.log('🔎 addStock userId:', state.userId);
console.log(
    '🔎 addStock URL:',
    `${API_BASE}/portfolio/${state.userId}/add-watchlist`
);

const res =
    await fetch(
        `${API_BASE}/portfolio/${state.userId}/add-watchlist`,
        {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                ticker,
                watchingDuration,
                sector: sector || null,
                notes,
                market
            })
        }
    );

            if (res.ok) {

                showToast(
                    `✓ ${ticker} added to watchlist`,
                    'success'
                );


                closeAddStockModal();
                clearForm();

                await fetchAllData();


            } else {

                const error =
                    await res
                        .json()
                        .catch(
                            () => ({})
                        );


                showToast(
                    error.message ||
                    error.error ||
                    'Failed to add to watchlist',
                    'error'
                );
            }


        } catch (err) {

            console.error(
                'Error adding to watchlist:',
                err
            );

            showToast(
                'Network error. Please try again.',
                'error'
            );
        }
    }
}

/* ============================================
   FAVORITES
   ============================================ */

function favKey(ticker, market) {
    return `${String(market || 'NGX').toUpperCase()}:${String(ticker || '').toUpperCase()}`;
}

function isFavorite(stock) {
    return state.favorites.includes(favKey(stock.ticker, stock.market));
}

function ensureFavoriteStyles() {
    if (document.getElementById('favoriteStyles')) return;
    
    const style = document.createElement('style');
    style.id = 'favoriteStyles';
    style.textContent = `
        .btn-star { color: #9ca3af; }
        .btn-star.active { color: #f59e0b; }
        .watchlist-card.is-favorite {
            border-left: 3px solid #f59e0b;
        }
    `;
    document.head.appendChild(style);
}
// Updates every star button's look without re-rendering the list
function syncStarButtons() {
    document.querySelectorAll('.btn-star').forEach(btn => {
        const m = (btn.getAttribute('onclick') || '')
            .match(/toggleFavorite\('([^']+)',\s*'([^']+)'\)/);
        
        if (!m) return;
        
        const fav = state.favorites.includes(favKey(m[1], m[2]));
        
        btn.classList.toggle('active', fav);
        
        const icon = btn.querySelector('i');
        if (icon) {
            icon.className = (fav ? 'fa-solid' : 'fa-regular') + ' fa-star';
        }
        
        // Keep the gold left border in sync too
        const card = btn.closest('.watchlist-card');
        if (card) {
            card.classList.toggle('is-favorite', fav);
        }
    });
}

// Re-renders the list, unless a card is open (that would collapse it)
function refreshFavoritesUI() {
    if (document.querySelector('.watchlist-analysis.active')) {
        syncStarButtons();
    } else {
        renderWatchlist();
    }
}

async function toggleFavorite(ticker, market) {
    const key = favKey(ticker, market);
    const previous = [...state.favorites];
    let next;

    if (previous.includes(key)) {
        next = previous.filter(k => k !== key);
    } else {
        if (previous.length >= MAX_FAVORITES) {
            showToast(
                `You can only favorite ${MAX_FAVORITES} stocks. Unstar one first.`,
                'warning'
            );
            return;
        }
        next = [...previous, key];
    }

    // Optimistic update: the UI changes instantly
    haptic(15);   // ← NEW: short tap
    state.favorites = next;
    saveToLocalStorage();
    refreshFavoritesUI();

    try {
        const res = await fetch(
            `${API_BASE}/portfolio/${state.userId}/favorites`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ favorites: next })
            }
        );

        if (!res.ok) throw new Error(`Status ${res.status}`);

    } catch (err) {
        console.error('Error saving favorites:', err);

        // Roll back so the UI matches the server
        state.favorites = previous;
        saveToLocalStorage();
        refreshFavoritesUI();
        showToast('Could not save favorite. Try again.', 'error');
    }
}

/* ============================================
   WATCHLIST DELETE
   ============================================ */

/* ============================================
   WATCHLIST DELETE (with undo)
   ============================================ */

// Removals waiting for the undo window to finish. key -> { timer, stock }
const pendingWatchlistRemovals = new Map();

function deleteFromWatchlist(ticker) {

    const stock = state.watchlist.stocks.find(s => s.ticker === ticker);
    if (!stock) return;

    const key = favKey(stock.ticker, stock.market);
    if (pendingWatchlistRemovals.has(key)) return;
    const wasFavorite = isFavorite(stock);   // ← NEW
    haptic(20);

    // Hide it from the list immediately
    state.watchlist.stocks = state.watchlist.stocks.filter(s => s !== stock);
    updateUI();

    // The server delete only happens after the undo window closes,
    // so Undo restores everything (date added, history, favorite)
    const timer = setTimeout(async () => {
        const ok = await performDeleteFromWatchlist(ticker, true);
        pendingWatchlistRemovals.delete(key);

        if (!ok) {                       // server refused: bring it back
            state.watchlist.stocks.push(stock);
            updateUI();
        }
    }, UNDO_TOAST_DURATION + 300);

    pendingWatchlistRemovals.set(key, { timer, stock });

    showToast(
        `${ticker} removed`,
        'success',
        {
            label: 'Undo',
            onClick: () => {
                clearTimeout(timer);
                pendingWatchlistRemovals.delete(key);
                state.watchlist.stocks.push(stock);
                if (wasFavorite && !state.favorites.includes(key)) {
    state.favorites.push(key);           // ← NEW
}
                saveToLocalStorage();
                updateUI();
                showToast(`${ticker} restored`, 'success');
            }
        },
        UNDO_TOAST_DURATION
    );
}

// Returns true when the server removed it
async function performDeleteFromWatchlist(ticker, quiet = false) {

    try {

        const res = await fetch(
            `${API_BASE}/portfolio/${state.userId}/remove-watchlist`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ticker })
            }
        );

        if (!res.ok) {
            const error = await res.json().catch(() => ({}));
            showToast(error.message || 'Failed to remove from watchlist', 'error');
            return false;
        }

        if (!quiet) {
            showToast(`${ticker} removed from watchlist`, 'success');
        }

        logLocalActivity({
            type: 'rejected',
            title: `${ticker} rejected`,
            description: 'Removed from watchlist'
        });

        await fetchAllData();
        return true;

    } catch (err) {
        console.error('Error deleting from watchlist:', err);
        showToast('Failed to remove from watchlist', 'error');
        return false;
    }
}

/* ============================================
   WATCHLIST EXPIRY POPUP
   ============================================ */

/* ============================================
   WATCHLIST EXPIRY POPUP
   ============================================ */

const EXTEND_OPTIONS = [
    { label: '+2 days',  days: 2 },
    { label: '+1 week',  days: 7 },
    { label: '+2 weeks', days: 14 }
];

// Midnight of a date, so we compare calendar days, not hours
const startOfDay = d =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

// "2d" -> 2, "1w" -> 7, "1m" -> 30
function durationToDays(duration) {
    const m = String(duration || '').trim().match(/^(\d+)\s*([dwm])/i);
    if (!m) return null;
    const unit = m[2].toLowerCase();
    return Number(m[1]) * (unit === 'w' ? 7 : unit === 'm' ? 30 : 1);
}

function getWatchExpiry(stock) {
    if (stock.expiresAt) {
        const e = new Date(stock.expiresAt);
        if (!Number.isNaN(e.getTime())) return e;
    }

    const days = durationToDays(stock.watchingDuration || '1w');
    const added = new Date(stock.dateAdded);

    if (days === null || Number.isNaN(added.getTime())) return null;

    const expiry = new Date(added);
    expiry.setDate(expiry.getDate() + days);
    return expiry;
}

/* ---------- "Decide later" pause ---------- */

// true = no expiry popup at all, until you leave the app and come back
let expiryDeferred = false;

function deferExpiry() {
    expiryDeferred = true;
    closeExpiryModal();
}

document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
        expiryDeferred = false;   // you left: clear the pause
        return;
    }
    checkWatchlistExpiry();       // you came back: show due stocks again
});

/* ---------- Styles ---------- */

function ensureExpiryStyles() {
    if (document.getElementById('expiryStyles')) return;

    const style = document.createElement('style');
    style.id = 'expiryStyles';
    style.textContent = `
        .expiry-modal {
            display: none;
            position: fixed;
            inset: 0;
            z-index: 10000000;
            background: rgba(0, 0, 0, 0.5);
            align-items: center;
            justify-content: center;
            padding: 16px;
        }
        .expiry-modal.active { display: flex; }
        .expiry-box {
            width: 100%;
            max-width: 400px;
            max-height: calc(100dvh - 32px);
            overflow-y: auto;
            background: var(--card-bg, #fff);
            color: var(--text-color, #111);
            border-radius: 16px;
            padding: 20px;
            box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
        }
        .expiry-tag {
            display: inline-block;
            font-size: 11px;
            font-weight: 700;
            padding: 3px 10px;
            border-radius: 999px;
            background: rgba(217, 119, 6, 0.15);
            color: #d97706;
            margin-bottom: 10px;
        }
        .expiry-head {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 14px;
        }
        .expiry-head h3 { margin: 0; font-size: 20px; }
        .expiry-sub { margin: 2px 0 0; font-size: 12px; opacity: 0.7; }
        .expiry-price { text-align: right; flex-shrink: 0; margin-left: 12px; white-space: nowrap; }
        .expiry-price .stock-change { font-size: 12px; }
        .expiry-price p { margin: 0; }
        .expiry-extend-label { font-size: 12px; opacity: 0.7; margin: 16px 0 6px; }
        .expiry-extend-row { display: flex; gap: 6px; }
        .expiry-extend-row button,
        .expiry-actions button {
            flex: 1;
            padding: 11px 8px;
            border-radius: 10px;
            font: inherit;
            font-weight: 600;
            font-size: 13px;
            cursor: pointer;
        }
        .expiry-extend-row button {
            border: 1px solid #6366f1;
            background: transparent;
            color: #6366f1;
        }
        .expiry-actions { display: flex; gap: 8px; margin-top: 12px; }
        .expiry-actions button { border: 0; }
        .expiry-remove { background: #dc2626; color: #fff; }
        .expiry-later { background: rgba(128, 128, 128, 0.2); color: inherit; }
        .expiry-title { display: flex; align-items: center; gap: 12px; min-width: 0; }
        .expiry-title > div:last-child { min-width: 0; }
        .expiry-title .stock-avatar {
            width: 64px;
            height: 64px;
            flex-shrink: 0;
            padding: 6px !important;
            border-radius: 14px;
            border: 1px solid rgba(128, 128, 128, 0.2);
        }
        .expiry-history-toggle {
            width: 100%;
            margin-top: 14px;
            padding: 11px;
            border-radius: 10px;
            border: 1px solid rgba(128, 128, 128, 0.35);
            background: transparent;
            color: inherit;
            font: inherit;
            font-weight: 600;
            font-size: 13px;
            cursor: pointer;
        }
        .expiry-history-panel { margin-top: 10px; }
    `;
    document.head.appendChild(style);
}

function closeExpiryModal() {
    const modal = document.getElementById('expiryModal');
    if (modal) modal.classList.remove('active');
    trackModalClose('expiryModal');
}

/* ---------- Check which stock is due ---------- */

function checkWatchlistExpiry() {

    if (!state.pricesFromServer) return;        // wait for real server data
    if (expiryDeferred) return;                 // "Decide later" was pressed
    if (isUserInteractingWithLists()) return;   // something is open

    const today = startOfDay(new Date());

    const due = (state.watchlist.stocks || []).find(stock => {
        if (isFavorite(stock)) return false;    // favorites never expire
        const expiry = getWatchExpiry(stock);
        return expiry && startOfDay(expiry) <= today;
    });

    if (due) showExpiryModal(due);
}

/* ---------- The popup ---------- */

function showExpiryModal(stock) {

    ensureExpiryStyles();
    ensureChartRangeStyles();

    let modal = document.getElementById('expiryModal');

    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'expiryModal';
        modal.className = 'expiry-modal';
        document.body.appendChild(modal);
    }

    const market = stock.market || 'NGX';
    const sign = market === 'US' ? '$' : '₦';

    const score = getConfidenceScore(stock);
    const signal = getConfidenceSignal(stock);
    const breakdown = getConfidenceBreakdown(stock);
    const confClass = getConfidenceClass(score, signal);
    const signalLabel = formatConfidenceSignal(signal);

    const priceAtAdd = stock.priceAtAdd ?? stock.currentPrice;
    let change = 0;
    if (priceAtAdd && stock.currentPrice != null) {
        change = ((stock.currentPrice - priceAtAdd) / priceAtAdd) * 100;
    }

    const daysAgo = Math.round(
        (startOfDay(new Date()) - startOfDay(getWatchExpiry(stock))) / 86400000
    );

    const expiredBefore = daysAgo > 0;

    const endedLabel =
        daysAgo <= 0 ? 'ENDS TODAY' :
        daysAgo === 1 ? 'ENDED YESTERDAY' :
        `ENDED ${daysAgo} DAYS AGO`;

    const sinceAddedText =
        stock.currentPrice != null
            ? `${change >= 0 ? '+' : ''}${change.toFixed(1)}% since added`
            : '—';

    const safeTicker = escapeHtml(stock.ticker);
    const safeMarket = escapeHtml(market);

    modal.innerHTML = `
        <div class="expiry-box">

            <span class="expiry-tag">${endedLabel}</span>

            <div class="expiry-head">
                <div class="expiry-title">
                    ${stockAvatarHtml(stock, 0)}
                    <div>
                        <h3 class="expiry-ticker">${safeTicker}</h3>
                        <p class="expiry-sub">
                            Watched for ${escapeHtml(stock.watchingDuration || '1w')}
                            • added ${formatDate(stock.dateAdded)}
                        </p>
                    </div>
                </div>
                <div class="expiry-price">
                    <p class="stock-value">
                        ${stock.currentPrice != null
                            ? sign + formatNumber(stock.currentPrice)
                            : '—'}
                    </p>
                    <p class="stock-change ${expiredBefore ? '' : (change >= 0 ? 'positive' : 'negative')}"
                       id="expiry-change"
                       data-ticker="${safeTicker}"
                       data-fallback="${escapeHtml(sinceAddedText)}"
                       data-fallback-class="${change >= 0 ? 'positive' : 'negative'}">
                        ${expiredBefore && stock.currentPrice != null
                            ? 'Calculating…'
                            : escapeHtml(sinceAddedText)}
                    </p>
                </div>
            </div>

            <div class="confidence-header">
                <div>
                    <p class="analysis-title">Confidence</p>
                    <p class="analysis-subtitle">
                        ${stock.confidenceLevel?.dataDays > 0
                            ? `Based on ${stock.confidenceLevel.dataDays} real trading days`
                            : 'Historical data pending'}
                    </p>
                </div>

                <div class="confidence-score-large ${confClass}">
                    ${score !== null ? score : '—'}
                </div>
            </div>

            ${signalLabel
                ? `<div class="confidence-signal ${confClass}">${escapeHtml(signalLabel)}</div>`
                : ''}

            <div class="confidence-components">
                ${renderConfidenceMetric('Momentum', breakdown?.momentum)}
                ${renderConfidenceMetric('Stability', breakdown?.stability)}
                ${renderConfidenceMetric('Volatility', breakdown?.volatility)}
                ${renderConfidenceMetric('Volume', breakdown?.volume)}
                ${renderConfidenceMetric('Sector', breakdown?.sector)}
            </div>

            <div class="confidence-history" id="confidence-history-expiry"></div>

            <button type="button" class="expiry-history-toggle" id="expiry-history-toggle">
                View price history ▾
            </button>

            <div class="expiry-history-panel" id="expiry-history-panel" style="display:none;">

                <div class="analysis-section-header">
                    <div>
                        <p class="analysis-title">Price History</p>
                        <p class="analysis-subtitle">Real market data</p>
                    </div>
                    <span class="chart-loading" id="chart-loading-expiry">Loading...</span>
                </div>

                <div class="chart-range-buttons" id="chart-ranges-expiry">
                    <button type="button" class="chart-range-btn" data-days="7"
                        onclick="changeChartRange('${safeTicker}', '${safeMarket}', 'expiry', 7)">7D</button>
                    <button type="button" class="chart-range-btn" data-days="14"
                        onclick="changeChartRange('${safeTicker}', '${safeMarket}', 'expiry', 14)">2W</button>
                    <button type="button" class="chart-range-btn active" data-days="30"
                        onclick="changeChartRange('${safeTicker}', '${safeMarket}', 'expiry', 30)">1M</button>
                    <button type="button" class="chart-range-btn" data-days="60"
                        onclick="changeChartRange('${safeTicker}', '${safeMarket}', 'expiry', 60)">2M</button>
                </div>

                <div class="stock-history-chart" id="stock-chart-expiry">
                    <div class="chart-placeholder">Loading...</div>
                </div>
            </div>

            <p class="expiry-extend-label">Keep watching it?</p>

            <div class="expiry-extend-row">
                ${EXTEND_OPTIONS.map(o => `
                    <button type="button" data-extend="${o.days}">${o.label}</button>
                `).join('')}
            </div>

            <div class="expiry-actions">
                <button type="button" class="expiry-remove">Remove</button>
                <button type="button" class="expiry-later">Decide later</button>
            </div>

        </div>
    `;

    // Tapping the dark area counts as "Decide later"
    modal.onclick = e => {
        if (e.target === modal) deferExpiry();
    };

    // Expand / collapse the price history
    const toggle = modal.querySelector('#expiry-history-toggle');
    const panel = modal.querySelector('#expiry-history-panel');

    toggle.addEventListener('click', () => {
        const opening = panel.style.display === 'none';
        panel.style.display = opening ? 'block' : 'none';
        toggle.textContent = opening ? 'Hide price history ▴' : 'View price history ▾';
        if (opening) loadWatchlistChart(stock.ticker, market, 'expiry', 30);
    });

    modal.querySelectorAll('[data-extend]').forEach(btn => {
        btn.addEventListener('click', () => {
            closeExpiryModal();
            extendWatchlistStock(stock.ticker, market, Number(btn.dataset.extend));
        });
    });

    modal.querySelector('.expiry-remove').addEventListener('click', () => {
        closeExpiryModal();
        performDeleteFromWatchlist(stock.ticker);
    });

    // Pauses ALL expiry popups until you leave and come back
    modal.querySelector('.expiry-later').addEventListener('click', deferExpiry);

    modal.classList.add('active');
    trackModalOpen('expiryModal');

    loadConfidenceHistory(stock.ticker, market, 'expiry');

    if (expiredBefore && stock.currentPrice != null) {
        loadExpiryPeriodChange(stock, market);
    }
}
async function extendWatchlistStock(ticker, market, extraDays) {

    try {

        const res = await fetch(
            `${API_BASE}/portfolio/${state.userId}/watchlist/${encodeURIComponent(ticker)}/extend`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ market, extraDays })
            }
        );

        if (!res.ok) {
            const error = await res.json().catch(() => ({}));
            showToast(error.message || 'Failed to extend', 'error');
            return;
        }

        showToast(`${ticker} extended by ${extraDays} days`, 'success');
        haptic(15);   // ← NEW

        await fetchAllData(); // also checks for the next due stock

    } catch (err) {
        console.error('Error extending watchlist stock:', err);
        showToast('Failed to extend', 'error');
    }
}
/* ============================================
   WATCH-PERIOD RESULT (price at add -> close on expiry day)
   ============================================ */

const periodHistoryCache = new Map();

// Local date as YYYY-MM-DD (same format the history rows use)
function ymd(d) {
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function daysBetween(a, b) {
    return (Date.parse(b) - Date.parse(a)) / 86400000;
}

async function loadExpiryPeriodChange(stock, market) {

    const el = document.getElementById('expiry-change');
    if (!el) return;

    const showFallback = () => {
        if (el.dataset.ticker !== stock.ticker) return;
        el.textContent = el.dataset.fallback;
        el.className = `stock-change ${el.dataset.fallbackClass}`;
    };

    try {

        const added = new Date(stock.dateAdded);
        const addedStr = ymd(added);
        const expiryStr = ymd(getWatchExpiry(stock));

        // The backend counts TRADING days back from today, so ask for
        // enough to reach the day the stock was added
        const calendarDays =
            Math.ceil((Date.now() - added.getTime()) / 86400000);

        const days =
            Math.min(365, Math.ceil(calendarDays * 5 / 7) + 8);

        const cacheKey = `${market}:${stock.ticker}:${days}`;
        let rows = periodHistoryCache.get(cacheKey);

        if (!rows) {

            const res = await fetch(
                `${API_BASE}/stocks/history/${encodeURIComponent(stock.ticker)}` +
                `?market=${encodeURIComponent(market)}&days=${days}`
            );

            if (!res.ok) throw new Error(`History ${res.status}`);

            const data = await res.json();
            const list = Array.isArray(data) ? data : data.data;

            rows = (list || [])
                .map(r => ({
                    date: String(r.date || '').slice(0, 10),
                    close: Number(r.close ?? r.price)
                }))
                .filter(r => r.date && r.close > 0)
                .sort((a, b) => a.date.localeCompare(b.date));

            periodHistoryCache.set(cacheKey, rows);
        }

        // End price: last close ON or BEFORE the expiry day
        const endRow =
            [...rows].reverse().find(r => r.date <= expiryStr);

        // The data must really reach the expiry day (weekends allowed)
        if (!endRow || daysBetween(endRow.date, expiryStr) > 5) {
            return showFallback();
        }

        // Start price: the price saved when it was added, else the
        // last close on or before the add date
        let start = Number(stock.priceAtAdd);

        if (!(start > 0)) {
            const startRow =
                [...rows].reverse().find(r => r.date <= addedStr);
            start = startRow ? startRow.close : NaN;
        }

        if (!(start > 0) || endRow.date < addedStr) {
            return showFallback();
        }

        // The popup may have been closed or replaced while loading
        if (el.dataset.ticker !== stock.ticker) return;

        const pct = ((endRow.close - start) / start) * 100;
        const sign = market === 'US' ? '$' : '₦';

        el.textContent =
            `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}% during watch`;

        el.className =
            `stock-change ${pct >= 0 ? 'positive' : 'negative'}`;

        el.title =
            `${sign}${formatNumber(start)} when added → ` +
            `${sign}${formatNumber(endRow.close)} on ${endRow.date}`;

    } catch (err) {
        console.error('[Expiry] period change failed:', err);
        showFallback();
    }
}

/* ============================================
   LOCAL ACTIVITY
   ============================================ */

function logLocalActivity({
    type,
    title,
    description
}) {

    state.localActivity.unshift({
        type,
        title,
        description,
        date:
            new Date().toISOString()
    });


    saveLocalActivity();

    renderActivity();
}


function saveLocalActivity() {

    localStorage.setItem(
        'portfolioTrackerLocalActivity',

        JSON.stringify(
            state.localActivity
        )
    );
}


function loadLocalActivity() {

    const saved =
        localStorage.getItem(
            'portfolioTrackerLocalActivity'
        );


    if (saved) {

        try {

            state.localActivity =
                JSON.parse(saved);


        } catch (err) {

            console.error(
                'Error parsing local activity:',
                err
            );

            state.localActivity = [];
        }
    }


    const clearedAt =
        localStorage.getItem(
            'portfolioTrackerActivityClearedAt'
        );


    if (clearedAt) {
        state.activityClearedAt =
            clearedAt;
    }
}


/* ============================================
   CLEAR ALL ACTIVITY
   ============================================ */

function setupClearActivityButton() {

    let btn =
        document.getElementById(
            'clearActivityBtn'
        );


    if (!btn) {

        const filterEl =
            document.getElementById(
                'activityFilter'
            );


        if (!filterEl) {
            return;
        }


        btn =
            document.createElement(
                'button'
            );


        btn.id =
            'clearActivityBtn';

        btn.type =
            'button';

        btn.className =
            'btn-clear-activity';

        btn.textContent =
            'Clear all';

        btn.style.marginLeft =
            '8px';


        filterEl.insertAdjacentElement(
            'afterend',
            btn
        );
    }


    btn.addEventListener(
        'click',
        clearAllActivity
    );
}


function clearAllActivity() {

    if (
        (
            getCombinedActivity() ||
            []
        ).length === 0
    ) {

        showToast(
            'No activity to clear',
            'warning'
        );

        return;
    }


    openConfirmModal(

        'Clear Activity',

        'Clear all recent activity?',

        'This clears it from view on this device. You can undo right after.',

        () => {

            const previousLocalActivity =
                JSON.parse(
                    JSON.stringify(
                        state.localActivity
                    )
                );


            const previousClearedAt =
                state.activityClearedAt;


            const now =
                new Date().toISOString();


            state.localActivity = [];

            saveLocalActivity();


            state.activityClearedAt =
                now;


            localStorage.setItem(
                'portfolioTrackerActivityClearedAt',
                now
            );


            renderActivity();

            closeConfirmModal();


            showToast(
                '✓ Activity cleared',
                'success',

                {
                    label: 'Undo',

                    onClick: () => {

                        state.localActivity =
                            previousLocalActivity;

                        saveLocalActivity();


                        state.activityClearedAt =
                            previousClearedAt;


                        if (
                            previousClearedAt
                        ) {

                            localStorage.setItem(
                                'portfolioTrackerActivityClearedAt',
                                previousClearedAt
                            );

                        } else {

                            localStorage.removeItem(
                                'portfolioTrackerActivityClearedAt'
                            );
                        }


                        renderActivity();


                        showToast(
                            '✓ Activity restored',
                            'success'
                        );
                    }
                },

                UNDO_TOAST_DURATION
            );
        }
    );
}


/*



/* ============================================
   ============================================ */

function openWatchlistToPortfolioModal(ticker) {

    openInputModal({
        title: 'Add to Portfolio',
        message: `Add ${ticker} to your portfolio?`,
        submitLabel: 'Add',
        fields: [
            { name: 'quantity', label: 'Number of shares', integer: true },
            { name: 'price', label: 'Entry price per share' }
        ],
        onSubmit: v =>
            moveWatchlistToPortfolio(ticker, v.quantity, v.price)
    });
}


function openEditStockModal(ticker, market) {

    const stock = state.portfolio.stocks.find(
        s => s.ticker === ticker && s.market === market
    );

    if (!stock) return;

    openInputModal({
        title: `Edit ${ticker}`,
        message: 'This changes your recorded quantity and average buy price.',
        submitLabel: 'Save',
        fields: [
            { name: 'quantity', label: 'Quantity', value: stock.quantity, integer: true },
            { name: 'price', label: 'Average buy price', value: stock.buyPrice }
        ],
        onSubmit: v =>
            editStockConfirmed(ticker, market, v.quantity, v.price)
    });
}


function confirmSellFromDetail(ticker, market) {

    const stock = state.portfolio.stocks.find(
        s => s.ticker === ticker && s.market === market
    );

    if (!stock) return;

    const currencySign = market === 'US' ? '$' : '₦';

    openInputModal({
        title: `Sell ${stock.ticker}`,
        message: `You own ${stock.quantity} shares.`,
        submitLabel: 'Continue',
        fields: [{
            name: 'quantity',
            label: 'Shares to sell',
            value: stock.quantity,
            integer: true,
            max: stock.quantity
        }],
        onSubmit: v => {

            const sellQty = v.quantity;

            // Selling can't be undone, so keep the final confirm step
            openConfirmModal(
                'Sell Stock',
                `Sell ${sellQty} of ${stock.quantity} shares of ${stock.ticker}?`,
                `Entry: ${currencySign}${formatNumber(stock.buyPrice)} | Current: ${
                    stock.currentPrice != null
                        ? currencySign + formatNumber(stock.currentPrice)
                        : '—'
                }`,
                () => sellStockConfirmed(stock.ticker, sellQty, market)
            );
        }
    });
}


async function moveWatchlistToPortfolio(
    ticker,
    quantity,
    buyPrice
) {

    try {

        /*
         * FIX:
         *
         * Backend route:
         *
         * POST
         * /portfolio/:userId/watchlist/:ticker/add-to-portfolio
         */

        const res =
            await fetch(
                `${API_BASE}/portfolio/${state.userId}/watchlist/${encodeURIComponent(ticker)}/add-to-portfolio`,
                {
                    method: 'POST',

                    headers: {
                        'Content-Type':
                            'application/json'
                    },

                    body:
                        JSON.stringify({
                            quantity,
                            buyPrice
                        })
                }
            );


        if (res.ok) {

            showToast(
                `✓ ${ticker} moved to portfolio`,
                'success'
            );


            closeConfirmModal();

            await fetchAllData();


        } else {

            const error =
                await res
                    .json()
                    .catch(
                        () => ({})
                    );


            showToast(
                error.message ||
                'Failed to move stock',
                'error'
            );
        }


    } catch (err) {

        console.error(
            'Error moving to portfolio:',
            err
        );

        showToast(
            'Failed to move stock',
            'error'
        );
    }
}


/* ============================================
   GET STOCK PRICE
   ============================================ */

async function getStockPrice(
    ticker,
    market
) {

    try {

        const params =
            new URLSearchParams();


        if (market) {
            params.set(
                'market',
                market
            );
        }


        const query =
            params.toString()
                ? `?${params.toString()}`
                : '';


        const res =
            await fetch(
                `${API_BASE}/stocks/price/${encodeURIComponent(ticker)}${query}`
            );


        if (res.ok) {
            return await res.json();
        }


        return null;


    } catch (err) {

        console.error(
            'Error fetching price:',
            err
        );

        return null;
    }
}


/* ============================================
   EDIT EXISTING POSITION
   ============================================ */




async function editStockConfirmed(
    ticker,
    market,
    quantity,
    buyPrice
) {

    try {

        const res =
            await fetch(
                `${API_BASE}/portfolio/${state.userId}/edit-stock`,
                {
                    method: 'POST',

                    headers: {
                        'Content-Type':
                            'application/json'
                    },

                    body:
                        JSON.stringify({
                            ticker,
                            market,
                            quantity,
                            buyPrice
                        })
                }
            );


        if (res.ok) {

            showToast(
                `✓ ${ticker} updated`,
                'success'
            );


            closeConfirmModal();

            await fetchAllData();


        } else {

            const error =
                await res
                    .json()
                    .catch(
                        () => ({})
                    );


            showToast(
                error.message ||
                'Failed to update stock',
                'error'
            );
        }


    } catch (err) {

        console.error(
            'Error editing stock:',
            err
        );

        showToast(
            'Failed to update stock',
            'error'
        );
    }
}


/* ============================================
   FORM VALIDATION
   ============================================ */

function validateForm(
    ticker,
    quantity,
    price,
    sector,
    market
) {

    let isValid = true;


    const tickerError =
        document.getElementById(
            'tickerError'
        );

    const quantityError =
        document.getElementById(
            'quantityError'
        );

    const priceError =
        document.getElementById(
            'priceError'
        );

    const sectorError =
        document.getElementById(
            'sectorError'
        );


    if (tickerError) {
        tickerError.textContent = '';
    }

    if (quantityError) {
        quantityError.textContent = '';
    }

    if (priceError) {
        priceError.textContent = '';
    }

    if (sectorError) {
        sectorError.textContent = '';
    }


    const marketErrorEl =
        document.getElementById(
            'marketError'
        );


    if (marketErrorEl) {
        marketErrorEl.textContent = '';
    }


    if (!ticker) {

        if (tickerError) {
            tickerError.textContent =
                'Please enter a ticker';
        }

        isValid = false;
    }


    if (
        !quantity ||
        quantity <= 0
    ) {

        if (quantityError) {
            quantityError.textContent =
                'Quantity must be positive';
        }

        isValid = false;
    }


    if (
        !price ||
        price <= 0
    ) {

        if (priceError) {
            priceError.textContent =
                'Price must be positive';
        }

        isValid = false;
    }


    if (!sector) {

        if (sectorError) {
            sectorError.textContent =
                'Please select a sector';
        }

        isValid = false;
    }


    const marketSelectEl =
        document.getElementById(
            'addMarket'
        );


    if (
        marketSelectEl &&
        (
            !market ||
            !['NGX', 'US'].includes(
                market
            )
        )
    ) {

        if (marketErrorEl) {
            marketErrorEl.textContent =
                'Please select a market';
        }

        isValid = false;
    }


    return isValid;
}


function validateQuantity(e) {

    const val =
        parseInt(
            e.target.value
        );


    if (val <= 0) {

        e.target.classList.add(
            'error'
        );


        const error =
            document.getElementById(
                'quantityError'
            );


        if (error) {
            error.textContent =
                'Must be positive';
        }


    } else {

        e.target.classList.remove(
            'error'
        );


        const error =
            document.getElementById(
                'quantityError'
            );


        if (error) {
            error.textContent = '';
        }
    }
}


function validatePrice(e) {

    const val =
        parseFloat(
            e.target.value
        );


    if (val <= 0) {

        e.target.classList.add(
            'error'
        );


        const error =
            document.getElementById(
                'priceError'
            );


        if (error) {
            error.textContent =
                'Must be positive';
        }


    } else {

        e.target.classList.remove(
            'error'
        );


        const error =
            document.getElementById(
                'priceError'
            );


        if (error) {
            error.textContent = '';
        }
    }
}


/* ============================================
   AUTOCOMPLETE
   ============================================ */

let autocompleteTimer = null;
async function handleAutocomplete(
    e,
    dropdownId,
    inputId,
    sectorId,
    marketId
) {
    const query =
        e.target.value.trim();

    const dropdown =
        document.getElementById(
            dropdownId
        );

    if (!dropdown) {
        return;
    }

    // Clear previous timer
    clearTimeout(
        autocompleteTimer
    );

    // Hide dropdown if input is empty
    if (!query) {
        dropdown.classList.remove(
            'active'
        );

        dropdown.innerHTML = '';

        return;
    }

    // Debounce API request
    autocompleteTimer =
        setTimeout(
            async () => {
                try {
                    const response =
                        await fetch(
                            `${API_BASE}/stocks/search?q=${encodeURIComponent(query)}`
                        );

                    if (!response.ok) {
                        throw new Error(
                            'Stock search failed'
                        );
                    }

                    const data =
                        await response.json();

                    const matches =
                        data.results || [];

                    // No results
                    if (
                        matches.length === 0
                    ) {
                        dropdown.classList.remove(
                            'active'
                        );

                        dropdown.innerHTML = '';

                        return;
                    }

                    dropdown.innerHTML =
                        matches
                            .map(
                                (
                                    stock,
                                    i
                                ) => `
                                    <div
                                        class="autocomplete-item"
                                        onclick="selectStock(
                                            '${escapeHtml(stock.ticker)}',
                                            '${escapeHtml(stock.sector || '')}',
                                            '${escapeHtml(stock.market || '')}',
                                            '${inputId}',
                                            '${sectorId}',
                                            '${marketId}'
                                        )"
                                    >
                                        <div
                                            class="autocomplete-avatar"
                                            style="background: ${
                                                API_COLORS[
                                                    i %
                                                    API_COLORS.length
                                                ]
                                            }"
                                        >
                                            ${escapeHtml(
                                                stock.ticker[0]
                                            )}
                                        </div>

                                        <div class="autocomplete-content">
                                            <p class="autocomplete-ticker">
                                                ${escapeHtml(
                                                    stock.ticker
                                                )}
                                            </p>

                                            <p class="autocomplete-name">
                                                ${escapeHtml(
                                                    stock.name
                                                )}
                                            </p>

                                            <p class="autocomplete-meta">
                                                ${escapeHtml(
                                                    stock.market || ''
                                                )}
                                                ${
                                                    stock.sector
                                                        ? ` • ${escapeHtml(stock.sector)}`
                                                        : ''
                                                }
                                            </p>
                                        </div>
                                    </div>
                                `
                            )
                            .join('');

                    dropdown.classList.add(
                        'active'
                    );

                } catch (error) {
                    console.error(
                        'Autocomplete error:',
                        error
                    );

                    dropdown.classList.remove(
                        'active'
                    );
                }
            },
            300
        );
}



function selectStock(
    ticker,
    sector,
    market,
    inputId,
    sectorId,
    marketId
) {
    const input =
        document.getElementById(
            inputId
        );

    const sectorInput =
        document.getElementById(
            sectorId
        );

    const marketInput =
        document.getElementById(
            marketId
        );

    if (input) {
        input.value = ticker;
    }

    if (marketInput) {
        marketInput.value = market;
    }

    if (sectorInput) {
        sectorInput.value = sector;
    }

    const dropdown =
        input?.parentElement
            ?.querySelector(
                '.autocomplete-dropdown'
            );

    if (dropdown) {
        dropdown.classList.remove(
            'active'
        );
    }
}


/* ============================================
   MODAL HANDLING
   ============================================ */
   
   /* ============================================
   INPUT POPUP (replaces prompt())
   ============================================ */

function ensureInputModalStyles() {
    if (document.getElementById('inputModalStyles')) return;

    const style = document.createElement('style');
    style.id = 'inputModalStyles';
    style.textContent = `
        .input-modal {
            display: none;
            position: fixed;
            inset: 0;
            z-index: 10000;
            background: rgba(0, 0, 0, 0.5);
            align-items: center;
            justify-content: center;
            padding: 16px;
        }
        .input-modal.active { display: flex; }
        .input-modal-box {
            width: 100%;
            max-width: 360px;
            background: var(--card-bg, #fff);
            color: var(--text-color, #111);
            border-radius: 16px;
            padding: 20px;
            box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
        }
        .input-modal-box h3 { margin: 0 0 6px; font-size: 18px; }
        .input-modal-msg { margin: 0 0 14px; font-size: 13px; opacity: 0.75; }
        .input-modal-field { display: block; margin-bottom: 12px; }
        .input-modal-field span { display: block; font-size: 13px; margin-bottom: 4px; }
        .input-modal-field input {
            width: 100%;
            padding: 11px 12px;
            border-radius: 10px;
            border: 1px solid var(--border-color, #d1d5db);
            font: inherit;
            box-sizing: border-box;
        }
        .input-modal-error { min-height: 16px; margin: 0 0 8px; font-size: 12px; color: #dc2626; }
        .input-modal-actions { display: flex; gap: 8px; }
        .input-modal-actions button {
            flex: 1;
            padding: 12px;
            border: 0;
            border-radius: 10px;
            font: inherit;
            font-weight: 600;
            cursor: pointer;
        }
        .input-modal-cancel { background: rgba(128, 128, 128, 0.2); color: inherit; }
        .input-modal-submit { background: #6366f1; color: #fff; }
    `;
    document.head.appendChild(style);
}

function closeInputModal() {
    const modal = document.getElementById('inputModal');
    if (modal) modal.classList.remove('active');
    trackModalClose('inputModal');
}

// config: { title, message, submitLabel, fields:[{name,label,value,integer,max}], onSubmit(values) }
function openInputModal(config) {

    ensureInputModalStyles();

    let modal = document.getElementById('inputModal');

    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'inputModal';
        modal.className = 'input-modal';
        document.body.appendChild(modal);
    }

    modal.innerHTML = `
        <div class="input-modal-box">
            <h3>${escapeHtml(config.title)}</h3>
            ${config.message
                ? `<p class="input-modal-msg">${escapeHtml(config.message)}</p>`
                : ''}
            ${config.fields.map(f => `
                <label class="input-modal-field">
                    <span>${escapeHtml(f.label)}</span>
                    <input
                        type="number"
                        inputmode="decimal"
                        step="any"
                        id="inputModal-${escapeHtml(f.name)}"
                        value="${escapeHtml(f.value ?? '')}"
                    >
                </label>
            `).join('')}
            <p class="input-modal-error" id="inputModalError"></p>
            <div class="input-modal-actions">
                <button type="button" class="input-modal-cancel">Cancel</button>
                <button type="button" class="input-modal-submit">
                    ${escapeHtml(config.submitLabel || 'Confirm')}
                </button>
            </div>
        </div>
    `;

    modal.onclick = e => {
        if (e.target === modal) closeInputModal();   // tap the dark area
    };

    modal.querySelector('.input-modal-cancel')
        .addEventListener('click', closeInputModal);

    modal.querySelector('.input-modal-submit')
        .addEventListener('click', () => {

            const error = document.getElementById('inputModalError');
            const values = {};

            for (const f of config.fields) {

                const v = parseFloat(
                    document.getElementById(`inputModal-${f.name}`).value
                );

                if (
                    !(v > 0) ||
                    (f.integer && !Number.isInteger(v)) ||
                    (f.max && v > f.max)
                ) {
                    error.textContent =
                        f.max && v > f.max
                            ? `${f.label} can't be more than ${f.max}`
                            : `Enter a valid ${f.label.toLowerCase()}`;
                    return;
                }

                values[f.name] = v;
            }

            closeInputModal();
            config.onSubmit(values);
        });

    modal.classList.add('active');
    trackModalOpen('inputModal');

    setTimeout(() => {
        const first = modal.querySelector('input');
        if (first) first.focus();
    }, 50);
}

function openAddStockModal() {
    const modal = document.getElementById('addStockModal');
    
    if (modal) {
        modal.classList.add('active');
        trackModalOpen('addStockModal'); // ← NEW
    }
}

function closeAddStockModal() {
    const modal = document.getElementById('addStockModal');
    
    if (modal) {
        modal.classList.remove('active');
        trackModalClose('addStockModal'); // ← NEW
    }
}


function clearForm() {

    const ids = [
        'addTicker',
        'addQuantity',
        'addPrice',
        'addSector',
        'addNotes'
    ];


    ids.forEach(id => {

        const el =
            document.getElementById(
                id
            );


        if (el) {
            el.value = '';
        }
    });


    const addMarket =
        document.getElementById(
            'addMarket'
        );


    if (addMarket) {
        addMarket.value = '';
    }


    const watchTicker =
        document.getElementById(
            'watchTicker'
        );

    if (watchTicker) {
        watchTicker.value = '';
    }


    const watchDuration =
        document.getElementById(
            'watchDuration'
        );

    if (watchDuration) {
        watchDuration.value = '2d';
    }


    const watchSector =
        document.getElementById(
            'watchSector'
        );

    if (watchSector) {
        watchSector.value = '';
    }


    const watchNotes =
        document.getElementById(
            'watchNotes'
        );

    if (watchNotes) {
        watchNotes.value = '';
    }


    const watchMarket =
        document.getElementById(
            'watchMarket'
        );


    if (watchMarket) {
        watchMarket.value = '';
    }


    document
        .querySelectorAll('.duration-btn')
        .forEach(
            (b, i) => {

                b.classList.toggle(
                    'active',
                    i === 0
                );
            }
        );


    const errorIds = [
        'tickerError',
        'quantityError',
        'priceError',
        'sectorError',
        'marketError',
        'watchTickerError',
        'watchMarketError'
    ];


    errorIds.forEach(id => {

        const el =
            document.getElementById(
                id
            );


        if (el) {
            el.textContent = '';
        }
    });
}


function openConfirmModal(title, message, details, callback) {

    const titleEl = document.getElementById('confirmTitle');
    const messageEl = document.getElementById('confirmMessage');
    const detailsEl = document.getElementById('confirmDetails');
    const submitEl = document.getElementById('confirmSubmit');

    if (titleEl) titleEl.textContent = title;
    if (messageEl) messageEl.textContent = message;
    if (detailsEl) detailsEl.textContent = details;
    if (submitEl) submitEl.onclick = callback;

    const modal = document.getElementById('confirmModal');

    if (modal) {
        modal.style.zIndex = 9999;
        modal.classList.add('active');
        trackModalOpen('confirmModal');       // ← NEW
    }
}

function closeConfirmModal() {
    const modal = document.getElementById('confirmModal');

    if (!modal) {
        return;
    }

    modal.style.zIndex = '';
    modal.classList.remove('active');
    trackModalClose('confirmModal');          // ← NEW
}

/* ============================================
   STOCK DETAIL MODAL
   ============================================ */

let selectedStockForDetail = null;

async function showStockDetailModal(ticker, market) {
    
    selectedStockForDetail = { ticker, market };
    
    const stock = state.portfolio.stocks.find(
        s => s.ticker === ticker && s.market === market
    );
    
    if (!stock) {
        return;
    }
    
    const currencySign = market === 'US' ? '$' : '₦';
    const confidenceScore = getConfidenceScore(stock);
    
    const detailStockName = document.getElementById('detailStockName');
    if (detailStockName) {
        detailStockName.textContent = ticker;
    }
    
    const detailConfidence = document.getElementById('detailConfidence');
    if (detailConfidence) {
        detailConfidence.textContent =
            confidenceScore !== null ? confidenceScore : 'N/A';
    }
    
    const detailPrice = document.getElementById('detailPrice');
    if (detailPrice) {
        detailPrice.textContent =
            stock.currentPrice != null ?
            `${currencySign}${formatNumber(stock.currentPrice)}` :
            '—';
    }
    
    await fetchAndDisplayStockStats(ticker, market);
    
    const modal = document.getElementById('stockDetailModal');
    
    if (modal) {
        modal.classList.add('active');
        trackModalOpen('stockDetailModal'); // ← NEW
    }
}

function closeStockDetailModal() {
    const modal = document.getElementById('stockDetailModal');
    
    if (modal) {
        modal.classList.remove('active');
        trackModalClose('stockDetailModal'); // ← NEW
    }
    
    selectedStockForDetail = null;
}

async function fetchAndDisplayStockStats(
    ticker,
    market
) {

    try {

        /*
         * FIX:
         * Pass market to backend.
         */

        const res =
            await fetch(
                `${API_BASE}/stocks/price/${encodeURIComponent(ticker)}?market=${encodeURIComponent(market)}`
            );


        if (!res.ok) {

            throw new Error(
                'Unable to load stock stats'
            );
        }


        const data =
            await res.json();


        const currencySign =
            market === 'US'
                ? '$'
                : '₦';


        const change =
            Number(data.change);


        const changePercent =
            Number(
                data.changePercent
            );

        const extraRows = [];

        if (data.fetchedAt) {
            extraRows.push(['As of', formatPriceTime(data.fetchedAt)]);
        }

        if (data.sourceTimestamp) {
            extraRows.push(['Last trade', formatPriceTime(data.sourceTimestamp)]);
        }

        if (
            data.price == null &&
            data.lastKnown &&
            data.lastKnown.price != null
        ) {
            extraRows.push([
                'Last known',
                `${currencySign}${formatNumber(data.lastKnown.price)} ` +
                `(${formatPriceTime(data.lastKnown.fetchedAt)})`
            ]);
        }

        const extraRowsHtml = extraRows.map(([label, value]) => `
            <div class="stat-row">
                <span class="stat-label">${escapeHtml(label)}</span>
                <span class="stat-value">${escapeHtml(value)}</span>
            </div>
        `).join('');


        const statsHtml = `

            <div class="stat-row">

                <span class="stat-label">
                    Price
                </span>

                <span class="stat-value">

                    ${
                        data.price != null
                            ? currencySign +
                              formatNumber(
                                  data.price
                              )
                            : '—'
                    }

                </span>

            </div>


            <div class="stat-row">

                <span class="stat-label">
                    Change
                </span>

                <span
                    class="stat-value ${
                        change >= 0
                            ? 'positive'
                            : 'negative'
                    }"
                >

                    ${
                        Number.isFinite(
                            change
                        )
                            ? `${
                                change >= 0
                                    ? '+'
                                    : ''
                            }${formatNumber(
                                change
                            )}`
                            : '—'
                    }

                </span>

            </div>


            <div class="stat-row">

                <span class="stat-label">
                    Change %
                </span>

                <span
                    class="stat-value ${
                        changePercent >= 0
                            ? 'positive'
                            : 'negative'
                    }"
                >

                    ${
                        Number.isFinite(
                            changePercent
                        )
                            ? `${
                                changePercent >= 0
                                    ? '+'
                                    : ''
                            }${formatNumber(
                                changePercent
                            )}%`
                            : '—'
                    }

                </span>

            </div>


            <div class="stat-row">

                <span class="stat-label">
                    Source
                </span>

                <span class="stat-value">
                    ${escapeHtml(
                        data.source || '—'
                    )}
                </span>

            </div>

            ${extraRowsHtml}
        `;


        const detailStats =
            document.getElementById(
                'detailStats'
            );


        if (detailStats) {
            detailStats.innerHTML =
                statsHtml;
        }


    } catch (err) {

        console.error(
            'Error fetching stock stats:',
            err
        );


        const detailStats =
            document.getElementById(
                'detailStats'
            );


        if (detailStats) {
            detailStats.innerHTML =
                '<p>Unable to load stats</p>';
        }
    }
}




async function sellStockConfirmed(ticker, quantity, market) {

    try {

        const res = await fetch(
            `${API_BASE}/portfolio/${state.userId}/sell-stock`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ticker, quantity, market })
            }
        );

        if (res.ok) {

            haptic([20, 40, 20]);   // ← NEW: double tap

            showToast(`✓ ${ticker} sold successfully`, 'success');

            closeStockDetailModal();
            closeMarketModal();
            closeConfirmModal();

            await fetchAllData();

        } else {

            const error = await res.json().catch(() => ({}));

            showToast(error.message || 'Failed to sell stock', 'error');
        }

    } catch (err) {

        console.error('Error selling stock:', err);

        showToast('Failed to sell stock', 'error');
    }
}

/* ============================================
   LOADING SKELETONS
   ============================================ */

function ensureSkeletonStyles() {

    if (
        document.getElementById(
            'skeletonStyles'
        )
    ) {
        return;
    }


    const style =
        document.createElement(
            'style'
        );


    style.id =
        'skeletonStyles';


    style.textContent = `

        .skeleton-row {
            display: flex;
            align-items: center;
            gap: 12px;
            padding: 12px;
            border-radius: 10px;
        }

        .skeleton-block {
            background: linear-gradient(
                90deg,
                #eee 25%,
                #f5f5f5 37%,
                #eee 63%
            );

            background-size: 400% 100%;

            animation:
                skeleton-pulse
                1.4s ease infinite;

            border-radius: 6px;
        }

        @keyframes skeleton-pulse {
            0% {
                background-position: 100% 50%;
            }

            100% {
                background-position: 0 50%;
            }
        }

        .list-toolbar {
            display: flex;
            gap: 8px;
            margin-bottom: 12px;
        }

        .list-toolbar input[type="text"] {
            flex: 1;
        }
    `;


    document.head.appendChild(
        style
    );
}


function skeletonRowsHtml(count) {

    let rows = '';


    for (
        let i = 0;
        i < count;
        i++
    ) {

        rows += `

            <div
                class="skeleton-row"
                aria-hidden="true"
            >

                <div
                    class="skeleton-block"
                    style="
                        width:40px;
                        height:40px;
                        border-radius:50%;
                    "
                ></div>


                <div style="flex:1;">

                    <div
                        class="skeleton-block"
                        style="
                            width:60%;
                            height:12px;
                            margin-bottom:8px;
                        "
                    ></div>


                    <div
                        class="skeleton-block"
                        style="
                            width:40%;
                            height:10px;
                        "
                    ></div>

                </div>


                <div
                    class="skeleton-block"
                    style="
                        width:60px;
                        height:12px;
                    "
                ></div>

            </div>
        `;
    }


    return rows;
}


function renderSkeletons() {

    ensureSkeletonStyles();


    const portfolioContainer =
        document.getElementById(
            'portfolioList'
        );


    const watchlistContainer =
        document.getElementById(
            'watchlistList'
        );


    const activityContainer =
        document.getElementById(
            'activityList'
        );


    if (portfolioContainer) {

        portfolioContainer.style.display =
            'flex';

        portfolioContainer.innerHTML =
            skeletonRowsHtml(3);
    }


    if (watchlistContainer) {

        watchlistContainer.style.display =
            'flex';

        watchlistContainer.innerHTML =
            skeletonRowsHtml(3);
    }


    if (activityContainer) {

        activityContainer.innerHTML =
            skeletonRowsHtml(4);
    }
}


/* ============================================
   UI RENDERING
   ============================================ */

function updateUI(options = {}) {

    updateHeader();

    updateQuickStats();

    updatePortfolioCard();

    updateMiniCards();


    renderActivity();
        // Automatic refresh while the user has something open: keep the numbers
    // above up to date, but do not rebuild the lists (it would close panels)
    if (options && options.skipListRender) {
        return;
    }



    if (
        state.currentTab ===
        'watchlist'
    ) {

        renderWatchlist();

    } else if (
        state.currentTab ===
        'portfolio'
    ) {

        renderPortfolio();

    } else if (
        state.currentTab ===
        'sold'
    ) {

        renderSold();
    }
}



function displayName() {
    const account = window.GazeAuth?.getUser();

    const clean = v => {
        const s = String(v || '').trim();
        return s && s.toLowerCase() !== 'guest' ? s : '';
    };

    return (
        clean(account?.nickname) ||
        clean(state.userName) ||
        clean(account?.name) ||
        clean(String(account?.email || '').split('@')[0]) ||
        'Guest'
    );
}


function updateHeader() {
    const name = displayName();
    const initial = name.charAt(0).toUpperCase();

    // Main header
    const userName = document.getElementById('userName');
    const avatar = document.getElementById('avatar');

    if (userName) {
        userName.textContent = name;
    }

    if (avatar) {
        avatar.textContent = initial;
    }

    // Settings profile
    const settingsAvatar = document.getElementById('settingsAvatar');
    const settingsProfileName = document.getElementById('settingsProfileName');

    if (settingsAvatar) {
        settingsAvatar.textContent = initial;
    }

    if (settingsProfileName) {
        settingsProfileName.textContent = name;
    }
}





function syncCurrencyToggleUI() {

    document
        .querySelectorAll(
            '.currency-btn'
        )
        .forEach(b => {

            b.classList.toggle(
                'active',

                b.dataset.currency ===
                    state.displayCurrency
            );
        });
}


/* ============================================
   PORTFOLIO SUMMARY
   ============================================ */
let portfolioAnimFrame = null;
let portfolioAnimSign = null;

function animatePortfolioValue(targetValue, currencySign, duration = 900) {

    const element = document.getElementById('totalPortfolio');
    if (!element) return;

    const endValue = Number(targetValue) || 0;

    // Stop any animation still running, so two never fight
    if (portfolioAnimFrame) {
        cancelAnimationFrame(portfolioAnimFrame);
        portfolioAnimFrame = null;
    }

    // ₦ <-> $ changed: show the new number instantly, no count-down
    const currencyChanged =
        portfolioAnimSign !== null && portfolioAnimSign !== currencySign;

    portfolioAnimSign = currencySign;

    // Continue from what is on screen (updated every frame)
    const startValue = Number(element.dataset.value) || 0;

    if (currencyChanged || startValue === endValue) {
        element.textContent = `${currencySign}${formatNumber(endValue)}`;
        element.dataset.value = endValue;
        return;
    }

    const startTime = performance.now();

    function update(now) {

        const progress = Math.min((now - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = startValue + (endValue - startValue) * eased;

        element.textContent = `${currencySign}${formatNumber(current)}`;
        element.dataset.value = current;

        if (progress < 1) {
            portfolioAnimFrame = requestAnimationFrame(update);
        } else {
            element.textContent = `${currencySign}${formatNumber(endValue)}`;
            element.dataset.value = endValue;
            portfolioAnimFrame = null;
        }
    }

    portfolioAnimFrame = requestAnimationFrame(update);
}



   
   

function updatePortfolioCard() {

    const portfolio =
        state.portfolio.stocks || [];


    const rate =
        Number(
            state.exchangeRate?.usdToNgn
        ) || 1650;


    const ngxStocks =
        portfolio.filter(
            s =>
                s.market === 'NGX'
        );


    const usStocks =
        portfolio.filter(
            s =>
                s.market === 'US'
        );


    const ngxInvested =
        ngxStocks.reduce(
            (sum, s) =>
                sum +
                (
                    (Number(s.quantity) || 0) *
                    (Number(s.buyPrice) || 0)
                ),
            0
        );


    const ngxCurrent =
        ngxStocks.reduce(
            (sum, s) =>
                sum +
                (
                    (Number(s.quantity) || 0) *
                    (Number(s.currentPrice) || 0)
                ),
            0
        );


    const usInvestedUSD =
        usStocks.reduce(
            (sum, s) =>
                sum +
                (
                    (Number(s.quantity) || 0) *
                    (Number(s.buyPrice) || 0)
                ),
            0
        );


    const usCurrentUSD =
        usStocks.reduce(
            (sum, s) =>
                sum +
                (
                    (Number(s.quantity) || 0) *
                    (Number(s.currentPrice) || 0)
                ),
            0
        );


    const usInvestedNGN =
        usInvestedUSD * rate;


    const usCurrentNGN =
        usCurrentUSD * rate;


    const totalInvested =
        ngxInvested +
        usInvestedNGN;


    const totalCurrent =
        ngxCurrent +
        usCurrentNGN;


    const totalGain =
        totalCurrent -
        totalInvested;


    const changePercent =
        totalInvested > 0
            ? (
                totalGain /
                totalInvested
            ) * 100
            : 0;


    const displayInUSD =
        state.displayCurrency ===
        'USD';


    const displayTotal =
        displayInUSD
            ? totalCurrent / rate
            : totalCurrent;


    const totalCurrencySign =
        displayInUSD
            ? '$'
            : '₦';


    const totalPortfolio =
        document.getElementById(
            'totalPortfolio'
        );


    animatePortfolioValue(
    displayTotal,
    totalCurrencySign
);


    const portfolioChange =
        document.getElementById(
            'portfolioChange'
        );


    if (portfolioChange) {

        portfolioChange.textContent =
            `${
                changePercent >= 0
                    ? '+'
                    : ''
            }${changePercent.toFixed(
                2
            )}% total return`;


        portfolioChange.style.color =
            changePercent >= 0
                ? '#90EE90'
                : '#FFB6C6';
    }








function updateTopPerformer(portfolio) {

    const TIE_THRESHOLD =
        0.01; // percentage points

    const PROFIT_TIE_THRESHOLD =
        0.01; // currency units


    /*
     * Build valid performance candidates
     */
    const candidates =
        portfolio
            .filter(stock => {

                if (
                    !stock.buyPrice ||
                    stock.currentPrice == null ||
                    !stock.quantity
                ) {
                    return false;
                }

                const buyPrice =
                    Number(stock.buyPrice);

                const currentPrice =
                    Number(stock.currentPrice);

                const quantity =
                    Number(stock.quantity);

                return (
                    Number.isFinite(buyPrice) &&
                    Number.isFinite(currentPrice) &&
                    Number.isFinite(quantity) &&
                    buyPrice > 0 &&
                    quantity > 0
                );
            })
            .map(stock => {

                const buyPrice =
                    Number(stock.buyPrice);

                const currentPrice =
                    Number(stock.currentPrice);

                const quantity =
                    Number(stock.quantity);

                const percent =
                    (
                        (
                            currentPrice -
                            buyPrice
                        ) /
                        buyPrice
                    ) * 100;

                const invested =
                    quantity *
                    buyPrice;

                const currentValue =
                    quantity *
                    currentPrice;

                const profit =
                    currentValue -
                    invested;

                return {
                    stock,
                    percent,
                    invested,
                    profit
                };
            });


    const tickerEl =
        document.getElementById(
            'topPerformerTicker'
        );

    const changeEl =
        document.getElementById(
            'topPerformerChange'
        );

    const investedEl =
        document.getElementById(
            'topPerformerInvested'
        );

    const gainEl =
        document.getElementById(
            'topPerformerGain'
        );

    const lossEl =
        document.getElementById(
            'topPerformerLoss'
        );

    const subtitleEl =
        document.getElementById(
            'topPerformerSubtitle'
        );
        
    const topPerformerCard =
    document.querySelector('.portfolio-right');


    /*
     * No valid holdings
     */
    if (!candidates.length) {

        if (tickerEl) {
            tickerEl.textContent =
                '—';
        }

        if (changeEl) {
            changeEl.textContent =
                '—';
            changeEl.style.color =
                'rgba(255, 255, 255, 0.7)';
        }

        if (subtitleEl) {
            subtitleEl.textContent =
                'No valid holdings';
        }

        if (investedEl) {
            investedEl.textContent =
                '—';
        }

        if (gainEl) {
            gainEl.textContent =
                '—';
        }

        if (lossEl) {
            lossEl.textContent =
                '—';
        }

        return;
    }


    /*
     * Find the highest percentage return
     */
    const highestPercent =
        Math.max(
            ...candidates.map(
                candidate =>
                    candidate.percent
            )
        );


    /*
     * Keep every stock that is effectively
     * tied for the highest percentage return.
     */
    const percentLeaders =
        candidates.filter(
            candidate =>
                Math.abs(
                    candidate.percent -
                    highestPercent
                ) <= TIE_THRESHOLD
        );


    /*
     * Among percentage leaders,
     * find the highest absolute P/L.
     */
    const highestProfit =
        Math.max(
            ...percentLeaders.map(
                candidate =>
                    candidate.profit
            )
        );


    /*
     * Keep every stock that is also effectively
     * tied on absolute P/L.
     */
    const finalLeaders =
        percentLeaders.filter(
            candidate =>
                Math.abs(
                    candidate.profit -
                    highestProfit
                ) <= PROFIT_TIE_THRESHOLD
        );


    /*
     * If more than one stock remains,
     * there is genuinely no standout.
     */

/*
 * Hide Top Performer when holdings are tied.
 */
if (finalLeaders.length > 1) {

    if (topPerformerCard) {
        topPerformerCard.style.display = 'none';
    }

    return;
}

/*
 * Show Top Performer when there is a clear winner.
 */
if (topPerformerCard) {
    topPerformerCard.style.display = '';
}


    /*
     * Exactly one stock stands out.
     */
    const topPerformer =
        finalLeaders[0].stock;

    const topPercent =
        finalLeaders[0].percent;

    const topInvested =
        finalLeaders[0].invested;

    const topGain =
        finalLeaders[0].profit;


    const currencySign =
        topPerformer.market === 'US'
            ? '$'
            : '₦';


    /*
     * Ticker
     */
    if (tickerEl) {
        tickerEl.textContent =
            topPerformer.ticker;
    }


    /*
     * Percentage return
     */
    if (changeEl) {

        changeEl.textContent =
            `${
                topPercent >= 0
                    ? '+'
                    : ''
            }${topPercent.toFixed(2)}%`;

        changeEl.style.color =
            topPercent >= 0
                ? '#A7F3C7'
                : '#FFB8C5';
    }


    /*
     * Subtitle
     */
    if (subtitleEl) {
        subtitleEl.textContent =
            'Best return since entry';
    }


    /*
     * Invested
     */
    if (investedEl) {

        investedEl.textContent =
            `${currencySign}${formatNumber(
                topInvested
            )}`;
    }


    /*
     * Gain
     */
    if (gainEl) {

        gainEl.textContent =
            topGain > 0
                ? `+${currencySign}${formatNumber(
                    topGain
                )}`
                : `+${currencySign}0`;
    }


    /*
     * Loss
     */
    if (lossEl) {

        lossEl.textContent =
            topGain < 0
                ? `-${currencySign}${formatNumber(
                    Math.abs(topGain)
                )}`
                : `-${currencySign}0`;
    }
}


updateTopPerformer(portfolio);



  const goalAmountNGN =
    Number(
        state.settings.goalAmount
    ) || 1000000;


/*
 * The goal is stored internally in NGN.
 * Convert it only for display when USD is selected.
 */
const goalAmount =
    displayInUSD
        ? goalAmountNGN / rate
        : goalAmountNGN;


/*
 * Portfolio value in the same currency
 * currently displayed to the user.
 */
const progressValue =
    displayInUSD
        ? totalCurrent / rate
        : totalCurrent;


/*
 * Calculate progress.
 */
const progressPercent =
    Math.min(
        (
            progressValue /
            goalAmount
        ) * 100,
        100
    );


const goalProgress =
    document.getElementById(
        'goalProgress'
    );


const goalAmountText =
    document.getElementById(
        'goalAmountText'
    );


const goalPercent =
    document.getElementById(
        'goalPercent'
    );


const goalRemaining =
    document.getElementById(
        'goalRemaining'
    );


const goalCurrencySign =
    displayInUSD
        ? '$'
        : '₦';


/*
 * Progress bar
 */
if (goalProgress) {

    goalProgress.style.width =
        `${progressPercent}%`;
}


/*
 * Achieved amount / goal amount
 */
if (goalAmountText) {

    const achieved =
        Math.min(
            Math.max(
                progressValue,
                0
            ),
            goalAmount
        );

    goalAmountText.textContent =
        `${goalCurrencySign}${formatNumber(
            achieved
        )} of ${goalCurrencySign}${formatNumber(
            goalAmount
        )}`;
}


/*
 * Percentage
 */
if (goalPercent) {

    goalPercent.textContent =
        `${Math.round(
            progressPercent
        )}%`;
}


/*
 * Remaining amount
 */
if (goalRemaining) {

    const remaining =
        Math.max(
            goalAmount -
            progressValue,
            0
        );

    goalRemaining.textContent =
        remaining > 0
            ? `${goalCurrencySign}${formatNumber(
                remaining
            )} remaining`
            : 'Goal reached';
}
}

const goalSection =
    document.getElementById(
        'goalSection'
    );

if (goalSection) {

    goalSection.addEventListener(
        'click',
        () => {

            goalSection.classList.toggle(
                'show-remaining'
            );
        }
    );
}


/* ============================================
   MINI CARDS
   ============================================ */

function updateMiniCards() {

    const portfolio =
        state.portfolio.stocks || [];


    const ngx =
        portfolio.filter(
            s =>
                s.market === 'NGX'
        );


    const ngxInvested =
        ngx.reduce(
            (sum, s) =>
                sum +
                (
                    (Number(s.quantity) || 0) *
                    (Number(s.buyPrice) || 0)
                ),
            0
        );


    const ngxCurrent =
        ngx.reduce(
            (sum, s) =>
                sum +
                (
                    (Number(s.quantity) || 0) *
                    (Number(s.currentPrice) || 0)
                ),
            0
        );


    const ngxGain =
        ngxCurrent -
        ngxInvested;


    const ngxChangePercent =
        ngxInvested > 0
            ? (
                ngxGain /
                ngxInvested
            ) * 100
            : 0;


    const nseValue =
        document.getElementById(
            'nseValue'
        );


    const nseChange =
        document.getElementById(
            'nseChange'
        );


    const nseGain =
        document.getElementById(
            'nseGain'
        );


    const nseLoss =
        document.getElementById(
            'nseLoss'
        );


    if (nseValue) {

        nseValue.textContent =
            `₦${formatNumber(
                ngxCurrent
            )}`;
    }


    if (nseChange) {

        nseChange.textContent =
            `${
                ngxChangePercent >= 0
                    ? '+'
                    : ''
            }${ngxChangePercent.toFixed(
                2
            )}%`;


        nseChange.style.color =
            ngxChangePercent >= 0
                ? '#00a651'
                : '#d32f2f';
    }


    if (nseGain) {

        nseGain.textContent =
            ngxGain >= 0
                ? `+₦${formatNumber(
                    ngxGain
                )}`
                : '+₦0';
    }


    if (nseLoss) {

        nseLoss.textContent =
            ngxGain < 0
                ? `-₦${formatNumber(
                    Math.abs(
                        ngxGain
                    )
                )}`
                : '-₦0';
    }


    const us =
        portfolio.filter(
            s =>
                s.market === 'US'
        );


    const usInvested =
        us.reduce(
            (sum, s) =>
                sum +
                (
                    (Number(s.quantity) || 0) *
                    (Number(s.buyPrice) || 0)
                ),
            0
        );


    const usCurrent =
        us.reduce(
            (sum, s) =>
                sum +
                (
                    (Number(s.quantity) || 0) *
                    (Number(s.currentPrice) || 0)
                ),
            0
        );


    const usGain =
        usCurrent -
        usInvested;


    const usChangePercent =
        usInvested > 0
            ? (
                usGain /
                usInvested
            ) * 100
            : 0;


    const usValue =
        document.getElementById(
            'usValue'
        );


    const usChange =
        document.getElementById(
            'usChange'
        );


    const usGainEl =
        document.getElementById(
            'usGain'
        );


    const usLoss =
        document.getElementById(
            'usLoss'
        );


    if (usValue) {

        usValue.textContent =
            `$${formatNumber(
                usCurrent
            )}`;
    }


    if (usChange) {

        usChange.textContent =
            `${
                usChangePercent >= 0
                    ? '+'
                    : ''
            }${usChangePercent.toFixed(
                2
            )}%`;


        usChange.style.color =
            usChangePercent >= 0
                ? '#90EE90'
                : '#FFB6C6';
    }


    if (usGainEl) {

        usGainEl.textContent =
            usGain >= 0
                ? `+$${formatNumber(
                    usGain
                )}`
                : '+$0';
    }


    if (usLoss) {

        usLoss.textContent =
            usGain < 0
                ? `-$${formatNumber(
                    Math.abs(
                        usGain
                    )
                )}`
                : '-$0';
    }
}


/* ============================================
   PERFORMANCE CHART
   ============================================ */




/* ============================================
   ACTIVITY
   ============================================ */

function getCombinedActivity() {

    const serverActivity =
        state.activity || [];


    const serverKeys =
        new Set(
            serverActivity.map(
                a =>
                    `${a.type}:${a.title}`
            )
        );


    const localOnly =
        (
            state.localActivity ||
            []
        )
            .filter(
                a =>
                    !serverKeys.has(
                        `${a.type}:${a.title}`
                    )
            );


    let combined =
        [
            ...localOnly,
            ...serverActivity
        ]
            .sort(
                (a, b) =>
                    new Date(
                        b.date
                    ) -
                    new Date(
                        a.date
                    )
            );


    if (state.activityClearedAt) {

        const clearedAt =
            new Date(
                state.activityClearedAt
            );


        combined =
            combined.filter(
                a =>
                    new Date(
                        a.date
                    ) >
                    clearedAt
            );
    }


    return combined;
}


function renderActivity() {

    const container =
        document.getElementById(
            'activityList'
        );


    const filter =
        document.getElementById(
            'activityFilter'
        );


    if (!container) {
        return;
    }


    if (
        !state.initialLoadComplete
    ) {
        return;
    }


    let activities =
        getCombinedActivity();


    const filterValue =
        filter?.value ||
        'all';


    if (
        filterValue !==
        'all'
    ) {

        activities =
            activities.filter(
                a =>
                    a.type ===
                    filterValue
            );
    }


if (
    activities.length === 0
) {

    container.innerHTML = `
        <div id="activityEmpty">
            <p>No activities</p>
            <p style="color: #999; font-size: 13px; margin-bottom: 20px;">
                Your activity will appear here
            </p>
            <img 
                src="owl_x5f_waving.svg" 
                alt="No activities" 
                style="width: 360px; height: 360px; object-fit: contain; margin: 0; padding: 0;"
            />
        </div>
    `;

    return;
}


    container.innerHTML =
        activities
            .map(
                a => {

                    const iconClass = {
                        invested:
                            'invested',
                        sold:
                            'sold',
                        rejected:
                            'rejected',
                        watching:
                            'watching'
                    }[
                        a.type
                    ] || 'invested';


                    const icons = {
    invested: '<i class="fa-solid fa-check"></i>',
    sold: '<i class="fa-solid fa-arrow-trend-up"></i>',
    rejected: '<i class="fa-solid fa-xmark"></i>',
    watching: '<i class="fa-solid fa-eye"></i>'
};

                    return `

                        <div class="activity-item">

                            <div
                                class="activity-icon ${iconClass}"
                            >
                                ${
                                    icons[
                                        a.type
                                    ]
                                }
                            </div>


                            <div class="activity-content">

                                <p class="activity-title">
                                    ${escapeHtml(
                                        a.title
                                    )}
                                </p>


                                <p class="activity-desc">
                                    ${escapeHtml(
                                        a.description
                                    )}
                                </p>

                            </div>


                            <p class="activity-time">
                                ${formatDate(
                                    a.date
                                )}
                            </p>

                        </div>

                    `;
                }
            )
            .join('');
}


/* ============================================
   WATCHLIST
   ============================================ */

function renderWatchlist() {

    const container =
        document.getElementById(
            'watchlistList'
        );


    const empty =
        document.getElementById(
            'watchlistEmpty'
        );
        
    ensureFavoriteStyles();
    ensureUxStyles();
    ensureChartRangeStyles();


    if (
        !container ||
        !empty
    ) {
        return;
    }


    if (
        !state.initialLoadComplete
    ) {
        return;
    }


    const allStocks =
        state.watchlist.stocks || [];


    const stocks =
        applyWatchlistSearchAndSort(
            allStocks
        );


    if (
        allStocks.length === 0
    ) {

        container.style.display =
            'none';

        empty.style.display =
            'block';

        return;
    }


    container.style.display =
        'flex';

    empty.style.display =
        'none';


    if (
        stocks.length === 0
    ) {

        container.innerHTML =
            '<div class="empty-state"><p>No matches for your search</p></div>';

        return;
    }


    container.innerHTML =
        stocks
            .map(
                (stock, i) => {

                    const priceAtAdd =
                        stock.priceAtAdd ??
                        stock.currentPrice;


                    let change = 0;


                    if (
                        priceAtAdd &&
                        stock.currentPrice != null
                    ) {

                        change =
                            (
                                (
                                    stock.currentPrice -
                                    priceAtAdd
                                ) /
                                priceAtAdd
                            ) * 100;
                    }


                    const changeLabel =
                        stock.currentPrice !=
                        null
                            ? `${
                                change >= 0
                                    ? '+'
                                    : ''
                            }${change.toFixed(
                                1
                            )}%`
                            : '—';


                    const currencySign =
                        stock.market === 'US'
                            ? '$'
                            : '₦';


                    const safeTicker =
                        escapeHtml(
                            stock.ticker
                        );


                    const confidenceScore =
                        getConfidenceScore(
                            stock
                        );


                    const confidenceSignal =
                        getConfidenceSignal(
                            stock
                        );


                    const breakdown =
                        getConfidenceBreakdown(
                            stock
                        );


                    const dataDays =
                        stock
                            .confidenceLevel
                            ?.dataDays ??
                        0;


                    const confidenceClass =
                        getConfidenceClass(
                            confidenceScore,
                            confidenceSignal
                        );


                    const signalLabel =
                        formatConfidenceSignal(
                            confidenceSignal
                        );


                    const confidenceBadge =
                        confidenceScore !==
                        null

                            ? `
                                <span
                                    class="confidence-badge ${confidenceClass}"
                                >
                                    ${confidenceScore}
                                </span>
                            `

                            : `
                                <span
                                    class="confidence-badge pending"
                                >
                                    N/A
                                </span>
                            `;


                    return `

<div
    class="watchlist-card ${isFavorite(stock) ? 'is-favorite' : ''}"
    id="watchlist-card-${safeTicker}-${i}"
    data-ticker="${safeTicker}"
    data-market="${escapeHtml(stock.market || 'NGX')}"
>


                            <div
                                class="watchlist-card-main"
                                onclick="toggleWatchlistAnalysis(
                                    '${safeTicker}',
                                    '${stock.market || 'NGX'}',
                                    ${i}
                                )"
                            >


${stockAvatarHtml(stock, i)}


                                <div class="stock-info">

                                    <p class="stock-ticker">

                                        ${safeTicker}

                                        ${confidenceBadge}

                                    </p>


                                    <p class="stock-name">

                                        Watching for

                                        ${escapeHtml(
                                            stock.watchingDuration ||
                                            '1w'
                                        )}

                                        •

                                        ${formatDate(
                                            stock.dateAdded
                                        )}

                                    </p>

                                </div>


                                <div class="stock-price">

                                    <p class="stock-value">

                                        ${
                                            stock.currentPrice !=
                                            null
                                                ? currencySign +
                                                  formatNumber(
                                                      stock.currentPrice
                                                  )
                                                : '—'
                                        }

                                    </p>


                                    <p
                                        class="stock-change ${
                                            change >= 0
                                                ? 'positive'
                                                : 'negative'
                                        }"
                                    >
                                        ${changeLabel}
                                    </p>

                                     ${priceFreshnessHtml(stock)}

                                </div>
                                
<div class="stock-card-controls">     <button         class="btn-icon btn-star ${isFavorite(stock) ? 'active' : ''}"         onclick="event.stopPropagation(); toggleFavorite('${safeTicker}', '${escapeHtml(stock.market || 'NGX')}')"         title="${isFavorite(stock) ? 'Remove from favorites' : 'Add to favorites'}"         aria-label="Toggle favorite for ${safeTicker}"     >         <i class="${isFavorite(stock) ? 'fa-solid' : 'fa-regular'} fa-star" aria-hidden="true"></i>     </button>
    <button
        class="btn-icon btn-alert"
        onclick="event.stopPropagation(); openAlertForStock('${safeTicker}', '${escapeHtml(stock.market || 'NGX')}')"
        title="Set price alert"
        aria-label="Set price alert for ${safeTicker}"
    >
        <i class="fa-regular fa-bell" aria-hidden="true"></i>
    </button>

    <div class="watchlist-expand-icon">
        <span id="watchlist-arrow-${i}">
            <i class="fa-solid fa-chevron-down" aria-hidden="true"></i>
        </span>
    </div>
</div>
                            </div>


                            <div
                                class="watchlist-analysis"
                                id="watchlist-analysis-${i}"
                            >

                                <div class="watchlist-analysis-inner">


                                    <div class="watchlist-chart-section">

                                        <div class="analysis-section-header">

                                            <div>

                                                <p class="analysis-title">
                                                    Price History
                                                </p>

                                                <p class="analysis-subtitle">
                                                    Real market data
                                                </p>

                                            </div>


                                            <span
                                                class="chart-loading"
                                                id="chart-loading-${i}"
                                            >
                                                Loading...
                                            </span>

                                        </div>

              <div class="chart-range-buttons" id="chart-ranges-${i}">
    <button type="button" class="chart-range-btn" data-days="7"
        onclick="event.stopPropagation(); changeChartRange('${safeTicker}', '${escapeHtml(stock.market || 'NGX')}', ${i}, 7)">7D</button>
    <button type="button" class="chart-range-btn" data-days="14"
        onclick="event.stopPropagation(); changeChartRange('${safeTicker}', '${escapeHtml(stock.market || 'NGX')}', ${i}, 14)">2W</button>
    <button type="button" class="chart-range-btn active" data-days="30"
        onclick="event.stopPropagation(); changeChartRange('${safeTicker}', '${escapeHtml(stock.market || 'NGX')}', ${i}, 30)">1M</button>
        <button type="button" class="chart-range-btn" data-days="60"
    onclick="event.stopPropagation(); changeChartRange('${safeTicker}', '${escapeHtml(stock.market || 'NGX')}', ${i}, 60)">2M</button>
</div>
 
                                        <div
                                            class="stock-history-chart"
                                            id="stock-chart-${i}"
                                        >

                                            <div class="chart-placeholder">
                                                Expand to load chart
                                            </div>

                                        </div>

                                    </div>


                                    <div class="watchlist-confidence-section">

                                        <div class="confidence-header">

                                            <div>

                                                <p class="analysis-title">
                                                    Confidence
                                                </p>

                                                <p class="analysis-subtitle">

                                                    ${
                                                        dataDays > 0
                                                            ? `Based on ${dataDays} real trading days`
                                                            : 'Historical data pending'
                                                    }

                                                </p>

                                            </div>


                                            <div
                                                class="confidence-score-large ${confidenceClass}"
                                            >

                                                ${
                                                    confidenceScore !==
                                                    null
                                                        ? confidenceScore
                                                        : '—'
                                                }

                                            </div>

                                        </div>


                                        ${
                                            signalLabel
                                                ? `
                                                    <div
                                                        class="confidence-signal ${confidenceClass}"
                                                    >
                                                        ${escapeHtml(
                                                            signalLabel
                                                        )}
                                                    </div>
                                                `
                                                : ''
                                        }


                                        <div class="confidence-components">

                                            ${renderConfidenceMetric(
                                                'Momentum',
                                                breakdown?.momentum
                                            )}

                                            ${renderConfidenceMetric(
                                                'Stability',
                                                breakdown?.stability
                                            )}

                                            ${renderConfidenceMetric(
                                                'Volatility',
                                                breakdown?.volatility
                                            )}

                                            ${renderConfidenceMetric(
                                                'Volume',
                                                breakdown?.volume
                                            )}

                                            ${renderConfidenceMetric(
                                                'Sector',
                                                breakdown?.sector
                                            )}

                                        </div>

                                    </div>
                                    
                                    ${stock.notes ? `
    <div class="watchlist-notes">
        <p class="analysis-title">Notes</p>
        <p class="watchlist-notes-text">${escapeHtml(stock.notes)}</p>
    </div>
` : ''}
                     
                                    <div class="confidence-history" id="confidence-history-${i}"></div>

                                    <div class="watchlist-analysis-actions">

                                        <button
                                            class="btn-add watchlist-analysis-btn"
                                            onclick="event.stopPropagation(); openWatchlistToPortfolioModal('${safeTicker}')"
                                        >
                                            + Add to Portfolio
                                        </button>


<button
    class="btn-delete watchlist-analysis-btn"
    onclick="event.stopPropagation(); deleteFromWatchlist('${safeTicker}')"
    title="Remove from watchlist"
    aria-label="Remove ${safeTicker} from watchlist"
>
    <i class="fa-regular fa-trash-can" aria-hidden="true"></i>
    <span>Remove</span>
</button>


                                    </div>

                                </div>

                            </div>

                        </div>

                    `;
                }
            )
            .join('');
}


/* ============================================
   WATCHLIST ANALYSIS HELPERS
   ============================================ */

function getConfidenceClass(
    score,
    signal = null
) {

    if (
        score === null ||
        score === undefined
    ) {
        return 'pending';
    }


    const value =
        Number(score);


    if (
        !Number.isFinite(value)
    ) {
        return 'pending';
    }


    if (
        signal === 'STRONG_SIGNAL' ||
        value >= 80
    ) {
        return 'strong';
    }


    if (
        signal === 'GOOD_SIGNAL' ||
        value >= 70
    ) {
        return 'good';
    }


    if (
        signal === 'MODERATE_SIGNAL' ||
        value >= 60
    ) {
        return 'moderate';
    }


    if (
        signal ===
            'STRONG_NEGATIVE_SIGNAL' ||
        value < 40
    ) {
        return 'negative';
    }


    return 'weak';
}


function formatConfidenceSignal(
    signal
) {

    if (!signal) {
        return null;
    }


    const labels = {

        STRONG_SIGNAL:
            'STRONG SIGNAL',

        GOOD_SIGNAL:
            'GOOD SIGNAL',

        MODERATE_SIGNAL:
            'MODERATE SIGNAL',

        WEAK_SIGNAL:
            'WEAK SIGNAL',

        STRONG_NEGATIVE_SIGNAL:
            'STRONG NEGATIVE SIGNAL'
    };


    return (
        labels[signal] ||
        signal.replace(
            /_/g,
            ' '
        )
    );
}


function renderConfidenceMetric(
    label,
    value
) {

    const numericValue =
        Number(value);


    const available =
        Number.isFinite(
            numericValue
        );


    const displayValue =
        available
            ? Math.round(
                numericValue
            )
            : '—';


    const width =
        available
            ? Math.max(
                0,
                Math.min(
                    100,
                    numericValue
                )
            )
            : 0;


    return `

        <div class="confidence-metric">

            <div class="confidence-metric-top">

                <span class="confidence-metric-label">
                    ${escapeHtml(
                        label
                    )}
                </span>


                <span class="confidence-metric-value">
                    ${displayValue}
                </span>

            </div>


            <div class="confidence-metric-track">

                <div
                    class="confidence-metric-fill"
                    style="width: ${width}%"
                ></div>

            </div>

        </div>

    `;
}


/* ============================================
   WATCHLIST EXPAND / COLLAPSE
   ============================================ */

async function toggleWatchlistAnalysis(
    ticker,
    market,
    index
) {

    const analysis = document.getElementById(`watchlist-analysis-${index}`);

if (!analysis) {
    return;
}

const card = analysis.closest('.watchlist-card');
const isOpen = analysis.classList.contains('active');

if (isOpen) {
    analysis.classList.remove('active');
    card?.classList.remove('expanded');
    return;
}

analysis.classList.add('active');
card?.classList.add('expanded');

loadConfidenceHistory(ticker, market, index);

await loadWatchlistChart(ticker, market, index);
}


/* ============================================
   REAL STOCK HISTORY
   ============================================ */

// Cache so each stock's history is downloaded only once
const chartHistoryCache = new Map();

const CHART_FETCH_DAYS = 45; // matches what your backend collects

function sliceHistoryByDays(history, days) {

    const getDate = item =>
        new Date(item.date || item.timestamp || item.datetime).getTime();

    const times = history.map(getDate).filter(Number.isFinite);

    if (!times.length) return [];

    // Count back from the newest data point, not from today,
    // so weekends/holidays/stale data don't shrink the range
    const cutoff = Math.max(...times) - days * 86400000;

    return history.filter(item => getDate(item) >= cutoff);
}

function drawChart(chart, mode, market) {
    if (typeof window.gazeDrawChart === 'function') {
        window.gazeDrawChart(chart, mode, market);
    } else {
        renderRealStockChart(chart, chart._history, market);
    }
}

async function loadWatchlistChart(ticker, market, index, days = 30) {

    const chart   = document.getElementById(`stock-chart-${index}`);
    const loading = document.getElementById(`chart-loading-${index}`);
    if (!chart) return;

    if (chart.dataset.loaded === 'true' && chart.dataset.days === String(days)) return;

    if (typeof window.ensureCandleStyles === 'function') window.ensureCandleStyles();
    if (loading) { loading.textContent = 'Loading...'; loading.style.display = 'inline'; }

    try {
        const cacheKey = `${market}:${ticker}`;
        let history = chartHistoryCache.get(cacheKey);

        if (!history) {
            chart.innerHTML = '<div class="chart-placeholder">Loading real price history...</div>';

            const response = await fetch(
                `${API_BASE}/stocks/history/${encodeURIComponent(ticker)}` +
                `?market=${encodeURIComponent(market)}&days=${CHART_FETCH_DAYS}`
            );
            if (!response.ok) throw new Error(`History request failed: ${response.status}`);

            const data = await response.json();
            history = Array.isArray(data) ? data : data.data;
            if (!Array.isArray(history)) throw new Error('Invalid history response');

            chartHistoryCache.set(cacheKey, history);
        }

        const slice = sliceHistoryByDays(history, days);
        if (slice.length < 2) throw new Error('Not enough real historical data');

        chart._history = slice;

        // Only show the Line | Candles switch when the candles file is loaded
        if (
            typeof window.gazeDrawChart === 'function' &&
            !chart.parentElement.querySelector('.chart-mode-bar')
        ) {
            const bar = document.createElement('div');
            bar.className = 'chart-mode-bar';
            bar.innerHTML = `
                <button type="button" class="chart-mode-btn active" data-mode="line">Line</button>
                <button type="button" class="chart-mode-btn" data-mode="candles">Candles</button>`;
            bar.addEventListener('click', e => {
                e.stopPropagation();
                const btn = e.target.closest('.chart-mode-btn');
                if (btn) drawChart(chart, btn.dataset.mode, market);
            });
            chart.parentElement.insertBefore(bar, chart);
        }

        drawChart(chart, chart.dataset.mode || 'line', market);
        chart.dataset.loaded = 'true';
        chart.dataset.days = String(days);

    } catch (error) {
        console.error(`[Watchlist Chart] ${ticker}:`, error);
        chart.innerHTML = '<div class="chart-placeholder chart-error">Unable to load real price history</div>';
    } finally {
        if (loading) loading.style.display = 'none';
    }
}
// Called by the 7D / 2W / 1M buttons
function changeChartRange(ticker, market, index, days) {

    document
        .querySelectorAll(`#chart-ranges-${index} .chart-range-btn`)
        .forEach(btn =>
            btn.classList.toggle('active', Number(btn.dataset.days) === days)
        );

    loadWatchlistChart(ticker, market, index, days);
}


function ensureChartRangeStyles() {

    if (document.getElementById('chartRangeStyles')) return;

    const style = document.createElement('style');
    style.id = 'chartRangeStyles';

    style.textContent = `
        .chart-range-buttons {
            display: flex;
            gap: 6px;
            margin: 8px 0;
        }
        .chart-range-btn {
            padding: 4px 12px;
            border: 1px solid rgba(128, 128, 128, 0.35);
            border-radius: 999px;
            background: transparent;
            color: inherit;
            font: inherit;
            font-size: 12px;
            font-weight: 600;
            cursor: pointer;
        }
        .chart-range-btn.active {
            background: #6366f1;
            border-color: #6366f1;
            color: #fff;
        }
    `;

    document.head.appendChild(style);
};


/* ============================================
   REAL SVG STOCK CHART
   ============================================ */


function renderRealStockChart(
    container,
    history,
    market
) {

    const points =
        history
            .map(
                item => ({
                    date:
                        item.date ||
                        item.timestamp ||
                        item.datetime,

                    close:
                        Number(
                            item.close ??
                            item.price
                        )
                })
            )
            .filter(
                item =>
                    item.date &&
                    Number.isFinite(
                        item.close
                    ) &&
                    item.close > 0
            )
            .sort(
                (a, b) =>
                    new Date(a.date) -
                    new Date(b.date)
            );


    if (
        points.length < 2
    ) {
        throw new Error(
            'Not enough valid price points'
        );
    }


    const width = 700;
    const height = 260;

    const paddingLeft = 45;
    const paddingRight = 15;
    const paddingTop = 20;
    const paddingBottom = 35;


    const chartWidth =
        width -
        paddingLeft -
        paddingRight;

    const chartHeight =
        height -
        paddingTop -
        paddingBottom;


    const prices =
        points.map(
            point =>
                point.close
        );


    const minPrice =
        Math.min(
            ...prices
        );

    const maxPrice =
        Math.max(
            ...prices
        );


    const range =
        maxPrice -
        minPrice;


    const safeRange =
        range === 0
            ? Math.max(
                maxPrice * 0.01,
                1
            )
            : range;


    const getX =
        index =>
            paddingLeft +
            (
                index /
                (
                    points.length -
                    1
                )
            ) *
            chartWidth;


    const getY =
        price =>
            paddingTop +
            (
                (
                    maxPrice -
                    price
                ) /
                safeRange
            ) *
            chartHeight;


    const linePoints =
        points
            .map(
                (
                    point,
                    index
                ) =>
                    `${getX(index)},${getY(
                        point.close
                    )}`
            )
            .join(' ');


    const firstPrice =
        prices[0];

    const lastPrice =
        prices[
            prices.length - 1
        ];


    const totalChange =
        firstPrice > 0
            ? (
                (
                    lastPrice -
                    firstPrice
                ) /
                firstPrice
            ) * 100
            : 0;


    const currency =
        market === 'US'
            ? '$'
            : '₦';


    const changeClass =
        totalChange >= 0
            ? 'positive'
            : 'negative';


    const gradientPoints =
        `${paddingLeft},${
            height -
            paddingBottom
        } ` +
        linePoints +
        ` ${getX(
            points.length - 1
        )},${
            height -
            paddingBottom
        }`;


    const startLabel =
        formatChartDate(
            points[0].date
        );


    const endLabel =
        formatChartDate(
            points[
                points.length - 1
            ].date
        );


    container.innerHTML = `

        <div class="stock-chart-summary">

            <div>

                <span
                    class="chart-range-label"
                >
                    ${currency}${formatNumber(
                        lastPrice
                    )}
                </span>

                <span
                    class="chart-change ${changeClass}"
                >
                    ${
                        totalChange >= 0
                            ? '+'
                            : ''
                    }${totalChange.toFixed(
                        2
                    )}%

                </span>

            </div>


            <span
                class="chart-data-label"
            >
                ${points.length}
                real trading days
            </span>

        </div>


        <div class="stock-chart-svg-wrap">

            <svg
                viewBox="0 0 ${width} ${height}"
                preserveAspectRatio="none"
                class="stock-chart-svg"
                role="img"
                aria-label="Real historical price chart"
            >

                <!-- Y axis -->

                <line
                    x1="${paddingLeft}"
                    y1="${paddingTop}"
                    x2="${paddingLeft}"
                    y2="${
                        height -
                        paddingBottom
                    }"
                    class="chart-axis"
                />


                <!-- X axis -->

                <line
                    x1="${paddingLeft}"
                    y1="${
                        height -
                        paddingBottom
                    }"
                    x2="${
                        width -
                        paddingRight
                    }"
                    y2="${
                        height -
                        paddingBottom
                    }"
                    class="chart-axis"
                />


                <!-- Price area -->

                <polygon
                    points="${gradientPoints}"
                    class="chart-area"
                />


                <!-- Price line -->

                <polyline
                    points="${linePoints}"
                    class="chart-line"
                    fill="none"
                />


                <!-- Latest price dot -->

                <circle
                    cx="${getX(
                        points.length - 1
                    )}"
                    cy="${getY(
                        lastPrice
                    )}"
                    r="4"
                    class="chart-dot"
                />


                <!-- Vertical crosshair -->

                <line
                    class="chart-crosshair"
                    x1="0"
                    y1="${paddingTop}"
                    x2="0"
                    y2="${
                        height -
                        paddingBottom
                    }"
                    style="display:none;"
                />


                <!-- Horizontal price guide -->

                <line
                    class="chart-price-guide"
                    x1="${paddingLeft}"
                    y1="0"
                    x2="${
                        width -
                        paddingRight
                    }"
                    y2="0"
                    style="display:none;"
                />


                <!-- Selected point -->

                <circle
                    class="chart-hover-dot"
                    cx="0"
                    cy="0"
                    r="5"
                    style="display:none;"
                />


                <!-- Invisible touch/mouse area -->

                <rect
                    class="chart-interaction-area"
                    x="${paddingLeft}"
                    y="${paddingTop}"
                    width="${chartWidth}"
                    height="${chartHeight}"
                    fill="transparent"
                />

            </svg>


            <!-- Tooltip -->

            <div
                class="chart-tooltip"
                style="display:none;"
            >

                <div
                    class="chart-tooltip-price"
                >
                    —
                </div>

                <div
                    class="chart-tooltip-change"
                >
                    —
                </div>

                <div
                    class="chart-tooltip-date"
                >
                    —
                </div>

            </div>

        </div>


        <div class="chart-date-row">

            <span>
                ${startLabel}
            </span>

            <span>
                ${endLabel}
            </span>

        </div>

    `;


    const svg =
        container.querySelector(
            '.stock-chart-svg'
        );


    const interactionArea =
        container.querySelector(
            '.chart-interaction-area'
        );


    const crosshair =
        container.querySelector(
            '.chart-crosshair'
        );


    const priceGuide =
        container.querySelector(
            '.chart-price-guide'
        );


    const hoverDot =
        container.querySelector(
            '.chart-hover-dot'
        );


    const tooltip =
        container.querySelector(
            '.chart-tooltip'
        );


    const tooltipPrice =
        container.querySelector(
            '.chart-tooltip-price'
        );


    const tooltipChange =
        container.querySelector(
            '.chart-tooltip-change'
        );


    const tooltipDate =
        container.querySelector(
            '.chart-tooltip-date'
        );


    const summaryPrice =
        container.querySelector(
            '.chart-range-label'
        );


    const summaryChange =
        container.querySelector(
            '.chart-change'
        );


    if (
        !svg ||
        !interactionArea ||
        !crosshair ||
        !priceGuide ||
        !hoverDot ||
        !tooltip
    ) {
        return;
    }


    function showPoint(index) {

        const point =
            points[index];

        if (!point) {
            return;
        }


        const x =
            getX(index);

        const y =
            getY(
                point.close
            );


        /*
         * Change from the previous
         * real trading day.
         */

        let dailyChange = 0;

        if (
            index > 0 &&
            points[index - 1].close > 0
        ) {

            dailyChange =
                (
                    (
                        point.close -
                        points[
                            index - 1
                        ].close
                    ) /
                    points[
                        index - 1
                    ].close
                ) * 100;

        }


        const dailyChangeClass =
            dailyChange >= 0
                ? 'positive'
                : 'negative';


        /*
         * Move vertical crosshair.
         */

        crosshair.setAttribute(
            'x1',
            x
        );

        crosshair.setAttribute(
            'x2',
            x
        );

        crosshair.style.display =
            'block';


        /*
         * Move horizontal price guide.
         */

        priceGuide.setAttribute(
            'y1',
            y
        );

        priceGuide.setAttribute(
            'y2',
            y
        );

        priceGuide.style.display =
            'block';


        /*
         * Move selected dot.
         */

        hoverDot.setAttribute(
            'cx',
            x
        );

        hoverDot.setAttribute(
            'cy',
            y
        );

        hoverDot.style.display =
            'block';


        /*
         * Update tooltip.
         */

        tooltipPrice.textContent =
            `${currency}${formatNumber(
                point.close
            )}`;


        tooltipChange.textContent =
            index === 0
                ? 'First available trading day'
                : `${
                    dailyChange >= 0
                        ? '+'
                        : ''
                }${dailyChange.toFixed(
                    2
                )}% vs previous day`;


        tooltipChange.className =
            `chart-tooltip-change ${dailyChangeClass}`;


        tooltipDate.textContent =
            formatChartDate(
                point.date
            );


        tooltip.style.display =
            'block';


        /*
         * Update the main price display
         * while sliding.
         */

        if (summaryPrice) {

            summaryPrice.textContent =
                `${currency}${formatNumber(
                    point.close
                )}`;

        }


        if (summaryChange) {

            if (index === 0) {

                summaryChange.textContent =
                    '—';

                summaryChange.className =
                    'chart-change';

            } else {

                summaryChange.textContent =
                    `${
                        dailyChange >= 0
                            ? '+'
                            : ''
                    }${dailyChange.toFixed(
                        2
                    )}%`;

                summaryChange.className =
                    `chart-change ${dailyChangeClass}`;

            }

        }


        /*
         * Position tooltip.
         */

        const svgRect =
            svg.getBoundingClientRect();


        const wrapper =
            container.querySelector(
                '.stock-chart-svg-wrap'
            );


        if (!wrapper) {
            return;
        }


        const wrapperRect =
            wrapper.getBoundingClientRect();


        const relativeX =
            (
                x /
                width
            ) *
            svgRect.width;


        let tooltipLeft =
            relativeX;


        const tooltipWidth =
            tooltip.offsetWidth;


        if (
            tooltipLeft +
            tooltipWidth / 2 >
            wrapperRect.width
        ) {

            tooltipLeft =
                wrapperRect.width -
                tooltipWidth / 2 -
                8;

        } else if (
            tooltipLeft -
            tooltipWidth / 2 <
            0
        ) {

            tooltipLeft =
                tooltipWidth / 2 +
                8;
        }


        tooltip.style.left =
            `${tooltipLeft}px`;

    }


    function resetChart() {

        crosshair.style.display =
            'none';

        priceGuide.style.display =
            'none';

        hoverDot.style.display =
            'none';

        tooltip.style.display =
            'none';


        /*
         * Return header to latest
         * real price and 30-day change.
         */

        if (summaryPrice) {

            summaryPrice.textContent =
                `${currency}${formatNumber(
                    lastPrice
                )}`;

        }


        if (summaryChange) {

            summaryChange.textContent =
                `${
                    totalChange >= 0
                        ? '+'
                        : ''
                }${totalChange.toFixed(
                    2
                )}%`;

            summaryChange.className =
                `chart-change ${changeClass}`;

        }

    }


    function getNearestPoint(event) {

        const rect =
            interactionArea
                .getBoundingClientRect();


        const relativeX =
            event.clientX -
            rect.left;


        const clampedX =
            Math.max(
                0,
                Math.min(
                    relativeX,
                    rect.width
                )
            );


        const chartX =
            paddingLeft +
            (
                clampedX /
                rect.width
            ) *
            chartWidth;


        let closestIndex =
            0;


        let smallestDistance =
            Infinity;


        points.forEach(
            (
                point,
                index
            ) => {

                const distance =
                    Math.abs(
                        getX(index) -
                        chartX
                    );


                if (
                    distance <
                    smallestDistance
                ) {

                    smallestDistance =
                        distance;

                    closestIndex =
                        index;

                }

            }
        );


        return closestIndex;
    }


    let isDragging =
        false;


    /*
     * Start touch/mouse interaction.
     */

    interactionArea.addEventListener(
        'pointerdown',
        event => {

            isDragging =
                true;


            try {

                interactionArea.setPointerCapture(
                    event.pointerId
                );

            } catch (error) {}


            showPoint(
                getNearestPoint(
                    event
                )
            );

        }
    );


    /*
     * Move across chart.
     */

    interactionArea.addEventListener(
        'pointermove',
        event => {

            if (!isDragging) {

                if (
                    event.pointerType !==
                    'mouse'
                ) {
                    return;
                }

            }


            showPoint(
                getNearestPoint(
                    event
                )
            );

        }
    );


    /*
     * Finish touch/mouse drag.
     */

    interactionArea.addEventListener(
        'pointerup',
        event => {

            isDragging =
                false;


            try {

                interactionArea.releasePointerCapture(
                    event.pointerId
                );

            } catch (error) {}

        }
    );


    interactionArea.addEventListener(
        'pointercancel',
        () => {

            isDragging =
                false;

        }
    );


    /*
     * Desktop mouse entering chart.
     */

    interactionArea.addEventListener(
        'pointerenter',
        event => {

            if (
                event.pointerType ===
                'mouse'
            ) {

                showPoint(
                    getNearestPoint(
                        event
                    )
                );

            }

        }
    );


    /*
     * Desktop mouse leaving chart.
     */

    interactionArea.addEventListener(
        'pointerleave',
        event => {

            if (
                event.pointerType ===
                'mouse' &&
                !isDragging
            ) {

                resetChart();

            }

        }
    );

}





function formatChartDate(date) {

    const parsed =
        new Date(date);


    if (
        Number.isNaN(
            parsed.getTime()
        )
    ) {
        return '—';
    }


    return parsed.toLocaleDateString(
        'en-US',
        {
            month: 'short',
            day: 'numeric'
        }
    );
}


/* ============================================
   PORTFOLIO
   ============================================ */

function renderPortfolio() {

    const container =
        document.getElementById(
            'portfolioList'
        );


    const empty =
        document.getElementById(
            'portfolioEmpty'
        );


    if (
        !container ||
        !empty
    ) {
        return;
    }


    if (
        !state.initialLoadComplete
    ) {
        return;
    }


    const allStocks =
        state.portfolio.stocks || [];


    const stocks =
        applyPortfolioSearchAndSort(
            allStocks
        );


    if (
        allStocks.length === 0
    ) {

        container.style.display =
            'none';

        empty.style.display =
            'block';

        return;
    }


    container.style.display =
        'flex';

    empty.style.display =
        'none';


    if (
        stocks.length === 0
    ) {

        container.innerHTML =
            '<div class="empty-state"><p>No matches for your search</p></div>';

        return;
    }


    container.innerHTML =
        stocks
            .map(
                (stock, i) => {

                    const currentPrice =
                        Number(
                            stock.currentPrice
                        );


                    const buyPrice =
                        Number(
                            stock.buyPrice
                        );


                    const quantity =
                        Number(
                            stock.quantity
                        ) || 0;


                    const gain =
                        (
                            (
                                Number.isFinite(
                                    currentPrice
                                )
                                    ? currentPrice
                                    : 0
                            ) -
                            buyPrice
                        ) *
                        quantity;


                    const gainPercent =
                        buyPrice > 0 &&
                        Number.isFinite(
                            currentPrice
                        )
                            ? (
                                (
                                    currentPrice -
                                    buyPrice
                                ) /
                                buyPrice
                            ) * 100
                            : 0;


                    const currencySign =
                        stock.market === 'US'
                            ? '$'
                            : '₦';


                    const safeTicker =
                        escapeHtml(
                            stock.ticker
                        );


                    const confidenceScore =
                        getConfidenceScore(
                            stock
                        );


                    const confidenceBadge =
                        confidenceScore !==
                        null

                            ? `
                                <span
                                    class="confidence-badge"
                                >
                                    ${confidenceScore}
                                </span>
                            `

                            : '';


                    return `

                        <div class="stock-item">

${stockAvatarHtml(stock, i)}

                            <div class="stock-info">

                                <p class="stock-ticker">

                                    ${safeTicker}

                                    ${confidenceBadge}

                                </p>


                                <p class="stock-name">

                                    ${quantity}
                                    shares @

                                    ${currencySign}${formatNumber(
                                        buyPrice
                                    )}

                                </p>

                            </div>


                            <div class="stock-price">

                                <p class="stock-value">

                                    ${
                                        Number.isFinite(
                                            currentPrice
                                        )
                                            ? currencySign +
                                              formatNumber(
                                                  currentPrice *
                                                  quantity
                                              )
                                            : '—'
                                    }

                                </p>


                                <p
                                    class="stock-change ${
                                        gain >= 0
                                            ? 'positive'
                                            : 'negative'
                                    }"
                                >

                                    ${
                                        gain >= 0
                                            ? '+'
                                            : ''
                                    }

                                    ${gainPercent.toFixed(
                                        1
                                    )}%

                                </p>

                              ${priceFreshnessHtml(stock)}

                            </div>


                            <div class="stock-actions">

                 
<button
    class="btn-icon btn-edit"
    onclick="event.stopPropagation(); openEditStockModal(${jsArg(stock.ticker)}, ${jsArg(stock.market)})"
    title="Edit stock"
    aria-label="Edit ${safeTicker} position"
>
    <i class="fa-solid fa-pen" aria-hidden="true"></i>
</button>

          
<button
    class="btn-icon btn-alert"
    onclick="event.stopPropagation(); openAlertForStock('${safeTicker}', '${escapeHtml(stock.market || 'NGX')}')"
    title="Set price alert"
    aria-label="Set price alert for ${safeTicker}"
>
    <i class="fa-regular fa-bell" aria-hidden="true"></i>
</button>


                            </div>

                        </div>

                    `;
                }
            )
            .join('');
} 


/* ============================================
   MARKET MODAL
   ============================================ */

function openMarketModal(market) {
    const modal = document.getElementById('marketModal');
    const title = document.getElementById('marketModalTitle');

    if (title) {
        title.textContent =
            market === 'NGX' ? 'NGX Portfolio' : 'US Portfolio';
    }

    renderMarketStockList(market);

    if (modal) {
        modal.classList.add('active');
        trackModalOpen('marketModal');     // ← NEW
    }
}

function closeMarketModal() {
    const modal = document.getElementById('marketModal');

    if (modal) {
        modal.classList.remove('active');
        trackModalClose('marketModal');    // ← NEW
    }
}


function renderMarketStockList(
    market
) {

    const container =
        document.getElementById(
            'marketStockList'
        );


    const empty =
        document.getElementById(
            'marketStockEmpty'
        );


    if (
        !container ||
        !empty
    ) {
        return;
    }


    const stocks =
        (
            state.portfolio.stocks ||
            []
        )
            .filter(
                s =>
                    s.market === market
            );


    const currencySign =
        market === 'NGX'
            ? '₦'
            : '$';


    if (
        stocks.length === 0
    ) {

        container.style.display =
            'none';

        empty.style.display =
            'block';

        return;
    }


    container.style.display =
        'flex';

    empty.style.display =
        'none';


    container.innerHTML =
        stocks
            .map(
                (stock, i) => {

                    const currentPrice =
                        Number(
                            stock.currentPrice
                        );


                    const buyPrice =
                        Number(
                            stock.buyPrice
                        );


                    const quantity =
                        Number(
                            stock.quantity
                        ) || 0;


                    const gain =
                        (
                            (
                                Number.isFinite(
                                    currentPrice
                                )
                                    ? currentPrice
                                    : 0
                            ) -
                            buyPrice
                        ) *
                        quantity;


                    const gainPercent =
                        buyPrice > 0 &&
                        Number.isFinite(
                            currentPrice
                        )
                            ? (
                                (
                                    currentPrice -
                                    buyPrice
                                ) /
                                buyPrice
                            ) * 100
                            : 0;


                    const confidenceScore =
                        getConfidenceScore(
                            stock
                        );


                    const confidenceBadge =
                        confidenceScore !==
                        null

                            ? `
                                <span
                                    class="confidence-badge"
                                >
                                    ${confidenceScore}
                                </span>
                            `

                            : `
                                <span
                                    class="confidence-badge pending"
                                >
                                    N/A
                                </span>
                            `;


                    const safeTicker =
                        escapeHtml(
                            stock.ticker
                        );


                    return `

                                                <div
                            class="stock-item"
                            onclick="showStockDetailModal(${jsArg(stock.ticker)}, ${jsArg(market)})"
                        >

               ${stockAvatarHtml(stock, i)}


                            <div class="stock-info">

                                <p class="stock-ticker">

                                    ${safeTicker}

                                    ${confidenceBadge}

                                </p>


                                <p class="stock-name">

                                    ${quantity}
                                    shares @

                                    ${currencySign}${formatNumber(
                                        buyPrice
                                    )}

                                </p>

                            </div>


                            <div class="stock-price">

                                <p class="stock-value">

                                    ${
                                        Number.isFinite(
                                            currentPrice
                                        )
                                            ? currencySign +
                                              formatNumber(
                                                  currentPrice *
                                                  quantity
                                              )
                                            : '—'
                                    }

                                </p>


                                <p
                                    class="stock-change ${
                                        gain >= 0
                                            ? 'positive'
                                            : 'negative'
                                    }"
                                >

                                    ${
                                        gain >= 0
                                            ? '+'
                                            : ''
                                    }

                                    ${gainPercent.toFixed(
                                        1
                                    )}%

                                </p>

                                ${priceFreshnessHtml(stock)}


                            </div>

                            

                            <div class="stock-actions">

                           
<button
    class="btn-icon btn-edit"
    onclick="event.stopPropagation(); openEditStockModal(${jsArg(stock.ticker)}, ${jsArg(stock.market)})"
    title="Edit stock"
    aria-label="Edit ${safeTicker} position"
>
    <i class="fa-solid fa-pen" aria-hidden="true"></i>
</button>
<button
    class="btn-icon btn-alert"
    onclick="event.stopPropagation(); openAlertForStock('${safeTicker}', '${escapeHtml(stock.market || 'NGX')}')"
    title="Set price alert"
    aria-label="Set price alert for ${safeTicker}"
>
    <i class="fa-regular fa-bell" aria-hidden="true"></i>
</button>
    

<button
    class="btn-icon btn-sell"
    onclick="event.stopPropagation(); confirmSellFromDetail(${jsArg(stock.ticker)}, ${jsArg(market)})"
    title="Sell"
    aria-label="Sell ${safeTicker}"
>
    <i class="fa-solid fa-hand-holding-dollar" aria-hidden="true"></i>
</button>
                            </div>

                        </div>

                    `;
                }
            )
            .join('');
}


/* ============================================
   SOLD
   ============================================ */

function renderSold() {

    const container =
        document.getElementById(
            'soldList'
        );


    const empty =
        document.getElementById(
            'soldEmpty'
        );


    if (
        !container ||
        !empty
    ) {
        return;
    }


    const stocks =
        state.sold.stocks || [];


    if (
        stocks.length === 0
    ) {

        container.style.display =
            'none';

        empty.style.display =
            'block';

        return;
    }


    container.style.display =
        'flex';

    empty.style.display =
        'none';


    container.innerHTML =
        stocks
            .map(
                (stock, i) => {

                    const currencySign =
                        stock.market === 'US'
                            ? '$'
                            : '₦';


                    const gain =
                        (
                            stock.sellPrice -
                            stock.buyPrice
                        ) *
                        stock.quantity;


                    const gainPercent =
                        stock.buyPrice > 0
                            ? (
                                (
                                    stock.sellPrice -
                                    stock.buyPrice
                                ) /
                                stock.buyPrice
                            ) * 100
                            : 0;


                    const safeTicker =
                        escapeHtml(
                            stock.ticker
                        );


                    return `

                        <div class="stock-item">

          ${stockAvatarHtml(stock, i)}
                            <div class="stock-info">

                                <p class="stock-ticker">
                                    ${safeTicker}
                                </p>


                                <p class="stock-name">

                                    ${stock.quantity}
                                    shares |

                                    ${currencySign}${formatNumber(
                                        stock.buyPrice
                                    )}

                                    →

                                    ${currencySign}${formatNumber(
                                        stock.sellPrice
                                    )}

                                </p>

                            </div>


                            <div class="stock-price">

                                <p class="stock-value">

                                    ${
                                        gain >= 0
                                            ? '+'
                                            : ''
                                    }

                                    ${currencySign}${formatNumber(
                                        gain
                                    )}

                                </p>


                                <p
                                    class="stock-change ${
                                        gain >= 0
                                            ? 'positive'
                                            : 'negative'
                                    }"
                                >

                                    ${
                                        gain >= 0
                                            ? '+'
                                            : ''
                                    }

                                    ${gainPercent.toFixed(
                                        1
                                    )}%

                                </p>

                            </div>

                        </div>

                    `;
                }
            )
            .join('');
}


function filterActivity() {
    renderActivity();
}


/* ============================================
   NOTIFICATIONS
   ============================================ */

function showToast(
    message,
    type = 'success',
    action = null,
    duration = TOAST_DURATION
) {

    message = String(message).replace(/^[✓✕]\s*/, '');

    const container =
        document.getElementById(
            'toastContainer'
        );


    if (!container) {
        return;
    }


    const toast =
        document.createElement(
            'div'
        );


    toast.className =
        `toast ${type}`;


const icons = {
    success: '<i class="fa-solid fa-circle-check"></i>',
    error: '<i class="fa-solid fa-circle-xmark"></i>',
    warning: '<i class="fa-solid fa-triangle-exclamation"></i>'
};

    toast.innerHTML = `

        <div class="toast-icon">
            ${icons[type] || ''}
        </div>


        <div class="toast-content">

            <p class="toast-title">
                ${escapeHtml(
                    message
                )}
            </p>

        </div>


        ${
            action
                ? `
                    <button
                        class="toast-action"
                        type="button"
                    >
                        ${escapeHtml(
                            action.label
                        )}
                    </button>
                `
                : ''
        }


        <button
            class="toast-close"
            aria-label="Dismiss notification"
        >
            ✕
        </button>

    `;


    container.appendChild(
        toast
    );


    let dismissTimer =
        setTimeout(
            () =>
                toast.remove(),
            duration
        );


    if (action) {

        const actionBtn =
            toast.querySelector(
                '.toast-action'
            );


        if (actionBtn) {

            actionBtn.addEventListener(
                'click',
                () => {

                    clearTimeout(
                        dismissTimer
                    );


                    toast.remove();


                    action.onClick();
                }
            );
        }
    }


    const closeBtn =
        toast.querySelector(
            '.toast-close'
        );


    if (closeBtn) {

        closeBtn.addEventListener(
            'click',
            () => {

                clearTimeout(
                    dismissTimer
                );


                toast.remove();
            }
        );
    }
}


function showSyncIndicator(
    show
) {

    const indicator =
        document.getElementById(
            'syncIndicator'
        );


    if (!indicator) {
        return;
    }


    if (show) {

        indicator.classList.add(
            'active'
        );

    } else {

        indicator.classList.remove(
            'active'
        );
    }
}


function updateLastUpdatedTime() {

    const now =
        new Date();


    const minutes =
        Math.floor(
            (
                now -
                state.lastUpdated
            ) /
            60000
        );


    let timeStr =
        'now';


    if (
        minutes > 0
    ) {

        if (
            minutes === 1
        ) {

            timeStr =
                '1 minute ago';

        } else if (
            minutes < 60
        ) {

            timeStr =
                `${minutes} minutes ago`;

        } else {

            timeStr =
                `${Math.floor(
                    minutes / 60
                )} hours ago`;
        }
    }


    const el =
        document.getElementById(
            'lastUpdated'
        );


    if (el) {

        el.textContent =
            timeStr;
    }
}


/* ============================================
   SETTINGS
   ============================================ */

async function saveSettings() {

    const nameEl = document.getElementById('settingName');
    const goalEl = document.getElementById('settingGoal');

    const name = nameEl ? nameEl.value : '';
    const goal = goalEl ? parseInt(goalEl.value) : NaN;

    if (name) {
        state.userName = name;
    }

    if (goal && goal > 0) {

        const previousGoal = state.settings.goalAmount;

        // Optimistic update
        state.settings.goalAmount = goal;

        try {
            const res = await fetch(
                `${API_BASE}/portfolio/${state.userId}/settings`,
                {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ goalAmount: goal })
                }
            );

            if (!res.ok) {
                throw new Error(`Status ${res.status}`);
            }

        } catch (err) {
            console.error('Error saving goal:', err);

            // Roll back so the UI matches the server
            state.settings.goalAmount = previousGoal;
            updateUI();
            showToast('Could not save goal. Try again.', 'error');
            return;
        }
    }

    saveToLocalStorage();
    updateUI();

    showToast('✓ Settings saved', 'success');
}

/* ============================================
   LOCAL STORAGE
   ============================================ */

function saveToLocalStorage() {

    const toSave = {

        portfolio:
            state.portfolio,

        watchlist:
            state.watchlist,

        sold:
            state.sold,

        activity:
            state.activity,

        settings:
            state.settings,

        userName:
            state.userName,

        exchangeRate:
            state.exchangeRate,

        lastUpdated:
            state.lastUpdated,
            
        favorites: state.favorites,
            
            owner: window.GazeAuth?.getUser()?.email || null,
    };


    localStorage.setItem(
        'portfolioTrackerState',

        JSON.stringify(
            toSave
        )
    );
}


function loadFromLocalStorage() {

    const saved =
        localStorage.getItem(
            'portfolioTrackerState'
        );


    if (!saved) {
        return;
    }


    try {

        const data =
            JSON.parse(saved);
            const currentOwner = window.GazeAuth?.getUser()?.email || null;

if (!currentOwner || data.owner !== currentOwner) {
    USER_DATA_KEYS.forEach(key => localStorage.removeItem(key));
    return;
}


        state.portfolio =
            data.portfolio ||
            state.portfolio;


        state.watchlist =
            data.watchlist ||
            state.watchlist;


        state.sold =
            data.sold ||
            state.sold;


        state.activity =
            data.activity ||
            state.activity;


        state.settings =
            data.settings ||
            state.settings;


        state.userName =
            data.userName ||
            state.userName;


        state.exchangeRate =
            data.exchangeRate ||
            state.exchangeRate;
            
        state.favorites = 
            data.favorites || [];


        if (
            data.lastUpdated
        ) {

            state.lastUpdated =
                new Date(
                    data.lastUpdated
                );
        }


        state.initialLoadComplete =
            true;


        updateUI();


    } catch (err) {

        console.error(
            'Error loading local storage:',
            err
        );
    }
}


/* ============================================
   UTILITIES
   ============================================ */

function formatNumber(
    num
) {

    const value =
        Number(num);


    if (
        !Number.isFinite(
            value
        )
    ) {
        return '0';
    }


    return value.toLocaleString(
        'en-US',
        {
            maximumFractionDigits:
                2
        }
    );
}


function formatDate(
    date
) {

    if (!date) {
        return 'recently';
    }


    const d =
        new Date(date);


    if (
        Number.isNaN(
            d.getTime()
        )
    ) {
        return 'recently';
    }


    const today =
        new Date();


    const yesterday =
        new Date(today);


    yesterday.setDate(
        yesterday.getDate() -
        1
    );


    if (
        d.toDateString() ===
        today.toDateString()
    ) {

        return 'Today';
    }


    if (
        d.toDateString() ===
        yesterday.toDateString()
    ) {

        return 'Yesterday';
    }


    return d.toLocaleDateString(
        'en-US',
        {
            month: 'short',
            day: 'numeric'
        }
    );
}


/* ============================================
   DEBUGGING
   ============================================ */

window.debugState =
    () =>
        console.log(
            state
        );


window.clearAllData =
    () => {

        localStorage.removeItem(
            'portfolioTrackerState'
        );

        location.reload();
    };


/* ============================================
   CONFIDENCE HISTORY (8-POINT CHART)
   ============================================ */

const CONFIDENCE_HISTORY_SLOTS = 8;


function ensureConfidenceHistoryStyles() {

    if (document.getElementById('confidenceHistoryStyles')) {
        return;
    }

    const style = document.createElement('style');
    style.id = 'confidenceHistoryStyles';

    style.textContent = `
        .confidence-history {
            margin-top: 16px;
        }

        .confidence-history-header {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 8px;
            margin-bottom: 8px;
        }

        .confidence-history-badge {
            font-size: 11px;
            font-weight: 600;
            padding: 3px 8px;
            border-radius: 999px;
            background: rgba(16, 185, 129, 0.15);
            color: #059669;
            white-space: nowrap;
        }

        .confidence-history-note {
            font-size: 13px;
            color: #999;
            padding: 12px 0;
        }

        .confidence-history-svg {
            width: 100%;
            height: auto;
            display: block;
        }

        .ch-grid {
            stroke: rgba(128, 128, 128, 0.25);
            stroke-width: 1;
        }

        .ch-axis-label {
            font-size: 9px;
            fill: #999;
        }

        .ch-score {
            font-size: 9px;
            font-weight: 600;
            fill: currentColor;
            text-anchor: middle;
        }

        .ch-line {
            stroke: #6366f1;
            stroke-width: 2;
            fill: none;
            stroke-linecap: round;
        }

        .ch-line-initial {
            stroke: #9ca3af;
            stroke-width: 2;
            stroke-dasharray: 4 3;
            fill: none;
        }

        .ch-dot {
            fill: #6366f1;
        }

        .ch-dot-initial {
            fill: #9ca3af;
        }

        .ch-final-ring {
            fill: none;
            stroke: #10b981;
            stroke-width: 2;
        }

        .ch-empty {
            fill: none;
            stroke: rgba(128, 128, 128, 0.45);
            stroke-width: 1.5;
            stroke-dasharray: 2 2;
        }

        .confidence-history-legend {
            display: flex;
            flex-wrap: wrap;
            gap: 14px;
            margin-top: 4px;
            font-size: 11px;
            color: #999;
        }

        .confidence-history-legend i {
            display: inline-block;
            width: 8px;
            height: 8px;
            border-radius: 50%;
            margin-right: 5px;
        }
    `;

    document.head.appendChild(style);
}


async function loadConfidenceHistory(ticker, market, index) {

    const container =
        document.getElementById(`confidence-history-${index}`);

    if (!container) {
        return;
    }

    // Already drawn for this card
    if (container.dataset.loaded === 'true') {
        return;
    }

    ensureConfidenceHistoryStyles();

    container.innerHTML =
        '<div class="confidence-history-note">Loading confidence history...</div>';

    try {

        const url =
            `${API_BASE}/portfolio/${encodeURIComponent(state.userId)}` +
            `/confidence-history/${encodeURIComponent(ticker)}` +
            `?market=${encodeURIComponent(market || 'NGX')}`;

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error(
                `Confidence history request failed: ${response.status}`
            );
        }

        const data = await response.json();

        renderConfidenceHistory(container, data);

        container.dataset.loaded = 'true';

    } catch (error) {

        console.error(
            `[Confidence History] ${ticker}:`,
            error
        );

        container.innerHTML =
            '<div class="confidence-history-note">Unable to load confidence history</div>';
    }
}


function renderConfidenceHistory(container, data) {

    const slots = CONFIDENCE_HISTORY_SLOTS;

    const rawPoints =
        Array.isArray(data?.points)
            ? data.points
            : [];


    /*
     * One entry per stage (0 = initial ... 7 = final).
     * A null or missing score is skipped, so it can never be
     * drawn as a 0.
     */
    const byStage = new Map();

    rawPoints.forEach(point => {

        if (
            point.score === null ||
            point.score === undefined
        ) {
            return;
        }

        const stage = Number(point.postAddDays);
        const score = Number(point.score);

        if (
            !Number.isInteger(stage) ||
            stage < 0 ||
            stage >= slots ||
            !Number.isFinite(score)
        ) {
            return;
        }

        byStage.set(stage, {
            stage,
            score,
            date: point.date,
            isFinal: Boolean(point.isFinal)
        });
    });


    const finalPoint =
        Array.from(byStage.values())
            .find(point => point.isFinal);

    const headerHtml = subtitle => `
        <div class="confidence-history-header">

            <div>
                <p class="analysis-title">Confidence History</p>
                <p class="analysis-subtitle">${escapeHtml(subtitle)}</p>
            </div>

            ${
                finalPoint
                    ? `<span class="confidence-history-badge">
                           Final ${finalPoint.score}
                       </span>`
                    : ''
            }

        </div>
    `;


    // Nothing saved (for example a stock finished before history existed)
    if (byStage.size === 0) {

        container.innerHTML =
            headerHtml('No saved history for this stock') +
            '<div class="confidence-history-note">' +
            'History appears once confidence has been calculated.' +
            '</div>';

        return;
    }


    // ------------------------------------------------
    // Chart geometry
    // ------------------------------------------------

    const W = 320;
    const H = 160;

    const padLeft = 30;
    const padRight = 14;
    const padTop = 18;
    const padBottom = 30;

    const plotW = W - padLeft - padRight;
    const plotH = H - padTop - padBottom;

    const xAt = stage =>
        padLeft + (stage / (slots - 1)) * plotW;

    const yAt = score =>
        padTop +
        ((100 - Math.max(0, Math.min(100, score))) / 100) * plotH;

    const axisY = padTop + plotH;


    // Grid lines at 0, 50 and 100
    const grid = [0, 50, 100].map(value => `
        <line
            class="ch-grid"
            x1="${padLeft}" y1="${yAt(value)}"
            x2="${W - padRight}" y2="${yAt(value)}"
        />
        <text
            class="ch-axis-label"
            x="${padLeft - 6}" y="${yAt(value) + 3}"
            text-anchor="end"
        >${value}</text>
    `).join('');


    // Stage labels along the bottom
    const labels = Array.from({ length: slots }, (_, stage) => `
        <text
            class="ch-axis-label"
            x="${xAt(stage)}" y="${H - 10}"
            text-anchor="middle"
        >${stage === 0 ? 'Initial' : `Day ${stage}`}</text>
    `).join('');


    // Lines between neighbouring stages only (a gap breaks the line)
    let lines = '';

    for (let stage = 1; stage < slots; stage++) {

        const from = byStage.get(stage - 1);
        const to = byStage.get(stage);

        if (!from || !to) {
            continue;
        }

        // The first segment is dashed grey: the initial point is
        // scored from the baseline week only
        lines += `
            <line
                class="${stage === 1 ? 'ch-line-initial' : 'ch-line'}"
                x1="${xAt(from.stage)}" y1="${yAt(from.score)}"
                x2="${xAt(to.stage)}" y2="${yAt(to.score)}"
            />
        `;
    }


    // Points, or empty slots for stages not reached yet
    let dots = '';

    for (let stage = 0; stage < slots; stage++) {

        const point = byStage.get(stage);

        if (!point) {

            dots += `
                <circle
                    class="ch-empty"
                    cx="${xAt(stage)}" cy="${axisY}"
                    r="3.5"
                />
            `;

            continue;
        }

        const label =
            stage === 0
                ? 'Initial'
                : `Day ${stage}`;

        dots += `
            <g>
                <title>${escapeHtml(label)} - ${escapeHtml(point.date || '')} - ${point.score}</title>

                ${
                    point.isFinal
                        ? `<circle
                               class="ch-final-ring"
                               cx="${xAt(stage)}" cy="${yAt(point.score)}"
                               r="7.5"
                           />`
                        : ''
                }

                <circle
                    class="${stage === 0 ? 'ch-dot-initial' : 'ch-dot'}"
                    cx="${xAt(stage)}" cy="${yAt(point.score)}"
                    r="4.5"
                />

                <text
                    class="ch-score"
                    x="${xAt(stage)}" y="${yAt(point.score) - 10}"
                >${point.score}</text>
            </g>
        `;
    }


    container.innerHTML =
        headerHtml(
            `${byStage.size} of ${slots} points`
        ) + `

        <svg
            class="confidence-history-svg"
            viewBox="0 0 ${W} ${H}"
            role="img"
            aria-label="Confidence score history"
        >
            ${grid}
            ${lines}
            ${dots}
            ${labels}
        </svg>

        <div class="confidence-history-legend">
            <span><i style="background:#9ca3af"></i>Initial (baseline only)</span>
            <span><i style="background:#6366f1"></i>Daily score</span>
        </div>
    `;
}

/* ============================================
   QUICK STATS COUNT-UP
   ============================================ */

function animateCount(element, targetValue, duration = 900) {

    if (!element) {
        return;
    }

    const endValue =
        Math.max(0, Math.round(Number(targetValue) || 0));

    // Where the last animation finished (0 on first load)
    let startValue =
        Number(element.dataset.value) || 0;

    // If an animation is still running, continue from what is on screen
    if (element._countFrame) {
        cancelAnimationFrame(element._countFrame);
        element._countFrame = null;
        startValue = Number(element.textContent) || 0;
    }

    // Nothing changed: show the value, no animation
    if (startValue === endValue) {
        element.textContent = endValue;
        element.dataset.value = endValue;
        return;
    }

    const startTime = performance.now();

    function update(now) {

        const progress =
            Math.min((now - startTime) / duration, 1);

        // Ease-out, same feel as the portfolio value
        const eased =
            1 - Math.pow(1 - progress, 3);

        element.textContent =
            Math.round(startValue + (endValue - startValue) * eased);

        if (progress < 1) {

            element._countFrame =
                requestAnimationFrame(update);

        } else {

            element.textContent = endValue;
            element.dataset.value = endValue;
            element._countFrame = null;
        }
    }

    element._countFrame = requestAnimationFrame(update);
}


// Replaces the earlier updateQuickStats above
function updateQuickStats() {

    animateCount(
        document.getElementById('statWatching'),
        state.watchlist.stocks?.length || 0
    );

    animateCount(
        document.getElementById('statHeld'),
        state.portfolio.stocks?.length || 0
    );

    animateCount(
        document.getElementById('statSold'),
        state.sold.stocks?.length || 0
    );
} 

/* ============================================
   UX ADDITIONS: haptics, swipe, onboarding
   ============================================ */

function haptic(pattern = 15) {
    try {
        if (navigator.vibrate) navigator.vibrate(pattern);
    } catch {}
}

function ensureUxStyles() {
    if (document.getElementById('uxStyles')) return;

    const style = document.createElement('style');
    style.id = 'uxStyles';
    style.textContent = `
        /* Notes */
        .watchlist-notes { margin-top: 14px; }
        .watchlist-notes-text {
            margin: 4px 0 0;
            font-size: 13px;
            line-height: 1.5;
            white-space: pre-wrap;
            opacity: 0.85;
        }

        /* Swipe */
        .watchlist-card { position: relative; }
        .watchlist-card-main {
            position: relative;
            z-index: 1;
            touch-action: pan-y;
            transition: transform 0.2s ease;
        }
        .watchlist-card-main.swiping {
            transition: none;
            background: var(--card-bg, #fff);
        }
        .watchlist-card[data-swipe]::before {
            position: absolute;
            top: 50%;
            transform: translateY(-50%);
            font-size: 13px;
            font-weight: 700;
            z-index: 0;
        }
        .watchlist-card[data-swipe="star"] { background-color: rgba(245, 158, 11, 0.15); }
        .watchlist-card[data-swipe="star"]::before {
            content: '★ Favorite';
            left: 16px;
            color: #f59e0b;
        }
        .watchlist-card[data-swipe="remove"] { background-color: rgba(220, 38, 38, 0.12); }
        .watchlist-card[data-swipe="remove"]::before {
            content: 'Remove';
            right: 16px;
            color: #dc2626;
        }

        /* Onboarding */
        .onboarding-modal {
            display: none;
            position: fixed;
            inset: 0;
            z-index: 10000001;
            background: rgba(0, 0, 0, 0.55);
            align-items: center;
            justify-content: center;
            padding: 16px;
        }
        .onboarding-modal.active { display: flex; }
        .onboarding-box {
            width: 100%;
            max-width: 360px;
            background: var(--card-bg, #fff);
            color: var(--text-color, #111);
            border-radius: 20px;
            padding: 28px 22px 20px;
            text-align: center;
            box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
        }
        .onboarding-icon {
            width: 64px;
            height: 64px;
            margin: 0 auto 14px;
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 26px;
            color: #fff;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        }
        .onboarding-box h3 { margin: 0 0 8px; font-size: 20px; }
        .onboarding-box p { margin: 0; font-size: 14px; line-height: 1.5; opacity: 0.8; }
        .onboarding-dots { display: flex; justify-content: center; gap: 6px; margin: 18px 0; }
        .onboarding-dots span {
            width: 8px;
            height: 8px;
            border-radius: 999px;
            background: rgba(128, 128, 128, 0.35);
        }
        .onboarding-dots span.active { width: 20px; background: #6366f1; }
        .onboarding-sample {
            width: 100%;
            margin-bottom: 10px;
            padding: 11px;
            border-radius: 10px;
            border: 1px solid #6366f1;
            background: transparent;
            color: #6366f1;
            font: inherit;
            font-weight: 600;
            font-size: 13px;
            cursor: pointer;
        }
        .onboarding-actions { display: flex; gap: 8px; }
        .onboarding-actions button {
            flex: 1;
            padding: 12px;
            border: 0;
            border-radius: 10px;
            font: inherit;
            font-weight: 600;
            cursor: pointer;
        }
        .onboarding-skip { background: rgba(128, 128, 128, 0.2); color: inherit; }
        .onboarding-next { background: #6366f1; color: #fff; }
    `;
    document.head.appendChild(style);
}

/* ---------- Swipe: right = star, left = remove ---------- */

function setupWatchlistSwipe() {

    const list = document.getElementById('watchlistList');
    if (!list) return;

    const THRESHOLD = 80;   // px you must drag before it counts
    const MAX = 120;        // card never moves further than this

    let main = null, card = null;
    let startX = 0, startY = 0, dx = 0;
    let horizontal = false;
    let justSwiped = false;

    const reset = () => {
        if (main) {
            main.style.transform = '';
            main.classList.remove('swiping');
        }
        if (card) delete card.dataset.swipe;
        main = card = null;
        horizontal = false;
        dx = 0;
    };

    list.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse') return;        // touch only
        if (e.target.closest('button')) return;       // star/bell keep working

        const m = e.target.closest('.watchlist-card-main');
        if (!m) return;

        const c = m.closest('.watchlist-card');
        if (!c || c.classList.contains('expanded')) return;  // not on open cards

        main = m;
        card = c;
        startX = e.clientX;
        startY = e.clientY;
        dx = 0;
        horizontal = false;
    });

    list.addEventListener('pointermove', e => {
        if (!main) return;

        const mx = e.clientX - startX;
        const my = e.clientY - startY;

        // Decide direction once: mostly vertical = let the page scroll
        if (!horizontal) {
            if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) {
                reset();
                return;
            }
            if (Math.abs(mx) < 10) return;

            horizontal = true;
            main.classList.add('swiping');
            try { main.setPointerCapture(e.pointerId); } catch {}
        }

        dx = Math.max(-MAX, Math.min(MAX, mx));
        main.style.transform = `translateX(${dx}px)`;
        card.dataset.swipe = dx > 0 ? 'star' : 'remove';
    });

    const finish = e => {
        if (!main) return;

        const { ticker, market } = card.dataset;
        const distance = dx;
        const wasHorizontal = horizontal;
        const commit =
            wasHorizontal &&
            e.type === 'pointerup' &&
            Math.abs(distance) >= THRESHOLD;

        reset();

        // A swipe also fires a click: block it so the card doesn't expand
        if (wasHorizontal) {
            justSwiped = true;
            setTimeout(() => { justSwiped = false; }, 350);
        }

        if (!commit) return;

        if (distance > 0) {
            toggleFavorite(ticker, market);
        } else {
            deleteFromWatchlist(ticker);   // has Undo
        }
    };

    list.addEventListener('pointerup', finish);
    list.addEventListener('pointercancel', finish);

    // Capture phase: runs before the card's own onclick
    list.addEventListener('click', e => {
        if (justSwiped) {
            e.stopPropagation();
            e.preventDefault();
        }
    }, true);
}

/* ---------- Onboarding ---------- */

const ONBOARDING_STEPS = [
    {
        icon: 'fa-eye',
        title: 'Watch before you buy',
        text: 'Add stocks to your watchlist and choose how long to watch them. Each one gets a confidence score built from real price history.'
    },
    {
        icon: 'fa-briefcase',
        title: 'Track what you own',
        text: 'Move a stock to your portfolio when you buy it. NGX and US holdings are tracked together, with your total return and goal progress on the home screen.'
    },
    {
        icon: 'fa-hand-pointer',
        title: 'Handy gestures',
        text: 'Swipe a watchlist card right to star it, or left to remove it (you can undo). Tap a card to see its chart and confidence history.'
    }
];

const onboardingKey = () =>
    `gazeOnboardingDone:${window.GazeAuth?.getUser()?.email || 'guest'}`;

const isOnboardingDone = () => localStorage.getItem(onboardingKey()) === '1';

function markOnboardingDone() {
    localStorage.setItem(onboardingKey(), '1');
}

let onboardingChecked = false;

// Called after every successful load; only acts once per page load
function maybeShowOnboarding() {

    if (onboardingChecked || !state.pricesFromServer) return;
    if (!window.GazeAuth?.getUser()) return;

    onboardingChecked = true;

    if (isOnboardingDone()) return;

    const hasData =
        state.portfolio.stocks.length ||
        state.watchlist.stocks.length ||
        state.sold.stocks.length;

    // Existing users already know the app: never show it to them
    if (hasData) {
        markOnboardingDone();
        return;
    }

    showOnboarding();
}

function closeOnboarding() {
    markOnboardingDone();

    const modal = document.getElementById('onboardingModal');
    if (modal) modal.classList.remove('active');
    trackModalClose('onboardingModal');
}

function showOnboarding() {

    ensureUxStyles();

    let modal = document.getElementById('onboardingModal');

    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'onboardingModal';
        modal.className = 'onboarding-modal';
        document.body.appendChild(modal);
    }

    let step = 0;

    const render = () => {

        const s = ONBOARDING_STEPS[step];
        const last = step === ONBOARDING_STEPS.length - 1;

        modal.innerHTML = `
            <div class="onboarding-box">
                <div class="onboarding-icon">
                    <i class="fa-solid ${s.icon}" aria-hidden="true"></i>
                </div>

                <h3>${escapeHtml(s.title)}</h3>
                <p>${escapeHtml(s.text)}</p>

                <div class="onboarding-dots">
                    ${ONBOARDING_STEPS.map((_, i) =>
                        `<span class="${i === step ? 'active' : ''}"></span>`
                    ).join('')}
                </div>

                ${last
                    ? '<button type="button" class="onboarding-sample">Add a sample stock to my watchlist</button>'
                    : ''}

                <div class="onboarding-actions">
                    ${last ? '' : '<button type="button" class="onboarding-skip">Skip</button>'}
                    <button type="button" class="onboarding-next">
                        ${last ? 'Get started' : 'Next'}
                    </button>
                </div>
            </div>
        `;

        modal.querySelector('.onboarding-skip')
            ?.addEventListener('click', closeOnboarding);

        modal.querySelector('.onboarding-next')
            .addEventListener('click', () => {
                if (last) {
                    closeOnboarding();
                } else {
                    step++;
                    render();
                }
            });

        modal.querySelector('.onboarding-sample')
            ?.addEventListener('click', async () => {
                closeOnboarding();          // close first, then do the network work
                await addSampleStock();
            });
    };

    render();
    modal.classList.add('active');
    trackModalOpen('onboardingModal');
}

async function addSampleStock() {

    try {

        const res = await fetch(
            `${API_BASE}/portfolio/${state.userId}/add-watchlist`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ticker: 'DANGCEM',
                    watchingDuration: '1w',
                    sector: null,
                    notes: 'Sample stock. Swipe left to remove it.',
                    market: 'NGX'
                })
            }
        );

        if (!res.ok) throw new Error(`Status ${res.status}`);

        showToast('Sample stock added to your watchlist', 'success');

        await fetchAllData();
        switchTab('watchlist');

    } catch (err) {
        console.error('Error adding sample stock:', err);
        showToast('Could not add the sample stock', 'error');
    }
}









/* ============================================
   QUICK ACTIONS USED BY THE MARKET CALENDAR
   Paste this block into app.js directly ABOVE the line:
       function favKey(ticker, market) {
   ============================================ */

// Tickers added from the calendar that the next server refresh may not list yet
const calendarWatchAdded = new Set();
const calendarWatchPending = new Set();

function isOnWatchlist(ticker, market) {

    const key = favKey(ticker, market);

    const inState = (state.watchlist.stocks || []).some(
        s => favKey(s.ticker, s.market) === key
    );

    if (inState) {
        calendarWatchAdded.delete(key);   // the server list has caught up
        return true;
    }

    return calendarWatchAdded.has(key);
}

async function addToWatchlistFromCalendar(ticker, market) {

    ticker = sanitizeTicker(ticker);
    market = String(market || 'NGX').toUpperCase() === 'US' ? 'US' : 'NGX';

    if (!ticker) return;

    if (!window.GazeAuth?.getUser()) {
        showToast('Sign in to add stocks to your watchlist', 'warning');
        return;
    }

    if (isOnWatchlist(ticker, market)) {
        showToast(`${ticker} is already on your watchlist`, 'warning');
        return;
    }

    const key = favKey(ticker, market);

    if (calendarWatchPending.has(key)) return;   // ignore double taps
    calendarWatchPending.add(key);

    try {

        const res = await fetch(
            `${API_BASE}/portfolio/${state.userId}/add-watchlist`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ticker,
                    watchingDuration: '1w',
                    sector: null,
                    notes: 'Added from the dividend calendar',
                    market
                })
            }
        );

        if (!res.ok) {
            const error = await res.json().catch(() => ({}));
            showToast(
                error.message || error.error || 'Failed to add to watchlist',
                'error'
            );
            return;
        }

        calendarWatchAdded.add(key);
        haptic(15);
        showToast(`${ticker} added to watchlist`, 'success');

        fetchAllData({ background: true });

    } catch (err) {

        console.error('Error adding to watchlist from calendar:', err);
        showToast('Network error. Please try again.', 'error');

    } finally {

        calendarWatchPending.delete(key);
        document.dispatchEvent(new CustomEvent('gaze:watchlist-changed'));
    }
}