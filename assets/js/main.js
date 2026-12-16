"use strict";

/** サイトへのアクセス時と再読み込み時に表示し、サイト内の移動では省く。 */
function showSiteLoader(iconsReady) {
  const root = new URL("../../", document.currentScript.src);
  const navigation = performance.getEntriesByType("navigation")[0];
  if (navigation?.type === "back_forward") return;
  if (navigation?.type !== "reload" && document.referrer.startsWith(root.href)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const loader = document.createElement("div");
  loader.className = "site-loader";
  loader.setAttribute("role", "status");
  loader.innerHTML = `
    <span class="sr-only">読み込み中…</span>
    <div class="loader-art" aria-hidden="true"></div>
    <div class="loader-status" aria-hidden="true">
      <span>&lt;/&gt;</span> Loading...
    </div>
    <small class="loader-credit" aria-hidden="true">© Rion Tanaka</small>
  `;
  document.body.prepend(loader);

  // 通信が長引いても本文を操作できるようにする。
  const timeout = setTimeout(dismiss, 4500);
  function dismiss() {
    clearTimeout(timeout);
    document.removeEventListener("keydown", dismiss);
    loader.remove();
  }
  loader.addEventListener("click", dismiss);
  document.addEventListener("keydown", dismiss);

  const pageReady = new Promise((resolve) => {
    window.addEventListener("load", resolve, { once: true });
  });
  const image = new Image();
  image.alt = "";
  image.fetchPriority = "high";
  image.onerror = dismiss;
  image.onload = async () => {
    if (!loader.isConnected) return;
    loader.querySelector(".loader-art").append(image);
    const minimum = new Promise((resolve) => setTimeout(resolve, 1200));
    await Promise.all([minimum, pageReady, iconsReady]);
    if (!loader.isConnected) return;
    if (loader.animate) {
      await loader.animate({ opacity: [1, 0] }, 240).finished;
    }
    dismiss();
  };
  const file = window.matchMedia("(min-width: 961px)").matches
    ? "loading-2k.gif"
    : "loading.gif";
  image.src = new URL("assets/images/loading/" + file, root);
}

/** メニュー：JavaScript無効時は常に表示し、狭い画面でのみ開閉式にする。 */
function initializeMenu() {
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.getElementById("main-nav");
  if (!toggle || !nav) return;
  const header = toggle.closest(".header-inner");
  const socials = header.querySelector(".socials");
  const smallScreen = window.matchMedia("(max-width: 1023px)");

  function setOpen(open) {
    nav.hidden = !open;
    toggle.querySelector("i").className = open ? "fa-solid fa-xmark" : "fa-solid fa-bars";
    toggle.setAttribute("aria-expanded", String(open));
    toggle.querySelector(".menu-label").textContent = open ? "閉じる" : "メニュー";
  }

  function updateLayout() {
    // 画面幅が変わっても同じSNSリンクを使い、表示順とTab順を合わせる。
    if (smallScreen.matches) {
      nav.append(socials);
      if (nav.contains(document.activeElement)) {
        toggle.hidden = false;
        toggle.focus();
      }
    } else {
      header.prepend(socials);
    }
    toggle.hidden = !smallScreen.matches;
    setOpen(!smallScreen.matches);
  }

  toggle.addEventListener("click", () => setOpen(nav.hidden));
  nav.addEventListener("click", (event) => {
    if (smallScreen.matches && event.target.closest("a")) {
      setOpen(false);
      // ページ内リンクは移動先へフォーカスを移す。別ページへの場合は遷移先に任せる。
      const link = event.target.closest("a");
      if (link.hash && link.pathname === location.pathname) {
        const target = document.getElementById(link.hash.slice(1));
        if (target) {
          target.setAttribute("tabindex", "-1");
          target.focus({ preventScroll: true });
        }
      }
    }
  });
  document.addEventListener("click", (event) => {
    if (smallScreen.matches && !nav.hidden && !header.contains(event.target)) {
      setOpen(false);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && smallScreen.matches && !nav.hidden) {
      setOpen(false);
      toggle.focus();
    }
  });
  smallScreen.addEventListener("change", updateLayout);
  updateLayout();
}

/** 作品ごとに再生状態と画像の移動を管理する。 */
function initializeCarousel(root) {
  const slides = [...root.querySelectorAll(".slide")];
  const controls = root.querySelector(".slide-controls");
  if (slides.length < 2 || !controls) return; // 画像が1枚の場合は静止表示のままにする。

  const playButton = root.querySelector(".play-toggle");
  const previous = root.querySelector(".previous");
  const next = root.querySelector(".next");
  const count = root.querySelector(".slide-count");
  const caption = root.querySelector(".slide-caption");
  const announcement = root.querySelector(".slide-announcement");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const label = root.getAttribute("aria-label").replace("の作品画像", "");

  let current = 0;
  let playing = !reduce.matches;
  let visible = false;
  let timer = null;
  const interval = 6000;
  const motion = { duration: 420, easing: "ease-in-out", fill: "both" };
  let finishTransition = null;

  function render(offset = 0, manual = false) {
    // 連打時は直前の移動を確定し、表示中の画像を起点にする。
    finishTransition?.();
    const outgoing = slides[current];
    current = (current + offset + slides.length) % slides.length;
    const incoming = slides[current];
    incoming.hidden = false;
    if (offset && !reduce.matches && incoming.animate) {
      outgoing.setAttribute("aria-hidden", "true");
      const exit = outgoing.animate(
        { transform: ["translateX(0)", "translateX(-100%)"] }, motion,
      );
      const enter = incoming.animate(
        { transform: ["translateX(100%)", "translateX(0)"] }, motion,
      );
      finishTransition = () => {
        enter.onfinish = null;
        outgoing.hidden = true;
        outgoing.removeAttribute("aria-hidden");
        exit.cancel();
        enter.cancel();
        finishTransition = null;
      };
      enter.onfinish = finishTransition;
    } else if (offset) {
      outgoing.hidden = true;
    }
    count.textContent = current + 1 + " / " + slides.length;
    caption.textContent = incoming.dataset.caption;
    if (manual) {
      const alt = slides[current].querySelector("img").alt;
      announcement.textContent =
        current + 1 + " / " + slides.length + "。 " + alt;
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = null;
    if (!playing || !visible || document.hidden) return;
    timer = setTimeout(() => {
      render(1);
      schedule();
    }, interval);
  }

  function setPlaying(value) {
    playing = value;
    playButton.setAttribute(
      "aria-label",
      label + "の画像スライドを" + (playing ? "一時停止" : "再生"),
    );
    playButton.querySelector("i").className =
      "fa-solid " + (playing ? "fa-pause" : "fa-play");
    schedule();
  }

  function move(offset) {
    setPlaying(false);
    render(offset, true);
  }

  // ポインターやフォーカスが入ったら停止する。ただし再生ボタンの操作では再開できる。
  // 一時停止ボタンのクリックで再開しないよう、操作前の状態を記録しておく。
  let wasPlayingOnPointer = null;
  playButton.addEventListener("pointerdown", () => {
    wasPlayingOnPointer = playing;
  });
  playButton.addEventListener("pointercancel", () => {
    wasPlayingOnPointer = null;
  });
  root.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") setPlaying(false);
  });
  root.addEventListener("focusin", (event) => {
    if (!root.contains(event.relatedTarget)) setPlaying(false);
  });
  playButton.addEventListener("click", (event) => {
    // ホバーやキーボードフォーカスで既に停止している場合がある。
    const before = event.detail === 0 ? playing : (wasPlayingOnPointer ?? playing);
    wasPlayingOnPointer = null;
    setPlaying(!before);
  });
  previous.addEventListener("click", () => move(-1));
  next.addEventListener("click", () => move(1));
  // 画面外のスライドや非表示タブでは切り替えない。
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(
      (entries) => {
        visible = entries[0].isIntersecting;
        schedule();
      },
      { threshold: 0 },
    ).observe(root.querySelector(".slide-frame"));
  } else {
    const check = () => {
      const frame = root.querySelector(".slide-frame").getBoundingClientRect();
      const nextVisible = frame.bottom > 0 && frame.top < innerHeight;
      if (nextVisible !== visible) {
        visible = nextVisible;
        schedule();
      }
    };
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    check();
  }
  document.addEventListener("visibilitychange", schedule);
  reduce.addEventListener("change", (event) => {
    if (event.matches) {
      finishTransition?.();
      setPlaying(false);
    }
  });

  controls.hidden = false;
  render();
  setPlaying(playing);
}

