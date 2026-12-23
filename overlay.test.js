const assert = require("assert");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const source = fs.readFileSync(path.join(__dirname, "index.js"), "utf8");

function setup(overrides = {}) {
  const options = {
    "sub-font-size": 25, "sub-scale": 1, "sub-margin-y": 10,
    "sub-pos": 100, "sub-font": "Helvetica Neue", "sub-bold": false,
    "sub-text": "One & <two>\nПривет — नमस्ते — 你好",
    "sub-start": 1, "sub-end": 2, ...overrides
  };
  const handlers = {}, intervals = new Map();
  const state = { css: "", html: "", draws: 0, clickable: false };
  const noop = () => {};
  const iina = {
    console: { log: noop },
    core: { osd: noop, subtitle: { tracks: [] } },
    event: { on: (name, cb) => { handlers[name] = cb; } },
    mpv: {
      getNumber: name => { if (options[name] instanceof Error) throw options[name]; return options[name]; },
      getString: name => options[name],
      getFlag: name => options[name],
      set: (name, value) => { options[name] = value; }
    },
    overlay: {
      simpleMode: noop, show: noop,
      setStyle: css => { state.css = css; },
      setContent: html => { state.html = html; state.draws++; },
      setClickable: value => { state.clickable = value; }
    }
  };
  vm.runInNewContext(source, { iina, setInterval: (cb, ms) => intervals.set(ms, cb) });
  handlers["iina.window-loaded"]();
  intervals.get(100)();
  return { options, state, refresh: intervals.get(750), update: intervals.get(100) };
}

const fixture = setup();
const { options, state, refresh, update } = fixture;
assert(state.css.includes("white-space: pre-line"));
assert(!state.css.includes("text-stroke"));
assert(state.css.includes("text-shadow"));
assert(state.clickable && state.html.includes("data-clickable"));
assert.strictEqual(options["sub-visibility"], false);
assert(state.html.includes("3.472vh") && state.html.includes("1.389%"));
assert(state.html.includes("Helvetica Neue"));
assert(state.html.includes("One &amp; &lt;two&gt;\nПривет — नमस्ते — 你好"));
console.log("PASS: initial style, multiline text, Unicode, HTML escaping, selectable overlay");

const previousDraws = state.draws;
refresh();
assert.strictEqual(state.draws, previousDraws);
options["sub-font-size"] = 36;
options["sub-scale"] = 1.5;
options["sub-pos"] = 85;
options["sub-bold"] = true;
options["sub-font"] = "Georgia";
refresh();
assert(state.html.includes("7.500vh") && state.html.includes("16.389%"));
assert(state.html.includes("Georgia") && state.html.includes("--subtitle-weight:700"));
assert(state.html.includes("One &amp;"));
console.log("PASS: live style changes and unchanged-style redraw avoidance");

options["sub-margin-y"] = 0;
options["sub-pos"] = 100;
refresh();
assert(state.html.includes("--subtitle-bottom:0.000%"));
options["sub-pos"] = 150;
refresh();
assert(state.html.includes("--subtitle-bottom:0.000%"));
options["sub-text"] = "";
update();
assert(!state.html.includes("One &amp;"));
console.log("PASS: zero margin, bottom position clamping and empty subtitle");

const invalid = setup({
  "sub-font-size": NaN, "sub-scale": Infinity, "sub-margin-y": new Error("unavailable"),
  "sub-pos": undefined, "sub-font": 'font";color:red;/*'
});
assert(invalid.state.html.includes("5.278vh") && invalid.state.html.includes("4.722%"));
assert(invalid.state.html.includes("system-ui, sans-serif"));
assert(!invalid.state.html.includes("color:red"));
console.log("PASS: unavailable/invalid settings and unsafe CSS font value fallback");

const quoted = setup({ "sub-font": 'Example "Quoted" Font' });
assert(quoted.state.html.includes("&quot;"));
assert(!quoted.state.html.includes('font:"Example'));
console.log("PASS: quoted font names safely encoded in HTML attributes");
