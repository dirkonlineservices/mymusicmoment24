/**
 * Shared data for AI agents: used by the WebMCP tools in the browser (webmcp.js)
 * and by the MCP endpoint in server.js. Read-only; nothing here orders or pays.
 */
import { PRODUCTS } from "../data/products.js";
import { translations } from "../i18n/translations.js";

export const SITE = "https://www.mymusicmoment24.de";

// Occasions the song configurator can preselect (ids match Configurator.jsx)
export const OCCASION_IDS = ["hochzeit", "geburtstag", "weihnachten", "familie", "liebe", "party"];

export const OCCASION_LABELS = {
  hochzeit: "Wedding & engagement",
  geburtstag: "Birthday",
  weihnachten: "Christmas & holidays",
  familie: "For mum, dad & family",
  liebe: "Love declaration & anniversary",
  party: "Party, club & farewell",
};

export const OCCASION_LABELS_DE = {
  hochzeit: "Hochzeit & Verlobung",
  geburtstag: "Geburtstag",
  weihnachten: "Weihnachten & Festtage",
  familie: "Für Mama, Papa & Familie",
  liebe: "Liebeserklärung & Jahrestag",
  party: "Party, Verein & Abschied",
};

export function configuratorUrl(occasion, lang = "de") {
  const home = lang === "en" ? `${SITE}/en` : `${SITE}/`;
  const query = OCCASION_IDS.includes(occasion) ? `?anlass=${occasion}` : "";
  return `${home}${query}#konfigurator`;
}

export function songOffer() {
  return {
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
    occasions: OCCASION_IDS.map((id) => ({ id, label: OCCASION_LABELS[id], orderUrl: configuratorUrl(id) })),
    orderUrl: `${SITE}/#konfigurator`,
    contact: { email: "info@mymusicmoment24.de", phone: "+49 1590 6122744", page: `${SITE}/support` },
    about: `${SITE}/autor-dirk-schmetzer`,
    terms: `${SITE}/agb`,
    languages: ["de", "en"],
  };
}
