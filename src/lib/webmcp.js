/**
 * WebMCP: tools for in-browser AI agents (navigator.modelContext).
 * Only registers when the browser offers the API; otherwise does nothing.
 * Tools are read-only or navigate inside the site. They never order or pay.
 */
import { PRODUCTS } from "../data/products";
import { translations } from "../i18n/translations";

const SITE = "https://www.mymusicmoment24.de";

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
      return textResult({
        business: "MyMusicMoment24 (DS Online Services, Stuttgart, Germany)",
        songs: PRODUCTS.filter((p) => p.id !== "urkunde").map((p) => ({
          id: p.id,
          title: p.title,
          priceEUR: p.price,
          description: p.description,
        })),
        includedInPrice: translations.en.home.priceIncluded,
        delivery: "usually within 24 hours; 12h express on workdays for 9.99 EUR",
        addOns: [
          { name: "12h express delivery", priceEUR: 9.99 },
          { name: "Song certificate (PDF with lyrics and QR code)", priceEUR: 9.99 },
          { name: "Streaming release (Spotify, Apple Music, YouTube Music, Amazon Music)", priceEUR: 4.99 },
          { name: "Gift voucher", priceEUR: 19.99 },
        ],
        orderUrl: `${SITE}/#konfigurator`,
        contact: { email: "info@mymusicmoment24.de", phone: "+49 1590 6122744" },
        languages: ["de", "en"],
      });
    },
  },
  {
    name: "open_song_configurator",
    description:
      "Opens the song configurator on mymusicmoment24.de so the user can enter occasion, genre, names and story. Does not place an order.",
    inputSchema: { type: "object", properties: {} },
    async execute() {
      const home = isEnglish() ? "/en" : "/";
      const el = document.getElementById("konfigurator");
      if (el) {
        el.scrollIntoView({ behavior: "smooth" });
      } else {
        window.location.assign(`${home}#konfigurator`);
      }
      return textResult("Song configurator opened. The user fills in the details and checks out themselves.");
    },
  },
];

export function registerWebMcpTools() {
  if (typeof navigator === "undefined") return;
  const mc = navigator.modelContext;
  if (!mc) return;
  try {
    if (typeof mc.registerTool === "function") {
      TOOLS.forEach((tool) => mc.registerTool(tool));
    } else if (typeof mc.provideContext === "function") {
      mc.provideContext({ tools: TOOLS });
    }
  } catch (err) {
    console.warn("WebMCP registration failed:", err);
  }
}
