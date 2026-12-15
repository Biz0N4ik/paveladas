/* Общая логика сайта: навигация, появление, счётчики, частицы. */
(function () {
  function initParticles() {
    var box = document.getElementById('particles');
    if (!box || box.childElementCount) return;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var n = reduced ? 0 : 30;
    // тёплый круг: apricot, lantern, copper, светлый крем
    var hues = [
      ['rgba(242,181,106,.85)', 'rgba(242,181,106,.50)'],
      ['rgba(227,131,90,.78)', 'rgba(227,131,90,.48)'],
      ['rgba(181,126,79,.70)', 'rgba(181,126,79,.42)'],
      ['rgba(247,233,205,.80)', 'rgba(247,233,205,.40)']
    ];
    for (var i = 0; i < n; i++) {
      var p = document.createElement('i');
      var size = 1.5 + Math.random() * 3.4;
      var hue = hues[Math.floor(Math.random() * hues.length)];
      p.style.width = p.style.height = size + 'px';
      p.style.left = Math.random() * 100 + '%';
      p.style.bottom = (-20 - Math.random() * 120) + 'px';
      p.style.animationDuration = (9 + Math.random() * 14) + 's';
      p.style.animationDelay = '-' + (Math.random() * 16) + 's';
      p.style.opacity = (0.30 + Math.random() * 0.55).toFixed(2);
      p.style.background = hue[0];
      p.style.boxShadow = '0 0 8px 2px ' + hue[1];
      box.appendChild(p);
    }
  }

  // Лёгкий параллакс героя вслед за курсором (только десктоп, без reduced-motion)
  function initParallax() {
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    var aurora = document.querySelector('.aurora');
    if (!aurora) return;
    var raf = null;
    function apply(cx, cy) {
      var nx = (cx / window.innerWidth - 0.5) * 2;
      var ny = (cy / window.innerHeight - 0.5) * 2;
      aurora.style.transform = 'translate3d(' + (nx * -10) + 'px, ' + (ny * -10) + 'px, 0)';
    }
    document.addEventListener('pointermove', function (e) {
      if (raf) return;
      raf = requestAnimationFrame(function () { raf = null; apply(e.clientX, e.clientY); });
    });
    document.addEventListener('pointerleave', function () { aurora.style.transform = ''; });
    window.addEventListener('blur', function () { aurora.style.transform = ''; });
  }

  function initScrollReveal() {
    var els = document.querySelectorAll('.reveal');
    if (!els.length) return;
    if (!('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('is-visible'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (e) { io.observe(e); });
  }

  function initCounters() {
    var els = document.querySelectorAll('[data-count]');
    if (!els.length) return;
    function animate(el) {
      var target = parseFloat(el.getAttribute('data-count'));
      var dur = 1300;
      var start = null;
      var suffix = el.getAttribute('data-suffix') || '';
      function step(t) {
        if (!start) start = t;
        var p = Math.min((t - start) / dur, 1);
        var eased = 1 - Math.pow(1 - p, 3);
        el.textContent = Math.round(target * eased) + suffix;
        if (p < 1) requestAnimationFrame(step);
      }
      requestAnimationFrame(step);
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { animate(en.target); io.unobserve(en.target); }
      });
    }, { threshold: 0.4 });
    els.forEach(function (el) { io.observe(el); });
  }


  // ---------- Модалка видео кейса (кнопка play в ленте «Выбранные работы») ----------
  function initVideoModal() {
    var modal = document.getElementById('videoModal');
    if (!modal) return;
    var iframe = modal.querySelector('.video-modal__frame iframe');
    var title = modal.querySelector('.video-modal__title');
    var closeBtn = modal.querySelector('.video-modal__close');
    var lastFocus = null;
    var lastInsert = null;

    function close() {
      if (modal.hidden) return;
      modal.classList.remove('is-open');
      modal.hidden = true;
      document.body.style.overflow = '';
      if (iframe) iframe.src = '';
      if (lastFocus && lastFocus.focus) { lastFocus.focus(); lastFocus = null; }
    }

    function open(id, videoTitle, origin) {
      if (!id) return;
      lastFocus = origin || null;
      if (title) title.textContent = videoTitle || '';
      if (iframe) {
        iframe.title = videoTitle || 'Видео кейса';
        iframe.src = 'https://www.youtube.com/embed/' + id + '?rel=0&modestbranding=1&playsinline=1&autoplay=1';
      }
      modal.hidden = false;
      void modal.offsetWidth;
      modal.classList.add('is-open');
      document.body.style.overflow = 'hidden';
      if (closeBtn) closeBtn.focus();
    }

    // play-кнопка внутри карточки кейса
    document.querySelectorAll('.work-card .play[data-youtube]').forEach(function (play) {
      play.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        open(play.getAttribute('data-youtube'), play.getAttribute('data-title'), play);
      });
      play.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          open(play.getAttribute('data-youtube'), play.getAttribute('data-title'), play);
        }
      });
    });

    modal.querySelectorAll('[data-video-close]').forEach(function (el) {
      el.addEventListener('click', close);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) close();
    });
  }

  function initNav() {
    var nav = document.getElementById('siteNav');
    if (!nav) return;
    function onScroll() { nav.classList.toggle('is-scrolled', window.scrollY > 12); }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }


  function initOrderModal() {
    var modal = document.getElementById('orderModal');
    if (!modal) return;
    var form = document.getElementById('orderForm');

    function openOrder() {
      modal.hidden = false;
      requestAnimationFrame(function () { modal.classList.add('is-open'); });
      document.body.style.overflow = 'hidden';
      var first = modal.querySelector('input[name="email"]');
      if (first) setTimeout(function () { first.focus(); }, 60);
    }
    function closeOrder() {
      modal.classList.remove('is-open');
      document.body.style.overflow = '';
      setTimeout(function () { modal.hidden = true; }, 240);
    }
    document.querySelectorAll('[data-order-open]').forEach(function (el) {
      el.addEventListener('click', openOrder);
    });
    modal.querySelectorAll('[data-close]').forEach(function (el) {
      el.addEventListener('click', closeOrder);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !modal.hidden) closeOrder();
    });
    if (form) {
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var d = new FormData(form);
        var email = (d.get('email') || '').trim();
        var name = (d.get('name') || '').trim();
        var contact = (d.get('contact') || '').trim();
        var message = (d.get('message') || '').trim();
        var budget = (d.get('budget') || '').trim();
        if (!email || !name) { form.reportValidity(); return; }
        var subject = 'Заказ Motion Designer — ' + name;
        var body = [
          'Имя: ' + name,
          'Почта для обратной связи: ' + email,
          'Контакт: ' + (contact || '—'),
          '',
          'Описание задачи:',
          message || '—',
          '',
          'Ожидаемая стоимость: ' + (budget || '—')
        ].join('\n');
        window.location.href = 'mailto:pavel.adas@yandex.ru?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
        closeOrder();
      });
    }
  }

  function initWorkStrip() {
    var grid = document.querySelector('#featured .work-grid');
    if (!grid) return;
    var wrap = grid.closest('.work-scroll');
    if (!wrap) return;
    var prevBtn = wrap.querySelector('.work-scroll__btn--prev');
    var nextBtn = wrap.querySelector('.work-scroll__btn--next');
    var progressEl = wrap.querySelector('.work-scroll__progress');
    var progressFill = progressEl ? progressEl.querySelector('i') : null;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    function cardStep() {
      var card = grid.querySelector('.work-card');
      var gap = parseFloat(getComputedStyle(grid).columnGap || getComputedStyle(grid).gap) || 16;
      return card ? card.offsetWidth + gap : 315;
    }

    function update() {
      var max = grid.scrollWidth - grid.clientWidth;
      var atStart = grid.scrollLeft <= 2;
      var atEnd = grid.scrollLeft >= max - 2;
      if (prevBtn) prevBtn.classList.toggle('is-hidden', atStart);
      if (nextBtn) nextBtn.classList.toggle('is-hidden', atEnd);
      grid.dataset.atEnd = atEnd ? 'true' : 'false';
      if (progressEl && progressFill) {
        var track = progressEl.clientWidth;
        if (track > 4) {
          var fillW = track * grid.clientWidth / grid.scrollWidth;
          var pos = max > 0 ? (grid.scrollLeft / max) * Math.max(0, track - fillW) : 0;
          progressFill.style.width = fillW + 'px';
          progressFill.style.transform = 'translateX(' + pos + 'px)';
        }
      }
    }

    function scrollByCards(n) {
      grid.scrollBy({ left: cardStep() * n, behavior: reduced ? 'auto' : 'smooth' });
    }

    if (nextBtn) nextBtn.addEventListener('click', function () { scrollByCards(1); });
    if (prevBtn) prevBtn.addEventListener('click', function () { scrollByCards(-1); });

    // Drag to scroll (только мышь). Обработчики на window — без setPointerCapture:
    // иначе клик по якорю внутри карточки (к кейсам) перехватывается grid'ом.
    // e.preventDefault() на pointerdown подавляет нативный drag-скролл/выделение.
    // Если нажатие по play-кнопке — вообще никакого drag (клик доходит до кнопки).
    var isDown = false, startX = 0, startScroll = 0, moved = 0;
    grid.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse') return;
      if (e.target && e.target.closest && e.target.closest('.play[data-youtube]')) return;
      e.preventDefault();
      isDown = true; moved = 0;
      startX = e.clientX; startScroll = grid.scrollLeft;
      grid.classList.add('is-dragging');
      function onDragMove(ev) {
        if (!isDown) return;
        var dx = ev.clientX - startX;
        moved = Math.max(moved, Math.abs(dx));
        grid.scrollLeft = startScroll - dx;
      }
      function onDragEnd() {
        if (!isDown) return;
        isDown = false;
        grid.classList.remove('is-dragging');
        window.removeEventListener('pointermove', onDragMove);
        setTimeout(function () { moved = 0; }, 0);
      }
      window.addEventListener('pointermove', onDragMove);
      window.addEventListener('pointerup', onDragEnd, { once: true });
      window.addEventListener('pointercancel', onDragEnd, { once: true });
    });
    grid.addEventListener('click', function (e) {
      if (moved > 6) { e.preventDefault(); e.stopPropagation(); }
    }, true);

    grid.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  function initHeader() {
    var primary = document.querySelector('.nav__brand');
    if (primary) {
      document.querySelectorAll('.nav__links a').forEach(function (a) {
        var href = a.getAttribute('href');
        var here = location.pathname.split('/').pop() || 'index.html';
        if (href === here || (href === 'index.html' && (here === '' || here === 'index.html'))) a.classList.add('active');
      });
    }
  }

  document.documentElement.classList.add('js');
  document.addEventListener('DOMContentLoaded', function () {
    initParticles();
    initParallax();
    initScrollReveal();
    initCounters();
    initNav();
    initHeader();
    initWorkStrip();
    initVideoModal();
    initOrderModal();
  });
})();
