"use strict";

/** サイトへのアクセス時と再読み込み時に表示し、サイト内の移動では省く。 */
(function showSiteLoader() {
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
    window.addEventListener("load", () => resolve(document.fonts?.ready), { once: true });
  });
  const image = new Image();
  image.alt = "";
  image.fetchPriority = "high";
  image.onerror = dismiss;
  image.onload = async () => {
    if (!loader.isConnected) return;
    loader.querySelector(".loader-art").append(image);
    const minimum = new Promise((resolve) => setTimeout(resolve, 1200));
    await Promise.all([minimum, pageReady]);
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
})();
