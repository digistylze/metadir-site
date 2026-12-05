/* =============================================
   METADIR SA — Premium interactions
   - Scroll reveal (auto-targets common elements)
   - Burger menu toggle
   - Header transparent <-> solid on scroll
   - Stat counter animation
   ============================================= */

/* Page language: the English pages (/en/) get English labels. */
var METADIR_EN = document.documentElement.lang === 'en';
function metadirT(fr, en) { return METADIR_EN ? en : fr; }

/* ---------- 0. Synchronous setup (runs before first paint) ---------- */
/* This script must be loaded at the end of <body> WITHOUT defer/async
   so the tagging below applies before the browser paints the DOM. */
(function syncSetup() {
  document.documentElement.classList.add('js-reveal');

  /* ----- Page transition overlay -----
     Inserted synchronously so it can cover the page on entry. */
  if (!document.querySelector('.page-transition')) {
    var overlay = document.createElement('div');
    overlay.className = 'page-transition';
    // If we just navigated from another page, start in cover state
    // so the overlay can slide out on this new page.
    if (sessionStorage.getItem('pageTransitioning') === '1') {
      overlay.classList.add('is-cover');
    }
    document.body.appendChild(overlay);
  }

  /* ----- Whisper-style word split for titles -----
     Inspired by the gsap WhisperText component. Walks text nodes
     and wraps each word in <span class="word">. Preserves any
     existing inline elements (e.g. <span class="accent">). */
  function splitWords(el) {
    if (!el || el.dataset.wordsSplit === '1') return;

    function process(node) {
      var children = Array.prototype.slice.call(node.childNodes);
      children.forEach(function (child) {
        if (child.nodeType === 3) { // text node
          var text = child.textContent;
          if (!text || !text.trim()) return;
          var parts = text.split(/(\s+)/);
          var frag = document.createDocumentFragment();
          parts.forEach(function (part) {
            if (!part.length) return;
            if (part.trim()) {
              var span = document.createElement('span');
              span.className = 'word';
              span.textContent = part;
              frag.appendChild(span);
            } else {
              frag.appendChild(document.createTextNode(' '));
            }
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1) {
          process(child);
        }
      });
    }

    process(el);

    // Keep trailing punctuation on the same line as the word before it:
    // "Geneva." or "projet ?" must never leave the mark alone on a new line.
    Array.prototype.slice.call(el.querySelectorAll('.word')).forEach(function (w) {
      if (!/^[.,;:!?\u2026\u00bb)]+$/.test(w.textContent)) return;
      var prev = w.previousSibling, space = null;
      if (prev && prev.nodeType === 3 && !prev.textContent.trim()) { space = prev; prev = prev.previousSibling; }
      if (!prev || prev.nodeType !== 1 || prev.tagName === 'BR') return;
      var keep = document.createElement('span');
      keep.className = 'word-keep';
      keep.style.whiteSpace = 'nowrap';
      w.parentNode.insertBefore(keep, prev);
      keep.appendChild(prev);
      if (space) keep.appendChild(document.createTextNode('\u00a0'));
      if (space) space.parentNode.removeChild(space);
      keep.appendChild(w);
    });

    el.classList.add('reveal-words');
    el.dataset.wordsSplit = '1';

    var words = el.querySelectorAll('.word');
    var stagger = 0.06;
    for (var i = 0; i < words.length; i++) {
      words[i].style.transitionDelay = (i * stagger) + 's';
    }
  }

  /* ----- Banner titles : whisper triggered IMMEDIATELY on page load + metallic loop ----- */
  var bannerTitleSelectors = [
    '.hero-parallax__title',
    '.hero h1',
    '.hero h2'
  ];
  var bannerTitles = document.querySelectorAll(bannerTitleSelectors.join(','));
  bannerTitles.forEach(function (el) {
    splitWords(el);
    el.classList.add('banner-title');
    // Trigger reveal on next paint frame so the initial opacity:0 state actually paints first
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        el.classList.add('is-revealed');
      });
    });
  });

  /* ----- Section titles : whisper triggered on scroll ----- */
  var sectionTitleSelectors = [
    '.section-title',
    '.cta-banner h2',
    '.services-showcase__title',
    '.engagements__title',
    '.wizard__step h2',
    '.wizard__step h3'
  ];
  document.querySelectorAll(sectionTitleSelectors.join(',')).forEach(splitWords);

  /* ----- Tag content elements for standard scroll reveal -----
     Hero content (subtitle, buttons, breadcrumb) is intentionally
     NOT in this list — it should appear instantly with the title. */
  var autoSelectors = [
    '.section-label',
    '.section-subtitle',
    '.divider',
    '.cta-banner p',
    '.testimonial'
  ];
  var autoEls = document.querySelectorAll(autoSelectors.join(','));
  for (var i = 0; i < autoEls.length; i++) {
    if (!autoEls[i].hasAttribute('data-reveal') && !autoEls[i].classList.contains('reveal-words')) {
      autoEls[i].setAttribute('data-reveal', '');
    }
  }

  /* Stagger groups in content sections (not hero) */
  var staggerSelectors = [
    '.section .grid--3',
    '.section .grid--4',
    '.section .grid--2',
    '.section .stats',
    '.section .btn-group'
  ];
  var staggerEls = document.querySelectorAll(staggerSelectors.join(','));
  for (var j = 0; j < staggerEls.length; j++) {
    if (!staggerEls[j].hasAttribute('data-reveal-stagger') && !staggerEls[j].hasAttribute('data-reveal')) {
      staggerEls[j].setAttribute('data-reveal-stagger', '');
    }
  }

  /* ----- Hero content : hidden until user scrolls -----
     Tagged synchronously so the initial paint shows them invisible.
     Order matters: stagger by position so subtitle arrives first,
     then buttons. */
  var heroContentSelectors = [
    '.breadcrumb',
    '.hero-parallax__subtitle',
    '.hero-parallax__btns',
    '.hero p',
    '.hero .btn-group'
  ];
  var heroContentEls = document.querySelectorAll(heroContentSelectors.join(','));
  for (var k = 0; k < heroContentEls.length; k++) {
    heroContentEls[k].classList.add('hero-content-pending');
    // stagger via inline transition-delay
    heroContentEls[k].style.transitionDelay = (k * 0.12) + 's';
  }
})();

