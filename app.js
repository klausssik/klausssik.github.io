/* ============================================================
   Логика сайта. Обычно сюда лезть не нужно — всё содержимое
   берётся из config.js.
   ============================================================ */
(function () {
  "use strict";

  var cfg = window.SITE || {};
  var $ = function (id) { return document.getElementById(id); };
  var list = function (v) { return Array.isArray(v) ? v : []; };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function safeUrl(u) {
    u = String(u == null ? "" : u).trim();
    return /^(https?:\/\/|mailto:|\/|#)/i.test(u) ? u : "#";
  }

  /* ---------- Ссылки на картинки и музыку ---------- */
  function driveId(u) {
    var m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|thumbnail\?id=)([\w-]{10,})/i) ||
            String(u).match(/drive\.google\.com\/uc\?(?:[^#\s]*?&)?id=([\w-]{10,})/i);
    return m ? m[1] : "";
  }

  function githubRaw(u) {
    var m = String(u).match(/^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/blob\/(.+)$/i);
    return m ? ("https://raw.githubusercontent.com/" + m[1] + "/" + m[2] + "/" + m[3]) : "";
  }

  // Возвращает список URL-кандидатов для картинки (аватар, обложка трека):
  // обычная ссылка, GitHub, Google Drive. Можно передать строку или массив строк —
  // тогда ссылки пробуются по очереди.
  function imageCandidates(raw) {
    var out = [];
    function add(x) { if (x && out.indexOf(x) === -1) out.push(x); }
    (Array.isArray(raw) ? raw : [raw]).forEach(function (item) {
      var u = String(item == null ? "" : item).trim();
      if (!u) return;
      var id = driveId(u);
      if (id) {
        add("https://lh3.googleusercontent.com/d/" + id + "=w512");
        add("https://drive.google.com/thumbnail?id=" + id + "&sz=512");
        add("https://drive.google.com/uc?export=view&id=" + id);
        return;
      }
      var gh = githubRaw(u);
      if (gh) add(gh);
      add(u);
    });
    return out;
  }

  // Приводит ссылку на аудио к прямому виду (Google Drive, Dropbox, GitHub).
  function normalizeMediaUrl(raw) {
    var u = String(raw == null ? "" : raw).trim();
    if (!u) return "";
    var id = driveId(u);
    if (id) return "https://drive.google.com/uc?export=download&id=" + id;
    var gh = githubRaw(u);
    if (gh) return gh;
    if (/^https?:\/\/(?:www\.|dl\.)?dropbox\.com\//i.test(u)) {
      try {
        var url = new URL(u);
        url.searchParams.delete("dl");
        url.searchParams.set("raw", "1");
        return url.toString();
      } catch (e) {}
    }
    return u;
  }

  function titleFromUrl(u) {
    var s = String(u || "").split(/[?#]/)[0];
    var last = s.substring(s.lastIndexOf("/") + 1);
    try { last = decodeURIComponent(last); } catch (e) {}
    last = last.replace(/\+/g, " ").replace(/\.[a-z0-9]{2,5}$/i, "").trim();
    return last || "Трек";
  }

  function normalizeTrack(t) {
    if (typeof t === "string") {
      var s = normalizeMediaUrl(t);
      return s ? { title: titleFromUrl(t), artist: "", src: s, cover: "", lrc: "" } : null;
    }
    if (!t || typeof t !== "object") return null;
    var raw = t.src || t.url || "";
    var src = normalizeMediaUrl(raw);
    if (!src) return null;
    return {
      title: String(t.title || titleFromUrl(raw)),
      artist: String(t.artist || ""),
      src: src,
      cover: Array.isArray(t.cover) ? t.cover.slice() : String(t.cover || "").trim(),
      lrc: typeof t.lrc === "string" ? t.lrc.replace(/^\s+|\s+$/g, "") : ""
    };
  }

  /* ---------- LRC (синхронизированный текст песни) ---------- */
  // Разбирает текст .lrc: метки [мм:сс.xx], несколько меток в строке,
  // служебные теги [ti:], [ar:], [offset:...]. Строки с одинаковым временем
  // (например, оригинал + перевод) собираются в одну группу.
  function parseLrc(text) {
    var meta = { offset: 0 };
    var entries = [];
    var raw = String(text == null ? "" : text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    raw.split("\n").forEach(function (line) {
      var timeRe = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;
      var times = [];
      var lastEnd = 0;
      var m;
      while ((m = timeRe.exec(line))) {
        var frac = m[3] ? parseInt(m[3], 10) / Math.pow(10, m[3].length) : 0;
        times.push(parseInt(m[1], 10) * 60 + parseInt(m[2], 10) + frac);
        lastEnd = timeRe.lastIndex;
      }
      var rest = line.slice(lastEnd).trim();
      if (!times.length) {
        var tag = line.match(/^\s*\[([a-zA-Z]+):\s*([^\]]*)\]\s*$/);
        if (tag) {
          var k = tag[1].toLowerCase();
          var v = tag[2].trim();
          if (k === "offset") meta.offset = parseInt(v, 10) || 0;
          else if (k === "ti" || k === "ar" || k === "al" || k === "by") meta[k] = v;
        }
        return;
      }
      if (!rest) return; // пустая метка времени (пауза в тексте)
      rest = rest.replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, "").trim(); // убираем пословную разметку
      if (!rest) return;
      times.forEach(function (t) { entries.push({ t: t, text: rest }); });
    });
    entries.sort(function (a, b) { return a.t - b.t; });
    var shift = (meta.offset || 0) / 1000; // offset > 0 — текст показывается раньше
    var groups = [];
    entries.forEach(function (e) {
      var t = Math.max(0, e.t - shift);
      var g = groups[groups.length - 1];
      if (g && Math.abs(g.t - t) < 0.02) {
        if (g.lines[g.lines.length - 1] !== e.text) g.lines.push(e.text);
      } else {
        groups.push({ t: t, lines: [e.text] });
      }
    });
    return { meta: meta, groups: groups };
  }

  // Декодирует .lrc: сначала UTF-8, а если встретились «кракозябры» — windows-1251.
  function decodeLrcBuffer(buf) {
    var utf8 = new TextDecoder("utf-8").decode(buf);
    if (utf8.indexOf("\uFFFD") === -1) return utf8;
    try { return new TextDecoder("windows-1251").decode(buf); } catch (e) { return utf8; }
  }

  // Текст LRC можно вставить прямо в config.js (тогда в строке есть переносы
  // или метка вида [00:12.00]), либо указать путь/ссылку на .lrc файл.
  function isInlineLrc(s) {
    s = String(s || "");
    return s.indexOf("\n") !== -1 || /\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]/.test(s);
  }
  /* ---------- Конец LRC ---------- */

  function initials(name) {
    var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    var m = Math.floor(sec / 60);
    var s = Math.floor(sec % 60);
    return m + ":" + (s < 10 ? "0" : "") + s;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        document.body.removeChild(ta);
        resolve();
      } catch (e) { reject(e); }
    });
  }

  function flash(btn, text, ms) {
    if (!btn) return;
    var original = btn.dataset.label || btn.textContent;
    btn.dataset.label = original;
    btn.textContent = text;
    clearTimeout(btn._flashT);
    btn._flashT = setTimeout(function () { btn.textContent = original; }, ms || 1500);
  }

  /* ---------- Мета и заголовок ---------- */
  function renderMeta() {
    var name = cfg.name || "nickname";
    document.title = cfg.title || (name + " — обо мне");
    var desc = cfg.description || "";
    var md = document.querySelector('meta[name="description"]');
    if (md && desc) md.setAttribute("content", desc);
    var ot = document.querySelector('meta[property="og:title"]');
    if (ot) ot.setAttribute("content", document.title);
    var od = document.querySelector('meta[property="og:description"]');
    if (od && desc) od.setAttribute("content", desc);
  }

  /* ---------- Шапка ---------- */
  function renderChrome() {
    var name = cfg.name || "nickname";
    $("brand-name").textContent = name;
    $("footer-name").textContent = name;
    $("footer-text").textContent = cfg.footer || "";
    $("year").textContent = String(new Date().getFullYear());
  }

  /* ---------- Hero ---------- */
  function renderHero() {
    var name = cfg.name || "nickname";
    $("name").textContent = name;
    $("username").textContent = cfg.username || "";
    $("status").textContent = cfg.status || "на связи";
    $("status-dot").classList.toggle("offline", cfg.online === false);
    $("status-dot").title = cfg.online === false ? "не в сети" : "онлайн";

    var av = $("avatar");
    var avatarGen = 0;
    function fallbackAvatar() {
      avatarGen++;
      av.innerHTML = "";
      var span = document.createElement("span");
      span.textContent = initials(name);
      av.appendChild(span);
    }
    av.innerHTML = "";
    var candidates = imageCandidates(cfg.avatar);
    if (candidates.length) {
      // пробуем ссылки по очереди (для Google Drive их несколько), потом — буквы ника
      var tryCandidate = function (i) {
        if (i >= candidates.length) { fallbackAvatar(); return; }
        var gen = ++avatarGen;
        av.innerHTML = "";
        var img = document.createElement("img");
        img.alt = "";
        img.referrerPolicy = "no-referrer";
        img.addEventListener("error", function () {
          if (gen !== avatarGen) return;
          tryCandidate(i + 1);
        });
        img.src = candidates[i];
        av.appendChild(img);
      };
      tryCandidate(0);
    } else {
      fallbackAvatar();
    }

    var bio = $("bio");
    bio.innerHTML = "";
    list(cfg.bio).forEach(function (par) {
      if (!String(par).trim()) return;
      var p = document.createElement("p");
      p.textContent = par;
      bio.appendChild(p);
    });

    var facts = $("facts");
    facts.innerHTML = "";
    list(cfg.facts).forEach(function (f) {
      if (!Array.isArray(f) || !f.length) return;
      var d = document.createElement("div");
      d.className = "fact";
      d.innerHTML = '<span class="fact-k">' + esc(f[0] || "") + '</span><span class="fact-v">' + esc(f[1] || "") + "</span>";
      facts.appendChild(d);
    });

    var share = $("share-btn");
    if (share) {
      share.addEventListener("click", function () {
        var url = location.href.split("#")[0];
        var data = { title: document.title, text: cfg.description || "", url: url };
        if (navigator.share) {
          navigator.share(data).catch(function () {});
        } else {
          copyText(url).then(function () { flash(share, "Ссылка скопирована ✓", 2000); })
            .catch(function () { flash(share, "Скопируй адрес из строки браузера", 2600); });
        }
      });
    }
  }

  /* ---------- Ссылки ---------- */
  function renderLinks() {
    var grid = $("links-grid");
    if (!grid) return;
    grid.innerHTML = "";
    var links = list(cfg.links);
    if (!links.length) {
      grid.innerHTML = '<div class="card post"><p class="post-text">Ссылки пока не добавлены.</p></div>';
      return;
    }
    links.forEach(function (l, i) {
      var a = document.createElement("a");
      a.className = "link-card reveal";
      a.href = safeUrl(l.href);
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.style.transitionDelay = (i * 45) + "ms";
      a.innerHTML =
        '<span class="link-icon" aria-hidden="true">' + esc(l.icon || "🔗") + "</span>" +
        '<span class="link-text">' +
          '<span class="link-label">' + esc(l.label || "Ссылка") + "</span>" +
          (l.handle ? '<span class="link-handle">' + esc(l.handle) + "</span>" : "") +
        "</span>" +
        '<svg class="link-arrow" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' +
          '<path d="M7 17L17 7M9 7h8v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>' +
        "</svg>";
      a.addEventListener("pointermove", function (ev) {
        var r = a.getBoundingClientRect();
        a.style.setProperty("--mx", ((ev.clientX - r.left) / r.width * 100).toFixed(1) + "%");
      });
      grid.appendChild(a);
    });
  }

  /* ---------- Музыкальный плеер ---------- */
  function initPlayer() {
    var section = $("music");
    var audio = $("audio");
    var tracks = list(cfg.tracks).map(normalizeTrack).filter(Boolean);
    if (!section || !audio || !tracks.length) return;

    section.hidden = false;
    var idx = 0;
    var seeking = false;

    var titleEl = $("track-title");
    var artistEl = $("track-artist");
    var curEl = $("time-cur");
    var durEl = $("time-dur");
    var progress = $("progress");
    var fill = $("progress-fill");
    var knob = $("progress-knob");
    var playBtn = $("play-btn");
    var artEl = $("player-art");
    var coverImg = $("player-cover");
    var lyricsEl = $("lyrics");

    /* ----- Обложка трека (по ссылке или файлом) ----- */
    var coverGen = 0;
    function setCover(track) {
      var gen = ++coverGen;
      artEl.classList.remove("has-cover");
      coverImg.removeAttribute("src");
      coverImg.alt = "";
      var candidates = imageCandidates(track.cover);
      if (!candidates.length) return;
      var tryCover = function (i) {
        if (i >= candidates.length || gen !== coverGen) return;
        var probe = new Image();
        probe.onload = function () {
          if (gen !== coverGen) return;
          coverImg.src = candidates[i];
          coverImg.alt = "";
          artEl.classList.add("has-cover");
        };
        probe.onerror = function () { if (gen === coverGen) tryCover(i + 1); };
        probe.src = candidates[i];
      };
      tryCover(0);
    }

    /* ----- Текст трека (LRC) ----- */
    var lrcCache = {};
    var lyricsSeq = 0;
    var lyricEls = [];
    var lyricTimes = [];
    var activeLyric = -1;
    var reduceMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    function getLrc(src) {
      if (isInlineLrc(src)) return Promise.resolve(parseLrc(src));
      var url = normalizeMediaUrl(src);
      if (!lrcCache[url]) {
        lrcCache[url] = fetch(url).then(function (res) {
          if (!res.ok) throw new Error("HTTP " + res.status);
          return res.arrayBuffer();
        }).then(function (buf) {
          return parseLrc(decodeLrcBuffer(buf));
        }).catch(function (e) {
          delete lrcCache[url]; // при ошибке дадим шанс загрузить ещё раз позже
          throw e;
        });
      }
      return lrcCache[url];
    }

    function centerLyric(el) {
      if (!lyricsEl || !lyricsEl.clientHeight) return;
      var lr = lyricsEl.getBoundingClientRect();
      var er = el.getBoundingClientRect();
      var target = lyricsEl.scrollTop + (er.top - lr.top) - (lyricsEl.clientHeight - er.height) / 2;
      target = Math.max(0, target);
      try {
        lyricsEl.scrollTo({ top: target, behavior: reduceMotion ? "auto" : "smooth" });
      } catch (e) { lyricsEl.scrollTop = target; }
    }

    function updateLyric(doScroll) {
      if (!lyricEls.length) return;
      var t = audio.currentTime + 0.12; // строка загорается чуть заранее
      var next = -1;
      for (var i = 0; i < lyricTimes.length; i++) {
        if (lyricTimes[i] <= t) next = i; else break;
      }
      if (next === activeLyric) return;
      if (activeLyric >= 0 && lyricEls[activeLyric]) lyricEls[activeLyric].classList.remove("active");
      activeLyric = next;
      if (next >= 0) {
        var el = lyricEls[next];
        el.classList.add("active");
        if (doScroll !== false) centerLyric(el);
      }
    }

    function loadLyrics(track) {
      var seq = ++lyricsSeq;
      lyricEls = [];
      lyricTimes = [];
      activeLyric = -1;
      if (!lyricsEl) return;
      lyricsEl.hidden = true;
      lyricsEl.innerHTML = "";
      lyricsEl.scrollTop = 0;
      var src = track && track.lrc;
      if (!src) return;
      getLrc(src).then(function (doc) {
        if (seq !== lyricsSeq || !doc || !doc.groups.length) return;
        doc.groups.forEach(function (g) {
          var p = document.createElement("p");
          p.className = "lyric-line";
          p.tabIndex = 0;
          p.setAttribute("role", "button");
          p.title = "Перейти к этому моменту";
          g.lines.forEach(function (text) {
            var span = document.createElement("span");
            span.className = "lyric-row";
            span.textContent = text;
            p.appendChild(span);
          });
          var jump = function () {
            var dur = audio.duration;
            var to = g.t + 0.01;
            if (isFinite(dur) && dur > 0) to = Math.min(to, Math.max(0, dur - 0.05));
            try { audio.currentTime = to; } catch (e) {}
            updateLyric(true);
          };
          p.addEventListener("click", jump);
          p.addEventListener("keydown", function (ev) {
            if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); jump(); }
          });
          lyricsEl.appendChild(p);
          lyricEls.push(p);
          lyricTimes.push(g.t);
        });
        lyricsEl.hidden = false;
        activeLyric = -1;
        updateLyric(true);
      }).catch(function (e) {
        if (seq !== lyricsSeq) return;
        if (window.console && console.warn) console.warn("Не удалось загрузить текст (LRC):", src, e);
      });
    }

    function refresh() {
      section.classList.remove("error");
      titleEl.textContent = tracks[idx].title || "Без названия";
      artistEl.textContent = tracks[idx].artist || "";
      artistEl.style.display = tracks[idx].artist ? "" : "none";
      curEl.textContent = "0:00";
      durEl.textContent = "0:00";
      setProgress(0);
      setCover(tracks[idx]);
      loadLyrics(tracks[idx]);
    }

    function setProgress(frac) {
      frac = Math.max(0, Math.min(1, frac || 0));
      var pct = (frac * 100).toFixed(2) + "%";
      fill.style.width = pct;
      knob.style.left = pct;
      progress.setAttribute("aria-valuenow", String(Math.round(frac * 100)));
    }

    function load(i, autoplay) {
      idx = (i + tracks.length) % tracks.length;
      refresh();
      audio.src = tracks[idx].src;
      audio.load();
      if (autoplay) play();
    }

    function play() {
      var pr = audio.play();
      if (pr && pr.catch) {
        pr.catch(function () {
          // файл не найден или формат не поддерживается
          if (audio.error) {
            section.classList.remove("playing");
            section.classList.add("error");
            titleEl.textContent = "Не удалось воспроизвести трек";
            artistEl.textContent = tracks[idx].src;
            artistEl.style.display = "";
          }
        });
      }
    }

    function toggle() {
      if (audio.paused) {
        if (!audio.src) load(idx, true);
        else play();
      } else {
        audio.pause();
      }
    }

    playBtn.addEventListener("click", toggle);
    $("prev-btn").addEventListener("click", function () { load(idx - 1, !audio.paused || !audio.src); });
    $("next-btn").addEventListener("click", function () { load(idx + 1, !audio.paused || !audio.src); });

    audio.addEventListener("play", function () { section.classList.add("playing"); playBtn.setAttribute("aria-label", "Пауза"); });
    audio.addEventListener("pause", function () { section.classList.remove("playing"); playBtn.setAttribute("aria-label", "Играть"); });
    audio.addEventListener("loadedmetadata", function () {
      durEl.textContent = fmtTime(audio.duration);
    });
    audio.addEventListener("durationchange", function () {
      durEl.textContent = fmtTime(audio.duration);
    });
    audio.addEventListener("timeupdate", function () {
      var d = audio.duration;
      if (!seeking && isFinite(d) && d > 0) setProgress(audio.currentTime / d);
      curEl.textContent = fmtTime(audio.currentTime);
      updateLyric(true);
    });
    audio.addEventListener("ended", function () {
      if (tracks.length === 1) {
        audio.currentTime = 0;
        play();
      } else {
        load(idx + 1, true);
      }
    });
    audio.addEventListener("error", function () {
      section.classList.remove("playing");
      section.classList.add("error");
      titleEl.textContent = "Не удалось загрузить трек";
      artistEl.textContent = tracks[idx].src;
      artistEl.style.display = "";
    });

    /* перемотка мышью / пальцем */
    function seekFromEvent(ev) {
      var r = progress.getBoundingClientRect();
      var x = (ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX) - r.left;
      var frac = Math.max(0, Math.min(1, x / r.width));
      setProgress(frac);
      var d = audio.duration;
      if (isFinite(d) && d > 0) {
        audio.currentTime = frac * d;
        curEl.textContent = fmtTime(audio.currentTime);
      }
    }
    progress.addEventListener("pointerdown", function (ev) {
      seeking = true;
      try { progress.setPointerCapture(ev.pointerId); } catch (e) {}
      seekFromEvent(ev);
    });
    progress.addEventListener("pointermove", function (ev) { if (seeking) seekFromEvent(ev); });
    function endSeek() { seeking = false; }
    progress.addEventListener("pointerup", endSeek);
    progress.addEventListener("pointercancel", endSeek);
    progress.addEventListener("keydown", function (ev) {
      var d = audio.duration;
      if (!isFinite(d) || d <= 0) return;
      if (ev.key === "ArrowRight") { audio.currentTime = Math.min(d, audio.currentTime + 5); ev.preventDefault(); }
      if (ev.key === "ArrowLeft") { audio.currentTime = Math.max(0, audio.currentTime - 5); ev.preventDefault(); }
    });

    refresh();
    audio.src = tracks[idx].src;
    audio.load();
  }

  /* ---------- Появление блоков и активный пункт меню ---------- */
  function initObservers() {
    var reveals = document.querySelectorAll(".reveal");
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.classList.add("in");
            io.unobserve(en.target);
          }
        });
      }, { threshold: 0.1, rootMargin: "0px 0px -30px 0px" });
      reveals.forEach(function (el) { io.observe(el); });
    } else {
      reveals.forEach(function (el) { el.classList.add("in"); });
    }

    var navLinks = document.querySelectorAll(".nav a[data-nav]");
    var byId = {};
    navLinks.forEach(function (a) { byId[a.getAttribute("data-nav")] = a; });
    var sections = ["about", "links"].map(function (id) { return document.getElementById(id); }).filter(Boolean);
    if ("IntersectionObserver" in window && sections.length) {
      var so = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          navLinks.forEach(function (a) { a.classList.toggle("active", a.getAttribute("data-nav") === en.target.id); });
        });
      }, { rootMargin: "-40% 0px -55% 0px", threshold: 0 });
      sections.forEach(function (s) { so.observe(s); });
    }
  }

  /* ---------- Старт ---------- */
  renderMeta();
  renderChrome();
  renderHero();
  renderLinks();
  initPlayer();
  initObservers();
})();
