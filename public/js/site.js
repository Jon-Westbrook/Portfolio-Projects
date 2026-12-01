/*
 * Home page (horizon strip) and project viewer (telemetry frame).
 *
 * Both carousels run on one `glide` controller so drag, flick, wheel,
 * bounce and cursors behave the same everywhere.
 */
(() => {
  const projects = {
    autobot: {
      title: "AUTOBOT",
      description: "A human-reviewed research system for exploring AI-generated trading strategy experiments.",
      note: "Public demo uses synthetic data. Historical and modeled results are not a guarantee of future performance.",
      link: "https://autobot-demo.netlify.app/",
      linkText: "Open synthetic-data demo",
      slides: [
        { src: "/assets/work/autobot-strategies.png", alt: "Strategies page showing Core Wealth performance metrics and development backtest." },
        { src: "/assets/work/autobot-trading.png", alt: "Trading page showing historical strategy performance and execution metrics." },
        { src: "/assets/work/autobot-health.png", alt: "System health panel showing trading and AutoResearch service status." }
      ]
    },
    persona: {
      title: "Persona Builder",
      description: "A research tool for turning audience data into structured personas and conversational insights.",
      slides: [
        { src: "/assets/work/persona-home.jpg", alt: "Product introduction and AI persona assistant." },
        { src: "/assets/work/persona-profile.jpg", alt: "Finalized audience persona with visual recommendation." },
        { src: "/assets/work/persona-library.jpg", alt: "Persona library organized into draft and final audiences." },
        { src: "/assets/work/persona-detail.jpg", alt: "Persona detail view with audience summary and selected signals." },
        { src: "/assets/work/persona-social-sharers.jpg", alt: "Persona detail concept for a high-volume social-sharing audience." }
      ]
    },
    futures: {
      title: "Futures Fundamentals",
      description: "An illustrated learning experience that makes futures and derivatives markets easier to explore.",
      link: "https://www.futuresfundamentals.org/",
      linkText: "Visit live site",
      slides: [
        { src: "/assets/work/futures-fundamentals.jpg", alt: "Illustrated opening screen for Futures Fundamentals." }
      ]
    },
    cardx: {
      title: "CardX",
      description: "A responsive point-of-sale experience supported by reusable interface components and templates.",
      link: "/cardx/?p=Templates-T02-Home",
      linkText: "View live project",
      slides: [
        { src: "/assets/work/cardx.jpg", alt: "CardX home dashboard with terminal, sales, and deposit reporting." }
      ]
    },
    icsc: {
      title: "ICSC",
      description: "A large content experience shaped by a modular design system.",
      link: "/icsc/?p=templates-T01-Home",
      linkText: "View live project",
      slides: [
        { src: "/assets/work/icsc-design-system.jpg", alt: "ICSC Design System: the site's pages laid out across phones, tablets and laptops." },
        { src: "/assets/work/icsc.jpg", alt: "ICSC site with city imagery and event content." }
      ]
    },
    polling: {
      title: "VML Polling Kiosk",
      description: "A colorful dashboard concept for managing audience polls and presenting results.",
      note: "Interface design concept; not a live product.",
      slides: [
        { src: "/assets/work/vml-polling-concept.jpg", alt: "Polling dashboard concept with answer controls and a live-results visualization." }
      ]
    },
    ibm: {
      title: "IBM Supply Chain Consulting",
      description: "Motion designed in After Effects and shipped with Lottie and GSAP: subtle micro-interactions across an unconventional three-column layout, built on Handlebars.",
      slides: [
        { src: "/assets/work/ibm-supply-chain-home.jpg", alt: "IBM Supply Chain Consulting home with a grid of seven numbered service areas." },
        { src: "/assets/work/ibm-supply-chain-industry.jpg", alt: "Industry Supply Chain Solutions page with a diamond map of industries, Why IBM and resources." }
      ]
    }
  };

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = matchMedia("(hover: hover) and (pointer: fine)");
  const narrow = matchMedia("(max-width: 700px)");
  const pad2 = (n) => String(n).padStart(2, "0");
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  /*
   * Glide: `pos` is the continuous position (0 = first item) and `target` where
   * it is heading; render(pos) draws a frame. Frames run only while moving.
   * unit() is how many pixels of drag move one item.
   */
  function createGlide({ surface, count, unit, render, onChange, rate = 10 }) {
    let n = count;
    let pos = 0, target = 0, active = -1, frame = 0, lastTime = 0;
    let dragging = false, moved = false, swallowClick = false;
    let startX = 0, startPos = 0, samples = [], throwLimit = .6;
    let wheelTimer = 0;
    const last = () => n - 1;

    function tick(now) {
      const dt = Math.min(.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!dragging) {
        // Returning from past either end is stiffer, so it reads as a bounce.
        const k = pos < 0 || pos > last() ? 24 : rate;
        pos += (target - pos) * (reduceMotion.matches ? 1 : 1 - Math.exp(-k * dt));
        if (Math.abs(target - pos) < .0005) pos = target;
      }
      render(pos);
      frame = dragging || pos !== target ? requestAnimationFrame(tick) : 0;
    }
    function kick() {
      if (frame) return;
      lastTime = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function setActive(i) {
      if (i === active) return;
      active = i;
      onChange(i);
    }
    function go(i) {
      target = clamp(Math.round(i), 0, last());
      setActive(target);
      kick();
    }
    function jump(i) {
      cancelAnimationFrame(frame);
      frame = 0;
      pos = target = clamp(i, 0, last());
      active = -1;
      setActive(target);
      render(pos);
    }

    // Drag with light momentum. Capture starts after 6px so plain clicks still land.
    function endDrag() {
      if (!dragging) return;
      dragging = false;
      surface.classList.remove("is-dragging");
      if (moved) {
        swallowClick = true;
        // Release speed over the last ~100ms, in slides per second.
        const end = samples[samples.length - 1];
        const from = samples.find((s) => end.t - s.t <= 100) || end;
        const velocity = end.t > from.t ? -(end.x - from.x) / unit() / ((end.t - from.t) / 1000) : 0;
        go(pos + clamp(velocity * .25, -throwLimit, throwLimit));
      } else {
        kick();
      }
    }
    surface.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || n < 2) return;
      dragging = true;
      moved = false;
      swallowClick = false;
      startX = event.clientX;
      startPos = pos;
      samples = [{ x: event.clientX, t: event.timeStamp }];
      // A finger flick can carry two slides; a mouse throw stays within one.
      throwLimit = event.pointerType === "mouse" ? .6 : 2;
    });
    surface.addEventListener("pointermove", (event) => {
      if (!dragging) return;
      // A mouse move with no button held means the release was missed.
      if (event.pointerType === "mouse" && event.buttons === 0) return endDrag();
      const dx = event.clientX - startX;
      if (!moved) {
        if (Math.abs(dx) < 6) return;
        moved = true;
        surface.setPointerCapture(event.pointerId);
        surface.classList.add("is-dragging");
      }
      let p = startPos - dx / unit();
      if (p < 0) p *= .35;
      if (p > last()) p = last() + (p - last()) * .35;
      samples.push({ x: event.clientX, t: event.timeStamp });
      if (samples.length > 20) samples.shift();
      pos = target = p;
      kick();
    });
    surface.addEventListener("dragstart", (event) => event.preventDefault());
    surface.addEventListener("pointerup", endDrag);
    surface.addEventListener("pointercancel", endDrag);
    // Only the surface losing capture ends a drag. A touch is first captured by
    // the element under the finger; when setPointerCapture moves it to the
    // surface, that element's lostpointercapture bubbles up here too.
    surface.addEventListener("lostpointercapture", (event) => {
      if (event.target === surface) endDrag();
    });
    surface.addEventListener("click", (event) => {
      if (!swallowClick) return;
      swallowClick = false;
      event.stopPropagation();
      event.preventDefault();
    }, true);

    // Wheel and trackpad: follow, then snap in the scroll direction. At either
    // end it simply stops; scrolling further does nothing.
    surface.addEventListener("wheel", (event) => {
      if (event.ctrlKey || n < 2) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      const px = event.deltaMode === 1 ? delta * 33 : delta;
      const dir = Math.sign(px);
      if ((dir > 0 && target >= last()) || (dir < 0 && target <= 0)) return;
      target = clamp(target + px / unit(), 0, last());
      kick();
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => go(dir > 0 ? Math.ceil(target - .15) : Math.floor(target + .15)), 140);
    }, { passive: false });

    return {
      go,
      jump,
      get active() { return active; },
      setCount(c) { n = c; },
      redraw() { render(pos); },
    };
  }

  // Subtle glitch: add pink and cyan ghost copies of a button's content.
  function glitchify(el, html = el.innerHTML) {
    const ghost = (n) => `<span class="g g${n}" aria-hidden="true">${html}</span>`;
    el.innerHTML = html + ghost(1) + ghost(2);
  }
  document.querySelectorAll(".glitch").forEach((el) => glitchify(el));

  // Morph one element into another with a View Transition, if supported.
  function morph(from, to, update) {
    if (!document.startViewTransition || reduceMotion.matches || document.hidden || !from || !to) {
      update();
      return Promise.resolve();
    }
    from.style.viewTransitionName = "frame";
    const transition = document.startViewTransition(() => {
      from.style.viewTransitionName = "";
      update();
      to.style.viewTransitionName = "frame";
    });
    // The browser may skip a transition (e.g. the tab is hidden); the update still runs.
    transition.ready.catch(() => {});
    transition.updateCallbackDone.catch(() => {});
    return transition.finished.catch(() => {}).finally(() => { to.style.viewTransitionName = ""; });
  }

  // Shared with js/ask.js.
  window.jw = { morph, reduceMotion, finePointer };

  // ---------- Home: horizon strip ----------

  const strip = document.querySelector(".horizon");
  const cards = [...strip.querySelectorAll(".project-card")];
  const ticks = document.querySelector(".ticks");
  const stripStatus = document.getElementById("horizon-status");
  const cardFor = (id) => cards.find((card) => card.dataset.project === id);

  // Layout at distance 0, 1, 2, 3 from the centre, from the Horizon board: x and y
  // in frame widths (negative y sits neighbours slightly higher), scale, and `o`,
  // how visible a frame is. Up to `solid` frames away it stays opaque and is
  // darkened instead (so the grid never shows through); past that it fades out.
  const WIDE = { x: [0, .57, 1.3, 2.1], y: [0, -.03, -.045, -.05], s: [1, .62, .52, .45], o: [1, .32, .12, 0], solid: 2 };
  const NARROW = { x: [0, 1.1, 2.2, 3.3], y: [0, 0, 0, 0], s: [1, 1, 1, 1], o: [1, .4, 0, 0], solid: 1 };
  const at = (values, a) => {
    const i = Math.min(2, Math.floor(a));
    return values[i] + (values[i + 1] - values[i]) * Math.min(1, a - i);
  };
  const table = () => (narrow.matches ? NARROW : WIDE);

  cards.forEach((card, i) => {
    const slides = projects[card.dataset.project].slides.length;
    card.querySelector(".project-image").insertAdjacentHTML("afterend",
      `<span class="brackets" aria-hidden="true"></span>` +
      `<span class="tele-top mono" aria-hidden="true"><span>${pad2(i + 1)} / ${pad2(cards.length)}</span>` +
      `<span>${pad2(slides)} ${slides === 1 ? "slide" : "slides"}</span></span>`);
    ticks.append(document.createElement("span"));
  });

  function layoutStrip(pos) {
    const t = table();
    const width = cards[0].offsetWidth;
    cards.forEach((card, i) => {
      const d = i - pos;
      const a = Math.abs(d);
      const visible = at(t.o, a);
      const floor = t.o[t.solid];
      const x = Math.sign(d) * at(t.x, a) * width;
      const y = at(t.y, a) * width;
      card.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${at(t.s, a).toFixed(4)})`;
      card.style.opacity = (a <= t.solid ? 1 : visible / floor).toFixed(3);
      card.style.zIndex = String(10 - Math.round(a));
      card.style.pointerEvents = visible < .01 ? "none" : "";
      card.style.setProperty("--c", Math.max(0, 1 - a * 1.6).toFixed(3));
      card.style.setProperty("--dim", (1 - Math.max(visible, floor)).toFixed(3));
    });
  }

  const stripGlide = createGlide({
    surface: strip,
    count: cards.length,
    unit: () => table().x[1] * cards[0].offsetWidth,
    render: layoutStrip,
    onChange(i) {
      [...ticks.children].forEach((tick, j) => tick.classList.toggle("is-active", j === i));
      cards.forEach((card, j) => card.setAttribute("aria-current", String(j === i)));
      stripStatus.textContent = `${projects[cards[i].dataset.project].title}, ${i + 1} of ${cards.length}`;
    },
  });

  cards.forEach((card, i) => {
    card.addEventListener("click", () => {
      if (i === stripGlide.active) openViewer(card.dataset.project);
      else stripGlide.go(i);
    });
    // Keyboard focus brings a card to the centre; a mouse click does not
    // (so clicking a neighbour moves to it instead of opening it).
    card.addEventListener("focus", () => { if (card.matches(":focus-visible")) stripGlide.go(i); });
  });

  // ---------- Viewer: telemetry frame ----------

  const dialog = document.querySelector(".viewer");
  const $ = (selector) => dialog.querySelector(selector);
  const title = $(".viewer-title");
  const rail = $(".viewer-rail");
  const windowEl = $(".viewer-window");
  const track = $(".viewer-track");
  const progress = $(".viewer-progress");
  const zonePrev = $(".viewer-zone-prev");
  const zoneNext = $(".viewer-zone-next");
  const pillPrev = $(".viewer-pill-prev");
  const pillNext = $(".viewer-pill-next");
  const roProject = $(".ro-project");
  const roSlide = $(".ro-slide");
  const roMeta = $(".ro-meta");
  const description = $(".viewer-description");
  const note = $(".viewer-note");
  const link = $(".viewer-link");
  const viewerStatus = $("#viewer-status");
  let current = null;
  const distortion = window.createDistortion?.(windowEl, { intensity: .1 });

  if (distortion) distortion.onReady = () => viewerGlide.redraw();

  cards.forEach((card, i) => {
    const button = document.createElement("button");
    button.type = "button";
    button.innerHTML = `${pad2(i + 1)}<span class="name">${projects[card.dataset.project].title}</span>`;
    button.addEventListener("click", () => setProject(card.dataset.project));
    rail.append(button);
  });

  const viewerGlide = createGlide({
    surface: windowEl,
    count: 1,
    unit: () => windowEl.offsetWidth,
    rate: 6.5, // ~700ms per slide change, so the distortion reads
    render(pos) {
      track.style.transform = `translateX(${(-pos * windowEl.offsetWidth).toFixed(1)}px)`;
      distortion?.draw(pos);
      [...progress.children].forEach((line, i) => {
        line.style.setProperty("--fill", clamp(1 - Math.abs(i - pos), 0, 1).toFixed(3));
      });
    },
    onChange(i) {
      const slides = projects[current].slides;
      const n = slides.length;
      roSlide.textContent = `Slide ${pad2(i + 1)} / ${pad2(n)}`;
      zonePrev.hidden = pillPrev.hidden = i === 0;
      zoneNext.hidden = pillNext.hidden = i === n - 1;
      pillPrev.textContent = `Prev · ${pad2(i)}`;
      pillNext.textContent = `Next · ${pad2(i + 2)}`;
      [...track.children].forEach((slide, j) => slide.setAttribute("aria-hidden", String(j !== i)));
      [...progress.children].forEach((line, j) => line.setAttribute("aria-current", String(j === i)));
      viewerStatus.textContent = n > 1 ? `Slide ${i + 1} of ${n}: ${slides[i].alt}` : "";
    },
  });

  function setProject(id) {
    current = id;
    const project = projects[id];
    const card = cardFor(id);
    title.textContent = project.title;
    roProject.textContent = `${pad2(cards.indexOf(card) + 1)} · ${project.title}`;
    roMeta.textContent = card.querySelector(".project-meta").textContent;
    description.textContent = project.description;
    note.textContent = project.note || "";
    note.hidden = !project.note;
    link.hidden = !project.link;
    if (project.link) {
      link.href = project.link;
      link.firstChild.textContent = project.linkText;
    }
    track.replaceChildren(...project.slides.map((slide) => {
      const figure = document.createElement("div");
      figure.className = "viewer-slide";
      const img = new Image();
      img.src = slide.src;
      img.alt = slide.alt;
      img.draggable = false;
      img.decoding = "async";
      figure.append(img);
      return figure;
    }));
    progress.replaceChildren(...project.slides.map((_, i) => {
      const line = document.createElement("button");
      line.type = "button";
      line.setAttribute("aria-label", `Slide ${i + 1}`);
      line.addEventListener("click", () => viewerGlide.go(i));
      return line;
    }));
    distortion?.setImages([...track.querySelectorAll("img")]);
    progress.hidden = project.slides.length < 2;
    dialog.classList.toggle("is-single", project.slides.length < 2);
    [...rail.children].forEach((button, i) => button.setAttribute("aria-current", String(cards[i] === card)));
    viewerGlide.setCount(project.slides.length);
    viewerGlide.jump(0);
  }

  function openViewer(id) {
    morph(cardFor(id).querySelector(".project-image"), windowEl, () => {
      setProject(id);
      dialog.showModal();
      $(".viewer-close").focus();
    });
  }

  function closeViewer() {
    if (!dialog.open) return;
    const card = cardFor(current);
    stripGlide.jump(cards.indexOf(card));
    morph(windowEl, card.querySelector(".project-image"), () => {
      dialog.close();
      card.focus({ preventScroll: true });
    });
  }

  [zonePrev, pillPrev].forEach((el) => el.addEventListener("click", () => viewerGlide.go(viewerGlide.active - 1)));
  [zoneNext, pillNext].forEach((el) => el.addEventListener("click", () => viewerGlide.go(viewerGlide.active + 1)));
  $(".viewer-close").addEventListener("click", closeViewer);
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); closeViewer(); });
  // Clicking anywhere off the image and controls closes the viewer.
  dialog.addEventListener("click", (event) => {
    if (!event.target.closest(".viewer-window, .viewer-copy, .viewer-progress, .viewer-rail, button, a")) closeViewer();
  });

  // ---------- Tagline: cycle the lines at the bottom ----------

  const tagline = document.querySelector(".tagline");
  const lines = [...tagline.children];
  // Wrap each word so it can come into focus on its own beat.
  lines.forEach((span) => {
    const words = span.textContent.trim().split(/\s+/);
    span.replaceChildren(...words.flatMap((word, i) => {
      const w = document.createElement("span");
      w.className = "w";
      w.style.setProperty("--i", i);
      w.textContent = word;
      return i ? [" ", w] : [w];
    }));
  });
  let line = 0;
  function showLine(i) {
    lines.forEach((span, j) => {
      span.classList.toggle("is-on", j === i);
      span.setAttribute("aria-hidden", String(j !== i));
    });
  }
  showLine(0);
  tagline.classList.add("is-running");
  setInterval(() => {
    if (document.hidden) return;
    line = (line + 1) % lines.length;
    showLine(line);
  }, 15000);

  // ---------- Name: the hover colour sweep, now and then on its own ----------

  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const name = document.querySelector(".wordmark-group");
    const sweep = () => {
      if (!document.hidden && !dialog.open) {
        name.classList.add("is-sweeping");
        setTimeout(() => name.classList.remove("is-sweeping"), 1400);
      }
      setTimeout(sweep, 9000 + Math.random() * 12000);
    };
    setTimeout(sweep, 3500 + Math.random() * 3000);
  }

  // ---------- Keys and resize ----------

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
    if (document.querySelector(".ask[open]")) return;
    const glide = dialog.open ? viewerGlide : stripGlide;
    const count = dialog.open ? projects[current].slides.length : cards.length;
    const a = glide.active;
    const moves = { ArrowLeft: a - 1, ArrowRight: a + 1, Home: 0, End: count - 1 };
    if (!(event.key in moves)) return;
    event.preventDefault();
    glide.go(moves[event.key]);
    if (!dialog.open && cards.includes(document.activeElement)) cards[stripGlide.active].focus({ preventScroll: true });
  });

  const redraw = () => {
    stripGlide.redraw();
    if (current) viewerGlide.redraw();
  };
  // Observe the carousels themselves rather than window resize: on a phone
  // rotation, resize can fire before the new layout exists, which left the
  // viewer drawn at its portrait size.
  const resized = new ResizeObserver(redraw);
  resized.observe(strip);
  resized.observe(windowEl);
  stripGlide.jump(0);
})();
