/**
 * WebMCP: tools for in-browser AI agents (navigator.modelContext).
 * Registers on page load when the browser offers the API, and retries for a few
 * seconds in case an agent or polyfill installs navigator.modelContext later.
 * Tools are read-only or navigate inside the site. They never order or pay.
 * The page also carries a declarative form (toolname="start_song_order"): in the static
 * HTML (server.js) and rendered by React (components/WebMcpOrderForm.jsx).
 */
import { songOffer, OCCASION_IDS, OCCASION_LABELS } from "./agentOffer.js";

function textResult(data) {
  return { content: [{ type: "text", text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }] };
}

function isEnglish() {
  return window.location.pathname === "/en" || window.location.pathname.startsWith("/en/");
}

const TOOLS = [
  {
    name: "get_song_offer",
    description:
      "Returns the MyMusicMoment24 offer: personalized songs for weddings, birthdays, anniversaries and more, with prices in EUR, delivery time, add-ons and contact details.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
    async execute() {
      return textResult(songOffer());
    },
  },
  {
    name: "open_song_configurator",
    description:
      "Opens the song configurator on mymusicmoment24.de, optionally with the occasion preselected, so the user can enter genre, names and story. Does not place an order.",
    inputSchema: {
      type: "object",
      properties: {
        occasion: {
          type: "string",
          enum: OCCASION_IDS,
          description: `Occasion to preselect: ${OCCASION_IDS.map((id) => `${id} (${OCCASION_LABELS[id]})`).join(", ")}`,
        },
      },
    },
    async execute({ occasion } = {}) {
      const home = isEnglish() ? "/en" : "/";
      const el = document.getElementById("konfigurator");
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
        if (OCCASION_IDS.includes(occasion)) {
          window.dispatchEvent(new CustomEvent("preselect-occasion", { detail: { occasion } }));
        }
      } else {
        const query = OCCASION_IDS.includes(occasion) ? `?anlass=${occasion}` : "";
        window.location.assign(`${home}${query}#konfigurator`);
      }
      return textResult("Song configurator opened. The user fills in the details and checks out themselves.");
    },
  },
];

let registered = false;
const RETRY_MS = 250;
const RETRY_FOR_MS = 15000;

function tryRegister() {
  if (registered || typeof navigator === "undefined") return registered;
  const mc = navigator.modelContext;
  if (!mc) return false;
  if (typeof mc.registerTool === "function") {
    let ok = 0;
    TOOLS.forEach((tool) => {
      try {
        mc.registerTool(tool);
        ok += 1;
      } catch (err) {
        // A tool with this name may already exist (e.g. after hot reload): treat as registered
        if (err && err.name === "InvalidStateError") ok += 1;
        else console.warn(`WebMCP: registering "${tool.name}" failed:`, err);
      }
    });
    registered = ok > 0;
  } else if (typeof mc.provideContext === "function") {
    try {
      mc.provideContext({ tools: TOOLS });
      registered = true;
    } catch (err) {
      console.warn("WebMCP registration failed:", err);
    }
  }
  return registered;
}

/**
 * Registers right away when navigator.modelContext exists. Otherwise retries on
 * DOMContentLoaded, load and every 250 ms for 15 s, because agents and polyfills
 * often install the API after the first script has run.
 */
export function registerWebMcpTools() {
  if (typeof window === "undefined") return;
  if (tryRegister()) return;
  document.addEventListener("DOMContentLoaded", tryRegister, { once: true });
  window.addEventListener("load", tryRegister, { once: true });
  const started = Date.now();
  const timer = setInterval(() => {
    if (tryRegister() || Date.now() - started > RETRY_FOR_MS) clearInterval(timer);
  }, RETRY_MS);
}
