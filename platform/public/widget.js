/*!
 * Arabian Concierge Universal 1-Line Embed SDK (v1.0)
 * Drop onto any website (WordPress, Wix, Shopify, Tilda, Webflow, React, HTML):
 * <script src="https://arabianconcierge.com/widget.js" data-niche="yacht" data-market="dubai" data-brand="YOUR BRAND" data-wa="971500000000" data-lang="en" defer></script>
 *
 * Optional trigger attributes on any existing button on the host site:
 *   <button data-concierge-open="booking" data-concierge-item="yacht-majesty-85">Book Now</button>
 *   <button data-concierge-open="voice">Speak Live AI</button>
 *   <button data-concierge-open="chat">Ask Concierge</button>
 */
(function () {
  if (typeof window === 'undefined' || window.__ARABIAN_CONCIERGE_LOADED__) return;
  window.__ARABIAN_CONCIERGE_LOADED__ = true;

  var scriptEl =
    document.currentScript ||
    document.querySelector('script[src*="widget.js"][data-brand], script[src*="widget.js"]');

  var srcUrl = (scriptEl && scriptEl.getAttribute('src')) || 'https://arabianconcierge.com/widget.js';
  var origin = 'https://arabianconcierge.com';
  try {
    origin = new URL(srcUrl, window.location.href).origin;
  } catch (e) {}

  function attr(name, fallback) {
    var val = scriptEl && scriptEl.getAttribute('data-' + name);
    return val && val.trim() ? val.trim() : fallback;
  }

  var cfg = {
    niche: attr('niche', 'yacht'),
    market: attr('market', 'dubai'),
    brand: attr('brand', ''),
    wa: attr('wa', ''),
    lang: attr('lang', 'en'),
    paylink: attr('paylink', ''),
    usdt: attr('usdt', ''),
    operator: attr('operator', ''),
    modules: attr('modules', 'booking,voice,chat'),
    position: attr('position', 'right'),
    hideLauncher: attr('hide-launcher', 'false') === 'true'
  };

  var modSet = {};
  cfg.modules.split(',').forEach(function (m) {
    var k = m.trim().toLowerCase();
    if (k) modSet[k] = true;
  });

  var LABELS = {
    en: { book: 'Reserve VIP Slot', voice: 'Voice AI', chat: 'AI Concierge', close: 'Close' },
    ru: { book: 'Забронировать VIP', voice: 'Голос AI', chat: 'AI Консьерж', close: 'Закрыть' },
    ar: { book: 'احجز موعد VIP', voice: 'صوت AI', chat: 'المساعد الذكي', close: 'إغلاق' }
  };
  var L = LABELS[cfg.lang] || LABELS.en;

  var overlay = null;
  var iframe = null;

  function buildEmbedUrl(mode, extra) {
    var params = new URLSearchParams();
    params.set('mode', mode || 'booking');
    params.set('niche', (extra && extra.niche) || cfg.niche);
    params.set('market', (extra && extra.market) || cfg.market);
    params.set('lang', (extra && extra.lang) || cfg.lang);
    if (cfg.brand) params.set('brand', cfg.brand);
    if (cfg.wa) params.set('wa', cfg.wa);
    if (cfg.paylink) params.set('paylink', cfg.paylink);
    if (cfg.usdt) params.set('usdt', cfg.usdt);
    if (cfg.operator) params.set('operator', cfg.operator);
    if (cfg.modules) params.set('modules', cfg.modules);
    if (extra && extra.item) params.set('item', extra.item);
    return origin + '/embed?' + params.toString();
  }

  function ensureModal() {
    if (overlay) return;
    overlay = document.createElement('div');
    overlay.id = 'ac-embed-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:2147483640;display:none;align-items:center;justify-content:center;background:rgba(12,10,8,0.68);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);padding:12px;';

    var panel = document.createElement('div');
    panel.style.cssText =
      'position:relative;width:100%;max-width:560px;height:min(88vh,760px);background:#fdfbf7;border-radius:26px;overflow:hidden;box-shadow:0 28px 80px rgba(0,0,0,0.42);border:1px solid rgba(184,137,43,0.38);display:flex;flex-direction:column;';

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.setAttribute('aria-label', L.close);
    closeBtn.innerHTML = '&times;';
    closeBtn.style.cssText =
      'position:absolute;top:10px;right:12px;z-index:10;width:34px;height:34px;border-radius:999px;border:1px solid rgba(184,137,43,0.35);background:rgba(255,255,255,0.92);color:#1b1610;font-size:22px;line-height:1;cursor:pointer;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 14px rgba(0,0,0,0.12);';
    closeBtn.onclick = closeConcierge;

    iframe = document.createElement('iframe');
    iframe.title = 'VIP Concierge & Reservation Desk';
    iframe.allow = 'microphone; payment; clipboard-write';
    iframe.style.cssText = 'width:100%;height:100%;border:0;flex:1;background:#fdfbf7;';

    panel.appendChild(closeBtn);
    panel.appendChild(iframe);
    overlay.appendChild(panel);
    overlay.addEventListener('click', function (e) {
      if (e.target === overlay) closeConcierge();
    });
    document.body.appendChild(overlay);
  }

  function openConcierge(mode, extra) {
    ensureModal();
    var targetUrl = buildEmbedUrl(mode || 'booking', extra || {});
    if (iframe.getAttribute('src') !== targetUrl) {
      iframe.setAttribute('src', targetUrl);
    }
    overlay.style.display = 'flex';
  }

  function closeConcierge() {
    if (!overlay) return;
    overlay.style.display = 'none';
    if (iframe) iframe.setAttribute('src', 'about:blank');
  }

  function renderLauncher() {
    if (cfg.hideLauncher) return;
    var bar = document.createElement('div');
    bar.id = 'ac-embed-launcher';
    var sideCss = cfg.position === 'left' ? 'left:16px;' : 'right:16px;';
    bar.style.cssText =
      'position:fixed;bottom:16px;' +
      sideCss +
      'z-index:2147483630;display:flex;align-items:center;gap:8px;padding:6px;border-radius:999px;background:rgba(253,251,247,0.94);border:1px solid rgba(184,137,43,0.42);box-shadow:0 16px 40px rgba(17,13,8,0.22);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);font-family:system-ui,-apple-system,sans-serif;';

    function addPill(label, mode, primary) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.style.cssText = primary
        ? 'border:0;border-radius:999px;padding:10px 16px;font-size:12px;font-weight:800;letter-spacing:0.04em;cursor:pointer;background:linear-gradient(135deg,#cfa144,#ebd08c 52%,#b58326);color:#1a140b;box-shadow:0 4px 14px rgba(181,131,38,0.32);'
        : 'border:1px solid rgba(184,137,43,0.32);border-radius:999px;padding:9px 13px;font-size:12px;font-weight:700;cursor:pointer;background:#fff;color:#1f1912;';
      btn.onclick = function () {
        openConcierge(mode);
      };
      bar.appendChild(btn);
    }

    if (modSet.voice) addPill('🎙️ ' + L.voice, 'voice', false);
    if (modSet.chat) addPill('💬 ' + L.chat, 'chat', false);
    if (modSet.booking) addPill(L.book, 'booking', true);

    document.body.appendChild(bar);
  }

  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-concierge-open]') : null;
    if (!el) return;
    e.preventDefault();
    var mode = el.getAttribute('data-concierge-open') || 'booking';
    var item = el.getAttribute('data-concierge-item') || '';
    openConcierge(mode, { item: item });
  });

  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') closeConcierge();
  });

  window.addEventListener('message', function (e) {
    if (e && e.data && e.data.type === 'CONCIERGE_CLOSE') {
      closeConcierge();
    }
  });

  window.ArabianConcierge = {
    open: openConcierge,
    close: closeConcierge
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderLauncher);
  } else {
    renderLauncher();
  }
})();