/* ---------- 1. Async setup (runs on DOMContentLoaded) ---------- */
(function () {
  'use strict';

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {

    /* Mobile : hide the arrow on .btn-arrow buttons whose label wraps to 2+ lines.
       We measure line-height vs actual height and toggle .btn-arrow--wrap. */
    (function setupArrowWrap() {
      var mq = window.matchMedia('(max-width: 768px)');
      var buttons = document.querySelectorAll('.btn-arrow');
      if (!buttons.length) return;

      function check() {
        buttons.forEach(function (btn) {
          // Reset first so measurement reflects the actual wrapped state
          btn.classList.remove('btn-arrow--wrap');
          if (!mq.matches) return;
          var cs = getComputedStyle(btn);
          var lineHeight = parseFloat(cs.lineHeight);
          if (isNaN(lineHeight) || lineHeight <= 0) {
            lineHeight = parseFloat(cs.fontSize) * 1.2;
          }
          // Use scrollHeight to detect wrapped content height excluding padding
          var pt = parseFloat(cs.paddingTop) || 0;
          var pb = parseFloat(cs.paddingBottom) || 0;
          var contentH = btn.clientHeight - pt - pb;
          if (contentH > lineHeight * 1.4) {
            btn.classList.add('btn-arrow--wrap');
          }
        });
      }
      check();
      window.addEventListener('resize', check);
      if (mq.addEventListener) mq.addEventListener('change', check);
    })();

    /* Burger menu */
    var burger = document.getElementById('burger') || document.getElementById('burgerBtn');
    var nav = document.getElementById('nav') || document.getElementById('mainNav');
    if (burger && nav) {
      burger.setAttribute('aria-controls', nav.id || 'mainNav');
      burger.setAttribute('aria-expanded', 'false');
      var setMenu = function (open) {
        nav.classList.toggle('open', open);
        burger.classList.toggle('active', open);
        burger.setAttribute('aria-expanded', open ? 'true' : 'false');
        burger.setAttribute('aria-label', open ? metadirT('Fermer le menu', 'Close menu') : metadirT('Ouvrir le menu', 'Open menu'));
      };
      setMenu(false);
      burger.addEventListener('click', function () {
        setMenu(!nav.classList.contains('open'));
      });
      nav.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', function () { setMenu(false); });
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && nav.classList.contains('open')) {
          setMenu(false);
          burger.focus();
        }
      });
      // Menu en ligne dès 1100 px : on referme le panneau mobile
      if (window.matchMedia) {
        var mqNav = window.matchMedia('(min-width: 1100px)');
        var onNav = function () { if (mqNav.matches) setMenu(false); };
        if (mqNav.addEventListener) mqNav.addEventListener('change', onNav);
      }
    }

    /* Header scroll: transparent -> solid */
    var header = document.querySelector('.header');
    if (header && !header.classList.contains('header--solid')) {
      var onScroll = function () {
        if (window.pageYOffset > 60) header.classList.add('scrolled');
        else header.classList.remove('scrolled');
      };
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    /* Reveal IntersectionObserver */
    if ('IntersectionObserver' in window) {
      var revealObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            revealObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });

      document.querySelectorAll('[data-reveal], [data-reveal-stagger], .reveal-words, .engagement').forEach(function (el) {
        revealObserver.observe(el);
      });
    } else {
      document.querySelectorAll('[data-reveal], [data-reveal-stagger], .reveal-words, .engagement').forEach(function (el) {
        el.classList.add('is-revealed');
      });
    }

    /* Stat counter animation : entrance (opacity + translateY) + count-up */
    var counters = document.querySelectorAll('.stat__number');
    if (counters.length && 'IntersectionObserver' in window) {
      counters.forEach(function (c) {
        c.dataset.target = c.textContent.trim();
      });

      var animateCounter = function (el) {
        var match = el.dataset.target.match(/^(\d+)(.*)$/);
        if (!match) return;
        var target = parseInt(match[1], 10);
        var suffix = match[2];
        var duration = 2200;
        var start = null;
        el.textContent = '0' + suffix;

        // Trigger the entrance animation (opacity + upward motion)
        el.classList.add('is-counting');

        function step(now) {
          if (!start) start = now;
          var progress = Math.min((now - start) / duration, 1);
          var eased = 1 - Math.pow(1 - progress, 3);
          el.textContent = Math.floor(eased * target) + suffix;
          if (progress < 1) requestAnimationFrame(step);
          else el.textContent = target + suffix;
        }
        requestAnimationFrame(step);
      };

      var counterObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry, idx) {
          if (entry.isIntersecting) {
            // Stagger each number by ~150ms for sequential reveal
            var delay = Array.prototype.indexOf.call(counters, entry.target) * 150;
            setTimeout(function () { animateCounter(entry.target); }, delay);
            counterObserver.unobserve(entry.target);
          }
        });
      }, { threshold: 0.2, rootMargin: '0px 0px -10% 0px' });

      counters.forEach(function (c) { counterObserver.observe(c); });
    }

    /* ----- Global parallax : background layers move slower than content -----
       Each section sets its own --parallax-y CSS variable based on its
       distance from the viewport center. CSS uses translate3d on
       absolutely-positioned background pseudo-elements / grid layers.
       Stats also get a per-stat scale parallax driven by lerp. */
    (function setupGlobalParallax() {
      var parallaxSelectors = [
        '.section',
        '.engagements',
        '.brand-moment',
        '.process-section',
        '.section--stats'
      ];
      var sections = document.querySelectorAll(parallaxSelectors.join(','));
      var statsFx = document.querySelector('.section--stats .stats-fx');
      var stats = document.querySelectorAll('.section--stats .stat');
      var mockupBanners = document.querySelectorAll('.cta-banner--mockup');
      var processSteps = document.querySelectorAll('.process-section .process-step');
      if (!sections.length && !stats.length && !mockupBanners.length && !processSteps.length) return;

      // Per-stat current scale for lerp smoothing
      var statTargets = new Array(stats.length).fill(0.85);
      var statCurrents = new Array(stats.length).fill(0.85);

      // Per-mockup current/target translateY (in % of mockup height)
      var mockupTargets = new Array(mockupBanners.length).fill(100);
      var mockupCurrents = new Array(mockupBanners.length).fill(100);

      // Per-step active value : 0 (out of focus) → 1 (centered)
      var stepTargets = new Array(processSteps.length).fill(0);
      var stepCurrents = new Array(processSteps.length).fill(0);

      var viewportH = window.innerHeight;
      var lerp = 0.12;
      var loopActive = false;

      function readScroll() {
        var vc = viewportH / 2;

        sections.forEach(function (section) {
          var rect = section.getBoundingClientRect();
          if (rect.bottom < -300 || rect.top > viewportH + 300) return;

          var sc = rect.top + rect.height / 2;
          var distance = sc - vc;
          section.style.setProperty('--parallax-y', (distance * 0.18) + 'px');
        });

        // Stats-fx wrapper parallax
        if (statsFx) {
          var rectS = statsFx.parentElement.getBoundingClientRect();
          if (rectS.bottom > -300 && rectS.top < viewportH + 300) {
            var dS = (rectS.top + rectS.height / 2) - vc;
            statsFx.style.transform = 'translate3d(0, ' + (dS * 0.32) + 'px, 0)';
          }
        }

        // Per-stat scale targets : smaller when far from center, larger when near
        stats.forEach(function (stat, i) {
          var rect = stat.getBoundingClientRect();
          if (rect.bottom < -100 || rect.top > viewportH + 100) {
            statTargets[i] = 0.85;
            return;
          }
          var statCenter = rect.top + rect.height / 2;
          var distFromCenter = Math.abs(statCenter - vc);
          var maxDist = viewportH * 0.6;
          var proximity = Math.max(0, 1 - distFromCenter / maxDist);
          var eased = 1 - Math.pow(1 - proximity, 3);
          statTargets[i] = 0.78 + eased * 0.30;
        });

        // Process steps : --step-active follows proximity to viewport center
        // (1 when centered, 0 when far). One step is fully visible at a time,
        // the others fade out gradually as you scroll.
        processSteps.forEach(function (step, i) {
          var rect = step.getBoundingClientRect();
          if (rect.bottom < -200 || rect.top > viewportH + 200) {
            stepTargets[i] = 0;
            return;
          }
          var stepCenter = rect.top + rect.height / 2;
          var distFromCenter = Math.abs(stepCenter - vc);
          // Falls off over 35% of viewport height
          var maxDist = viewportH * 0.35;
          var proximity = Math.max(0, 1 - distFromCenter / maxDist);
          // Smooth ease-in-out cubic for graceful fade
          var eased = proximity * proximity * (3 - 2 * proximity);
          stepTargets[i] = eased;
        });

        // Mockup parallax : rises from below as the banner enters viewport.
        // 100 = fully below the frame, 0 = resting at the bottom edge.
        mockupBanners.forEach(function (banner, i) {
          var rect = banner.getBoundingClientRect();
          if (rect.bottom < -50 || rect.top > viewportH + 50) {
            mockupTargets[i] = 100;
            return;
          }
          // Progress from 0 (bottom of banner just touches bottom of viewport)
          // to 1 (top of banner reaches mid viewport)
          var triggerStart = viewportH;          // when banner top hits bottom of viewport
          var triggerEnd = viewportH * 0.35;     // when banner top reaches 35% from top
          var progress;
          if (rect.top >= triggerStart) progress = 0;
          else if (rect.top <= triggerEnd) progress = 1;
          else progress = (triggerStart - rect.top) / (triggerStart - triggerEnd);
          // Ease-out cubic for graceful arrival
          var eased = 1 - Math.pow(1 - progress, 3);
          mockupTargets[i] = 100 - eased * 100; // 100% → 0%
        });
      }

      function loop() {
        var hasActive = false;

        // Stat scale lerp
        for (var i = 0; i < stats.length; i++) {
          var diff = statTargets[i] - statCurrents[i];
          if (Math.abs(diff) > 0.001) {
            statCurrents[i] += diff * lerp;
            stats[i].style.setProperty('--stat-scale', statCurrents[i].toFixed(3));
            hasActive = true;
          }
        }

        // Mockup parallax lerp
        for (var j = 0; j < mockupBanners.length; j++) {
          var diffM = mockupTargets[j] - mockupCurrents[j];
          if (Math.abs(diffM) > 0.05) {
            mockupCurrents[j] += diffM * lerp;
            mockupBanners[j].style.setProperty('--parallax-mockup', mockupCurrents[j].toFixed(2) + '%');
            hasActive = true;
          }
        }

        // Process step focus lerp
        for (var k = 0; k < processSteps.length; k++) {
          var diffS = stepTargets[k] - stepCurrents[k];
          if (Math.abs(diffS) > 0.001) {
            stepCurrents[k] += diffS * lerp;
            processSteps[k].style.setProperty('--step-active', stepCurrents[k].toFixed(3));
            hasActive = true;
          }
        }

        if (hasActive) {
          requestAnimationFrame(loop);
        } else {
          loopActive = false;
        }
      }

      function startLoopIfNeeded() {
        if (!loopActive) {
          loopActive = true;
          requestAnimationFrame(loop);
        }
      }

      var rafScheduled = false;
      function onScroll() {
        if (rafScheduled) return;
        rafScheduled = true;
        requestAnimationFrame(function () {
          rafScheduled = false;
          readScroll();
          startLoopIfNeeded();
        });
      }

      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', function () {
        viewportH = window.innerHeight;
        onScroll();
      });

      readScroll();
      startLoopIfNeeded();
    })();

    /* Logo slider hover pause */
    document.querySelectorAll('.logo-slider__track').forEach(function (track) {
      track.addEventListener('mouseenter', function () { track.style.animationPlayState = 'paused'; });
      track.addEventListener('mouseleave', function () { track.style.animationPlayState = 'running'; });
    });

    /* Cursor-reactive light : warm spotlight follows the mouse
       across .why-section and .section--stats. Throttled with rAF. */
    (function setupCursorLight() {
      var lightSections = document.querySelectorAll('.why-section, .section--stats');
      if (!lightSections.length) return;
      lightSections.forEach(function (section) {
        var rafId = null;
        var nextX = 0;
        var nextY = 0;
        section.addEventListener('mousemove', function (e) {
          var rect = section.getBoundingClientRect();
          nextX = e.clientX - rect.left;
          nextY = e.clientY - rect.top;
          if (rafId) return;
          rafId = requestAnimationFrame(function () {
            section.style.setProperty('--mouse-x', nextX + 'px');
            section.style.setProperty('--mouse-y', nextY + 'px');
            rafId = null;
          });
        });
      });
    })();

    /* ----- Page transition : slide-in on link click, slide-out on page load ----- */
    var transitionOverlay = document.querySelector('.page-transition');
    if (transitionOverlay) {
      // Page just loaded — if we were transitioning, slide the cover out to the left
      if (sessionStorage.getItem('pageTransitioning') === '1') {
        sessionStorage.removeItem('pageTransitioning');
        // overlay starts at .is-cover (set in syncSetup), animate to .is-leave
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            transitionOverlay.classList.add('is-animated');
            transitionOverlay.classList.remove('is-cover');
            transitionOverlay.classList.add('is-leave');
          });
        });
        // After the slide-out finishes, reset the overlay so it's ready for next nav
        setTimeout(function () {
          transitionOverlay.classList.remove('is-animated');
          transitionOverlay.classList.remove('is-leave');
        }, 400);
      }

      // Intercept internal link clicks
      document.addEventListener('click', function (e) {
        var link = e.target.closest('a');
        if (!link) return;
        var href = link.getAttribute('href');
        if (!href) return;
        // Skip non-navigation links
        if (link.target === '_blank') return;
        if (link.hasAttribute('download')) return;
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        if (href.charAt(0) === '#') return;
        if (/^(mailto:|tel:|javascript:)/i.test(href)) return;
        // Skip cross-origin
        if (link.hostname && link.hostname !== window.location.hostname) return;
        // Skip same page (URL identical)
        if (link.href === window.location.href) return;

        e.preventDefault();
        sessionStorage.setItem('pageTransitioning', '1');
        transitionOverlay.classList.add('is-animated');
        transitionOverlay.classList.add('is-cover');
        // Navigate after the slide-in finishes
        setTimeout(function () {
          window.location.href = link.href;
        }, 250);
      });

      // Fix : when the user navigates back (browser back button), the page may
      // be restored from the bfcache with the overlay still covering the viewport.
      // Only clear on bfcache restores (event.persisted === true) — otherwise we'd
      // break the normal slide-out animation on first load.
      window.addEventListener('pageshow', function (event) {
        if (event.persisted) {
          sessionStorage.removeItem('pageTransitioning');
          transitionOverlay.classList.remove('is-animated');
          transitionOverlay.classList.remove('is-cover');
          transitionOverlay.classList.remove('is-leave');
        }
      });
    }

    /* ----- Generic carousel-with-dots : syncs a dots container with the track.
       Used by .realisations / .realisations-dots and .app-grid / .app-dots ----- */
    function setupCarouselDots(trackSel, itemSel, dotsSel) {
      document.querySelectorAll(trackSel).forEach(function (track) {
        var items = track.querySelectorAll(itemSel);
        if (!items.length) return;
        var dotsWrap = track.parentElement.querySelector(dotsSel);
        if (!dotsWrap) return;

        dotsWrap.innerHTML = '';
        var dots = [];
        items.forEach(function (item, i) {
          var d = document.createElement('button');
          d.type = 'button';
          d.setAttribute('aria-label', metadirT('Carte ', 'Card ') + (i + 1));
          d.addEventListener('click', function () {
            item.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          });
          dotsWrap.appendChild(d);
          dots.push(d);
        });
        dots[0].classList.add('active');

        var rafId = null;
        track.addEventListener('scroll', function () {
          if (rafId) return;
          rafId = requestAnimationFrame(function () {
            rafId = null;
            var center = track.scrollLeft + track.clientWidth / 2;
            var closest = 0, min = Infinity;
            items.forEach(function (it, i) {
              var c = it.offsetLeft + it.offsetWidth / 2;
              var d = Math.abs(c - center);
              if (d < min) { min = d; closest = i; }
            });
            dots.forEach(function (dot, i) { dot.classList.toggle('active', i === closest); });
          });
        }, { passive: true });
      });
    }
    setupCarouselDots('.app-grid', '.app-card', '.app-dots');

    /* ----- App carousel : prev/next arrows + auto-loop ----- */
    document.querySelectorAll('.app-carousel').forEach(function (wrap) {
      var track = wrap.querySelector('.app-grid');
      var prev = wrap.querySelector('.app-nav--prev');
      var next = wrap.querySelector('.app-nav--next');
      if (!track) return;
      var items = track.querySelectorAll('.app-card');
      if (!items.length) return;

      function step() {
        var card = items[0];
        return card.offsetWidth + parseFloat(getComputedStyle(track).gap || 20);
      }
      function maxScroll() {
        return track.scrollWidth - track.clientWidth;
      }
      function goNext() {
        // Loop to start if we're at the end (or close)
        if (track.scrollLeft + 2 >= maxScroll()) {
          track.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          track.scrollBy({ left: step(), behavior: 'smooth' });
        }
      }
      function goPrev() {
        // Loop to end if we're at the start
        if (track.scrollLeft <= 2) {
          track.scrollTo({ left: maxScroll(), behavior: 'smooth' });
        } else {
          track.scrollBy({ left: -step(), behavior: 'smooth' });
        }
      }
      if (prev) prev.addEventListener('click', goPrev);
      if (next) next.addEventListener('click', goNext);

      // Auto-loop every 5s, pause on hover/touch/focus.
      var autoTimer = null;
      var paused = false;
      function start() {
        if (autoTimer || paused) return;
        autoTimer = setInterval(goNext, 5000);
      }
      function stop() {
        if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
      }
      function pauseAWhile(ms) {
        paused = true;
        stop();
        setTimeout(function () { paused = false; start(); }, ms || 6000);
      }

      wrap.addEventListener('mouseenter', stop);
      wrap.addEventListener('mouseleave', function () { if (!paused) start(); });
      wrap.addEventListener('touchstart', function () { pauseAWhile(8000); }, { passive: true });
      wrap.addEventListener('focusin', stop);
      wrap.addEventListener('focusout', function () { if (!paused) start(); });
      // Manual interaction (clicks on arrows/dots) pauses auto for a bit
      if (prev) prev.addEventListener('click', function () { pauseAWhile(); });
      if (next) next.addEventListener('click', function () { pauseAWhile(); });
      var dotsWrap = wrap.parentElement.querySelector('.app-dots');
      if (dotsWrap) dotsWrap.addEventListener('click', function () { pauseAWhile(); });

      // Pause when section is out of view, resume when back in.
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (e) {
            if (e.isIntersecting) start();
            else stop();
          });
        }, { threshold: 0.25 });
        io.observe(wrap);
      } else {
        start();
      }
    });

    /* ----- Portfolio : filter chips + prev/next navigation + mobile stepper ----- */
    document.querySelectorAll('.portfolio-carousel').forEach(function (wrap) {
      var track = wrap.querySelector('.portfolio-track');
      if (!track) return;
      var items = track.querySelectorAll('.portfolio-item');
      var filters = wrap.parentElement.parentElement.querySelectorAll('.portfolio-filter');
      var prev = wrap.querySelector('.portfolio-nav--prev');
      var next = wrap.querySelector('.portfolio-nav--next');
      var stepper = wrap.parentElement.querySelector('.portfolio-stepper');
      var stepperCur = stepper ? stepper.querySelector('.portfolio-stepper__current') : null;
      var stepperTot = stepper ? stepper.querySelector('.portfolio-stepper__total') : null;
      var stepperFill = stepper ? stepper.querySelector('.portfolio-stepper__fill') : null;

      function step() {
        var firstVisible = track.querySelector('.portfolio-item:not(.is-hidden)');
        if (!firstVisible) return 300;
        return firstVisible.offsetWidth + parseFloat(getComputedStyle(track).gap || 12);
      }
      function scrollByStep(dir) {
        var s = step();
        track.scrollBy({ left: dir * s * 2, behavior: 'smooth' });
      }
      if (prev) prev.addEventListener('click', function () { scrollByStep(-1); });
      if (next) next.addEventListener('click', function () { scrollByStep(1); });

      // Stepper : track = 2 rows, so each "page" shows 2 items. On mobile where
      // ≈2 cols are visible, that's a "group of 4" per page — but simpler:
      // count visible items and show current leftmost column.
      function visibleItems() {
        var v = [];
        items.forEach(function (it) { if (!it.classList.contains('is-hidden')) v.push(it); });
        return v;
      }
      function updateStepper() {
        if (!stepper) return;
        var v = visibleItems();
        if (!v.length) return;
        // Mobile : 2 rows × 1 column visible at a time → each column = 2 items.
        // Current "position" = leftmost visible column index + 1.
        var scrollLeft = track.scrollLeft;
        var colWidth = step();
        if (!colWidth) return;
        var colIndex = Math.round(scrollLeft / colWidth);
        // Each column = 2 items (2 rows). Total columns = ceil(visible / 2).
        var totalCols = Math.ceil(v.length / 2);
        var current = Math.min(colIndex + 1, totalCols);
        stepperCur.textContent = current;
        stepperTot.textContent = totalCols;
        if (stepperFill) {
          var pct = totalCols > 1 ? ((current - 1) / (totalCols - 1)) * 100 : 100;
          stepperFill.style.width = pct + '%';
        }
      }
      updateStepper();
      var rafId = null;
      track.addEventListener('scroll', function () {
        if (rafId) return;
        rafId = requestAnimationFrame(function () {
          rafId = null;
          updateStepper();
        });
      }, { passive: true });
      window.addEventListener('resize', updateStepper);

      filters.forEach(function (btn) {
        btn.addEventListener('click', function () {
          filters.forEach(function (b) {
            b.classList.remove('active');
            b.setAttribute('aria-selected', 'false');
          });
          btn.classList.add('active');
          btn.setAttribute('aria-selected', 'true');
          var f = btn.getAttribute('data-filter');
          items.forEach(function (it) {
            var match = (f === 'all') || it.getAttribute('data-service') === f;
            it.classList.toggle('is-hidden', !match);
          });
          track.scrollTo({ left: 0, behavior: 'smooth' });
          setTimeout(updateStepper, 50);
        });
      });
    });

    /* ----- Team carousel dots (mobile) ----- */
    setupCarouselDots('.team-grid', '.team-card', '.team-dots');

    /* ----- Job filter chips + mobile stepper + "why join" stepper ----- */
    (function setupMobileSteppers() {
      // Generic stepper sync for a scrollable track
      function attachStepper(track, itemSelector) {
        if (!track) return;
        var stepper = track.parentElement.querySelector('.mobile-stepper');
        if (!stepper) return;
        var curEl = stepper.querySelector('.mobile-stepper__current');
        var totEl = stepper.querySelector('.mobile-stepper__total');
        var fillEl = stepper.querySelector('.mobile-stepper__fill');

        function visibleItems() {
          return Array.prototype.filter.call(
            track.querySelectorAll(itemSelector),
            function (it) { return !it.classList.contains('is-hidden'); }
          );
        }
        function update() {
          var items = visibleItems();
          if (!items.length) return;
          var scrollLeft = track.scrollLeft;
          var itemW = items[0].offsetWidth + parseFloat(getComputedStyle(track).gap || 0);
          if (!itemW) return;
          var total = items.length;
          var current = Math.min(Math.round(scrollLeft / itemW) + 1, total);
          curEl.textContent = current;
          totEl.textContent = total;
          if (fillEl) {
            var pct = total > 1 ? ((current - 1) / (total - 1)) * 100 : 100;
            fillEl.style.width = pct + '%';
          }
        }
        update();
        var rafId = null;
        track.addEventListener('scroll', function () {
          if (rafId) return;
          rafId = requestAnimationFrame(function () { rafId = null; update(); });
        }, { passive: true });
        window.addEventListener('resize', update);
        return update;
      }

      // "Plus qu'un emploi" carousel
      var whyJoin = document.querySelector('.section--bg .grid--4');
      if (whyJoin) attachStepper(whyJoin, '.feature-card');

      // Job listings carousel + profession filter
      var jobTrack = document.querySelector('#postes .grid--3');
      var updateJobsStepper = jobTrack ? attachStepper(jobTrack, '.job-card') : null;

      var jobFilters = document.querySelectorAll('.job-filter');
      if (jobFilters.length && jobTrack) {
        var jobCards = jobTrack.querySelectorAll('.job-card');
        jobFilters.forEach(function (btn) {
          btn.addEventListener('click', function () {
            jobFilters.forEach(function (b) {
              b.classList.remove('active');
              b.setAttribute('aria-selected', 'false');
            });
            btn.classList.add('active');
            btn.setAttribute('aria-selected', 'true');
            var f = btn.getAttribute('data-filter');
            jobCards.forEach(function (c) {
              var match = (f === 'all') || c.getAttribute('data-job') === f;
              c.classList.toggle('is-hidden', !match);
            });
            jobTrack.scrollTo({ left: 0, behavior: 'smooth' });
            if (updateJobsStepper) setTimeout(updateJobsStepper, 50);
          });
        });
      }
    })();

    /* ----- Realisations auto-loop carousel (mobile) ----- */
    document.querySelectorAll('.realisations').forEach(function (track) {
      if (!window.matchMedia('(max-width: 900px)').matches) return;
      var items = track.querySelectorAll('.realisation');
      if (items.length < 2) return;

      function step() {
        return items[0].offsetWidth + parseFloat(getComputedStyle(track).gap || 10);
      }
      function nextSlide() {
        if (track.scrollLeft + track.clientWidth + 4 >= track.scrollWidth) {
          track.scrollTo({ left: 0, behavior: 'smooth' });
        } else {
          track.scrollBy({ left: step(), behavior: 'smooth' });
        }
      }

      var timer = null;
      var paused = false;
      function start() { if (!timer && !paused) timer = setInterval(nextSlide, 4000); }
      function stop() { if (timer) { clearInterval(timer); timer = null; } }
      function pauseAWhile(ms) { paused = true; stop(); setTimeout(function(){ paused=false; start(); }, ms || 6000); }

      track.addEventListener('touchstart', function () { pauseAWhile(8000); }, { passive: true });

      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (e) { if (e.isIntersecting) start(); else stop(); });
        }, { threshold: 0.25 });
        io.observe(track);
      } else start();
    });

    /* ----- Realisations carousel (mobile) : dots + click-to-scroll ----- */
    document.querySelectorAll('.realisations').forEach(function (track) {
      var items = track.querySelectorAll('.realisation');
      if (!items.length) return;
      var dotsWrap = track.parentElement.querySelector('.realisations-dots');
      if (!dotsWrap) return;

      // Build dots
      dotsWrap.innerHTML = '';
      var dots = [];
      items.forEach(function (item, i) {
        var d = document.createElement('button');
        d.type = 'button';
        d.setAttribute('aria-label', 'Image ' + (i + 1));
        d.addEventListener('click', function () {
          item.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        });
        dotsWrap.appendChild(d);
        dots.push(d);
      });
      dots[0].classList.add('active');

      // Sync dots on scroll (mobile)
      var rafId = null;
      track.addEventListener('scroll', function () {
        if (rafId) return;
        rafId = requestAnimationFrame(function () {
          rafId = null;
          var center = track.scrollLeft + track.clientWidth / 2;
          var closest = 0;
          var min = Infinity;
          items.forEach(function (it, i) {
            var c = it.offsetLeft + it.offsetWidth / 2;
            var d = Math.abs(c - center);
            if (d < min) { min = d; closest = i; }
          });
          dots.forEach(function (dot, i) {
            dot.classList.toggle('active', i === closest);
          });
        });
      }, { passive: true });
    });

    /* ----- Realisations lightbox : click to open, arrows + escape to navigate/close.
       Mobile taps also activate the `is-active` state for visual feedback. ----- */
    (function setupLightbox() {
      var items = document.querySelectorAll('.realisation, .portfolio-item');
      if (!items.length) return;

      var lb = document.createElement('div');
      lb.className = 'lightbox';
      lb.setAttribute('role', 'dialog');
      lb.setAttribute('aria-modal', 'true');
      lb.innerHTML = ''
        + '<button type="button" class="lightbox__close" aria-label="' + metadirT('Fermer', 'Close') + '">&times;</button>'
        + '<button type="button" class="lightbox__nav lightbox__nav--prev" aria-label="' + metadirT('Précédent', 'Previous') + '">&#8249;</button>'
        + '<img class="lightbox__img" alt="">'
        + '<button type="button" class="lightbox__nav lightbox__nav--next" aria-label="' + metadirT('Suivant', 'Next') + '">&#8250;</button>';
      document.body.appendChild(lb);

      var lbImg = lb.querySelector('.lightbox__img');
      var currentIndex = 0;
      var srcs = Array.prototype.map.call(items, function (it) {
        var img = it.querySelector('img');
        return img ? img.getAttribute('src') : '';
      });

      function show(i) {
        currentIndex = (i + srcs.length) % srcs.length;
        lbImg.src = srcs[currentIndex];
      }
      function open(i) {
        show(i);
        lb.classList.add('open');
        document.body.style.overflow = 'hidden';
      }
      function close() {
        lb.classList.remove('open');
        document.body.style.overflow = '';
        items.forEach(function (it) { it.classList.remove('is-active'); });
      }

      items.forEach(function (item, i) {
        item.addEventListener('click', function () {
          // Mobile tap feedback — remove on others, add on this
          items.forEach(function (o) { if (o !== item) o.classList.remove('is-active'); });
          item.classList.add('is-active');
          open(i);
        });
      });

      lb.querySelector('.lightbox__close').addEventListener('click', close);
      lb.querySelector('.lightbox__nav--prev').addEventListener('click', function (e) {
        e.stopPropagation(); show(currentIndex - 1);
      });
      lb.querySelector('.lightbox__nav--next').addEventListener('click', function (e) {
        e.stopPropagation(); show(currentIndex + 1);
      });
      lb.addEventListener('click', function (e) {
        if (e.target === lb) close();
      });
      document.addEventListener('keydown', function (e) {
        if (!lb.classList.contains('open')) return;
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowLeft') show(currentIndex - 1);
        else if (e.key === 'ArrowRight') show(currentIndex + 1);
      });
    })();

    /* ----- Picto entrance animation : staggered pop-in on scroll ----- */
    if ('IntersectionObserver' in window) {
      var pictoObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          // Stagger pictos within the same immediate parent
          var parent = entry.target.parentElement;
          var siblings = parent ? parent.querySelectorAll('.picto') : [entry.target];
          var index = Array.prototype.indexOf.call(siblings, entry.target);
          entry.target.style.animationDelay = (Math.max(0, index) * 80) + 'ms';
          entry.target.classList.add('is-revealed');
          pictoObserver.unobserve(entry.target);
        });
      }, { threshold: 0.4, rootMargin: '0px 0px -5% 0px' });

      document.querySelectorAll('.picto').forEach(function (el) {
        pictoObserver.observe(el);
      });
    } else {
      document.querySelectorAll('.picto').forEach(function (el) {
        el.classList.add('is-revealed');
      });
    }

    /* ----- Material accordion : toggle description on + click.
       Only one item open per list — opening another closes the previous.
       Also syncs a .mat-showcase image panel (if present in same section)
       to show the image matching the opened item. When nothing is open,
       images rotate automatically every 3s with a fade. ----- */
    document.querySelectorAll('ul.check-list').forEach(function (list) {
      var items = list.querySelectorAll('.mat-item');
      if (!items.length) return;
      // Find the showcase image panel in the same section
      var section = list.closest('section') || document;
      var showcase = section.querySelector('.mat-showcase');
      var images = showcase ? showcase.querySelectorAll('.mat-showcase__img') : [];
      var caption = showcase ? showcase.querySelector('.mat-showcase__caption') : null;
      var autoIndex = 0;
      var autoTimer = null;
      var userLocked = false;

      function showImage(i) {
        images.forEach(function (img, k) {
          img.classList.toggle('is-active', k === i);
        });
        if (caption && images[i]) {
          var label = images[i].getAttribute('data-label') || '';
          if (label) {
            caption.textContent = label;
            caption.classList.add('is-visible');
          }
        }
      }
      function startAuto() {
        if (!images.length || autoTimer) return;
        autoTimer = setInterval(function () {
          autoIndex = (autoIndex + 1) % images.length;
          showImage(autoIndex);
        }, 3000);
      }
      function stopAuto() {
        if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
      }

      if (images.length) {
        showImage(0);
        startAuto();
      }

      items.forEach(function (item, i) {
        var toggle = item.querySelector('.mat-toggle');
        if (!toggle) return;
        toggle.addEventListener('click', function () {
          var willOpen = !item.classList.contains('is-open');
          items.forEach(function (other) {
            if (other !== item) {
              other.classList.remove('is-open');
              var ot = other.querySelector('.mat-toggle');
              if (ot) ot.setAttribute('aria-expanded', 'false');
            }
          });
          item.classList.toggle('is-open', willOpen);
          toggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');

          if (willOpen) {
            stopAuto();
            autoIndex = i;
            userLocked = true;
            showImage(i);
          } else {
            userLocked = false;
            startAuto();
          }
        });
      });
    });

    /* ----- Homepage services : mobile click-to-unfold ----- */
    document.querySelectorAll('.home-service').forEach(function (card) {
      card.addEventListener('click', function (e) {
        // Only on touch / narrow viewports
        if (window.matchMedia('(min-width: 769px)').matches) return;
        // Don't toggle when clicking the inner Découvrir link
        if (e.target.closest('a.btn')) return;
        e.preventDefault();
        // Close other expanded cards
        document.querySelectorAll('.home-service.is-expanded').forEach(function (other) {
          if (other !== card) other.classList.remove('is-expanded');
        });
        card.classList.toggle('is-expanded');
      });
    });

    /* Hero content reveal : on first scroll OR after a safety fallback */
    var heroPending = document.querySelectorAll('.hero-content-pending');
    if (heroPending.length) {
      // Enable transitions after first paint (so the initial opacity:0
      // state doesn't animate from default → 0 on page load)
      requestAnimationFrame(function () {
        requestAnimationFrame(function () {
          heroPending.forEach(function (el) {
            el.classList.add('hero-content-ready');
          });
        });
      });

      var heroRevealed = false;
      var revealHeroContent = function () {
        if (heroRevealed) return;
        heroRevealed = true;
        heroPending.forEach(function (el) {
          el.classList.add('hero-content-revealed');
        });
        window.removeEventListener('scroll', onFirstScroll);
      };
      var onFirstScroll = function () {
        if (window.pageYOffset > 5) revealHeroContent();
      };
      // Inner pages (everything except the home parallax hero) auto-reveal
      // the subtitle + CTAs shortly after the title animation — no scroll needed.
      // Lot UI/UX : visibles tout de suite sur toutes les pages (fondu court),
      // sans attendre le défilement (l'accueil attendait jusqu'à 3,5 s).
      if (window.pageYOffset > 5) {
        revealHeroContent();
      } else {
        window.addEventListener('scroll', onFirstScroll, { passive: true });
        setTimeout(revealHeroContent, 120);
      }
    }

  });
})();

