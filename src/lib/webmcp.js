/**
 * WebMCP: tools for in-browser AI agents (navigator.modelContext).
 * Registers on page load when the browser offers the API, and again on "load"
 * in case an agent or polyfill installs navigator.modelContext a little later.
 * Tools are read-only or navigate inside the site. They never order or pay.
 * The static HTML also carries a declarative form (toolname="start_song_order"), see server.js.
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

function tryRegister() {
  if (registered || typeof navigator === "undefined") return;
  const mc = navigator.modelContext;
  if (!mc) return;
  try {
    if (typeof mc.registerTool === "function") {
      TOOLS.forEach((tool) => mc.registerTool(tool));
      registered = true;
    } else if (typeof mc.provideContext === "function") {
      mc.provideContext({ tools: TOOLS });
      registered = true;
    }
  } catch (err) {
    console.warn("WebMCP registration failed:", err);
  }
}

export function registerWebMcpTools() {
  if (typeof window === "undefined") return;
  tryRegister();
  if (registered) return;
  if (document.readyState === "complete") {
    setTimeout(tryRegister, 0);
  } else {
    window.addEventListener("load", tryRegister, { once: true });
  }
}
