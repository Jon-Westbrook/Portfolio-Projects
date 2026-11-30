/*
 * Ask Jon, phase 1: a voice-only shell.
 *
 * The visitor talks; the browser's speech recognition turns it into text;
 * keywords pick one of a few answers; the answer is spoken while the
 * waveform and the head move with it. No typing, no chat log.
 *
 * Answers play a recorded file when `audio` is set (drop MP3s into
 * /audio/ask/ and add the path). Until then the browser's own voice reads
 * the draft text, and the waveform is driven by its word boundaries.
 *
 * States (on the dialog's data-state): permission → idle → listening →
 * thinking → speaking → idle. Captions are off until CC is pressed;
 * ?debug shows a transcript of what was heard and matched.
 */
(() => {
  const { morph, reduceMotion, finePointer } = window.jw;

  // DRAFT answers, written only from what is already on the site. Jon to
  // rewrite in his own words and record. `keys` are matched against what
  // the visitor said; the intent with the most hits wins.
  const ANSWERS = {
    intro: {
      text: "Hi, I'm Jon. I'm an AI full-stack design engineer and a director of technology. Ask me about my work, about AUTOBOT or Persona Builder, about how this site was built, or how to reach me.",
    },
    work: {
      chip: "What do you work on?",
      keys: ["work", "project", "projects", "portfolio", "built", "build", "make", "made", "show", "ai"],
      text: "Lately, AI products. AUTOBOT is a human-reviewed research system for AI-generated trading strategy experiments, and Persona Builder turns audience data into personas you can talk to. Before that, design systems and digital experiences, like CardX, ICSC and Futures Fundamentals.",
    },
    role: {
      chip: "What does a Director of Technology do?",
      keys: ["director", "technology", "role", "job", "do you do", "title", "engineer", "design engineer", "who"],
      text: "I sit between design and engineering. I set the technical direction, and I still build: from the design system to the AI feature, end to end.",
    },
    autobot: {
      keys: ["autobot", "auto bot", "trading", "trade", "strategy", "strategies", "stocks", "research"],
      text: "AUTOBOT is a human-reviewed research system for exploring AI-generated trading strategy experiments. The public demo uses synthetic data, and historical results are no guarantee of future performance.",
    },
    persona: {
      keys: ["persona", "personas", "audience", "builder", "synthetic"],
      text: "Persona Builder is a research tool that turns audience data into structured personas, and then lets you have a conversation with them to find out what really drives them.",
    },
    site: {
      chip: "How was this site built?",
      keys: ["site", "website", "this page", "built this", "made this", "webgl", "code", "stack", "how was", "voice", "head"],
      text: "By hand: plain HTML, CSS and JavaScript, with a little WebGL for the slide distortion, hosted on Firebase. This voice is a prototype. My own voice, and a scanned 3D head, are coming.",
    },
    contact: {
      chip: "How do I reach you?",
      keys: ["contact", "reach", "hire", "email", "linkedin", "resume", "cv", "talk", "available", "job", "next"],
      text: "The best way to reach me is LinkedIn. My resume is linked at the top of the page too.",
    },
    fallback: {
      text: "I didn't catch that. Try asking about my work, AUTOBOT, Persona Builder, or how this site was built.",
    },
  };

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const debugMode = new URLSearchParams(location.search).has("debug");

  const launch = document.querySelector(".ask-launch");
  const dialog = document.querySelector(".ask");
  const $ = (selector) => dialog.querySelector(selector);
  const head = $(".ask-head");
  const face = $(".ask-head .face");
  const lat = $(".ask-head .lat");
  const jaw = $(".ask-head .jaw");
  const launchFace = launch.querySelector(".face");
  const wave = $(".ask-wave");
  const status = $(".ask-status");
  const caption = $(".ask-caption");
  const chips = $(".ask-chips");
  const talk = $(".ask-talk");
  const cc = $(".ask-cc");
  const debugLog = $(".ask-debug");

  let state = "permission";
  let listenOnly = !SpeechRecognition;
  let micStream = null;
  let audioContext = null;
  let micAnalyser = null;
  let recognition = null;
  let heard = "";
  let currentAudio = null;
  let speechPulse = 0;
  let introPlayed = false;

  const STATUS = {
    idle: () => (listenOnly ? "Pick a question" : "Tap to talk"),
    listening: () => "● Listening",
    thinking: () => "Thinking",
    speaking: () => "● Speaking",
    permission: () => "",
  };

  function setState(next) {
    state = next;
    dialog.dataset.state = next;
    status.textContent = STATUS[next]();
    talk.setAttribute("aria-label", next === "listening" ? "Stop listening" : next === "speaking" ? "Interrupt and talk" : "Talk to Jon");
    talk.disabled = listenOnly;
    talk.parentElement.hidden = listenOnly;
    chips.hidden = !listenOnly || next === "permission";
    kick();
  }

  function log(kind, text) {
    if (!debugMode) return;
    const item = document.createElement("li");
    item.textContent = `${kind}: ${text}`;
    debugLog.append(item);
    debugLog.scrollTop = debugLog.scrollHeight;
  }

  // ---------- Matching ----------

  function match(said) {
    const text = ` ${said.toLowerCase().replace(/[^a-z0-9 ]/g, " ")} `;
    let best = "fallback", bestScore = 0;
    for (const [id, answer] of Object.entries(ANSWERS)) {
      if (!answer.keys) continue;
      const score = answer.keys.reduce((n, key) => n + (text.includes(` ${key} `) ? key.split(" ").length : 0), 0);
      if (score > bestScore) { best = id; bestScore = score; }
    }
    return best;
  }

  // ---------- Speaking ----------

  function ensureAudioContext() {
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === "suspended") audioContext.resume();
    return audioContext;
  }

  function pickVoice() {
    const voices = speechSynthesis.getVoices().filter((voice) => voice.lang.startsWith("en"));
    const preferred = ["Daniel", "Alex", "Aaron", "Google UK English Male", "Arthur", "Fred"];
    return preferred.map((name) => voices.find((voice) => voice.name.includes(name))).find(Boolean) || voices[0] || null;
  }

  function stopSpeaking() {
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    if ("speechSynthesis" in window) speechSynthesis.cancel();
  }

  let speakAnalyser = null;
  function speak(id) {
    const answer = ANSWERS[id];
    stopSpeaking();
    setState("speaking");
    caption.textContent = answer.text;
    log("answer", id);
    const done = () => { if (state === "speaking") setState("idle"); };

    if (answer.audio) {
      const audio = new Audio(answer.audio);
      currentAudio = audio;
      const context = ensureAudioContext();
      const source = context.createMediaElementSource(audio);
      speakAnalyser = context.createAnalyser();
      speakAnalyser.fftSize = 128;
      source.connect(speakAnalyser);
      speakAnalyser.connect(context.destination);
      audio.addEventListener("ended", done);
      audio.addEventListener("error", () => speakText(answer.text, done));
      audio.play().catch(() => speakText(answer.text, done));
      return;
    }
    speakText(answer.text, done);
  }

  function speakText(text, done) {
    speakAnalyser = null;
    if (!("speechSynthesis" in window)) {
      setTimeout(done, 2500);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice();
    if (voice) utterance.voice = voice;
    utterance.rate = 1.02;
    utterance.addEventListener("boundary", () => { speechPulse = 1; });
    utterance.addEventListener("end", done);
    utterance.addEventListener("error", done);
    speechSynthesis.speak(utterance);
  }

  // ---------- Listening ----------

  async function enableMic() {
    try {
      micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const context = ensureAudioContext();
      micAnalyser = context.createAnalyser();
      micAnalyser.fftSize = 128;
      context.createMediaStreamSource(micStream).connect(micAnalyser);
      listenOnly = !SpeechRecognition;
    } catch {
      listenOnly = true;
      log("mic", "blocked");
    }
    afterPermission();
  }

  function afterPermission() {
    setState("idle");
    if (!introPlayed) {
      introPlayed = true;
      speak("intro");
    }
  }

  function startListening() {
    if (listenOnly || state === "listening") return;
    stopSpeaking();
    heard = "";
    recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.addEventListener("result", (event) => {
      heard = [...event.results].map((result) => result[0].transcript).join(" ");
      caption.textContent = heard;
    });
    recognition.addEventListener("error", (event) => {
      log("error", event.error);
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        listenOnly = true;
        setState("idle");
      }
    });
    recognition.addEventListener("end", () => {
      recognition = null;
      if (state !== "listening") return;
      if (!heard.trim()) {
        setState("idle");
        status.textContent = "I didn't hear anything";
        return;
      }
      log("heard", heard);
      setState("thinking");
      const id = match(heard);
      setTimeout(() => { if (state === "thinking") speak(id); }, 350);
    });
    recognition.start();
    setState("listening");
    caption.textContent = "";
  }

  function stopListening() {
    if (recognition) recognition.stop();
  }

  talk.addEventListener("click", () => {
    if (state === "listening") stopListening();
    else startListening();
  });

  // Hold space to talk.
  dialog.addEventListener("keydown", (event) => {
    if (event.code !== "Space" || event.repeat || state === "permission" || listenOnly) return;
    if (event.target.closest("button") && event.target !== talk) return;
    event.preventDefault();
    startListening();
  });
  dialog.addEventListener("keyup", (event) => {
    if (event.code !== "Space" || state === "permission" || listenOnly) return;
    if (event.target.closest("button") && event.target !== talk) return;
    event.preventDefault();
    stopListening();
  });

  // Questions as buttons when there is no mic or no speech recognition.
  for (const [id, answer] of Object.entries(ANSWERS)) {
    if (!answer.chip) continue;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = answer.chip;
    button.addEventListener("click", () => {
      log("chip", id);
      speak(id);
    });
    chips.append(button);
  }

  cc.addEventListener("click", () => {
    const on = cc.getAttribute("aria-pressed") !== "true";
    cc.setAttribute("aria-pressed", String(on));
    caption.hidden = !on;
  });

  $(".ask-enable").addEventListener("click", enableMic);
  $(".ask-listen").addEventListener("click", () => {
    listenOnly = true;
    afterPermission();
  });

  // ---------- Head and waveform ----------

  // The head turns toward the cursor; it glances away while thinking and
  // the jaw opens with the voice while speaking.
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  dialog.addEventListener("pointermove", (event) => {
    if (!finePointer.matches) return;
    const r = head.getBoundingClientRect();
    look.tx = Math.max(-1, Math.min(1, (event.clientX - (r.left + r.width / 2)) / (innerWidth / 2)));
    look.ty = Math.max(-1, Math.min(1, (event.clientY - (r.top + r.height / 2)) / (innerHeight / 2)));
    kick();
  });

  const bars = 32;
  const levels = new Float32Array(bars);
  const bins = new Uint8Array(64);
  const ctx = wave.getContext("2d");
  let frame = 0;
  let lastTime = 0;

  function readLevels(analyser) {
    analyser.getByteFrequencyData(bins);
    for (let i = 0; i < bars; i++) levels[i] = bins[Math.min(bins.length - 1, 2 + Math.floor(i * 1.4))] / 255;
  }

  function draw(now) {
    const dt = Math.min(.05, (now - lastTime) / 1000);
    lastTime = now;
    const k = reduceMotion.matches ? 1 : 1 - Math.exp(-6 * dt);

    // Levels for this frame.
    if (state === "speaking" && speakAnalyser) readLevels(speakAnalyser);
    else if (state === "listening" && micAnalyser) readLevels(micAnalyser);
    else if (state === "speaking") {
      speechPulse = Math.max(0, speechPulse - dt * 3);
      for (let i = 0; i < bars; i++) {
        const shape = Math.sin((i / (bars - 1)) * Math.PI);
        levels[i] = shape * (.2 + .8 * speechPulse) * (.55 + .45 * Math.abs(Math.sin(now / 90 + i * 1.7)));
      }
    } else {
      levels.fill(0);
    }
    const level = levels.reduce((a, b) => a + b, 0) / bars;

    // Head.
    const tx = state === "thinking" ? -.6 : look.tx;
    const ty = state === "thinking" ? -.5 : look.ty;
    look.x += (tx - look.x) * k;
    look.y += (ty - look.y) * k;
    face.style.transform = `translate(${(look.x * 12).toFixed(2)}px, ${(look.y * 5).toFixed(2)}px)`;
    lat.style.transform = `translateY(${(look.y * 4).toFixed(2)}px)`;
    jaw.setAttribute("ry", (5 + level * 9).toFixed(2));

    // Waveform: mirrored bars, pink when Jon speaks, white when you do.
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    const w = wave.clientWidth * scale, h = wave.clientHeight * scale;
    if (wave.width !== w || wave.height !== h) { wave.width = w; wave.height = h; }
    ctx.clearRect(0, 0, w, h);
    const gap = w / bars;
    const barW = Math.max(2 * scale, gap * .45);
    ctx.fillStyle = state === "speaking" ? "#FF3D6E" : state === "listening" ? "#F6F2EE" : "#403B37";
    for (let i = 0; i < bars; i++) {
      const bh = Math.max(barW, levels[i] * h);
      const x = i * gap + (gap - barW) / 2;
      ctx.beginPath();
      ctx.roundRect(x, (h - bh) / 2, barW, bh, barW / 2);
      ctx.fill();
    }

    const moving = Math.abs(tx - look.x) > .001 || Math.abs(ty - look.y) > .001;
    frame = dialog.open && (state === "speaking" || state === "listening" || moving) ? requestAnimationFrame(draw) : 0;
  }

  function kick() {
    if (frame || !dialog.open) return;
    lastTime = performance.now();
    frame = requestAnimationFrame(draw);
  }

  // ---------- Open and close ----------

  async function open() {
    const granted = await navigator.permissions?.query({ name: "microphone" }).then((p) => p.state === "granted").catch(() => false);
    morph(launch.querySelector(".ask-head-sm"), head, () => {
      dialog.showModal();
      debugLog.hidden = !debugMode;
      if (granted && !micStream) enableMic();
      else setState(state === "permission" ? "permission" : "idle");
      (state === "permission" ? $(".ask-enable") : talk).focus();
    });
  }

  function close() {
    if (!dialog.open) return;
    stopSpeaking();
    if (recognition) recognition.abort();
    // Release the microphone so the browser's recording indicator turns off.
    micStream?.getTracks().forEach((track) => track.stop());
    micStream = null;
    micAnalyser = null;
    if (state !== "permission") state = "idle";
    morph(head, launch.querySelector(".ask-head-sm"), () => {
      dialog.close();
      launch.focus({ preventScroll: true });
    });
  }

  launch.addEventListener("click", open);
  $(".ask-close").addEventListener("click", close);
  dialog.addEventListener("cancel", (event) => { event.preventDefault(); close(); });

  // The small head on the home page also looks toward the cursor.
  addEventListener("pointermove", (event) => {
    if (!finePointer.matches || dialog.open) return;
    const r = launch.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (event.clientX - (r.left + r.width / 2)) / 400));
    const y = Math.max(-1, Math.min(1, (event.clientY - (r.top + r.height / 2)) / 400));
    launchFace.style.transform = `translate(${(x * 10).toFixed(1)}px, ${(y * 4).toFixed(1)}px)`;
  }, { passive: true });

  setState("permission");
})();