/** Font Awesomeを取得できない場合は、代替の文字バッジを表示したままにする。 */
async function loadIconFont(fontSpec, fallbackClass) {
  if (!document.fonts) return;
  document.documentElement.classList.add(fallbackClass);
  try {
    const fonts = await document.fonts.load(fontSpec);
    if (fonts.length > 0 && fonts.every((font) => font.status === "loaded")) {
      document.documentElement.classList.remove(fallbackClass);
    }
  } catch {
    // 代替文字は既に表示されているため、追加の処理は不要。
  }
}

/** 作品の画面例をページ内で拡大する。dialog 非対応時も画像リンクは使える。 */
function initializePreview() {
  const dialog = document.querySelector(".image-preview");
  if (!dialog?.showModal) return;

  const preview = dialog.querySelector("img");
  const title = dialog.querySelector("h2");
  const viewport = dialog.querySelector(".preview-viewport");
  const zoomIn = dialog.querySelector(".preview-in");
  const zoomOut = dialog.querySelector(".preview-out");
  const percent = dialog.querySelector("output");
  let opener;
  let scale, fit, width, height;

  // 拡大しても見ていた位置を画面中央に保つ。
  function setZoom(value, x = 0.5, y = 0.5) {
    const area = viewport.getBoundingClientRect();
    const image = preview.getBoundingClientRect();
    const relativeX = (area.left + area.width * x - image.left) / image.width;
    const relativeY = (area.top + area.height * y - image.top) / image.height;
    scale = Math.min(2, Math.max(fit, value));
    preview.style.width = Math.floor(width * scale) + "px";
    viewport.scrollTo(
      relativeX * preview.clientWidth - x * viewport.clientWidth,
      relativeY * preview.clientHeight - y * viewport.clientHeight,
    );
    percent.value = Math.round(scale * 100) + "%";
    zoomOut.disabled = scale <= fit;
    zoomIn.disabled = scale >= 2;
    viewport.classList.toggle("can-pan", scale > fit);
  }

  function initialView() {
    if (!dialog.open) return;
    const area = viewport.getBoundingClientRect();
    fit = Math.min(area.width / width, area.height / height, 1);
    // 縦長の端末では画像内のメニューを避け、操作部分を読みやすい大きさで開く。
    const start = area.width < area.height ? Math.min(area.height / height, 1) : fit;
    setZoom(start);
    const left = Number(opener.dataset.focusLeft) * preview.clientWidth;
    viewport.scrollTo(Math.min(left, (preview.clientWidth - viewport.clientWidth) / 2), 0);
  }

  document.querySelectorAll(".detail-figure a").forEach((link) => {
    link.setAttribute("aria-haspopup", "dialog");
    link.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      opener = link;
      title.textContent = link.closest("figure").querySelector("strong").textContent;
      const image = link.querySelector("img");
      width = image.naturalWidth || Number(image.getAttribute("width"));
      height = image.naturalHeight || Number(image.getAttribute("height"));
      preview.alt = image.alt;
      preview.style.aspectRatio = width + " / " + height;
      preview.src = link.href;
      dialog.showModal();
      initialView();
    });
  });
  window.addEventListener("resize", initialView);
  zoomIn.addEventListener("click", () => setZoom(scale * 1.3));
  zoomOut.addEventListener("click", () => setZoom(scale / 1.3));
  dialog.querySelector(".preview-fit").addEventListener("click", () => setZoom(fit));
  dialog.querySelector(".preview-zoom").addEventListener("click", () => setZoom(1));

  // タッチ操作はブラウザのスクロールを使い、マウスでも画像を動かせるようにする。
  let drag;
  preview.addEventListener("pointerdown", (event) => {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop };
    preview.setPointerCapture(event.pointerId);
  });
  preview.addEventListener("pointermove", (event) => {
    if (!drag || !preview.hasPointerCapture(event.pointerId)) return;
    const dx = drag.x - event.clientX;
    const dy = drag.y - event.clientY;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (drag.moved) viewport.scrollTo(drag.left + dx, drag.top + dy);
  });
  preview.addEventListener("pointercancel", () => { drag = null; });
  preview.addEventListener("click", (event) => {
    const moved = drag?.moved;
    drag = null;
    if (moved) return;
    const area = viewport.getBoundingClientRect();
    const next = scale < 1 ? 1 : scale === fit ? 1.5 : fit;
    setZoom(next, (event.clientX - area.left) / area.width, (event.clientY - area.top) / area.height);
  });
  viewport.addEventListener("click", (event) => {
    if (event.target === viewport) dialog.close();
  });
  dialog.addEventListener("close", () => opener?.focus({ preventScroll: true }));
}

