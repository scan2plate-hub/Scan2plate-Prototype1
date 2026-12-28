/* Live counter board: tap a table, room or sample and work it.
   Everything here is sample data held in the page. Nothing is sent anywhere. */
(function () {
  "use strict";
  var FREE = "free", BUSY = "busy", WAIT = "wait", OPEN = "open";
  var rs = function (n) { return "₹" + n.toLocaleString("en-IN"); };

  /* Each state: label on the tile, colour, main button, and where that button leads.
     units are [id, state, quantities]. */
  var BOARDS = {
    restaurant: {
      name: "Table ", tile: "T", tax: 0.05, pick: 7, takings: ["Sales today", 47515],
      hint: "Try it: tap a table, add a dish, send it to the kitchen, take the payment.",
      items: [["Paneer tikka", 260], ["Butter naan", 40], ["Dal makhani", 240], ["Sweet lassi", 60]],
      states: {
        free: { label: "Free", look: FREE, action: "Add a dish to start" },
        ordering: { label: "Ordering", look: OPEN, action: "Send to kitchen", next: "preparing", said: "Order sent to the kitchen." },
        preparing: { label: "Preparing", look: WAIT, action: "Mark as served", next: "served", said: "Served. The bill is ready." },
        served: { label: "Served", look: BUSY, action: "Take payment", next: "free", pay: true, said: "paid. The table is free again." }
      },
      editTo: "ordering", emptyTo: "free", empty: "free", autoStart: "preparing",
      units: [[1, "free"], [2, "served", [0, 1, 1, 2]], [3, "served", [2, 4, 1, 3]], [4, "free"], [5, "preparing", [1, 2]], [6, "free"], [7, "served", [1, 2, 1, 2]], [8, "free"], [9, "served", [0, 2, 0, 3]], [10, "served", [1, 3, 1, 4]], [11, "free"], [12, "preparing", [0, 3, 1]]]
    },
    hotel: {
      name: "Room ", tile: "", tax: 0.05, pick: 204, takings: ["Billed today", 38640],
      hint: "Try it: tap a room, check a guest in, add a night, check them out.",
      items: [["Night", 2200], ["Extra bed", 500]],
      states: {
        vacant: { label: "Vacant", look: FREE, action: "Check in", next: "occupied", fill: [1, 0], said: "Guest checked in." },
        occupied: { label: "Occupied", look: BUSY, action: "Check out", next: "cleaning", pay: true, said: "paid. Housekeeping has been told." },
        cleaning: { label: "Cleaning", look: WAIT, action: "Mark as clean", next: "vacant", said: "Clean and back on sale.", locked: true }
      },
      editTo: "occupied", emptyTo: "vacant", empty: "vacant", autoStart: "occupied",
      units: [[101, "vacant"], [102, "occupied", [1, 0]], [103, "occupied", [3, 0]], [104, "cleaning"], [201, "occupied", [2, 0]], [202, "vacant"], [203, "cleaning"], [204, "occupied", [2, 1]], [301, "vacant"], [302, "occupied", [1, 1]], [303, "occupied", [4, 0]], [304, "vacant"]]
    },
    laboratory: {
      name: "L-", tile: "", tax: 0, pick: 2040, takings: ["Delivered today", 0], countOnly: true,
      hint: "Try it: tap a sample and move it from collected to delivered.",
      items: [["Blood count", 300], ["Lipid profile", 600]],
      states: {
        collected: { label: "Collected", look: OPEN, action: "Start processing", next: "processing", said: "Sample is being processed." },
        processing: { label: "Processing", look: BUSY, action: "Enter results", next: "approve", said: "Results entered.", locked: true },
        approve: { label: "To approve", look: WAIT, action: "Approve results", next: "ready", said: "Approved and signed.", locked: true },
        ready: { label: "Ready", look: FREE, action: "Deliver report", next: "delivered", pay: true, said: "Report delivered.", locked: true },
        delivered: { label: "Delivered", look: FREE, action: "Register next patient", next: "collected", fresh: true, fill: [1, 0], said: "New sample registered.", locked: true }
      },
      editTo: "collected", keepOne: true, empty: null, autoStart: "collected",
      units: [[2034, "delivered", [1, 0]], [2035, "delivered", [1, 1]], [2036, "delivered", [0, 1]], [2037, "ready", [1, 0]], [2038, "ready", [1, 1]], [2039, "delivered", [1, 0]], [2040, "approve", [1, 1]], [2041, "processing", [0, 1]], [2042, "collected", [1, 0]], [2043, "collected", [1, 1]], [2044, "processing", [1, 0]], [2045, "approve", [0, 1]]]
    }
  };

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    if (tag === "button") e.type = "button";
    return e;
  }
  function flash(e) { e.classList.remove("bump"); void e.offsetWidth; e.classList.add("bump"); }

  function Board(box, cfg) {
    var units = cfg.units.map(function (u) {
      return { id: u[0], state: u[1], qty: cfg.items.map(function (_, i) { return (u[2] || [])[i] || 0; }) };
    });
    var picked = units.filter(function (u) { return u.id === cfg.pick; })[0];
    var takings = cfg.takings[1], nextId = units[units.length - 1].id + 1;
    if (cfg.countOnly) takings = units.filter(function (u) { return u.state === "delivered"; }).length;

    var sub = function (u) { return u.qty.reduce(function (s, q, i) { return s + q * cfg.items[i][1]; }, 0); };
    var tax = function (u) { return Math.round(sub(u) * cfg.tax); };
    var total = function (u) { return sub(u) + tax(u); };

    /* ----- build once, then only update, so keyboard focus is never lost ----- */
    box.textContent = "";
    box.removeAttribute("role");
    box.removeAttribute("aria-label");
    box.classList.add("is-live");

    var strip = el("div", "strip"), counts = {};
    Object.keys(cfg.states).forEach(function (k) {
      var p = el("p", "stat " + cfg.states[k].look);
      counts[k] = el("b");
      p.append(counts[k], " " + cfg.states[k].label);
      if (!(cfg.countOnly && k === "delivered")) strip.append(p);
    });
    var till = el("p", "till"), tillN = el("b");
    till.append(cfg.takings[0] + " ", tillN);
    strip.append(till);

    var grid = el("div", "tiles");
    units.forEach(function (u) {
      var b = u.el = el("button", "t");
      u.n = el("span", "t-n"); u.s = el("small", "t-s"); u.a = el("small", "t-a");
      b.append(u.n, u.s, u.a);
      b.addEventListener("click", function () { picked = u; say(""); draw(); });
      grid.append(b);
    });

    var side = el("div", "side"), head = el("div", "side-top"), title = el("p", "side-h"), chip = el("p", "chip");
    head.append(title, chip);
    var list = el("ul", "dishes");
    var rows = cfg.items.map(function (it, i) {
      var li = el("li"), label = el("span", "dish", it[0]), step = el("span", "qty");
      var less = el("button", "", "−"), n = el("b"), more = el("button", "", "+");
      label.append(el("small", "", rs(it[1])));
      less.setAttribute("aria-label", "Remove one " + it[0]);
      more.setAttribute("aria-label", "Add one " + it[0]);
      less.addEventListener("click", function () { edit(i, -1); });
      more.addEventListener("click", function () { edit(i, 1); });
      step.append(less, n, more);
      li.append(label, step);
      list.append(li);
      return { li: li, less: less, n: n, more: more };
    });
    var gst = el("p", "gst"), gstN = el("span");
    gst.append(el("span", "", "GST 5%"), gstN);
    if (!cfg.tax) gst.hidden = true;
    var sum = el("p", "total"), sumN = el("span");
    sum.append(el("span", "", "Total"), sumN);
    var act = el("button", "btn btn-full"), note = el("p", "said");
    note.setAttribute("role", "status");
    act.addEventListener("click", function () { advance(picked, true); });
    side.append(head, list, gst, sum, act, note);
    box.append(strip, grid, side);

    function say(t) { note.textContent = t; }

    function edit(i, d) {
      var u = picked;
      u.qty[i] = Math.max(0, Math.min(9, u.qty[i] + d));
      u.state = sub(u) ? cfg.editTo : (cfg.emptyTo || u.state);
      say("");
      draw();
      flash(u.el); flash(sumN);
    }

    function advance(u, byHand) {
      var s = cfg.states[u.state], paid = total(u);
      if (!s.next) return;
      if (s.pay) { takings += cfg.countOnly ? 1 : paid; flash(tillN); }
      if (s.fresh) u.id = nextId++;
      if (s.fill && !(s.next === cfg.editTo && sub(u) && !s.fresh)) u.qty = s.fill.slice();
      if (s.pay && !cfg.countOnly) u.qty = u.qty.map(function () { return 0; });
      u.state = s.next;
      if (byHand) say((s.pay && !cfg.countOnly ? rs(paid) + " " : "") + s.said);
      draw();
      flash(u.el);
    }

    function draw() {
      var tally = {};
      units.forEach(function (u) {
        var s = cfg.states[u.state], t = total(u), on = u === picked;
        tally[u.state] = (tally[u.state] || 0) + 1;
        u.el.className = "t " + s.look + (on ? " now" : "") + (u.el.classList.contains("bump") ? " bump" : "");
        u.el.setAttribute("aria-pressed", String(on));
        u.n.textContent = cfg.tile + u.id;
        u.s.textContent = s.label;
        u.a.textContent = t ? rs(t) : "";
      });
      Object.keys(counts).forEach(function (k) { counts[k].textContent = tally[k] || 0; });
      tillN.textContent = cfg.countOnly ? takings : rs(takings);

      var p = picked, st = cfg.states[p.state], units1 = p.qty.reduce(function (a, b) { return a + b; }, 0);
      title.textContent = cfg.name + p.id;
      chip.textContent = st.label;
      chip.className = "chip " + st.look;
      rows.forEach(function (r, i) {
        r.n.textContent = p.qty[i];
        r.li.classList.toggle("none", !p.qty[i]);
        r.less.disabled = !!st.locked || !p.qty[i] || (cfg.keepOne && units1 === 1);
        r.more.disabled = !!st.locked || p.qty[i] === 9;
      });
      gstN.textContent = rs(tax(p));
      sumN.textContent = rs(total(p));
      act.textContent = st.action + (st.pay && !cfg.countOnly ? " " + rs(total(p)) : "");
      act.setAttribute("aria-disabled", String(!st.next));
    }

    /* Another table moves on by itself. Never the one you are working on. */
    this.tick = function () {
      var free = units.filter(function (u) { return u.state === cfg.empty; }).length;
      var others = units.filter(function (u) {
        return u !== picked && u.state !== "ordering" && !(u.state === cfg.empty && free <= 3);
      });
      var u = others[Math.floor(Math.random() * others.length)];
      if (!u) return;
      if (u.state === cfg.empty) {
        u.qty = cfg.items.map(function (_, i) { return Math.floor(Math.random() * (cfg.countOnly ? 2 : 3)) * (i && !cfg.tile ? 0 : 1); });
        if (!sub(u)) u.qty[0] = 1;
        u.state = cfg.autoStart;
        draw(); flash(u.el);
      } else advance(u, false);
    };
    draw();
  }

  /* ----- set up ----- */
  var wrap = document.querySelector(".board-wrap"), live = {}, seen = false;
  if (!wrap) return;
  var cap = wrap.querySelector("figcaption"), hold = el("button", "hold");
  cap.textContent = "";
  Object.keys(BOARDS).forEach(function (k) {
    live[k] = new Board(wrap.querySelector('.board[data-for="' + k + '"]'), BOARDS[k]);
    var h = el("span", "", BOARDS[k].hint + " Sample data.");
    h.dataset.for = k;
    cap.append(h);
  });
  cap.append(hold);

  var running = !matchMedia("(prefers-reduced-motion: reduce)").matches;
  function label() { hold.textContent = running ? "Pause live updates" : "Start live updates"; }
  hold.addEventListener("click", function () { running = !running; label(); });
  label();
  new IntersectionObserver(function (l) { seen = l[l.length - 1].isIntersecting; }, { threshold: 0.15 }).observe(wrap);
  wrap.addEventListener("click", function () { wrap.classList.add("live"); });
  setInterval(function () {
    if (!running || !seen || document.hidden) return;
    wrap.classList.add("live");
    live[document.documentElement.dataset.biz].tick();
  }, 2600);
})();
