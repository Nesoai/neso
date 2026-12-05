/* NESO site chat, the shared widget (v1.6 page side, 4 Dec 2026).
   One script for every NESO site outside the hub: the contractors, agents, communities and nonprofits sites, the eight
   tools and Delta Circle (a principal, 4 Dec 2026). nesohq.com, /ask and Bird's Eye keep their own copy of the same
   widget. Add it to a page with:
     <script src="https://nesohq.com/chat/widget.js" defer></script>
   Optional attributes on that tag: data-bottom="74" (pixels from the bottom, to clear a back-to-top button).
   The chat runs in neso-intake-worker. It says it is an assistant and hands each finished conversation to the review
   queue (HQ › Inbox) with the site, page, the visit's ?source= tag and the referral code. On deltacircle.nesohq.com it
   is Delta Circle's chat, and it only appears once the worker is v1.6 or later. Counts (opened, started, finished,
   failed) go to HQ › Traffic › Site chat and to Google Analytics where the site has it. No keys in the page. */
(function () {
  "use strict";
  if (window.__nesoChat) return; window.__nesoChat = 1;
  var me = document.currentScript || document.querySelector('script[src*="/chat/widget.js"]');
  var cfg = (me && me.dataset) || {};
  var CHAT_URL = "https://neso-intake-worker.nesoai-us.workers.dev/chat";
  var HEALTH = "https://neso-intake-worker.nesoai-us.workers.dev/health";
  var HQ_CHAT = "https://hq.nesohq.com/pub/chat";
  var host = location.hostname.replace(/^www\./, "");
  var DC = /^deltacircle\.nesohq\.com$/.test(host);
  var sub = host.replace(/\.nesohq\.com$/, "");
  var B = DC ? {
    name: "Delta Circle", color: "#1E3B33", accent: "#E0A93B", label: "Questions? Ask us",
    alt: 'Prefer a form? <a href="https://deltacircle.nesohq.com/join.html" target="_blank" rel="noopener">Join or ask a question</a> · or text <a href="sms:+19012950322">(901) 295-0322</a>',
    fail: "Sorry, I had trouble connecting. Please use the question form or text (901) 295-0322.",
    done: "Thanks, you’re all set. A person from Delta Circle will follow up personally. You can close this window."
  } : {
    name: "NESO", color: "#5B2A86", accent: "#E7B84B", label: "Questions? Ask us",
    alt: 'Prefer a form? <a href="https://neso-queue.nesoai-us.workers.dev/form/intake?source=' + encodeURIComponent(sub) + '" target="_blank" rel="noopener">Tell us what you need</a> · or text <a href="sms:+19012950322">(901) 295-0322</a>',
    fail: "Sorry, I had trouble connecting. Please use the form or text (901) 295-0322.",
    done: "Thanks, you’re all set. A NESO principal will follow up personally. You can close this window."
  };
  var bottom = Math.max(12, parseInt(cfg.bottom || "20", 10) || 20);

  var q = new URLSearchParams(location.search);
  function ss(k, v) { try { if (v !== undefined) sessionStorage.setItem(k, v); return sessionStorage.getItem(k) || ""; } catch (e) { return ""; } }
  var ref = (function () { try { var r = q.get("ref"); if (r) localStorage.setItem("neso.ref", r.slice(0, 24)); return localStorage.getItem("neso.ref") || ""; } catch (e) { return ""; } })();
  var t0 = (q.get("source") || "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
  var tag = t0 ? ss("neso.tag", t0) : ss("neso.tag");
  var land = ss("neso.land") || ss("neso.land", (location.pathname + location.hash).slice(0, 80));
  var from = (function () { try { var r = document.referrer ? new URL(document.referrer).host.replace(/^www\./, "") : ""; return r === host ? "" : r.slice(0, 60); } catch (e) { return ""; } })();
  function page() { var p = location.pathname.replace(/\.html$/, "").replace(/\/index$/, "") || "/"; var h = location.hash.replace(/^#\/?/, "").split(/[?&]/)[0]; return (p + (h && h.charAt(0) === "/" ? "#" + h : "")).toLowerCase().replace(/[^a-z0-9\/#._-]/g, "").slice(0, 60) || "/"; }
  function meta() { return { site: host, page: page(), tag: tag, ref: ref, landing: land, from: from, device: (window.matchMedia && matchMedia("(max-width:700px)").matches) ? "mobile" : "desktop" }; }
  function source() { return (sub + " " + page() + (tag ? " · " + tag : "") + (ref ? " · ref " + ref : "")).slice(0, 60); }
  var once = {};
  function count(ev) {
    if (once[ev]) return; once[ev] = 1;
    try { var b = JSON.stringify({ site: host, page: page(), ev: ev, tag: tag }); if (navigator.sendBeacon) navigator.sendBeacon(HQ_CHAT, new Blob([b], { type: "text/plain" })); else fetch(HQ_CHAT, { method: "POST", body: b, keepalive: true }).catch(function () {}); } catch (e) {}
    try { if (typeof window.gtag === "function") window.gtag("event", "chat_" + ev, { chat_page: page(), source_tag: tag || "(none)" }); } catch (e) {}
  }

  var css = "#nwBtn{position:fixed;right:20px;bottom:" + bottom + "px;z-index:45;display:flex;align-items:center;gap:8px;background:" + B.color + ";color:#fff;border:0;border-radius:999px;padding:12px 17px;font:700 14px/1 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;cursor:pointer;box-shadow:0 10px 28px -10px rgba(0,0,0,.45)}"
    + "#nwBtn:hover{filter:brightness(1.1)}#nwBtn:focus-visible{outline:3px solid " + B.accent + ";outline-offset:2px}"
    + "#nwPanel{position:fixed;right:20px;bottom:" + bottom + "px;z-index:46;width:360px;max-width:calc(100vw - 24px);height:min(540px,calc(100vh - 40px));display:none;flex-direction:column;background:#fff;color:#1d1a22;border:1px solid rgba(0,0,0,.12);border-radius:16px;box-shadow:0 24px 60px -18px rgba(0,0,0,.5);overflow:hidden;font:14px/1.45 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}"
    + "#nwPanel.on{display:flex}#nwHead{display:flex;align-items:center;gap:10px;padding:12px 14px;background:" + B.color + ";color:#fff}"
    + "#nwHead b{display:block;font-size:14.5px}#nwHead span{display:block;font-size:11.5px;opacity:.85}#nwHead .dot{width:9px;height:9px;border-radius:50%;background:" + B.accent + ";flex:0 0 auto}"
    + "#nwX{margin-left:auto;background:none;border:0;color:#fff;font-size:22px;line-height:1;cursor:pointer;padding:2px 6px}"
    + "#nwBody{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px;background:#faf8fc}"
    + ".nwm{max-width:84%;padding:9px 12px;border-radius:14px;white-space:pre-line;word-wrap:break-word}.nwm.bot{align-self:flex-start;background:#fff;border:1px solid #e8e3ee}.nwm.me{align-self:flex-end;background:" + B.color + ";color:#fff}"
    + ".nwt{align-self:flex-start;color:#7a7385;font-size:12.5px;font-style:italic}"
    + "#nwAlt{padding:7px 12px;font-size:12px;color:#6b6575;border-top:1px solid #eee;background:#fff}#nwAlt a{color:" + B.color + ";font-weight:700}"
    + "#nwFoot{display:flex;gap:8px;padding:10px 12px;border-top:1px solid #eee;background:#fff}"
    + "#nwPanel *{box-sizing:border-box}#nwPanel button{margin:0;text-transform:none;letter-spacing:normal;min-height:0;box-shadow:none}"
    + "#nwIn{flex:1 1 auto;width:auto;min-width:0;height:40px;min-height:0;max-height:100px;margin:0;resize:none;border:1px solid #d9d3e0;border-radius:10px;padding:9px 10px;font:14px/1.4 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#1d1a22;background:#fff;box-shadow:none;outline-offset:1px}"
    + "#nwSend{flex:0 0 42px;align-self:flex-end;height:40px;width:42px;padding:0;background:" + B.color + ";color:#fff;border:0;border-radius:10px;font-size:18px;line-height:1;cursor:pointer}#nwSend:disabled{opacity:.5}"
    + "@media (max-width:600px){#nwBtn .l{display:none}#nwBtn{padding:14px;right:14px}#nwPanel{right:8px;left:8px;width:auto;bottom:8px;height:min(560px,calc(100vh - 16px))}}"
    + "@media print{#nwBtn,#nwPanel{display:none!important}}";

  function build() {
    var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
    var btn = document.createElement("button"); btn.id = "nwBtn"; btn.type = "button"; btn.setAttribute("aria-label", B.label + " (chat)");
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21 11.5a8.38 8.38 0 0 1-8.5 8.5 8.5 8.5 0 0 1-3.8-.9L3 21l1.9-5.7a8.5 8.5 0 0 1-.9-3.8A8.38 8.38 0 0 1 12.5 3 8.38 8.38 0 0 1 21 11.5z" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span class="l">' + B.label + "</span>";
    var panel = document.createElement("div"); panel.id = "nwPanel"; panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", B.name + " chat");
    panel.innerHTML = '<div id="nwHead"><span class="dot"></span><div><b>' + B.name + '</b><span>Automated assistant · a real person follows up</span></div><button id="nwX" type="button" aria-label="Close">&times;</button></div>'
      + '<div id="nwBody" aria-live="polite"></div><div id="nwAlt">' + B.alt + '</div>'
      + '<div id="nwFoot"><textarea id="nwIn" rows="1" placeholder="Type your question…" aria-label="Your message"></textarea><button id="nwSend" type="button" aria-label="Send">&#8593;</button></div>';
    document.body.appendChild(btn); document.body.appendChild(panel);
    var body = panel.querySelector("#nwBody"), inp = panel.querySelector("#nwIn"), send = panel.querySelector("#nwSend");
    var msgs = [], busy = false, greeted = false, sent = false;
    function add(role, text) { var d = document.createElement("div"); d.className = "nwm " + (role === "assistant" ? "bot" : "me"); d.textContent = text; body.appendChild(d); body.scrollTop = body.scrollHeight; }
    function typing(on) { var t = body.querySelector(".nwt"); if (on && !t) { t = document.createElement("div"); t.className = "nwt"; t.textContent = "typing…"; body.appendChild(t); body.scrollTop = body.scrollHeight; } else if (!on && t) t.remove(); }
    function clean(t) { return String(t).replace(/\*\*(.+?)\*\*/g, "$1").replace(/^#+\s*/gm, "").replace(/^[-*] /gm, "• "); }
    function talk(text) {
      if (busy) return; busy = true; send.disabled = true;
      if (text) { add("user", text); msgs.push({ role: "user", content: text }); count("start"); }
      typing(true);
      fetch(CHAT_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: msgs, source: source(), meta: meta(), sent: sent }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          typing(false);
          if (j.reply) { add("assistant", clean(j.reply)); msgs.push({ role: "assistant", content: j.reply }); }
          else if (!j.ok) throw new Error(j.error || "no_reply");
          if (j.complete && !sent) { sent = true; count("done"); setTimeout(function () { add("assistant", B.done); }, 400); }
        })
        .catch(function () { typing(false); count("error"); add("assistant", B.fail); })
        .then(function () { busy = false; send.disabled = false; });
    }
    function open() { panel.classList.add("on"); btn.style.display = "none"; count("open"); inp.focus(); if (!greeted) { greeted = true; talk(null); } }
    function close() { panel.classList.remove("on"); btn.style.display = "flex"; btn.focus(); }
    btn.addEventListener("click", open);
    panel.querySelector("#nwX").addEventListener("click", close);
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && panel.classList.contains("on")) close(); });
    send.addEventListener("click", function () { var v = inp.value.trim(); if (v) { inp.value = ""; inp.style.height = "auto"; talk(v); } });
    inp.addEventListener("input", function () { inp.style.height = "auto"; inp.style.height = Math.min(inp.scrollHeight, 100) + "px"; });
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send.click(); } });
  }
  function start() {
    if (!DC) return build();
    // Delta Circle's chat needs worker v1.6 (its own greeting, facts and lead label). Until then, show nothing.
    fetch(HEALTH, { cache: "no-store" }).then(function (r) { return r.json(); }).then(function (h) {
      var v = String(h.version || "0").split(".").map(Number); if (v[0] > 1 || (v[0] === 1 && v[1] >= 6)) build();
    }).catch(function () {});
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