/* =============================================
   Floating Contact Widget
   Injected site-wide (skipped on /contact and /devis
   where the user is already about to get in touch).
   ============================================= */
(function initFloatingContact() {
  if (document.querySelector('.fab')) return;

  var path = (window.location.pathname || '').toLowerCase();
  if (/\/(contact|devis|quote)(\.html?)?\/?$/.test(path)) return;

  var PHONE = '+41782078585';
  var PHONE_DISPLAY = '078 207 85 85';
  var EMAIL = 'info@metadir.ch';
  var WHATSAPP = 'https://wa.me/41782078585';

  var ICONS = {
    bubble: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.304-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z"/></svg>'
  };

  function option(href, labelText, iconKey, modifierClass, extraAttrs) {
    var attrs = extraAttrs || '';
    return '<a class="fab__option fab__option--' + modifierClass + '" href="' + href + '"' + attrs + '>' +
             '<span class="fab__label">' + labelText + '</span>' +
             '<span class="fab__icon" aria-hidden="true">' + ICONS[iconKey] + '</span>' +
           '</a>';
  }

  var fab = document.createElement('div');
  fab.className = 'fab';
  fab.innerHTML =
    '<div class="fab__options" role="menu">' +
      option(WHATSAPP, 'WhatsApp', 'whatsapp', 'whatsapp', ' target="_blank" rel="noopener" role="menuitem"') +
      option('tel:' + PHONE, PHONE_DISPLAY, 'phone', 'phone', ' role="menuitem"') +
      option('mailto:' + EMAIL, 'Email', 'mail', 'mail', ' role="menuitem"') +
    '</div>' +
    '<button class="fab__main" type="button" aria-label="' + metadirT('Nous contacter', 'Contact us') + '" aria-expanded="false" aria-haspopup="menu">' +
      '<span class="fab__pulse" aria-hidden="true"></span>' +
      '<span class="fab__main-icon" aria-hidden="true">' +
        '<svg class="fab__icon--bubble" viewBox="0 0 24 24">' + ICONS.bubble.replace(/^<svg[^>]*>|<\/svg>$/g, '') + '</svg>' +
        '<svg class="fab__icon--close" viewBox="0 0 24 24">' + ICONS.close.replace(/^<svg[^>]*>|<\/svg>$/g, '') + '</svg>' +
      '</span>' +
    '</button>';

  document.body.appendChild(fab);

  var mainBtn = fab.querySelector('.fab__main');
  var mainSvgBubble = fab.querySelector('.fab__icon--bubble');
  var mainSvgClose = fab.querySelector('.fab__icon--close');
  // Copy full svg attributes from the originals (the replace stripped the outer svg tag
  // for easier embedding — re-apply minimal attrs here)
  [mainSvgBubble, mainSvgClose].forEach(function (el) {
    el.setAttribute('fill', 'none');
    el.setAttribute('stroke', 'currentColor');
    el.setAttribute('stroke-width', '1.8');
    el.setAttribute('stroke-linecap', 'round');
    el.setAttribute('stroke-linejoin', 'round');
  });

  function setOpen(open) {
    fab.classList.toggle('is-open', open);
    mainBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  mainBtn.addEventListener('click', function (e) {
    e.stopPropagation();
    setOpen(!fab.classList.contains('is-open'));
  });

  document.addEventListener('click', function (e) {
    if (fab.classList.contains('is-open') && !fab.contains(e.target)) {
      setOpen(false);
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && fab.classList.contains('is-open')) {
      setOpen(false);
      mainBtn.focus();
    }
  });

  // Close after selecting an option (so the menu feels responsive)
  fab.querySelectorAll('.fab__option').forEach(function (opt) {
    opt.addEventListener('click', function () {
      setOpen(false);
    });
  });
})();

/* =====================================================
   ENVOI FORMSPREE (partagé par les wizards devis / contact / jobs)
   ===================================================== */
window.METADIR_FORM_ENDPOINT = 'https://formspree.io/f/mlgzzbyy';

window.sendToFormspree = function (formData, callbacks) {
  callbacks = callbacks || {};
  var hasFiles = false;
  formData.forEach(function (v) {
    if (typeof File !== 'undefined' && v instanceof File && v.size > 0) hasFiles = true;
  });

  function post(fd) {
    return fetch(window.METADIR_FORM_ENDPOINT, {
      method: 'POST',
      body: fd,
      headers: { 'Accept': 'application/json' }
    });
  }

  post(formData).then(function (res) {
    if (res.ok) {
      if (callbacks.onSuccess) callbacks.onSuccess();
      return;
    }
    // Si l'envoi échoue avec des pièces jointes (plan Formspree sans upload),
    // on retente sans les fichiers en listant seulement leurs noms.
    if (hasFiles) {
      var fd2 = new FormData();
      var names = [];
      formData.forEach(function (v, k) {
        if (typeof File !== 'undefined' && v instanceof File) {
          if (v.name) names.push(v.name);
          return;
        }
        fd2.append(k, v);
      });
      if (names.length) fd2.append('fichiers-non-joints', names.join(', '));
      post(fd2).then(function (res2) {
        if (res2.ok) { if (callbacks.onSuccess) callbacks.onSuccess(); }
        else if (callbacks.onError) callbacks.onError();
      }).catch(function () {
        if (callbacks.onError) callbacks.onError();
      });
      return;
    }
    if (callbacks.onError) callbacks.onError();
  }).catch(function () {
    if (callbacks.onError) callbacks.onError();
  });
};

/* ---------- Fonds d'image différés (data-bg) ----------
   Les fonds des sections (hors bandeau du haut) sont écrits en data-bg par
   outils/images.py : ils se chargent à l'approche de l'écran, toute la
   section d'un coup (sliders et vitrines de matériaux compris). */
(function lazyBackgrounds() {
  var els = document.querySelectorAll('[data-bg]');
  if (!els.length) return;
  function load(el) {
    if (!el.hasAttribute('data-bg')) return;
    el.style.backgroundImage = "url('" + el.getAttribute('data-bg') + "')";
    el.removeAttribute('data-bg');
  }
  function loadGroup(el) {
    var groupe = el.closest('section') || el.parentNode;
    Array.prototype.forEach.call(groupe.querySelectorAll('[data-bg]'), load);
    load(el);
  }
  if (!('IntersectionObserver' in window)) {
    Array.prototype.forEach.call(els, load);
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { loadGroup(e.target); io.unobserve(e.target); }
    });
  }, { rootMargin: '600px 0px' });
  Array.prototype.forEach.call(els, function (el) { io.observe(el); });
})();

