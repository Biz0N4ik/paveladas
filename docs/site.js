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
      var submitBtn = form.querySelector('.order-modal__submit');
      var statusEl = form.querySelector('.order-status');
      var againBtn = form.querySelector('.order-again');
      var submitLabel = submitBtn ? submitBtn.textContent : '';
      var SINK_NAME = 'orderSink';

      var TELEGRAM_URL = 'https://t.me/Kamiburu';
      var TELEGRAM_LABEL = '@Kamiburu';
      var COPY = {
        ru: {
          sending: 'Отправляем…',
          done: 'Заявка отправлена! Ответ придёт на указанную вами почту в течение 24 часов. Если ответа не будет — напишите в Telegram: ',
          rejected: 'Сервис не принял заявку. Напишите в Telegram: ',
          error: 'Не получилось отправить. Напишите в Telegram: ',
          again: 'Отправить ещё одну',
          subject: 'Заявка с сайта — '
        },
        en: {
          sending: 'Sending…',
          done: 'Request sent! I will reply to your email within 24 hours. No answer? Message me on Telegram: ',
          rejected: 'The service did not accept the request. Message me on Telegram: ',
          error: 'Could not send. Message me on Telegram: ',
          again: 'Send another one',
          subject: 'New request from the site — '
        }
      };
      function copy() {
        var isEn = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
        return isEn ? COPY.en : COPY.ru;
      }
      /* links: массив {href, label} — добавляются после текста */
      function setStatus(kind, text, links) {
        if (!statusEl) return;
        statusEl.className = 'order-status' + (kind ? ' is-' + kind : '');
        statusEl.textContent = text || '';
        statusEl.hidden = !text;
        if (text && links) {
          links.forEach(function (item) {
            var a = document.createElement('a');
            a.href = item.href;
            a.textContent = item.label;
            if (item.href.indexOf('http') === 0) {
              a.target = '_blank';
              a.rel = 'noopener noreferrer';
            }
            statusEl.appendChild(a);
          });
        }
      }
      function telegramLink() { return [{ href: TELEGRAM_URL, label: TELEGRAM_LABEL }]; }
      function markDone(message, links) {
        form.classList.add('is-sent');
        setStatus('done', message, links);
        if (againBtn) { againBtn.textContent = copy().again; againBtn.hidden = false; }
        form.reset();
      }
      function endSending() {
        form.dataset.sending = '';
        if (submitBtn) {
          submitBtn.disabled = false;
          if (submitBtn.textContent === copy().sending) submitBtn.textContent = submitLabel;
        }
      }

      /* Запасной путь без CORS.
         fetch может не пройти из-за блокировщика, политики браузера или
         отсутствия JSON в ответе. Тогда отправляем форму обычным POST в
         скрытый iframe: это навигация, кросс-доменные правила к ней не применяются. */
      function postViaIframe() {
        var sink = document.getElementById(SINK_NAME);
        if (!sink) {
          sink = document.createElement('iframe');
          sink.id = SINK_NAME;
          sink.name = SINK_NAME;
          sink.title = 'order sink';
          sink.setAttribute('aria-hidden', 'true');
          sink.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0;border:0;';
          document.body.appendChild(sink);
        }
        form.setAttribute('target', SINK_NAME);
        window.setTimeout(function () {
          form.removeAttribute('target');
          markDone(copy().done, telegramLink());
          endSending();
        }, 1500);
        form.submit();
      }

      if (againBtn) {
        againBtn.addEventListener('click', function () {
          form.classList.remove('is-sent');
          againBtn.hidden = true;
          setStatus(null, '');
          var first = form.querySelector('input[name="email"]');
          if (first) first.focus();
        });
      }

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        if (form.dataset.sending === '1') return;
        if (typeof form.checkValidity === 'function' && !form.checkValidity()) {
          form.reportValidity();
          return;
        }
        var d = new FormData(form);
        var email = String(d.get('email') || '').trim();
        var name = String(d.get('name') || '').trim();
        if (!email || !name) { form.reportValidity(); return; }

        // Тема письма собирается на языке страницы
        var subjectField = form.querySelector('input[name="_subject"]');
        if (subjectField) subjectField.value = copy().subject + name;

        // action в разметке — обычный адрес FormSubmit, для fetch нужен ajax-вариант
        var action = form.getAttribute('action') || '';
        var endpoint = action.indexOf('/ajax/') > -1 ? action : action.replace('formsubmit.co/', 'formsubmit.co/ajax/');

        form.dataset.sending = '1';
        if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = copy().sending; }
        setStatus('sending', copy().sending);

        var answered = false;
        var controller = window.AbortController ? new AbortController() : null;
        var abortTimer = controller ? window.setTimeout(function () { controller.abort(); }, 6000) : null;

        fetch(endpoint, {
          method: 'POST',
          headers: { 'Accept': 'application/json' },
          body: new FormData(form),
          // FormSubmit отклоняет запросы без referer («open this page through a web server»),
          // а по умолчанию кросс-доменный fetch отправляет только origin
          referrerPolicy: 'unsafe-url',
          signal: controller ? controller.signal : undefined
        })
          .then(function (r) {
            return r.text().then(function (raw) {
              var data = {};
              try { data = JSON.parse(raw); } catch (err) { data = null; }
              return { ok: r.ok, data: data, raw: raw };
            });
          })
          .then(function (res) {
            answered = true;
            if (abortTimer) window.clearTimeout(abortTimer);
            var success = res.ok && res.data && (res.data.success === true || res.data.success === 'true');
            if (success) { markDone(copy().done, telegramLink()); return; }
            if (!res.data) {
              // ответ не JSON — считаем, что канал недоступен, и уходим в iframe
              answered = false;
              postViaIframe();
              return;
            }
            // Сервис ответил отказом. Если это жалоба на referer/«не веб-сервер» —
            // молча уходим в iframe-путь: он всегда уходит обычной отправкой формы.
            var msg = String(res.data.message || '').trim();
            if (/web server|html files|referer|referrer/i.test(msg)) {
              answered = false;   // состояние закроет сам iframe-путь
              postViaIframe();
              return;
            }
            setStatus('error', copy().rejected + (msg ? msg + ' ' : ''), telegramLink());
          })
          .catch(function () {
            if (abortTimer) window.clearTimeout(abortTimer);
            if (answered) { setStatus('error', copy().error, telegramLink()); return; }
            postViaIframe();
          })
          .then(function () {
            if (!answered) return; // iframe-путь сам закроет состояние
            endSending();
          });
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
