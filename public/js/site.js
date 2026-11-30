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
    let startX = 0, startPos = 0, lastX = 0, lastT = 0, velocity = 0;
    let wheelTimer = 0, bounceUntil = 0;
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
        go(pos + clamp(velocity * .15, -.6, .6));
      } else {
        kick();
      }
    }
    surface.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || n < 2) return;
      dragging = true;
      moved = false;
      swallowClick = false;
      startX = lastX = event.clientX;
      lastT = event.timeStamp;
      startPos = pos;
      velocity = 0;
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
      const dt = (event.timeStamp - lastT) / 1000;
      if (dt > 0) velocity = .8 * velocity + .2 * (-(event.clientX - lastX) / unit() / dt);
      lastX = event.clientX;
      lastT = event.timeStamp;
      pos = target = p;
      kick();
    });
    surface.addEventListener("pointerup", endDrag);
    surface.addEventListener("pointercancel", endDrag);
    surface.addEventListener("lostpointercapture", endDrag);
    surface.addEventListener("click", (event) => {
      if (!swallowClick) return;
      swallowClick = false;
      event.stopPropagation();
      event.preventDefault();
    }, true);

    // Wheel and trackpad: follow, then snap in the scroll direction. Past an end,
    // one short nudge that springs straight back, so momentum can't hold it there.
    surface.addEventListener("wheel", (event) => {
      if (event.ctrlKey || n < 2) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      const px = event.deltaMode === 1 ? delta * 33 : delta;
      const dir = Math.sign(px);
      if ((dir > 0 && target >= last()) || (dir < 0 && target <= 0)) {
        if (event.timeStamp > bounceUntil) {
          bounceUntil = event.timeStamp + 600;
          const end = dir > 0 ? last() : 0;
          target = end + dir * .08;
          kick();
          clearTimeout(wheelTimer);
          wheelTimer = setTimeout(() => go(end), 60);
        }
        return;
      }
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

  // Morph one element into another with a View Transition, if supported.
  function morph(from, to, update) {
    if (!document.startViewTransition || reduceMotion.matches || !from || !to) {
      update();
      return Promise.resolve();
    }
    from.style.viewTransitionName = "frame";
    const transition = document.startViewTransition(() => {
      from.style.viewTransitionName = "";
      update();
      to.style.viewTransitionName = "frame";
    });
    return transition.finished.finally(() => { to.style.viewTransitionName = ""; });
  }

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
  const WIDE = { x: [0, .57, 1.3, 2.1], y: [0, -.03, -.045, -.05], s: [1, .708, .625, .55], o: [1, .5, .22, 0], solid: 2 };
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
  const film = $(".viewer-film");
  const prev = $(".viewer-prev");
  const next = $(".viewer-next");
  const zonePrev = $(".viewer-zone-prev");
  const zoneNext = $(".viewer-zone-next");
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
      [...film.children].forEach((thumb, i) => {
        const a = Math.abs(i - pos);
        thumb.style.setProperty("--fill", clamp(1 - a, 0, 1).toFixed(3));
        thumb.querySelector("img").style.opacity = Math.max(.35, 1 - a * .4).toFixed(3);
      });
    },
    onChange(i) {
      const slides = projects[current].slides;
      const n = slides.length;
      roSlide.textContent = `Slide ${pad2(i + 1)} / ${pad2(n)}`;
      prev.disabled = i === 0;
      next.disabled = i === n - 1;
      zonePrev.hidden = i === 0;
      zoneNext.hidden = i === n - 1;
      zonePrev.firstChild.textContent = `Prev · ${pad2(i)}`;
      zoneNext.firstChild.textContent = `Next · ${pad2(i + 2)}`;
      [...track.children].forEach((slide, j) => slide.setAttribute("aria-hidden", String(j !== i)));
      [...film.children].forEach((thumb, j) => thumb.setAttribute("aria-current", String(j === i)));
      film.children[i]?.scrollIntoView({ block: "nearest", inline: "nearest" });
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
    film.replaceChildren(...project.slides.map((slide, i) => {
      const thumb = document.createElement("button");
      thumb.type = "button";
      thumb.className = "viewer-thumb";
      thumb.setAttribute("aria-label", `Slide ${i + 1}`);
      thumb.innerHTML = `<img src="${slide.src}" alt="" draggable="false"><span class="bar"></span>`;
      thumb.addEventListener("click", () => viewerGlide.go(i));
      return thumb;
    }));
    distortion?.setImages([...track.querySelectorAll("img")]);
    film.hidden = project.slides.length < 2;
    // Smaller thumbnails for long projects, so the description keeps its width.
    film.style.setProperty("--thumb", project.slides.length > 3 ? "64px" : "96px");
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

  prev.addEventListener("click", () => viewerGlide.go(viewerGlide.active - 1));
  next.addEventListener("click", () => viewerGlide.go(viewerGlide.active + 1));
  zonePrev.addEventListener("click", () => viewerGlide.go(viewerGlide.active - 1));
  zoneNext.addEventListener("click", () => viewerGlide.go(viewerGlide.active + 1));
  $(".viewer-close").addEventListener("click", closeViewer);
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); closeViewer(); });
  dialog.addEventListener("click", (event) => { if (event.target === dialog) closeViewer(); });

  // Glitch buttons: full glitch on the first hover per visit, a short flicker after.
  dialog.querySelectorAll(".glitch-btn").forEach((button) => {
    button.addEventListener("animationend", () => { button.dataset.seen = ""; });
  });

  // Magnetic pull: arrows lean toward a nearby cursor (fine pointers only).
  const magnets = [prev, next];
  dialog.addEventListener("pointermove", (event) => {
    if (!finePointer.matches || reduceMotion.matches) return;
    magnets.forEach((button) => {
      const r = button.getBoundingClientRect();
      const dx = event.clientX - (r.left + r.width / 2);
      const dy = event.clientY - (r.top + r.height / 2);
      const near = Math.hypot(dx, dy) < 90 && !button.disabled;
      button.style.translate = near ? `${(dx * .2).toFixed(1)}px ${(dy * .2).toFixed(1)}px` : "";
      button.querySelector(".core").style.translate = near ? `${(dx * .08).toFixed(1)}px ${(dy * .08).toFixed(1)}px` : "";
    });
  });
  dialog.addEventListener("pointerleave", () => magnets.forEach((button) => {
    button.style.translate = "";
    button.querySelector(".core").style.translate = "";
  }));

  // ---------- Keys and resize ----------

  document.addEventListener("keydown", (event) => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey) return;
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
  addEventListener("resize", redraw, { passive: true });
  narrow.addEventListener("change", redraw);
  stripGlide.jump(0);
})();
