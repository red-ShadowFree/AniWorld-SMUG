// ==UserScript==
// @name           AniWorld: SMUG
// @name:de        AniWorld: SMUG
// @namespace      https://github.com/red-ShadowFree/AniWorld-SMUG
// @version        1.0.0
// @description    A few additions/changes to AniWorld.
// @description:de Ein paar Ergänzungen/Änderungen an AniWorld.
// @author         gold_ShadowFree_
// @license        MIT
// @homepageURL    https://github.com/red-ShadowFree/AniWorld-SMUG
// @supportURL     https://github.com/red-ShadowFree/AniWorld-SMUG/issues
// @match          *://*/*
// @run-at         document-start
// @grant          GM_addStyle
// @grant          unsafeWindow
// @grant          GM_xmlhttpRequest
// @grant          GM_getValue
// @grant          GM_setValue
// @grant          GM_deleteValue
// @grant          GM_registerMenuCommand
// @connect        graphql.anilist.co
// @connect        api.aniskip.com
// ==/UserScript==

(() => {
  'use strict';

  // ===== Settings =====
  const PRIORITY = [/filemoon|byse/i, /voe/i, /dood/i, /vidmoly/i];
  const SKIP_VISIBLE_MS = 8000;
  const IDLE_MS = 3000;
  const COUNTDOWN_MS = 5000;
  const CONTENT_AFTER_CREDITS_S = 30;
  const TICK_MS = 200;

  const TARGET_HOST = 'bysezejataos.com';
  const SOURCE_HOSTS = ['filemoon.to'];
  const ANIWORLD_HOSTS = ['aniworld.to', 'aniworld.cc', 'aniworld.io', 'anicloud.io', 'anicloud.ac'];
  const KNOWN_HOSTERS = /(^|\.)(bysezejataos\.com|voe\.sx|vidmoly\.[a-z]+|dood(stream)?\.[a-z]+)$/i;
  const CARRY = 'rbf:language';
  const AUTOPLAY = 'rbf:autoplay';

  const { hostname, pathname, search, hash } = location;
  const isHost = (domain) => hostname === domain || hostname.endsWith(`.${domain}`);
  const isTop = window === window.top;

  // ===== FileMoon --> Byse =====
  if (SOURCE_HOSTS.some(isHost)) {
    if (/^\/(e|d|download)\//.test(pathname)) {
      location.replace(`https://${TARGET_HOST}${pathname}${search}${hash}`);
    }
    return;
  }

  // ===== Messages between frames =====
  const PREFIX = 'rbf:';
  const post = (target, type, data) => target?.postMessage(PREFIX + JSON.stringify({ ...data, type }), '*');
  const onMessage = (handler) =>
    window.addEventListener('message', (event) => {
      if (typeof event.data !== 'string' || !event.data.startsWith(PREFIX)) return;
      try {
        handler(JSON.parse(event.data.slice(PREFIX.length)), event.source);
      } catch (error) {
        console.warn('[rbf]', error);
      }
    });
  const tellFrames = () => {
    for (const frame of document.getElementsByTagName('iframe')) post(frame.contentWindow, 'activity');
  };
  const safely = (step) => {
    try {
      step();
    } catch (error) {
      console.warn('[rbf]', error);
    }
  };
  const claim = (part) => {
    const key = `__rbf_${part}`;
    if (unsafeWindow[key]) return false;
    unsafeWindow[key] = true;
    return true;
  };
  const listen = (type, handler, target = document) =>
    target.addEventListener(type, handler, { capture: true, passive: true });

  const request = (options) =>
    new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET',
        timeout: 10000,
        ...options,
        onload: (response) => {
          if (response.status !== 200) return reject(new Error(`http ${response.status}`));
          try {
            resolve(JSON.parse(response.responseText));
          } catch (error) {
            reject(error);
          }
        },
        onerror: reject,
        ontimeout: reject,
      });
    });

  // ===== AniWorld page =====
  function runAniWorld() {
    if (!claim('site')) return;
    console.info('[rbf] AniWorld page active');
    const BUTTONS = 'button[data-play-url][data-provider-name]';
    const ACTIVE = '.active, .is-active, .selected, [aria-pressed="true"], [aria-selected="true"], [aria-current="true"]';
    const SERIES = ['TV', 'TV_SHORT', 'ONA'];
    const QUERY = `query ($search: String, $id: Int, $formats: [MediaFormat]) {
      Media(search: $search, id: $id, type: ANIME, format_in: $formats) {
        idMal format episodes title { romaji english }
        relations { edges { relationType node { id type format } } }
      }
    }`;

    let language = '';

    const startPath = location.pathname;
    const carried = GM_getValue(CARRY, '');
    GM_deleteValue(CARRY);
    let handledKey = '';
    let manualPath = '';
    let scheduled = false;

    const selectHoster = () => {
      scheduled = false;
      if (manualPath === location.pathname) return;
      const all = Array.from(document.querySelectorAll(BUTTONS));
      if (!all.length) return;

      const visible = all.filter((b) => b.getClientRects().length);
      const pool = visible.length ? visible : all;
      const sources = Array.from(document.querySelectorAll('iframe[src]'), (f) => f.getAttribute('src'));
      const active =
        pool.find((b) => sources.some((src) => src.includes(b.dataset.playUrl))) ||
        pool.find((b) => b.matches(ACTIVE));

      const wanted =
        location.pathname === startPath && all.some((b) => b.dataset.languageLabel === carried) ? carried : '';
      language = wanted || (active || pool[0]).dataset.languageLabel;
      const key = `${location.pathname}|${language}`;
      if (key === handledKey) return;
      handledKey = key;

      const sameLanguage = (wanted ? all : pool).filter((b) => b.dataset.languageLabel === language);
      for (const pattern of PRIORITY) {
        const match = sameLanguage.find((b) => pattern.test(b.dataset.providerName));
        if (match) {
          console.info(`[rbf] Hoster: ${match.dataset.providerName} (${language})`);
          if (match !== active) match.click();
          return;
        }
      }
    };

    const schedule = () => {
      if (scheduled) return;
      scheduled = true;
      setTimeout(selectHoster, 300);
    };

    listen('click', (event) => {
      const button = event.target.closest?.(BUTTONS);
      if (!event.isTrusted || !button) return;
      manualPath = location.pathname;
      language = button.dataset.languageLabel;
    });

    window.addEventListener('load', () => {
      schedule();
      new MutationObserver(schedule).observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributeFilter: ['class', 'style', 'hidden'],
      });
    });

    const episodePath = () => /\/([^/]+)\/staffel-(\d+)\/episode-(\d+)\/?$/.exec(location.pathname);
    const storeKey = () => {
      const match = episodePath();
      return match ? `rbf:mal:${match[1]}|${match[2]}` : '';
    };

    const anilist = async (variables) =>
      (
        await request({
          method: 'POST',
          url: 'https://graphql.anilist.co',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          data: JSON.stringify({ query: QUERY, variables }),
        })
      ).data.Media;

    const related = (media, type) => {
      const nodes = media.relations.edges
        .filter((edge) => edge.relationType === type && edge.node.type === 'ANIME')
        .map((edge) => edge.node);
      return nodes.find((n) => SERIES.includes(n.format)) || nodes.find((n) => n.format === 'MOVIE');
    };

    const isLaterPart = (media) =>
      /\b(part|cour)\s*([2-9]|i{2,})\b/i.test(`${media.title.romaji} ${media.title.english}`);

    const findParts = async (title, season) => {
      let media = await anilist({ search: title, formats: SERIES });
      for (let i = 0; i < 8; i++) {
        const prequel = related(media, 'PREQUEL');
        if (!prequel) break;
        media = await anilist({ id: prequel.id });
      }
      const parts = [];
      let current = 1;
      for (let i = 0; i < 16; i++) {
        if (current === season && SERIES.includes(media.format) && media.idMal) {
          parts.push({ malId: media.idMal, episodes: media.episodes || 0 });
        }
        const sequel = related(media, 'SEQUEL');
        if (!sequel) break;
        media = await anilist({ id: sequel.id });
        if (SERIES.includes(media.format) && !isLaterPart(media)) current++;
        if (current > season) break;
      }
      return parts;
    };

    const nextEpisode = () => {
      const match = episodePath();
      if (!match) return '';
      const season = Number(match[2]);
      const base = location.pathname.replace(/\/staffel-.*$/, '');
      const links = new Set(
        Array.from(document.querySelectorAll('a[href*="staffel-"]'), (a) => a.pathname.replace(/\/$/, ''))
      );
      const same = `${base}/staffel-${season}/episode-${Number(match[3]) + 1}`;
      if (links.has(same)) return same;
      const following = `${base}/staffel-${season + 1}`;
      return links.has(following) || links.has(`${following}/episode-1`) ? `${following}/episode-1` : '';
    };

    const lookup = async () => {
      const match = episodePath();
      if (!match) return { hasNext: false };
      const [, slug, season] = match;
      const key = storeKey();
      let parts = GM_getValue(key, null);
      if (!parts) {
        const titles = [document.querySelector('h1')?.textContent.trim(), slug.replace(/-/g, ' ')];
        for (const title of new Set(titles.filter(Boolean))) {
          try {
            const found = await findParts(title, Number(season));
            if (found.length) {
              parts = found;
              GM_setValue(key, parts);
              break;
            }
          } catch (error) {
            console.warn('[rbf] AniList lookup failed', error);
          }
        }
      }
      let episode = Number(match[3]);
      let malId = 0;
      for (const [index, part] of (parts || []).entries()) {
        malId = part.malId;
        if (!part.episodes || episode <= part.episodes || index === parts.length - 1) break;
        episode -= part.episodes;
      }
      console.info(`[rbf] MyAnimeList id ${malId || 'not found'}, episode ${episode}`);
      return { malId, episode, hasNext: !!nextEpisode() };
    };

    const safeNext = () => {
      try {
        return nextEpisode();
      } catch {
        return '';
      }
    };

    let cache = { path: '', promise: null };
    onMessage(async ({ type }, source) => {
      if (type === 'who') {
        post(source, 'yes');
      } else if (type === 'info?') {
        if (cache.path !== location.pathname) {
          const failed = () => ({ malId: 0, episode: 0, hasNext: !!safeNext() });
          cache = { path: location.pathname, promise: lookup().catch(failed) };
        }
        post(source, 'info', await cache.promise);
      } else if (type === 'next') {
        const url = nextEpisode();
        if (!url) return;
        GM_setValue(CARRY, language);
        GM_setValue(AUTOPLAY, Date.now());
        location.assign(url);
      } else if (type === 'autoplay?' && Date.now() - GM_getValue(AUTOPLAY, 0) < 60000) {
        GM_deleteValue(AUTOPLAY);
        post(source, 'autoplay');
      }
    });

    let lastTold = 0;
    for (const type of ['pointermove', 'pointerdown', 'touchstart', 'keydown', 'wheel']) {
      listen(
        type,
        () => {
          if (Date.now() - lastTold < 250) return;
          lastTold = Date.now();
          tellFrames();
        },
        window
      );
    }

    GM_registerMenuCommand('Set MyAnimeList id for this season', () => {
      const key = storeKey();
      if (!key) return;
      const input = prompt('MyAnimeList id (leave empty to search again):');
      if (input === null) return;
      if (Number(input) > 0) GM_setValue(key, [{ malId: Number(input), episodes: 0 }]);
      else GM_deleteValue(key);
      location.reload();
    });
  }

  // ===== Player (runs only once a video player was found) =====
  function startPlayer() {
    if (!claim('player')) return null;
    console.info(`[rbf] Player found on ${hostname}`);
    const CONTROLS =
      'button, a, input, select, textarea, [role="button"], [role="slider"], [role="menuitem"], [role="menuitemradio"]';
    const NO_RING = '{ outline: none !important; box-shadow: none !important; border-radius: 0 !important; }';
    const AFTER_SEEK = 'rbf-after-seek';

    GM_addStyle(`
      .jw8-player-shell:focus, .jw8-player-shell :focus:not(${CONTROLS}) ${NO_RING}
      :focus:has(.jw8-player-shell) ${NO_RING}
      html.${AFTER_SEEK} .jwplayer #QualityText { display: none !important; }
      #rbf-buttons { position: absolute; right: 4%; bottom: 8%; z-index: 2147483647; display: flex; gap: 0.7em;
        font-size: clamp(13px, 1.6vw, 22px); opacity: 0; visibility: hidden;
        transition: opacity 0.4s, visibility 0.4s, bottom 0.3s; }
      #rbf-buttons.rbf-visible { opacity: 1; visibility: visible; }
      #rbf-buttons.rbf-raised { bottom: max(18%, 90px); }
      #rbf-buttons button { position: relative; overflow: hidden; display: flex; align-items: center;
        justify-content: center; gap: 0.5em; min-width: 8.5em; margin: 0; padding: 0.65em 1.4em; border: 0;
        border-radius: 4px; cursor: pointer; font: 700 1em/1.3 "Helvetica Neue", Helvetica, Arial, sans-serif;
        background: #fff; color: #000; }
      #rbf-buttons button:hover { background: #ffffffbf; }
      #rbf-buttons button.rbf-secondary { background: #6d6d6eb3; color: #fff; }
      #rbf-buttons button.rbf-secondary:hover { background: #6d6d6e66; }
      #rbf-buttons button.rbf-counting { background: #ffffff80; }
      #rbf-buttons button:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
      #rbf-buttons .rbf-fill { position: absolute; inset: 0 auto 0 0; width: 0; background: #fff;
        transition: width ${TICK_MS}ms linear; }
      #rbf-buttons .rbf-text { position: relative; display: flex; align-items: center; gap: 0.5em; }
      #rbf-buttons .rbf-play { border-style: solid; border-width: 0.45em 0 0.45em 0.75em;
        border-color: transparent transparent transparent currentColor; }
    `);

    const videos = document.getElementsByTagName('video');
    const isLong = (v) => v.tagName === 'VIDEO' && Number.isFinite(v.duration) && v.duration > 300;

    let video = null;
    let duration = 0;
    let endReached = false;
    let info = null;
    let asks = 0;
    let requested = false;
    let intros = [];
    let creditsFrom = Infinity;
    let state = null;
    let bar = null;
    let barKind = '';
    let intro = null;
    let ticks = 0;
    let lastTick = performance.now();
    let autoplayTries = 0;

    let lastActivity = -Infinity;
    let pointerAt = '';
    const markActive = () => (lastActivity = performance.now());
    const showLabel = () => document.documentElement.classList.remove(AFTER_SEEK);
    const use = () => {
      markActive();
      showLabel();
    };

    listen('pointermove', (event) => {
      const position = `${event.screenX},${event.screenY}`;
      if (position !== pointerAt) use();
      pointerAt = position;
    });
    listen('pointerdown', use);
    listen('touchstart', markActive);
    listen('wheel', markActive);
    listen('pause', showLabel);
    listen('seeking', (event) => {
      if (event.target.closest?.('.jwplayer')) document.documentElement.classList.add(AFTER_SEEK);
      if (performance.now() - lastActivity < 1500) endReached = false;
    });
    listen('ended', (event) => {
      if (isLong(event.target)) endReached = true;
    });
    listen('playing', () => (endReached = false));

    const isAtEnd = () => endReached || video.ended || video.duration - video.currentTime < 0.5;
    const skipIntro = () => {
      if (state?.phase === 'intro' && intro) video.currentTime = intro.interval.endTime;
    };
    const goNext = () => post(window.top, 'next');

    window.addEventListener(
      'keydown',
      (event) => {
        markActive();
        if (state?.phase !== 'intro' || event.key.toLowerCase() !== 's') return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        skipIntro();
      },
      true
    );

    const applied = new WeakMap();
    const heightOf = (label) => {
      const match = /(\d{3,4})\s*p|x\s*(\d{3,4})/i.exec(label);
      return match ? Number(match[1] || match[2]) : 0;
    };
    const selectHighestQuality = (player) => {
      const jw = unsafeWindow.jwplayer;
      const api = typeof jw === 'function' && player.id ? jw(player.id) : null;
      const levels = api?.getQualityLevels?.();
      const options = levels?.length
        ? Array.from(levels, (level, index) => ({
            label: String(level.label),
            height: level.height || heightOf(level.label),
            bitrate: level.bitrate || 0,
            select: () => api.setCurrentQuality(index),
          }))
        :
          Array.from(player.querySelectorAll('[id$="settings-submenu-quality"] .jw-settings-content-item'), (item) => ({
            label: item.textContent.trim(),
            height: heightOf(item.textContent),
            bitrate: 0,
            select: () => item.click(),
          }));
      if (options.length < 2) return;

      const signature = options.map((o) => o.label).join('|');
      if (applied.get(player) === signature) return;
      const best = options.reduce((a, b) => (b.height - a.height || b.bitrate - a.bitrate) > 0 ? b : a);
      if (!best.height) return;
      applied.set(player, signature);
      console.info(`[rbf] Quality: ${best.label}`);
      best.select();
    };

    const autoplay = () => {
      const element = videos[0];
      if (!autoplayTries || !element) return;
      if (!element.paused) {
        autoplayTries = 0;
        return;
      }
      autoplayTries--;
      const player = element.closest('.jwplayer');
      const jw = unsafeWindow.jwplayer;
      if (typeof jw === 'function' && player?.id) jw(player.id).play?.();
      else element.play()?.catch(() => {});
    };

    const loadSkipTimes = () => {
      requested = true;
      const length = duration;
      const types = ['op', 'ed', 'mixed-op', 'mixed-ed', 'recap'].map((t) => `types[]=${t}`).join('&');
      request({
        url: `https://api.aniskip.com/v2/skip-times/${info.malId}/${info.episode}?${types}&episodeLength=${length.toFixed(3)}`,
      })
        .then(({ results = [] }) => {
          const isCredits = (x) => x.skipType.endsWith('ed');
          console.info(`[rbf] Skip times: ${results.length} segment(s)`);
          intros = results.filter((x) => !isCredits(x));
          const credits = results.filter((x) => isCredits(x) && x.interval.startTime > length / 2);
          const runToEnd =
            credits.length &&
            length - Math.max(...credits.map((x) => x.interval.endTime)) <= CONTENT_AFTER_CREDITS_S;
          creditsFrom = runToEnd ? Math.min(...credits.map((x) => x.interval.startTime)) : Infinity;
        })
        .catch((error) => console.info('[rbf] No skip times', error.message));
    };

    const makeButton = (text, className, action, withPlayIcon) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = className;
      const fill = document.createElement('span');
      fill.className = 'rbf-fill';
      const label = document.createElement('span');
      label.className = 'rbf-text';
      if (withPlayIcon) {
        const icon = document.createElement('span');
        icon.className = 'rbf-play';
        label.append(icon);
      }
      label.append(text);
      button.append(fill, label);
      for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend']) {
        button.addEventListener(type, (event) => event.stopPropagation());
      }
      button.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
      });
      button.addEventListener('click', action);
      return button;
    };

    const removeBar = () => {
      bar?.remove();
      bar = null;
    };

    const buildBar = (kind, host) => {
      removeBar();
      barKind = kind;
      bar = document.createElement('div');
      bar.id = 'rbf-buttons';
      if (kind === 'outro') {
        const watch = makeButton('Watch Credits', 'rbf-secondary', () => {
          state.dismissed = true;
          state.replayed = isAtEnd();
        });
        bar.append(watch, makeButton('Next Episode', '', goNext, true));
      } else {
        bar.append(makeButton(kind === 'recap' ? 'Skip Recap' : 'Skip Intro', '', skipIntro));
      }
      host.appendChild(bar);
    };

    const updateButtons = () => {
      const now = performance.now();
      const elapsed = Math.min(now - lastTick, 1500);
      lastTick = now;

      const long = Array.prototype.find.call(videos, isLong);
      if (long) {
        video = long;
        duration = long.duration;
      } else if (!endReached) {
        removeBar();
        return;
      }
      if (!info) {
        if (ticks % 10 === 1 && asks++ < 15) post(window.top, 'info?');
        return;
      }
      if (!requested && info.malId) loadSkipTimes();

      const atEnd = isAtEnd();
      const time = endReached ? duration : video.currentTime;
      intro = intros.find((x) => time >= x.interval.startTime && time < x.interval.endTime - 1);
      const phase = intro ? 'intro' : info.hasNext && (atEnd || time >= creditsFrom) ? 'outro' : '';

      if (!phase) {
        state = null;
        removeBar();
        return;
      }
      const kind = intro ? intro.skipType : 'outro';
      const fresh = () => ({ phase, kind, since: now, filled: 0, cancelled: false, dismissed: false, fired: false });
      if (state?.kind !== kind) state = fresh();
      if (state.dismissed && atEnd && !state.replayed) state = { ...fresh(), replayed: true };
      if (state.dismissed) {
        removeBar();
        return;
      }

      const host = (video.isConnected && (video.closest('.jwplayer') || video.parentElement)) ||
        document.querySelector('.jwplayer');
      if (!host) return;
      if (!bar || barKind !== kind || bar.parentElement !== host) buildBar(kind, host);

      const active = now - lastActivity < IDLE_MS;
      const paused = video.paused && !atEnd;
      if (lastActivity > state.since) state.cancelled = true;
      const counting = phase === 'outro' && !state.cancelled;

      bar.classList.toggle('rbf-visible', counting || active || paused || atEnd || now - state.since < SKIP_VISIBLE_MS);
      bar.classList.toggle('rbf-raised', active || paused);

      if (phase !== 'outro') return;
      const next = bar.lastElementChild;
      next.classList.toggle('rbf-counting', counting);
      if (counting && !paused) state.filled += elapsed;
      const width = counting ? `${Math.min(100, (state.filled / COUNTDOWN_MS) * 100)}%` : '100%';
      const fill = next.firstElementChild;
      if (fill.style.width !== width) fill.style.width = width;
      if (counting && state.filled >= COUNTDOWN_MS && !state.fired) {
        state.fired = true;
        goNext();
      }
    };

    const tick = () => {
      if (ticks++ % 5 === 0) {
        safely(() => document.querySelectorAll('.jwplayer').forEach((p) => safely(() => selectHighestQuality(p))));
        safely(autoplay);
      }
      if (!isTop) safely(updateButtons);
    };
    setInterval(tick, TICK_MS);
    if (!isTop) post(window.top, 'autoplay?');

    return {
      markActive,
      receive(message) {
        if (message.type === 'info') info = message;
        if (message.type === 'autoplay') autoplayTries = 10;
      },
    };
  }

  // ===== Entry point =====
  if (ANIWORLD_HOSTS.some(isHost)) {
    if (isTop) runAniWorld();
    return;
  }

  if (isHost(TARGET_HOST)) GM_addStyle('iframe:focus { outline: none !important; }');

  const knownHoster = KNOWN_HOSTERS.test(hostname);
  let trusted = knownHoster || /^\/(e|embed)[/-]/.test(pathname);
  let asked = false;
  let player = null;

  const detect = () => {
    if (player) return;
    const container = document.querySelector('.jwplayer, .jw8-player-shell, .video-js');
    if (knownHoster ? !container && !document.querySelector('video') : !container) return;
    if (trusted || document.querySelector('.jw8-player-shell, #QualityText')) {
      player = startPlayer() || {};
    } else if (!asked && !isTop) {
      asked = true;
      post(window.top, 'who');
    }
  };

  onMessage((message, source) => {
    if (message.type === 'who') {
      if (isTop && knownHoster) post(source, 'yes');
    } else if (message.type === 'yes') {
      trusted = true;
      detect();
    } else if (message.type === 'activity') {
      if (isTop) return;
      player?.markActive?.();
      tellFrames();
    } else {
      player?.receive?.(message);
    }
  });

  for (const type of ['loadedmetadata', 'durationchange', 'playing']) listen(type, detect);
  let polls = 0;
  const poll = setInterval(() => {
    detect();
    if (player || ++polls >= 60) clearInterval(poll);
  }, 500);
})();