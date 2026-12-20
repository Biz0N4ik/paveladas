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
        // strict-origin-when-cross-origin: YouTube отклоняет встраивание без валидного referrer (ошибка плеера)
        iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        iframe.src = 'https://www.youtube.com/embed/' + id + '?rel=0&playsinline=1&autoplay=1';
      }
      var ytLink = modal.querySelector('#videoModalLink');
      if (ytLink) ytLink.href = 'https://youtu.be/' + id;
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
        var isEn = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
        var subject = (isEn ? 'Motion design request — ' : 'Заказ Motion Designer — ') + name;
        var body = (isEn ? [
          'Name: ' + name,
          'Reply-to email: ' + email,
          'Contact: ' + (contact || '—'),
          '',
          'Project details:',
          message || '—',
          '',
          'Expected budget: ' + (budget || '—')
        ] : [
          'Имя: ' + name,
          'Почта для обратной связи: ' + email,
          'Контакт: ' + (contact || '—'),
          '',
          'Описание задачи:',
          message || '—',
          '',
          'Ожидаемая стоимость: ' + (budget || '—')
        ]).join('\n');
        window.location.href = 'mailto:pavel.adas@yandex.ru?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
        closeOrder();
      });
    }
  }

  function initWorkCarousel() {
    var root = document.querySelector('.work-carousel');
    if (!root) return;
    var viewport = root.querySelector('.work-carousel__viewport');
    var slides = Array.prototype.slice.call(root.querySelectorAll('.work-slide'));
    var dots = Array.prototype.slice.call(root.querySelectorAll('.work-carousel__dot'));
    var prev = root.querySelector('.work-carousel__btn--prev');
    var next = root.querySelector('.work-carousel__btn--next');
    var indexEl = root.querySelector('.work-carousel__count b');
    var count = slides.length;
    if (!count) return;
    var index = 0;
    var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

    function pad(n) { return String(n).padStart(2, '0'); }
    // circular distance: -1 (prev), 0 (active), +1 (next), else out of range
    function dist(i, active, n) {
      var d = i - active;
      if (d > n / 2) d -= n;
      if (d < -n / 2) d += n;
      return d;
    }
    function setHeight() {
      var active = slides[index];
      if (!active) return;
      viewport.style.minHeight = active.offsetHeight + 'px';
    }
    function render() {
      slides.forEach(function (s, i) {
        var d = dist(i, index, count);
        s.classList.toggle('is-active', d === 0);
        s.classList.toggle('is-left', d === -1);
        s.classList.toggle('is-right', d === 1);
        s.setAttribute('aria-hidden', d === 0 ? 'false' : 'true');
        s.tabIndex = d === 0 ? 0 : -1;
      });
      dots.forEach(function (d, i) {
        var active = i === index;
        d.classList.toggle('is-active', active);
        d.setAttribute('aria-current', active ? 'true' : 'false');
      });
      if (indexEl) indexEl.textContent = pad(index + 1);
      setHeight();
    }
    function go(n) { index = ((n % count) + count) % count; render(); }
    if (prev) prev.addEventListener('click', function () { go(index - 1); });
    if (next) next.addEventListener('click', function () { go(index + 1); });
    dots.forEach(function (d) {
      d.addEventListener('click', function () { go(Number(d.getAttribute('data-index'))); });
    });
    // Свайп по карусели: после него клик по карточке игнорируется,
    // иначе палец «дотягивался» бы до кейса и уводил со страницы.
    var suppressClick = false;
    // Клик по неактивной (затенённой) карточке — переход к ней, не в кейс
    slides.forEach(function (s, i) {
      s.addEventListener('click', function (e) {
        if (suppressClick) { e.preventDefault(); e.stopPropagation(); return; }
        if (dist(i, index, count) !== 0) { e.preventDefault(); go(i); }
      });
    });
    // Свайп на тач-экранах: влево — следующий кейс, вправо — предыдущий
    var touchX = null, touchY = null;
    viewport.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) { touchX = null; return; }
      touchX = e.touches[0].clientX;
      touchY = e.touches[0].clientY;
    }, { passive: true });
    viewport.addEventListener('touchend', function (e) {
      if (touchX === null) return;
      var t = e.changedTouches[0];
      var dx = t.clientX - touchX;
      var dy = t.clientY - touchY;
      touchX = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        suppressClick = true;
        setTimeout(function () { suppressClick = false; }, 450);
        go(index + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });
    // стрелки клавиатуры работают, когда фокус внутри карусели
    root.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
    });
    // Небольшой параллакс: активная карточка двигается за мышью, соседние — контр-движение
    if (finePointer && !reduced) {
      var raf = null;
      viewport.addEventListener('pointermove', function (e) {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = null;
          var rect = viewport.getBoundingClientRect();
          if (!rect.width) return;
          var nx = (e.clientX - rect.left) / rect.width - 0.5;
          var ny = (e.clientY - rect.top) / rect.height - 0.5;
          root.style.setProperty('--px', (nx * -16).toFixed(1) + 'px');
          root.style.setProperty('--py', (ny * -10).toFixed(1) + 'px');
        });
      });
      viewport.addEventListener('pointerleave', function () {
        root.style.setProperty('--px', '0px');
        root.style.setProperty('--py', '0px');
      });
    }
    window.addEventListener('resize', setHeight);
    window.addEventListener('load', setHeight);
    render();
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
    initWorkCarousel();
    initVideoModal();
    initOrderModal();
  });
})();
