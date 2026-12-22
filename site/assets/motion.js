/*
  Motion layer for the portfolio. Open-source libraries, loaded from jsDelivr:
    - GSAP 3.13 + ScrollTrigger, SplitText, ScrambleTextPlugin  (https://gsap.com, free license)
    - Lenis 1.3                                                 (https://github.com/darkroomengineering/lenis, MIT)
    - vanilla-tilt 1.8                                          (https://github.com/micku7zu/vanilla-tilt.js, MIT)
  The water background is separate: water.js.
  Every part checks that its elements exist, so the same file runs on the home page,
  the company folder pages and the project pages. With reduced motion, nothing runs.
*/

const root = document.documentElement;
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const done = () => root.classList.remove("motion-pending");

if (reduce || !window.gsap) {
  done();
} else {
  start();
}

function start() {
  const { gsap } = window;
  const plugins = [window.ScrollTrigger, window.SplitText, window.ScrambleTextPlugin].filter(Boolean);
  gsap.registerPlugin(...plugins);
  const ST = window.ScrollTrigger;
  root.classList.add("has-motion");

  // ---------- smooth scroll (Lenis), driven by GSAP's ticker so ScrollTrigger stays in sync ----------
  let lenis = null;
  if (window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.11, wheelMultiplier: 1, anchors: { offset: -88 } });
    window.__lenis = lenis;
    if (ST) lenis.on("scroll", ST.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  // Opening a project write-up changes the page height; keep the triggers measured.
  if (ST && "ResizeObserver" in window) {
    let h = 0;
    let timer;
    new ResizeObserver(() => {
      const nh = document.body.scrollHeight;
      if (Math.abs(nh - h) < 2) return;
      h = nh;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (lenis) lenis.resize();
        ST.refresh();
      }, 120);
    }).observe(document.body);
  }

  progressBar(gsap);
  if (finePointer) cursor(gsap);

  const fontsReady = document.fonts ? document.fonts.ready : Promise.resolve();
  // Never hold the page hidden for long, even if a font is slow.
  Promise.race([fontsReady, new Promise((r) => setTimeout(r, 1200))]).then(() => {
    swimStarted().then(() => heroIntro(gsap));
    if (ST) scrollScenes(gsap);
    if (finePointer) magnetic(gsap);
  });
}

// The hero text follows the character swimming in (water.js). No water, or a slow one: go without it.
function swimStarted() {
  if (window.__waterSwim || !document.querySelector(".hero-first")) return Promise.resolve();
  return new Promise((resolve) => {
    window.addEventListener("water:swim", resolve, { once: true });
    setTimeout(resolve, 1500);
  });
}

// ---------- reading progress across the top ----------
function progressBar(gsap) {
  const bar = document.createElement("div");
  bar.className = "scroll-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.append(bar);
  if (!window.ScrollTrigger) return;
  gsap.to(bar, {
    scaleX: 1,
    ease: "none",
    scrollTrigger: { trigger: document.documentElement, start: 0, end: "max", scrub: 0.3 },
  });
}

// ---------- cursor: a ring that trails and a dot that does not ----------
function cursor(gsap) {
  const ring = document.createElement("div");
  const dot = document.createElement("div");
  ring.className = "cursor";
  dot.className = "cursor-dot";
  ring.setAttribute("aria-hidden", "true");
  dot.setAttribute("aria-hidden", "true");
  document.body.append(ring, dot);

  const rx = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3" });
  const ry = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3" });
  const dx = gsap.quickTo(dot, "x", { duration: 0.08, ease: "power3" });
  const dy = gsap.quickTo(dot, "y", { duration: 0.08, ease: "power3" });

  const hoverSel = "a, button, [role='button'], .proj-card, label, summary";
  window.addEventListener(
    "pointermove",
    (e) => {
      root.classList.add("cursor-on");
      rx(e.clientX);
      ry(e.clientY);
      dx(e.clientX);
      dy(e.clientY);
      ring.classList.toggle("is-hover", !!(e.target.closest && e.target.closest(hoverSel)));
    },
    { passive: true }
  );
  document.addEventListener("pointerleave", () => root.classList.remove("cursor-on"));
  window.addEventListener("pointerdown", () => ring.classList.add("is-down"));
  window.addEventListener("pointerup", () => ring.classList.remove("is-down"));
}