/** YouTube：クリックされるまで読み込まない。JavaScript無効時はYouTubeへのリンクのまま。 */
function initializeVideos() {
  document.querySelectorAll(".video-facade").forEach((link) => {
    const id = link.dataset.videoId;
    if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return;
    // 再生前の外部通信を避け、作品のメイン画像を動画の表紙にも使う。
    const cover = document.querySelector(".detail-main-image img");
    if (cover) link.style.backgroundImage = 'url("' + cover.src + '")';
    link.classList.add("is-ready");
    const play = document.createElement("i");
    play.className = "fa-solid fa-play";
    play.setAttribute("aria-hidden", "true");
    link.append(play);
    link.addEventListener("click", (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      const frame = document.createElement("iframe");
      frame.src =
        "https://www.youtube-nocookie.com/embed/" +
        id +
        "?mute=1&autoplay=1&rel=0";
      frame.title = link.dataset.videoTitle;
      frame.allow = "autoplay; encrypted-media; picture-in-picture";
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.allowFullscreen = true;
      link.replaceWith(frame);
      frame.focus();
    });
  });
}

/** お知らせ：JSONを読み込み、新しい順に表示する。3件を超える分は「View More」で追加表示する。 */
const NEWS_LIMIT = 3;

function createNewsItem(item) {
  const details = document.createElement("details");
  details.className = "news-item";
  const summary = document.createElement("summary");

  const label = document.createElement("span");
  label.className = "news-label";
  if (item.category.toLowerCase() === "release") label.classList.add("release");
  label.lang = "en";
  label.textContent = item.category;

  const time = document.createElement("time");
  time.dateTime = item.date;
  time.textContent = item.date.replaceAll("-", ".");

  const title = document.createElement("span");
  title.className = "news-title";
  title.textContent = item.title;

  const chevron = document.createElement("i");
  chevron.className = "chevron fa-solid fa-chevron-down";
  chevron.setAttribute("aria-hidden", "true");

  const image = document.createElement("img");
  image.src = "./assets/images/" + (item.image ?? "home/main-visual-2k.webp");
  image.alt = "";
  image.loading = "lazy";
  image.addEventListener("error", () => image.remove());
  summary.append(image, label, time, title, chevron);

  const body = document.createElement("p");
  body.className = "news-body pt-2 px-3 pb-3 mb-0";
  body.textContent = item.body ?? "";

  details.append(summary, body);
  return details;
}

