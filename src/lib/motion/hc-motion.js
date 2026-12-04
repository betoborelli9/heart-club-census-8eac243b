/* =====================================================================
   HEART CLUB · MOVIMENTO (ajudante em JavaScript puro, ~3 KB)
   Funciona com qualquer framework. No React, chame HCMotion.observe()
   depois que a tela montar (useEffect) e HCMotion.update() quando um valor
   mudar em tempo real. Regras: DESIGN-SYSTEM.md, seção 9.

   O que ele faz:
   - .hc-reveal / .hc-bar / .hc-bar-y / .hc-map  -> anima quando entra na tela
   - [data-hc-count]                             -> número sobe de 0 até o valor
   - HCMotion.update(el, novoTexto)              -> número anda do valor antigo
                                                    ao novo e brilha (tempo real)
   - HCMotion.celebrate(el)                      -> coração bate + anel (voto)
   - Respeita "reduzir movimento" do sistema.
   ===================================================================== */
(function (w, d) {
  'use strict';
  var html = d.documentElement;
  var reduced = !!(w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var off = html.classList.contains('hc-no-motion');
  var enabled = !reduced && !off && 'IntersectionObserver' in w;
  if (enabled) html.classList.add('hc-motion');

  /* ---------- números ---------- */
  // Aceita "23", "1.234", "48%", "12,5%", "1º", "+320". Mantém prefixo e sufixo.
  function parse(txt) {
    var m = String(txt).trim().match(/^([^\d]*?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(.*)$/);
    if (!m) return null;
    var dec = m[3] ? m[3].length : 0;
    var val = parseFloat(m[2].replace(/\./g, '') + (dec ? '.' + m[3] : ''));
    return { pre: m[1], val: val, dec: dec, suf: m[4], thousands: /\./.test(m[2]) || val >= 10000 };
  }
  function fmt(p, v) {
    var s = v.toLocaleString('pt-BR', { minimumFractionDigits: p.dec, maximumFractionDigits: p.dec, useGrouping: p.thousands });
    return p.pre + s + p.suf;
  }
  function easeOut(t) { return t === 1 ? 1 : 1 - Math.pow(2, -10 * t); }
  function tween(el, p, from, to, dur) {
    el.setAttribute('data-hc-counting', '');
    var t0 = null;
    function step(ts) {
      if (t0 === null) t0 = ts;
      var k = Math.min(1, (ts - t0) / dur);
      el.textContent = fmt(p, from + (to - from) * easeOut(k));
      if (k < 1) w.requestAnimationFrame(step);
      else { el.textContent = fmt(p, to); el.removeAttribute('data-hc-counting'); }
    }
    w.requestAnimationFrame(step);
  }
  function countUp(el) {
    var final = el.getAttribute('data-hc-final') || el.textContent;
    el.setAttribute('data-hc-final', final);
    var p = parse(final);
    if (!p || !enabled || p.val === 0) return;   // zero não conta
    tween(el, p, 0, p.val, 900);
  }
  // Tempo real: só anima se o valor mudou de fato.
  function update(el, newText) {
    var oldP = parse(el.textContent), newP = parse(newText);
    el.setAttribute('data-hc-final', newText);
    if (!enabled || !oldP || !newP || oldP.val === newP.val) { el.textContent = newText; return; }
    tween(el, newP, oldP.val, newP.val, 600);
    el.classList.remove('hc-flash'); void el.offsetWidth; el.classList.add('hc-flash');
  }

  /* ---------- entrar na tela ---------- */
  var io = enabled ? new IntersectionObserver(function (entries) {
    var i = 0;
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      var el = e.target;
      io.unobserve(el);
      if (!el.style.getPropertyValue('--i')) el.style.setProperty('--i', i++);
      if (el.hasAttribute('data-hc-count')) countUp(el);
      else el.classList.add('hc-in');
    });
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.12 }) : null;

  function observe(root) {
    var els = (root || d).querySelectorAll('.hc-reveal:not(.hc-in), .hc-bar:not(.hc-in), .hc-bar-y:not(.hc-in), .hc-map:not(.hc-in), [data-hc-count]:not([data-hc-final])');
    Array.prototype.forEach.call(els, function (el) {
      if (io) io.observe(el);
      else if (el.hasAttribute('data-hc-count')) el.setAttribute('data-hc-final', el.textContent);
      else el.classList.add('hc-in');
    });
  }

  /* ---------- momento do voto ---------- */
  function celebrate(el) {
    if (!el || !enabled) return;
    el.classList.remove('hc-beat', 'hc-burst'); void el.offsetWidth;
    el.classList.add('hc-beat', 'hc-burst');
    if (w.navigator.vibrate) { try { w.navigator.vibrate(12); } catch (e) {} } // toque curto no Android
  }

  w.HCMotion = { enabled: enabled, reduced: reduced, observe: observe, countUp: countUp, update: update, celebrate: celebrate, parse: parse, format: fmt };
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { observe(); });
  else observe();
})(window, document);