/* =====================================================
   FORMULAIRES (devis, contact, candidature) — lot UI/UX du 5.12.2026
   - les choix sont de vrais boutons (clavier) : état annoncé par aria-pressed ;
   - un choix unique fait passer seul à l'étape suivante (sauf data-sans-suite) ;
   - e-mail contrôlé avant l'envoi, message sous le champ (metadirEmailValide) ;
   - fenêtre « Quitter la page ? » : focus dedans, Échap pour rester.
   ===================================================== */
(function formulaires() {
  document.addEventListener('click', function (e) {
    var opt = e.target.closest && e.target.closest('.wizard__option');
    if (!opt) return;
    var step = opt.closest('.wizard__step');
    if (!step) return;
    // Les gestionnaires des pages (sur le formulaire) ont déjà marqué le choix
    Array.prototype.forEach.call(step.querySelectorAll('.wizard__option'), function (o) {
      o.setAttribute('aria-pressed', o.classList.contains('selected') ? 'true' : 'false');
    });
    if (opt.classList.contains('job-multi') || opt.hasAttribute('data-sans-suite')) return;
    setTimeout(function () {
      if (!step.classList.contains('active') || !opt.classList.contains('selected')) return;
      var suite = step.querySelector('.wizard-next, .cw-next, .job-next');
      if (suite) suite.click();
    }, 260);
  });

  // État initial des boutons de choix (y compris un profil prérempli par l'adresse)
  function etatInitial() {
    Array.prototype.forEach.call(document.querySelectorAll('.wizard__option'), function (o) {
      o.setAttribute('aria-pressed', o.classList.contains('selected') ? 'true' : 'false');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', etatInitial);
  else setTimeout(etatInitial, 0);

  window.metadirEmailValide = function (champ) {
    if (!champ) return true;
    var valeur = champ.value.trim();
    var ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(valeur);
    var id = champ.id + 'Erreur';
    var msg = document.getElementById(id);
    if (!ok) {
      if (!msg) {
        msg = document.createElement('span');
        msg.id = id;
        msg.className = 'champ-erreur';
        msg.setAttribute('role', 'alert');
        champ.insertAdjacentElement('afterend', msg);
      }
      msg.textContent = valeur
        ? metadirT('Adresse e-mail invalide (exemple : nom@domaine.ch).', 'Invalid email address (example: name@domain.com).')
        : metadirT('Indiquez votre adresse e-mail.', 'Please enter your email address.');
      champ.setAttribute('aria-invalid', 'true');
      champ.setAttribute('aria-describedby', id);
    } else {
      if (msg) msg.remove();
      champ.removeAttribute('aria-invalid');
      champ.removeAttribute('aria-describedby');
    }
    return ok;
  };

  // E-mail signalé invalide : le message disparaît dès que l'adresse est correcte
  document.addEventListener('input', function (e) {
    var champ = e.target;
    if (champ && champ.type === 'email' && champ.getAttribute('aria-invalid') === 'true') window.metadirEmailValide(champ);
  });

  // Fenêtre « Quitter la page ? » (écrite après ce script : branchée une fois la page lue)
  function brancherModale() {
  var modale = document.getElementById('exitModal');
  if (modale && 'MutationObserver' in window) {
    var avant = null;
    new MutationObserver(function () {
      var ouverte = modale.classList.contains('open');
      if (ouverte && !avant) {
        avant = document.activeElement;
        var rester = modale.querySelector('.exit-modal__cancel');
        if (rester) setTimeout(function () { rester.focus(); }, 30);
      } else if (!ouverte && avant) {
        if (avant.focus) avant.focus();
        avant = null;
      }
    }).observe(modale, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('keydown', function (e) {
      if (!modale.classList.contains('open')) return;
      if (e.key === 'Escape') {
        var rester = modale.querySelector('.exit-modal__cancel');
        if (rester) rester.click();
      } else if (e.key === 'Tab') {
        var boutons = modale.querySelectorAll('button, a[href]');
        if (!boutons.length) return;
        var premier = boutons[0], dernier = boutons[boutons.length - 1];
        if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
        else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
      }
    });
  }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', brancherModale);
  else brancherModale();
})();

/* ---------- Bandes qui défilent de côté : atteignables au clavier ----------
   (réalisations, applications, cartes en carrousel sur mobile) */
(function bandesDefilantes() {
  var bandes = document.querySelectorAll('.portfolio-track, .realisations, .app-grid, .grid--3, .grid--4');
  if (!bandes.length) return;
  function maj() {
    Array.prototype.forEach.call(bandes, function (b) {
      var defile = b.scrollWidth > b.clientWidth + 4 && getComputedStyle(b).overflowX !== 'visible';
      if (defile) {
        if (!b.hasAttribute('tabindex')) {
          b.setAttribute('tabindex', '0');
          b.setAttribute('role', 'region');
          var section = b.closest('section');
          var titre = section && section.querySelector('h2');
          b.setAttribute('aria-label', (titre ? titre.textContent.replace(/\s+/g, ' ').trim() + ' — ' : '') + metadirT('faire défiler', 'scroll'));
          b.dataset.bandeClavier = '1';
        }
      } else if (b.dataset.bandeClavier) {
        b.removeAttribute('tabindex');
        b.removeAttribute('role');
        b.removeAttribute('aria-label');
        delete b.dataset.bandeClavier;
      }
    });
  }
  maj();
  window.addEventListener('load', maj);
  window.addEventListener('resize', function () { clearTimeout(maj.t); maj.t = setTimeout(maj, 200); });
})();