// ---------- the one orchestrated moment: the home hero ----------
function heroIntro(gsap) {
  const hero = document.querySelector(".hero-first");
  if (!hero) return done();

  const h1 = hero.querySelector(".display");
  const sub = hero.querySelector(".hf-sub");
  const metric = hero.querySelector(".hf-metric");
  const photo = hero.querySelector(".hf-photo");
  const commits = hero.querySelector(".commits");
  const links = hero.querySelectorAll(".hf-link");
  const tl = gsap.timeline({ defaults: { ease: "expo.out" } }).timeScale(1.25);

  done();

  if (h1 && window.SplitText) {
    // Korean splits by syllable, which reads like type being set one block at a time.
    const split = window.SplitText.create(h1.querySelectorAll(".line"), { type: "chars", charsClass: "char" });
    tl.from(split.chars, {
      yPercent: 115,
      rotate: 6,
      opacity: 0,
      duration: 1.1,
      stagger: { each: 0.022 },
    });
    const hl = h1.querySelector(".hl.accent");
    if (hl) tl.to(hl, { "--ul": 1, duration: 0.9, ease: "power3.inOut" }, "-=0.55");
  }

  if (photo) {
    const img = photo.querySelector("img");
    tl.fromTo(
      photo,
      { clipPath: "inset(100% 0% 0% 0% round 20px)" },
      { clipPath: "inset(0% 0% 0% 0% round 20px)", duration: 1.3, ease: "expo.inOut" },
      0.15
    );
    if (img) tl.from(img, { scale: 1.35, duration: 1.8, ease: "expo.out" }, 0.25);
  }

  if (sub) tl.from(sub, { y: 18, opacity: 0, filter: "blur(8px)", duration: 1 }, "-=0.9");

  if (metric) {
    tl.from(metric, { y: 24, opacity: 0, duration: 0.9 }, "-=0.75");
    const bars = metric.querySelectorAll(".hm-track b");
    const num = metric.querySelector(".hm-num");
    if (bars[0]) tl.from(bars[0], { scaleX: 0, duration: 0.9, ease: "power3.out" }, "-=0.5");
    if (bars[1]) {
      // The "after" bar shoots to full width first, then the cache kicks in and it drops to 23%.
      tl.fromTo(bars[1], { scaleX: 0 }, { scaleX: 1 / 0.23, duration: 0.7, ease: "power2.out" }, "<0.1");
      tl.to(bars[1], { scaleX: 1, duration: 1, ease: "elastic.out(1, 0.55)" });
    }
    if (num && window.ScrambleTextPlugin) {
      const finalText = num.textContent;
      tl.to(num, { duration: 1.1, scrambleText: { text: finalText, chars: "0123456789%−", speed: 0.6 } }, "<");
    }
    tl.add(() => metric.classList.add("is-shine"), "<0.3");
  }

  if (commits) {
    const cells = commits.querySelectorAll(".cal i");
    if (cells.length) {
      tl.from(
        cells,
        {
          scale: 0,
          opacity: 0,
          duration: 0.5,
          ease: "back.out(2)",
          stagger: { amount: 1.1, grid: "auto", from: "end", axis: null },
        },
        "-=1.4"
      );
    }
    const rest = commits.querySelectorAll(".cal-foot, .note");
    if (rest.length) tl.from(rest, { opacity: 0, y: 10, duration: 0.6, stagger: 0.08 }, "-=0.6");
  }

  if (links.length) tl.from(links, { y: 26, opacity: 0, duration: 0.8, stagger: 0.09 }, "-=0.9");
}