// JSONの不備を描画前に検出する。日付は時差の影響を受けない暦日として扱う。
function validNewsItem(item) {
  const text = (value) => typeof value === "string" && value.trim().length > 0;
  if (!item || !text(item.category) || !text(item.title)) return false;
  if (item.body != null && typeof item.body !== "string") return false;
  const localImage = /^(?:(?:home|news|works\/(?:attendance-system|gourmet-map))\/)?[\w-]+\.(webp|png|jpe?g)$/i;
  if (item.image != null && !(text(item.image) && localImage.test(item.image))) return false;
  if (!text(item.date) || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return false;
  const date = new Date(item.date);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(item.date);
}

async function initializeNews(list) {
  const message = document.createElement("p");
  message.className = "news-status";
  message.setAttribute("role", "status");
  message.textContent = "お知らせを読み込んでいます…";
  list.replaceChildren(message);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  let items;
  try {
    const response = await fetch(list.dataset.newsSrc, {
      cache: "no-cache",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(response.status);
    items = await response.json();
    if (!Array.isArray(items) || !items.every(validNewsItem)) {
      throw new Error("お知らせの形式が不正です");
    }
  } catch {
    if (location.protocol === "file:") {
      message.textContent = "お知らせを表示するには、ローカルサーバー経由でサイトを開いてください。";
      return;
    }
    message.textContent = "最新のお知らせを読み込めませんでした。";
    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "button secondary";
    retry.textContent = "再読み込み";
    retry.addEventListener("click", () => {
      list.tabIndex = -1;
      list.focus();
      initializeNews(list);
    });
    list.append(retry);
    return;
  } finally {
    clearTimeout(timeout);
  }

  if (items.length === 0) {
    message.textContent = "お知らせはありません";
    return;
  }

  items.sort((a, b) => b.date.localeCompare(a.date));
  // お知らせが後から挿入されても、Contactへの移動直後は見出しの位置を保つ。
  const contact = document.querySelector("#contact:target");
  const atContact = contact && Math.abs(contact.getBoundingClientRect().top) < 2;
  list.replaceChildren(...items.slice(0, NEWS_LIMIT).map(createNewsItem));

  if (items.length > NEWS_LIMIT) {
    const more = document.createElement("button");
    more.type = "button";
    more.className = "button secondary news-more";
    more.lang = "en";
    more.textContent = "View More";
    more.addEventListener("click", () => {
      const extra = items.slice(NEWS_LIMIT).map(createNewsItem);
      more.replaceWith(...extra);
      extra[0].querySelector("summary").focus();
    });
    list.append(more);
  }
  if (atContact) contact.scrollIntoView({ behavior: "instant" });
}

const iconsReady = Promise.all([
  loadIconFont('400 1em "Font Awesome 6 Brands"', "brands-fallback"),
  loadIconFont('900 1em "Font Awesome 6 Free"', "solid-fallback"),
]);
showSiteLoader(iconsReady);
initializeMenu();
initializeVideos();
initializePreview();
document.querySelectorAll("[data-news-src]").forEach(initializeNews);
document.querySelectorAll("[data-carousel]").forEach(initializeCarousel);
