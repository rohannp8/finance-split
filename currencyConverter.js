/**
 * currencyConverter.js — Live Currency Conversion with caching
 *
 * Uses ExchangeRate Host convert endpoint and stores rate cache in localStorage
 * for 30 minutes to reduce API calls.
 */

const CurrencyConverter = (() => {
  const CACHE_KEY = 'fs_fx_rates_cache';
  const CACHE_TTL_MS = 30 * 60 * 1000;

  const SUPPORTED = [
    'INR', 'USD', 'EUR', 'GBP', 'AED', 'JPY', 'AUD', 'CAD', 'SGD', 'CHF'
  ];

  function _round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  function _pairKey(from, to) {
    return `${String(from).toUpperCase()}_${String(to).toUpperCase()}`;
  }

  function _readCache() {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (e) {
      console.error('[CurrencyConverter] Failed to read cache:', e);
      return {};
    }
  }

  function _writeCache(cache) {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
    } catch (e) {
      console.error('[CurrencyConverter] Failed to write cache:', e);
    }
  }

  function _getCachedRate(from, to) {
    const key = _pairKey(from, to);
    const cache = _readCache();
    const entry = cache[key];
    if (!entry || typeof entry.rate !== 'number' || !entry.ts) return null;

    const age = Date.now() - entry.ts;
    if (age > CACHE_TTL_MS) return null;
    return entry.rate;
  }

  function _setCachedRate(from, to, rate) {
    const key = _pairKey(from, to);
    const cache = _readCache();
    cache[key] = { rate: Number(rate), ts: Date.now() };
    _writeCache(cache);
  }

  function _extractRate(data, fromCode, toCode) {
    const to = String(toCode || '').toUpperCase();

    const candidates = [
      data?.info?.rate,
      data?.result,
      data?.conversion_rate,
      data?.rates?.[to],
      data?.data?.[to],
    ];

    for (let i = 0; i < candidates.length; i++) {
      const n = Number(candidates[i]);
      if (Number.isFinite(n) && n > 0) return n;
    }

    const queryAmount = Number(data?.query?.amount);
    const queryResult = Number(data?.result);
    if (Number.isFinite(queryAmount) && queryAmount > 0 && Number.isFinite(queryResult) && queryResult > 0) {
      const derived = queryResult / queryAmount;
      if (Number.isFinite(derived) && derived > 0) return derived;
    }

    return null;
  }

  async function _fetchRateFromProvider(url, fromCode, toCode) {
    const res = await fetch(url);
    if (!res.ok) {
      return { success: false, error: `Rate API failed (${res.status})` };
    }

    const data = await res.json();

    if (data?.success === false && data?.error) {
      const errMsg = data?.error?.type || data?.error?.info || data?.error || 'Rate provider returned an error.';
      return { success: false, error: String(errMsg) };
    }

    const rate = _extractRate(data, fromCode, toCode);
    if (!Number.isFinite(rate) || rate <= 0) {
      return { success: false, error: 'Invalid rate response from API.' };
    }

    return { success: true, rate };
  }

  async function getRate(from, to) {
    const fromCode = String(from || '').toUpperCase();
    const toCode = String(to || '').toUpperCase();

    if (!fromCode || !toCode) {
      return { success: false, error: 'Both source and target currencies are required.' };
    }

    if (fromCode === toCode) {
      return { success: true, rate: 1, from: fromCode, to: toCode, cached: true };
    }

    const cached = _getCachedRate(fromCode, toCode);
    if (typeof cached === 'number') {
      return { success: true, rate: cached, from: fromCode, to: toCode, cached: true };
    }

    try {
      const providers = [
        `https://api.exchangerate.host/convert?from=${encodeURIComponent(fromCode)}&to=${encodeURIComponent(toCode)}&amount=1`,
        `https://open.er-api.com/v6/latest/${encodeURIComponent(fromCode)}`,
        `https://api.frankfurter.app/latest?from=${encodeURIComponent(fromCode)}&to=${encodeURIComponent(toCode)}`,
      ];

      let lastError = 'Could not fetch exchange rate.';

      for (let i = 0; i < providers.length; i++) {
        const attempt = await _fetchRateFromProvider(providers[i], fromCode, toCode);
        if (attempt.success) {
          _setCachedRate(fromCode, toCode, attempt.rate);
          return { success: true, rate: attempt.rate, from: fromCode, to: toCode, cached: false };
        }
        lastError = attempt.error || lastError;
      }

      return { success: false, error: lastError };
    } catch (e) {
      console.error('[CurrencyConverter] fetch failed:', e);
      return { success: false, error: 'Could not reach exchange rate service.' };
    }
  }

  async function convert(amount, from, to) {
    const input = Number(amount);
    if (!Number.isFinite(input)) {
      return { success: false, error: 'Amount must be a valid number.' };
    }

    const rateRes = await getRate(from, to);
    if (!rateRes.success) return rateRes;

    const convertedAmount = _round2(input * rateRes.rate);
    return {
      success: true,
      originalAmount: _round2(input),
      convertedAmount,
      rate: rateRes.rate,
      from: rateRes.from,
      to: rateRes.to,
      cached: !!rateRes.cached,
    };
  }

  function getSupportedCurrencies() {
    return SUPPORTED.slice();
  }

  return {
    convert,
    getRate,
    getSupportedCurrencies,
  };
})();