// ---------- scroll scenes ----------
function scrollScenes(gsap) {
  const SplitText = window.SplitText;

  // Section titles: each word lifts out of its own clip, once.
  document.querySelectorAll("main .label, .intro-title, .intro-sub, .nt-sub").forEach((el) => {
    if (!SplitText || el.closest("[hidden]")) return;
    el.classList.add("split-title");
    const s = SplitText.create(el, { type: "words,chars", wordsClass: "word", charsClass: "char" });
    gsap.from(s.chars, {
      yPercent: 110,
      opacity: 0,
      duration: 0.9,
      ease: "expo.out",
      stagger: 0.03,
      scrollTrigger: { trigger: el, start: "top 88%", once: true },
    });
  });

  // Intro cards come in as a group; their blue bars draw after.
  batchIn(gsap, ".intro-grid .ic", { y: 50, rotateX: -12, transformPerspective: 900 });
  document.querySelectorAll(".ic-bar").forEach((bar) =>
    gsap.from(bar, {
      scaleX: 0,
      transformOrigin: "0 50%",
      duration: 1,
      ease: "power4.out",
      scrollTrigger: { trigger: bar, start: "top 90%", once: true },
    })
  );
  document.querySelectorAll(".ic-stats dd:not([data-figure])").forEach((dd) => {
    if (!window.ScrambleTextPlugin) return;
    const text = dd.textContent;
    gsap.to(dd, {
      duration: 1.2,
      scrambleText: { text, chars: "0123456789", speed: 0.5 },
      scrollTrigger: { trigger: dd, start: "top 92%", once: true },
    });
  });

  // Tech stack: rows slide in, chips pop in behind them.
  document.querySelectorAll(".st-row").forEach((row) => {
    const tl = gsap.timeline({ scrollTrigger: { trigger: row, start: "top 92%", once: true } });
    tl.from(row.querySelector("dt"), { x: -24, opacity: 0, duration: 0.6, ease: "power3.out" });
    tl.from(row.querySelectorAll(".chip"), { scale: 0.4, opacity: 0, duration: 0.5, ease: "back.out(2.2)", stagger: 0.04 }, "<0.1");
  });

  // Project cards: rise as a set, then the cover images drift against the scroll.
  const cards = gsap.utils.toArray(".proj-card");
  if (cards.length) {
    gsap.from(cards, {
      y: 90,
      opacity: 0,
      rotateY: -10,
      transformPerspective: 1000,
      duration: 1.1,
      ease: "expo.out",
      stagger: 0.12,
      clearProps: "transform",
      scrollTrigger: { trigger: ".proj-cards", start: "top 85%", once: true },
      onComplete: () => tilt(cards),
    });
    cards.forEach((card) => {
      const img = card.querySelector(".pc-img img");
      if (!img) return;
      gsap.fromTo(
        img,
        { yPercent: -14 },
        { yPercent: 0, ease: "none", scrollTrigger: { trigger: card, start: "top bottom", end: "bottom top", scrub: true } }
      );
    });
  }

  // Write-ups, activities, awards: each block once.
  batchIn(gsap, ".nt-stack > .nt-group, .nt-stack > .nt-act, .nt-proj .nt-group, .nt-ts", { y: 40 });
  batchIn(gsap, ".posts li", { x: -30 });
  batchIn(gsap, ".shot img, .nt-proj-img img", { scale: 0.92, y: 30 });

  // The footer heading follows the page sliding away (only where the footer sits under the sheet).
  const foot = document.querySelector(".sheet ~ .footer .foot-title");
  if (foot) {
    gsap.from(foot, {
      yPercent: 60,
      opacity: 0.2,
      ease: "none",
      scrollTrigger: { trigger: document.documentElement, start: "bottom bottom+=480", end: "max", scrub: true },
    });
  }
}

function batchIn(gsap, selector, from) {
  const els = gsap.utils.toArray(selector);
  if (!els.length) return;
  gsap.set(els, { opacity: 0, ...from });
  window.ScrollTrigger.batch(els, {
    start: "top 90%",
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, {
        opacity: 1,
        x: 0,
        y: 0,
        scale: 1,
        rotateX: 0,
        duration: 1,
        ease: "expo.out",
        stagger: 0.08,
        overwrite: true,
        clearProps: "transform",
      }),
  });
}

// ---------- 3D tilt with glare on the project cards (vanilla-tilt) ----------
function tilt(cards) {
  if (!finePointer || !window.VanillaTilt) return;
  window.VanillaTilt.init(cards, {
    max: 7,
    speed: 600,
    scale: 1.02,
    perspective: 1100,
    glare: true,
    "max-glare": 0.18,
    gyroscope: false,
  });
}

// ---------- buttons lean toward the cursor ----------
function magnetic(gsap) {
  document.querySelectorAll(".hf-link, .pc-btn, .brand, .menu-btn").forEach((el) => {
    const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "elastic.out(1, 0.4)" });
    el.addEventListener("pointermove", (e) => {
      const r = el.getBoundingClientRect();
      xTo((e.clientX - (r.left + r.width / 2)) * 0.25);
      yTo((e.clientY - (r.top + r.height / 2)) * 0.35);
    });
    el.addEventListener("pointerleave", () => {
      xTo(0);
      yTo(0);
    });
  });
}
