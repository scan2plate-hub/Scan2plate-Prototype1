(function () {
  "use strict";
  var root = document.documentElement;
  var all = function (sel, el) { return Array.prototype.slice.call((el || document).querySelectorAll(sel)); };
  var motion = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (motion) root.classList.add("motion");

  /* ---------- Business switch: Restaurant / Hotel / Lab ---------- */
  var kinds = ["restaurant", "hotel", "laboratory"];
  var heroBill = document.getElementById("heroBill");
  var want = document.getElementById("want");

  function reprint() {
    if (!motion) return;
    heroBill.classList.remove("printing");
    void heroBill.offsetWidth; // restart the animation
    heroBill.classList.add("printing");
  }
  function setBusiness(kind) {
    if (kinds.indexOf(kind) < 0) return;
    root.dataset.biz = kind;
    all("[data-set]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.set === kind)); });
    want.value = kind.charAt(0).toUpperCase() + kind.slice(1);
    reprint();
    printTo();
  }
  all("[data-set]").forEach(function (b) {
    b.addEventListener("click", function () { setBusiness(b.dataset.set); });
  });

  /* ---------- Small helpers ---------- */
  var clamp = function (n) { return Math.max(0, Math.min(1, n)); };
  var ease = function (n) { return 1 - Math.pow(1 - n, 3); };

  // Split headings into words so they can rise one after another.
  if (motion) all("h1, h2, .cap h3").forEach(function (h) {
    var i = 0;
    (h.children.length ? all("[data-for]", h) : [h]).forEach(function (part) {
      i = 0;
      var words = part.textContent.trim().split(/\s+/);
      part.textContent = "";
      words.forEach(function (word, k) {
        var s = document.createElement("span");
        s.className = "w";
        s.style.setProperty("--n", i++);
        s.textContent = word;
        if (k) part.append(" ");
        part.append(s);
      });
    });
    if (h.tagName !== "H3") h.classList.add("words");
  });

  // Hotel at night: 24 windows, 18 lit. Room 204 is the clean one.
  all("[data-windows]").forEach(function (f) {
    var dark = [2, 9, 13, 16, 20], order = 0;
    for (var i = 0; i < 24; i++) {
      var w = document.createElement("i");
      if (i === 15) { w.dataset.at = "0.74"; w.dataset.on = "r204"; }
      else if (dark.indexOf(i) < 0) { w.dataset.at = (0.08 + 0.58 * ((order++ * 7) % 18) / 18).toFixed(3); w.dataset.on = "lit"; }
      if (!motion && w.dataset.on) w.className = w.dataset.on;
      f.append(w);
    }
  });

  /* ---------- The story ---------- */
  var header = document.querySelector(".top");
  var hero = document.querySelector(".hero"), board = document.querySelector(".board-wrap"), closing = document.querySelector(".close");
  var SMALL = matchMedia("(max-width: 900px)");

  var stories = all(".story").map(function (el) {
    var stage = el.querySelector(".stage"), acts = all(".act", el);
    acts.forEach(function (act) { act.style.setProperty("--sky", act.dataset.sky); });
    var clock = document.createElement("p"), dots = document.createElement("div"), skip = document.createElement("a");
    clock.className = "clock"; clock.setAttribute("aria-hidden", "true");
    dots.className = "dots";
    acts.forEach(function (act, k) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = act.querySelector(".when").textContent;
      b.setAttribute("aria-label", "Go to " + b.textContent + ": " + act.querySelector("h3").textContent);
      b.addEventListener("click", function () {
        scrollTo({ top: el.getBoundingClientRect().top + scrollY + (k + 0.3) * (el.offsetHeight - stage.offsetHeight) / acts.length });
      });
      dots.append(b);
    });
    skip.className = "skip-story"; skip.href = "#counter"; skip.textContent = "Skip story";
    stage.append(clock, dots, skip);
    return {
      kind: el.dataset.for, el: el, stage: stage, clock: clock, dots: all("button", dots), at: null,
      acts: acts.map(function (act) {
        return { el: act, vis: act.querySelector(".vis"), cap: act.querySelector(".cap"), steps: all("[data-at],[data-off]", act), counts: all("[data-count]", act),
          t0: +act.dataset.t0, t1: +act.dataset.t1, day: act.dataset.day || "", sky: act.dataset.sky, dark: "dark" in act.dataset };
      })
    };
  });

  function time(min) {
    var h = Math.floor(min / 60), m = Math.floor(min % 60);
    return (h % 12 || 12) + ":" + (m < 10 ? "0" : "") + m + (h < 12 ? " am" : " pm");
  }

  // Draw a story at position u, where 0-1 is the first scene, 1-2 the second, and so on.
  function draw(s, u) {
    var last = s.acts.length - 1, now = Math.max(0, Math.min(last, Math.floor(u)));
    s.acts.forEach(function (a, k) {
      var p = clamp(u - k);
      var enter = k ? clamp((u - k + 0.1) / 0.2) : clamp((u + 0.55) / 0.5);
      var leave = k < last ? clamp((u - k - 0.88) / 0.2) : 0;
      a.el.classList.toggle("now", k === now);
      a.vis.style.visibility = enter > 0 && leave < 1 ? "" : "hidden";
      if (Math.abs(u - k - 0.5) > 1.2) return;
      a.vis.style.setProperty("--in", (1 - ease(enter)).toFixed(4));
      a.vis.style.setProperty("--out", (leave * leave).toFixed(4));
      a.vis.style.setProperty("--p", p.toFixed(4));
      a.steps.forEach(function (e) {
        if (e.dataset.at) e.classList.toggle(e.dataset.on || "on", p >= +e.dataset.at);
        if (e.dataset.off) e.classList.toggle("off", p >= +e.dataset.off);
      });
      a.counts.forEach(function (e) {
        var part = clamp((p - e.dataset.a) / (e.dataset.b - e.dataset.a));
        var pre = "pre" in e.dataset ? e.dataset.pre : "\u20b9";
        e.textContent = pre + Math.round(e.dataset.count * part).toLocaleString("en-IN");
      });
    });
    s.dots.forEach(function (d, k) { d.style.setProperty("--f", clamp(u - k)); });
    var a = s.acts[now];
    s.stage.style.setProperty("--sky", a.sky);
    s.stage.classList.toggle("dark", a.dark);
    s.clock.textContent = (a.day ? a.day + " " : "") + time(a.t0 + (a.t1 - a.t0) * clamp(u - now));
    return a;
  }

  // Fit the 340 x 440 artwork into whatever room the screen has.
  function fit() {
    root.classList.toggle("pin", motion && innerHeight >= 520);
    stories.forEach(function (s) {
      s.acts.forEach(function (a) {
        a.vis.style.removeProperty("--vy");
        var scale = Math.min(1.35, (innerHeight - 190) / 440, innerWidth * 0.4 / 400);
        if (SMALL.matches && s.kind === root.dataset.biz) {
          var top = a.cap.offsetTop + a.cap.offsetHeight + 16, room = innerHeight - 46 - top;
          scale = Math.min(1.6, room / 476, (innerWidth - 40) / 350);
          a.vis.style.setProperty("--vy", (top + room / 2) + "px");
        }
        a.vis.style.setProperty("--s", Math.max(0.4, scale).toFixed(3));
      });
    });
  }

  function measure(s) {
    var r = s.el.getBoundingClientRect();
    return { u: -r.top / ((r.height - s.stage.offsetHeight) / s.acts.length), on: r.top <= 60 && r.bottom > 60 };
  }
  var frame = 0;
  function tick() {
    frame = 0;
    if (!motion) return;
    var pinned = root.classList.contains("pin"), again = false, headerAct = null;
    if (pinned) {
      var s = stories.filter(function (x) { return x.kind === root.dataset.biz; })[0], m = measure(s);
      // Glide towards the scroll position; jump if it is far away.
      if (s.at === null || Math.abs(m.u - s.at) > 1.5) s.at = m.u;
      s.at += (m.u - s.at) * 0.22;
      if (Math.abs(m.u - s.at) < 0.002) s.at = m.u; else again = true;
      if (m.u > -1.5 && m.u < s.acts.length + 1.5) { var act = draw(s, s.at); if (m.on) headerAct = act; }
      var c = closing.getBoundingClientRect();
      closing.style.setProperty("--cp", clamp((-c.top / (c.height - innerHeight) - 0.12) / 0.7).toFixed(4));
    }
    header.style.setProperty("--top", headerAct ? headerAct.sky : "var(--field)");
    header.classList.toggle("in-story", !!headerAct);
    header.classList.toggle("dark", !!headerAct && headerAct.dark);
    hero.style.setProperty("--hp", clamp(scrollY / hero.offsetHeight).toFixed(3));
    var b = board.getBoundingClientRect();
    board.style.setProperty("--bp", ease(clamp((innerHeight - b.top) / (innerHeight * 0.75))).toFixed(3));
    if (again) queue();
  }
  function queue() { if (!frame) frame = requestAnimationFrame(tick); }
  function printTo() { fit(); stories.forEach(function (s) { s.at = null; }); queue(); }
  addEventListener("scroll", queue, { passive: true });
  // Phone address bars change the height while scrolling; only refit on a real change.
  var size = [innerWidth, innerHeight];
  addEventListener("resize", function () {
    if (innerWidth !== size[0] || Math.abs(innerHeight - size[1]) > 120) { size = [innerWidth, innerHeight]; printTo(); } else queue();
  });
  addEventListener("load", printTo);
  if (document.fonts) document.fonts.ready.then(printTo);

  /* ---------- Things that appear once as you reach them ---------- */
  if (motion) {
    [".ticks li", ".picker li", ".soon li", "form label", "details"].forEach(function (sel) {
      all(sel).forEach(function (e) {
        e.classList.add("rise");
        e.style.setProperty("--n", Array.prototype.indexOf.call(e.parentNode.children, e) % 8);
      });
    });
    all(".tiles").forEach(function (g) {
      var seven = all(".t", g).findIndex(function (t) { return t.classList.contains("now"); });
      all(".t", g).forEach(function (t, i) { // spread outwards from the table in the story
        t.style.setProperty("--n", Math.abs(i % 4 - seven % 4) + Math.abs(Math.floor(i / 4) - Math.floor(seven / 4)));
      });
    });
    var watch = new IntersectionObserver(function (list) {
      list.forEach(function (e) { if (e.isIntersecting || e.boundingClientRect.top < 0) { e.target.classList.add("seen"); watch.unobserve(e.target); } });
    }, { threshold: 0.2 });
    all(".words, .rise, .board-wrap, .bill-wrap").forEach(function (e) { watch.observe(e); });
  }

  /* ---------- Pricing bill ---------- */
  var PRICE = 499, MAX = 20;
  var picks = all(".picker li");
  var rupees = function (n) { return n.toLocaleString("en-IN"); };

  var changed = null;
  function total() {
    var rows = document.getElementById("priceRows"), count = 0;
    rows.textContent = "";
    picks.forEach(function (li) {
      var n = Number(li.querySelector("output").textContent);
      li.querySelector('[data-d="-1"]').disabled = n === 0;
      li.querySelector('[data-d="1"]').disabled = n === MAX;
      if (!n) return;
      count += n;
      var row = document.createElement("li"); if (li === changed) row.className = "fresh";
      var a = document.createElement("span"), b = document.createElement("span");
      a.textContent = li.dataset.item + " ×" + n;
      b.textContent = rupees(n * PRICE);
      row.append(a, b);
      rows.appendChild(row);
    });
    if (!count) rows.innerHTML = "<li><span>Add a business to start</span></li>";
    document.getElementById("count").textContent = count + (count === 1 ? " business" : " businesses");
    document.getElementById("priceTotal").textContent = "₹" + rupees(count * PRICE);
  }
  picks.forEach(function (li) {
    all("button", li).forEach(function (b) {
      b.addEventListener("click", function () {
        var out = li.querySelector("output");
        out.textContent = Math.max(0, Math.min(MAX, Number(out.textContent) + Number(b.dataset.d)));
        changed = li;
        total();
      });
    });
  });
  total();

  /* ---------- Demo form ---------- */
  all("[data-want]").forEach(function (a) {
    a.addEventListener("click", function () { want.value = a.dataset.want; });
  });
  var form = document.getElementById("demoForm"), msg = document.getElementById("formMsg");
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var name = form.elements.name, tel = form.elements.phone;
    var digits = tel.value.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "");
    var badName = !name.value.trim(), badTel = !/^[6-9]\d{9}$/.test(digits);
    name.setAttribute("aria-invalid", badName);
    tel.setAttribute("aria-invalid", badTel);
    msg.classList.toggle("bad", badName || badTel);
    if (badName || badTel) {
      msg.textContent = badName ? "Enter your name." : "Enter a 10-digit mobile number.";
      (badName ? name : tel).focus();
      return;
    }
    // PROTOTYPE: nothing is sent. To go live, POST these fields to the
    // existing Scan2Plate leads API here, and show this only on success.
    msg.textContent = "This is a design preview, so nothing was sent. On the live site, your request would go to the Scan2Plate team.";
  });

  /* Open on a given business: index.html?for=hotel */
  setBusiness(new URLSearchParams(location.search).get("for") || "restaurant");
})();
