import express from "express";
import path from "path";
import fs from "fs";
import { fileURLToPath, pathToFileURL } from "url";
import nodemailer from "nodemailer";
import Stripe from "stripe";
import matter from "gray-matter";
import { marked } from "marked";
import { translations } from "./src/i18n/translations.js";
import {
  SITE_URL, DEFAULT_IMAGE, notFoundMeta, blogPostMeta, staticPageMeta,
} from "./src/lib/pageMeta.js";
import { langFromPath, toInternalPath, localizePath, alternatePath } from "./src/lib/i18nRoutes.js";
import { orderKind, calculatePrice, promoRate } from "./src/lib/pricing.js";
import { SITE, songOffer, configuratorUrl, OCCASION_IDS, OCCASION_LABELS, OCCASION_LABELS_DE } from "./src/lib/agentOffer.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load .env if present
const envPath = path.join(__dirname, ".env");
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf8");
  envContent.split("\n").forEach((line) => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      const [key, ...values] = trimmed.split("=");
      if (key && values.length > 0) {
        process.env[key.trim()] = values.join("=").trim();
      }
    }
  });
}

const app = express();
const PORT = process.env.PORT || 8080;

// Stripe needs the unparsed body to check the signature, so this route comes before express.json()
app.post("/api/stripe-webhook", express.raw({ type: "application/json", limit: "1mb" }), (req, res) => handleStripeWebhook(req, res));

app.use(express.json());

// Short alert to Telegram, independent of the mailbox. Needs TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.
// Never throws and waits at most 5 seconds, so it cannot hold up an order.
async function notifyTelegram(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text: String(text).slice(0, 3500), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error(`⚠️ Telegram-Alarm abgelehnt (Status ${res.status}).`);
    return res.ok;
  } catch (err) {
    console.error("⚠️ Telegram-Alarm fehlgeschlagen:", err.name);
    return false;
  }
}

// ---- Storage for orders and inquiries -------------------------------------------------------
// DATA_DIR (environment) points to a folder outside the deploy directory, so a new deploy cannot
// wipe the files. Without it the folder "data" next to server.js is used, as before.
function dataDirPath() {
  const dir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, "data");
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// Reads a JSON list. An unreadable file is moved aside (never overwritten), then a new list starts.
function readJsonList(name) {
  const file = path.join(dataDirPath(), name);
  if (!fs.existsSync(file)) return [];
  try {
    const list = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!Array.isArray(list)) throw new Error("keine Liste");
    return list;
  } catch (err) {
    const backup = file.replace(/\.json$/, `.defekt-${Date.now()}.json`);
    fs.renameSync(file, backup);
    console.error(`🚨 ${name} war nicht lesbar (${err.message}). Gesichert als ${path.basename(backup)}, neue Liste begonnen.`);
    return [];
  }
}

// Writes to a temporary file first and swaps it in, so a crash mid-write cannot leave half a file
function writeJsonList(name, list) {
  const file = path.join(dataDirPath(), name);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), "utf8");
  fs.renameSync(tmp, file);
}

// 301 Permanent Redirect Map (SEO Preservation from Sitemap / Legacy URLs)
const REDIRECT_MAP = {
  // Direct technical redirects
  "/sitemapxml": "/sitemap.xml",
  "/llmstxt": "/llms.txt",

  // Aktionsseite: Black Week (bis 30.11.2026) → Weihnachts-Deal
  "/black-week": "/weihnachts-deal",
  "/blackweek": "/weihnachts-deal",
  "/black-deal": "/weihnachts-deal",
  "/black-friday": "/weihnachts-deal",
  "/en/black-week": "/en/christmas-deal",
  "/en/blackweek": "/en/christmas-deal",
  "/en/black-deal": "/en/christmas-deal",
  "/en/black-friday": "/en/christmas-deal",
  "/xmas": "/weihnachts-deal",
  "/weihnachten-deal": "/weihnachts-deal",
  "/en/xmas": "/en/christmas-deal",

  // Core Trust & Author routes
  "/kontakt-fur-personalisierte-songs": "/support",
  "/partner-fuer-songprojekt": "/#kontakt",
  "/faq-seite": "/#faq",
  "/ueber-uns-musikservice": "/autor-dirk-schmetzer",
  "/ueber-uns": "/autor-dirk-schmetzer",
  // Englische Standardpfade, die KI-Agenten erwarten (Startseite verlinkt /about und /terms)
  "/about": "/autor-dirk-schmetzer",
  "/about-us": "/autor-dirk-schmetzer",
  "/terms": "/agb",
  "/terms-and-conditions": "/agb",
  "/contact": "/support",
  "/en/about": "/en/about-dirk-schmetzer",
  "/en/about-us": "/en/about-dirk-schmetzer",
  "/en/contact": "/en/support",
  // Zusammengeführte Artikel (16.10.2026)
  "/geburtstagslied-personalisiert": "/personalisierte-geburtstagslieder",
  "/blog/geburtstagslied-personalisiert": "/personalisierte-geburtstagslieder",
  "/personalisierter-song-erstellen-lassen": "/personalisierte-lieder",
  "/blog/personalisierter-song-erstellen-lassen": "/personalisierte-lieder",

  // Informational Blog Articles
  "/ki-musik-studien-trends-und-was-sie-fur-mymusicmoment24-bedeuten": "/ki-musik-studien-trends",
  "/echt-oder-ki-die-revolution-der-personalisierten-musik-or-mymusicmoment24de": "/ki-musik-revolution",
  "/10-tipps-fur-personalisierte-geschenkideen": "/10-tipps-fuer-personalisierte-geschenke",
  "/was-ist-ki-musik-chancen-und-risiken-fur-content-creator": "/was-ist-ki-musik",
  "/individuelle-hochzeitssongs-mit-ki-so-entsteht-euer-einzigartiger-liebessong": "/individueller-hochzeitssong",
  "/blog-post": "/individueller-hochzeitssong",
  "/ki-musik-blog": "/individueller-hochzeitssong",
  "/blog-geburtstagsgeschenke": "/10-tipps-fuer-personalisierte-geschenke",

  // Showcase & Audio Examples
  "/beispiele-ki-musikvideos": "/#hoerproben",
  "/beispiele-fuer-ki-musik": "/#hoerproben",
  "/ki-musikstile": "/#hoerproben",
  "/musikvergleich-der-jahrzehnte": "/#hoerproben",

  // Transactional & Configurator
  "/generator": "/#konfigurator",
  "/ki-musik-bestellen": "/#konfigurator",
  "/eigene-lieder-erstellen": "/#konfigurator",
  "/musik-selber-erstellen": "/#konfigurator",
  "/musik-ki": "/#konfigurator",
  "/express-zuschlag-lieferung-innerhalb-von-12-std-an-werktagen": "/#konfigurator",

  // Legacy Product & Occasion Redirects to real Landingpages
  "/geburtstagslieder": "/personalisierte-geburtstagslieder",
  "/personalisiertes-geburtstagslied": "/personalisierte-geburtstagslieder",
  "/geburtstagslied": "/personalisierte-geburtstagslieder",
  "/hochzeitslied": "/individuelle-hochzeitsgeschenke",
  "/hochzeitslieder": "/individuelle-hochzeitsgeschenke",
  "/geburtstagssong-bestellen": "/personalisierte-geburtstagslieder",
  "/individuelles-hochzeitslied": "/individuelle-hochzeitsgeschenke",
  "/individuelle-hochzeitssongs": "/individuelle-hochzeitsgeschenke",
  "/b2b-dienstleistungen": "/b2b",
  "/geschenk-gutschein": "/#shop",
  "/individueller-song-kaufen": "/personalisierte-lieder",
  "/musik-services": "/#shop",
  "/personalisiertes-geschenk": "/personalisierte-lieder",
  "/liebeslied-im-duett-2-sprachig-oder-2-stimmen": "/#shop",
  "/dein-partytrack-musikalische-uberraschung": "/#shop",
  "/individuelle-musik-zum-valentinstag-on-demand-kompositionen": "/#shop",
  "/emotionen-verschenken": "/#warum",
  "/kraft-der-musik": "/#warum",
  "/in-gedenken-an-sinnlose-opfer": "/#shop",
  "/niemals-knast-lieder": "/#shop"
};

// Middleware: 301 Redirect Handler
app.use((req, res, next) => {
  const reqPath = req.path;

  // Kurzlink für Google-Bewertungen (302, falls sich der Google-Link einmal ändert)
  if (reqPath === "/bewerten" || reqPath === "/bewertung") {
    return res.redirect(302, "https://g.page/r/CSSesokOK__iEBM/review");
  }

  // Nur eine Domain-Variante: mymusicmoment24.de -> www.mymusicmoment24.de
  if (req.hostname === "mymusicmoment24.de") {
    return res.redirect(301, `https://www.mymusicmoment24.de${req.originalUrl}`);
  }

  // Blogartikel liegen direkt unter /slug (so kennt Google sie), /blog/slug leitet dorthin
  if (reqPath.startsWith("/blog/")) {
    const slug = reqPath.slice("/blog/".length).replace(/\/$/, "");
    if (BLOG_BY_SLUG.has(slug)) return res.redirect(301, `/${slug}`);
  }

  // Check 301 map
  if (REDIRECT_MAP[reqPath]) {
    const target = REDIRECT_MAP[reqPath];
    // Query (z. B. utm-Parameter aus Anzeigen) mitnehmen, außer das Ziel ist ein Sprungziel (#)
    const query = req.originalUrl.slice(req.originalUrl.indexOf(reqPath) + reqPath.length);
    const location = !target.includes("#") && query.startsWith("?") ? target + query : target;
    console.log(`[301 Redirect] ${reqPath} -> ${location}`);
    return res.redirect(301, location);
  }

  // Trailing slash normalization (e.g. /faq/ -> /faq)
  if (reqPath.length > 1 && reqPath.endsWith("/")) {
    const cleanPath = reqPath.slice(0, -1);
    console.log(`[301 Slash Removal] ${reqPath} -> ${cleanPath}`);
    return res.redirect(301, cleanPath);
  }

  next();
});

// Helper to create email transporter
function getMailTransporter() {
  const host = process.env.SMTP_HOST;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const port = Number(process.env.SMTP_PORT) || 465;

  if (host && user && pass) {
    return nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass },
    });
  }
  return null;
}

// ---------------------------------------------------------------------------
// Preise & Zahlungsprüfung: Beträge werden nur hier berechnet, nie aus dem Browser übernommen
// ---------------------------------------------------------------------------

// Rabattcodes: öffentliche Aktionen aus src/lib/pricing.js, zusätzlich optional
// private Codes aus der Umgebung (Hostinger), z. B. DISCOUNT_CODES=freunde10:10,vip20:20
function envDiscountRate(code) {
  const wanted = String(code || "").trim().toLowerCase();
  for (const entry of (process.env.DISCOUNT_CODES || "").split(",")) {
    const [name, percent] = entry.split(":").map((x) => x.trim().toLowerCase());
    if (name && name === wanted) return Math.min(Math.max(Number(percent) || 10, 0), 50) / 100;
  }
  return 0;
}

function discountRateFor(code) {
  return promoRate(code) || envDiscountRate(code);
}

/** Erwarteter Preis für eine Bestellung, nur aus den Bestellmerkmalen berechnet */
function priceForOrder(body = {}) {
  const kind = orderKind({
    category: body.category,
    orderDetails: body.orderDetails,
    isStreaming: body.isStreaming,
  });
  const amount = calculatePrice({
    kind,
    express: Boolean(body.orderDetails?.express),
    certificate: Boolean(body.orderDetails?.pdfLyrics),
    discountRate: discountRateFor(body.discountCode),
  });
  return { kind, amount };
}

function paypalConfig() {
  const clientId = process.env.PAYPAL_CLIENT_ID || process.env.VITE_PAYPAL_CLIENT_ID;
  const secret = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !secret) return null;
  // PAYPAL_MODE ist bei Hostinger hinterlegt ("live" oder "sandbox")
  const mode = String(process.env.PAYPAL_MODE || process.env.PAYPAL_ENV || "live").trim().toLowerCase();
  const base = mode === "sandbox"
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com";
  return { clientId, secret, base };
}

async function paypalRequest(config, method, apiPath, body) {
  const tokenRes = await fetch(`${config.base}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  if (!tokenRes.ok) throw new Error(`PayPal-Anmeldung fehlgeschlagen (${tokenRes.status})`);
  const { access_token: token } = await tokenRes.json();

  const res = await fetch(`${config.base}${apiPath}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`PayPal-Fehler ${res.status}: ${data?.message || data?.name || "unbekannt"}`);
  return data;
}

// Shared Order Processor & Mail Dispatcher
async function processOrderAndSendEmails(orderData) {
  console.log(`\n🎉 [NEUE BESTELLUNG EINGEGANGEN]`);
  console.log(`Transaktion: ${orderData.transactionId || 'Unbekannt'} | Betrag: ${orderData.amount} € via ${orderData.paymentProvider}`);
  console.log(`Kunde: ${orderData.customerName} (${orderData.customerEmail}, Tel: ${orderData.customerPhone || 'Keine'})`);
  console.log(`Song-Details:`, orderData.orderDetails);
  console.log(`Wunschtext: ${orderData.songDetailsText}`);

  const isStreaming = 
    orderData.orderDetails?.occasion === "streaming-release" ||
    orderData.category === "streaming" ||
    (orderData.orderName && orderData.orderName.toLowerCase().includes("streaming"));

  const distroKidArtist = "MyMusicMoment24";
  const songTitle = orderData.orderDetails?.songTitle || orderData.songTitle || (orderData.orderName ? orderData.orderName.replace(/^.*?[:„"]\s*/, "").replace(/[“"]$/, "") : "Persönlicher Song");
  const genre = orderData.orderDetails?.genre || "Pop";
  const songLanguage = orderData.orderDetails?.language || "Deutsch";
  const isExplicit = orderData.orderDetails?.explicitLyrics ? "Ja (Explicit)" : "Nein (Clean)";
  const originalOrder = orderData.orderDetails?.originalOrderNumber || "Keine Angabe";
  const notes = orderData.orderDetails?.notes || orderData.songDetailsText || "Keine besonderen Wünsche";

  // Persist the order. A storage problem must not stop the mails: they are the second record.
  try {
    const orders = readJsonList("orders.json");
    // A payment that is already stored was handled before (page reload, or Stripe webhook plus return page)
    if (orderData.transactionId && orders.some((o) => o.transactionId === orderData.transactionId)) {
      console.log(`ℹ️ Bestellung ${orderData.transactionId} ist bereits gespeichert, keine zweite Verarbeitung.`);
      return { duplicate: true };
    }
    const newOrder = {
      ...orderData,
      isStreaming: Boolean(isStreaming),
      receivedAt: new Date().toISOString(),
      status: "paid",
      distroKid: isStreaming ? {
        artist: distroKidArtist,
        songTitle,
        genre,
        language: songLanguage,
        explicit: isExplicit,
        customerName: orderData.customerName,
        customerEmail: orderData.customerEmail,
        customerPhone: orderData.customerPhone || "",
        originalOrderNumber: originalOrder,
        notes,
        copySnippet: `=== DISTROKID UPLOAD-DATEN ===\nArtist: ${distroKidArtist}\nTitle: ${songTitle}\nGenre: ${genre}\nLanguage: ${songLanguage}\nExplicit: ${isExplicit}\nCustomer: ${orderData.customerName} (${orderData.customerEmail})\nOrder Ref: ${originalOrder}\nNotes: ${notes}\nTxID: ${orderData.transactionId}\n==============================`
      } : null,
    };
    orders.unshift(newOrder);
    writeJsonList("orders.json", orders);
  } catch (storeErr) {
    console.error(`🚨 Bestellung ${orderData.transactionId || "?"} konnte nicht gespeichert werden:`, storeErr.message);
    orderData.storageFailed = true;
  }

  await notifyTelegram([
    `MyMusicMoment24: ${orderData.paymentProvider === "bank_transfer" ? "Bestellung per Überweisung (Zahlung offen)" : "neue bezahlte Bestellung"}`,
    `${isStreaming ? "Streaming-Release" : orderData.category === "gutschein" ? "Gutschein" : "Song"} | ${orderData.amount} € | ${orderData.paymentProvider || "?"}`,
    `Kunde: ${orderData.customerName || "ohne Namen"}`,
    `Vorgang: ${orderData.transactionId || "ohne Nummer"}`,
    orderData.storageFailed ? "ACHTUNG: nicht gespeichert, bitte Mail sichern." : "",
  ].filter(Boolean).join("\n"));

  // Attempt E-Mail Dispatch if SMTP is configured
  const transporter = getMailTransporter();
  if (transporter) {
    const smtpUser = process.env.SMTP_USER || "info@mymusicmoment24.de";
    
    // Recipients for order notifications: both domain email and direct gmail
    const adminRecipients = ["info@mymusicmoment24.de", "dirk.online.services@gmail.com"];
    if (process.env.ADMIN_NOTIFICATION_EMAIL) {
      const customAdmins = process.env.ADMIN_NOTIFICATION_EMAIL.split(",").map(e => e.trim()).filter(Boolean);
      customAdmins.forEach(email => {
        if (!adminRecipients.includes(email)) adminRecipients.push(email);
      });
    }
    
    const isBankTransfer = orderData.paymentProvider === "bank_transfer";
    const isEn = orderData.locale === "en";
    const storageNote = orderData.storageFailed ? "[NICHT GESPEICHERT, nur diese Mail] " : "";

    const extraStoryParts = [];
    if (orderData.orderDetails?.names && !String(orderData.songDetailsText || "").includes(orderData.orderDetails.names)) {
      extraStoryParts.push(`Namen: ${orderData.orderDetails.names}`);
    }
    if (orderData.orderDetails?.story && !String(orderData.songDetailsText || "").includes(orderData.orderDetails.story)) {
      extraStoryParts.push(orderData.orderDetails.story);
    }
    if (orderData.songDetailsText) {
      extraStoryParts.push(orderData.songDetailsText);
    }
    const fullCustomerText = extraStoryParts.join("\n\n").trim() || "Keine zusätzlichen Anmerkungen.";

    // 1. Email to Dirk / Admin
    let adminHtml = "";
    let adminSubject = "";

    if (isStreaming) {
      adminSubject = `🎧 Neuer DistroKid-Upload: „${songTitle}“ (${orderData.amount} €) - ${orderData.customerName}`;
      adminHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 650px; margin: 0 auto; color: #1e293b; background: #ffffff; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
          <div style="background: linear-gradient(135deg, #10b981, #059669); color: #ffffff; padding: 18px 20px; border-radius: 10px; margin-bottom: 20px;">
            <h2 style="margin: 0; font-size: 20px; color: #ffffff;">🎧 Neuer DistroKid Streaming-Auftrag!</h2>
            <p style="margin: 6px 0 0; font-size: 14px; opacity: 0.95;">Spotify, Apple Music, YouTube Music, Amazon & Co. • 4,99 € Festpreis</p>
          </div>

          <p style="font-size: 15px;"><strong>Bestellnummer / TxID:</strong> <code style="background: #f1f5f9; padding: 2px 6px; border-radius: 4px;">${orderData.transactionId}</code></p>
          <p style="font-size: 15px;"><strong>Bezahlter Betrag:</strong> <span style="font-size: 18px; font-weight: bold; color: #059669;">${orderData.amount} €</span> via ${orderData.paymentProvider === 'paypal' ? 'PayPal Express' : 'Kreditkarte / Online-Zahlung (Stripe)'}</p>

          <!-- Prominente DistroKid-Upload-Box -->
          <div style="background: #f0fdf4; border: 2px solid #10b981; border-radius: 10px; padding: 18px; margin: 24px 0;">
            <h3 style="color: #065f46; margin: 0 0 14px; font-size: 16px;">
              🎵 DISTROKID UPLOAD-DATEN (Zum Übertragen in DistroKid):
            </h3>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px; line-height: 1.6;">
              <tr>
                <td style="padding: 6px 0; color: #047857; font-weight: bold; width: 170px;">Artist / Künstlername:</td>
                <td style="padding: 6px 0; font-weight: bold; color: #0f172a; font-size: 15px;">${distroKidArtist}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #047857; font-weight: bold;">Songtitel:</td>
                <td style="padding: 6px 0; font-weight: bold; color: #059669; font-size: 16px;">${songTitle}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #047857; font-weight: bold;">Primary Genre:</td>
                <td style="padding: 6px 0; color: #0f172a;">${genre}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #047857; font-weight: bold;">Track-Sprache:</td>
                <td style="padding: 6px 0; color: #0f172a;">${songLanguage}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #047857; font-weight: bold;">Explizite Lyrics?</td>
                <td style="padding: 6px 0; color: #0f172a;">${isExplicit}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #047857; font-weight: bold;">Kunde (Besteller):</td>
                <td style="padding: 6px 0; color: #0f172a;"><strong>${orderData.customerName || 'Unbekannt'}</strong> (<a href="mailto:${orderData.customerEmail}">${orderData.customerEmail}</a>${orderData.customerPhone ? `, Tel/WhatsApp: ${orderData.customerPhone}` : ''})</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #047857; font-weight: bold;">Ursprungs-Auftrag:</td>
                <td style="padding: 6px 0; color: #0f172a;">${originalOrder}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #047857; font-weight: bold;">Anmerkungen / Cover:</td>
                <td style="padding: 6px 0; color: #0f172a;">${notes}</td>
              </tr>
            </table>

            <div style="margin-top: 16px; background: #ffffff; border: 1px dashed #10b981; border-radius: 8px; padding: 12px;">
              <p style="margin: 0 0 6px; font-size: 12px; font-weight: bold; color: #047857; text-transform: uppercase;">
                📋 Direkt zum Rauskopieren für DistroKid:
              </p>
              <pre style="margin: 0; font-family: monospace; font-size: 13px; color: #0f172a; white-space: pre-wrap; background: #f8fafc; padding: 10px; border-radius: 6px;">Artist: ${distroKidArtist}
Song Title: ${songTitle}
Genre: ${genre}
Language: ${songLanguage}
Explicit: ${isExplicit}
Customer: ${orderData.customerName} (${orderData.customerEmail})
Ref: ${originalOrder}
Notes: ${notes}</pre>
            </div>
          </div>

          <p style="color: #64748b; font-size: 13px;">Dieser Auftrag wurde über die Streaming-Sonderseite gebucht und bezahlt.</p>
        </div>
      `;
    } else if (isBankTransfer) {
      adminSubject = `🏦 Neue Überweisungs-Bestellung (Vorkasse): ${orderData.transactionId} (${orderData.amount} €) - ${orderData.customerName || 'Kunde'}`;
      adminHtml = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
          <h2 style="color: #059669; border-bottom: 2px solid #10b981; padding-bottom: 8px;">🏦 Neue Bestellung per Banküberweisung (Vorkasse)!</h2>
          
          <div style="background: #fef3c7; border: 1px solid #f59e0b; padding: 14px; border-radius: 8px; margin: 15px 0; color: #92400e;">
            <strong>⏳ STATUS: WARTEN AUF GELDEINGANG</strong><br>
            Der Kunde hat per Überweisung bestellt. Die Song-Produktion beginnt erst nach Zahlungseingang auf dem ING DiBa Konto!
          </div>

          <p><strong>Bestellnummer / Verwendungszweck:</strong> <code style="background: #f1f5f9; padding: 3px 8px; border-radius: 4px; font-size: 15px; font-weight: bold;">${orderData.transactionId}</code></p>
          <p><strong>Zu überweisender Betrag:</strong> <span style="font-size: 16px; font-weight: bold; color: #059669;">${orderData.amount} €</span></p>
          <p><strong>Bank:</strong> ING DiBa • IBAN: DE92 5001 0517 5431 9731 25</p>
          
          <h3 style="color: #0f172a; margin-top: 20px;">👤 Kundendaten:</h3>
          <ul style="line-height: 1.6;">
            <li><strong>Name:</strong> ${orderData.customerName || 'Nicht angegeben'}</li>
            <li><strong>E-Mail:</strong> <a href="mailto:${orderData.customerEmail}">${orderData.customerEmail}</a></li>
            <li><strong>WhatsApp / Tel:</strong> ${orderData.customerPhone || 'Nicht angegeben'}</li>
          </ul>

          <h3 style="color: #0f172a; margin-top: 20px;">🎵 Song-Konfiguration:</h3>
          <ul style="line-height: 1.6;">
            <li><strong>Anlass:</strong> ${orderData.orderDetails?.occasion || 'Personalisierter Song'}</li>
            ${orderData.orderDetails?.names ? `<li><strong>Beschenkte Person / Namen:</strong> ${orderData.orderDetails.names}</li>` : ''}
            <li><strong>Genre:</strong> ${orderData.orderDetails?.genre || 'Standard'}</li>
            <li><strong>Stimme:</strong> ${orderData.orderDetails?.voice || 'Duett'}</li>
            ${orderData.orderDetails?.mood ? `<li><strong>Stimmung:</strong> ${orderData.orderDetails.mood}</li>` : ''}
            <li><strong>Sprache:</strong> ${orderData.orderDetails?.language || 'Deutsch'}</li>
            <li><strong>Express-Lieferung (<12h):</strong> ${orderData.orderDetails?.express ? '✅ JA (Express)' : '❌ Nein (Standard)'}</li>
            <li><strong>PDF Songtext-Urkunde:</strong> ${orderData.orderDetails?.pdfLyrics ? '✅ JA' : '❌ Nein'}</li>
          </ul>

          <h3 style="color: #0f172a; margin-top: 20px;">📝 Wunschtext & Details des Kunden:</h3>
          <div style="background: #f1f5f9; padding: 15px; border-radius: 8px; border-left: 4px solid #059669; white-space: pre-wrap;">
  ${fullCustomerText}
          </div>
        </div>
      `;
    } else {
      adminSubject = `🎉 Neuer Song-Auftrag: ${orderData.transactionId} (${orderData.amount} €)`;
      adminHtml = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
          <h2 style="color: #d97706; border-bottom: 2px solid #f59e0b; padding-bottom: 8px;">🎉 Neuer bezahlter Song-Auftrag!</h2>
          <p><strong>Bestellnummer:</strong> ${orderData.transactionId}</p>
          <p><strong>Betrag bezahlt:</strong> ${orderData.amount} € via ${orderData.paymentProvider === 'paypal' ? 'PayPal' : orderData.paymentProvider === 'stripe' ? 'Kreditkarte / Online-Zahlung' : (orderData.paymentProvider || 'Online-Zahlung')}</p>
          
          <h3 style="color: #0f172a; margin-top: 20px;">👤 Kundendaten:</h3>
          <ul style="line-height: 1.6;">
            <li><strong>Name:</strong> ${orderData.customerName || 'Nicht angegeben'}</li>
            <li><strong>E-Mail:</strong> <a href="mailto:${orderData.customerEmail}">${orderData.customerEmail}</a></li>
            <li><strong>WhatsApp / Tel:</strong> ${orderData.customerPhone || 'Nicht angegeben'}</li>
          </ul>

          <h3 style="color: #0f172a; margin-top: 20px;">🎵 Song-Konfiguration:</h3>
          <ul style="line-height: 1.6;">
            <li><strong>Anlass:</strong> ${orderData.orderDetails?.occasion || 'Personalisierter Song'}</li>
            ${orderData.orderDetails?.names ? `<li><strong>Beschenkte Person / Namen:</strong> ${orderData.orderDetails.names}</li>` : ''}
            <li><strong>Genre:</strong> ${orderData.orderDetails?.genre || 'Standard'}</li>
            <li><strong>Stimme:</strong> ${orderData.orderDetails?.voice || 'Duett'}</li>
            ${orderData.orderDetails?.mood ? `<li><strong>Stimmung:</strong> ${orderData.orderDetails.mood}</li>` : ''}
            <li><strong>Sprache:</strong> ${orderData.orderDetails?.language || 'Deutsch'}</li>
            <li><strong>Express-Lieferung (<12h):</strong> ${orderData.orderDetails?.express ? '✅ JA (Express)' : '❌ Nein (Standard)'}</li>
            <li><strong>PDF Songtext-Urkunde:</strong> ${orderData.orderDetails?.pdfLyrics ? '✅ JA' : '❌ Nein'}</li>
          </ul>

          <h3 style="color: #0f172a; margin-top: 20px;">📝 Wunschtext & Details des Kunden:</h3>
          <div style="background: #f1f5f9; padding: 15px; border-radius: 8px; border-left: 4px solid #d97706; white-space: pre-wrap;">
  ${fullCustomerText}
          </div>
        </div>
      `;
    }

    // 2. Email to Customer
    let customerHtml = "";
    let customerSubject = "";

    if (isStreaming) {
      customerSubject = `Bestätigung: Dein Song „${songTitle}“ wird auf Spotify & Co. veröffentlicht! 🎧`;
      customerHtml = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
          <h2 style="color: #059669;">Dein Song kommt auf Spotify & Streaming-Dienste! 🎧</h2>
          <p>Hallo ${orderData.customerName || 'Musikfreund'},</p>
          <p>vielen Dank für deinen Auftrag! Deine Zahlung über <strong>${orderData.amount} €</strong> ist erfolgreich bei mir eingegangen.</p>
          
          <div style="background: #f0fdf4; border: 1px solid #86efac; padding: 16px; border-radius: 10px; margin: 20px 0;">
            <p style="margin: 0 0 8px;"><strong>Songtitel auf Streaming:</strong> ${songTitle}</p>
            <p style="margin: 0 0 8px;"><strong>Künstlerprofil:</strong> MyMusicMoment24</p>
            <p style="margin: 0 0 8px;"><strong>Plattformen:</strong> Spotify, Apple Music, YouTube Music, Amazon Music, Deezer, TikTok & Instagram</p>
            <p style="margin: 0;"><strong>Bestellnummer:</strong> ${orderData.transactionId}</p>
          </div>

          <h3 style="color: #0f172a; margin-top: 24px;">Wie geht es jetzt weiter?</h3>
          <ol style="line-height: 1.7; color: #334155;">
            <li><strong>Cover-Artwork:</strong> Ich erstelle das 3000x3000px Cover für deinen Song.</li>
            <li><strong>DistroKid-Übermittlung:</strong> Dein Song wird mit ISRC-Codes an alle weltweiten Streaming-Plattformen übergeben.</li>
            <li><strong>Freischaltung (ca. 3 bis 7 Tage, je nach DistroKid):</strong> Die Streaming-Dienste (Spotify, Apple etc.) prüfen und aktivieren deinen Titel.</li>
            <li><strong>Dein Link:</strong> Sobald der Song live ist, schicke ich dir deinen Spotify-Link per E-Mail an <strong>${orderData.customerEmail}</strong>!</li>
          </ol>

          <p style="color: #64748b; font-size: 13px; margin-top: 30px;">Herzliche Grüße,<br>Dirk von MyMusicMoment24<br><span style="font-size: 12px;">Fragen? Antworte einfach auf diese Mail oder schreib mir per WhatsApp.</span></p>
        </div>
      `;
    } else if (isBankTransfer) {
      customerSubject = `Deine Song-Bestellung (#${orderData.transactionId}) – Überweisungsdaten (Vorkasse)`;
      customerHtml = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
          <h2 style="color: #059669;">Vielen Dank für deine Song-Bestellung! 🎵</h2>
          <p>Hallo ${orderData.customerName || 'Musikfreund'},</p>
          <p>danke für deine Bestellung. Bitte überweise den Betrag von <strong>${orderData.amount} €</strong> per Banküberweisung an folgende Bankverbindung:</p>
          
          <div style="background: #f0fdf4; border: 2px solid #10b981; padding: 18px; border-radius: 10px; margin: 20px 0;">
            <p style="margin: 0 0 10px; font-weight: bold; color: #065f46; font-size: 15px;">🏦 Bankverbindung für deine Überweisung:</p>
            <p style="margin: 0 0 6px;"><strong>Verwendungszweck (WICHTIG):</strong> <code style="background: #fff; padding: 3px 8px; border-radius: 4px; font-size: 14px; font-weight: bold; color: #047857;">${orderData.transactionId}</code></p>
            <p style="margin: 0 0 6px;"><strong>Zu überweisender Betrag:</strong> <span style="font-size: 15px; font-weight: bold; color: #059669;">${orderData.amount} €</span></p>
            <p style="margin: 0 0 6px;"><strong>Empfänger:</strong> Dirk Schmetzer</p>
            <p style="margin: 0 0 6px;"><strong>Bank:</strong> ING DiBa</p>
            <p style="margin: 0 0 6px;"><strong>IBAN:</strong> <code style="background: #fff; padding: 3px 8px; border-radius: 4px; font-size: 14px; font-weight: bold;">DE92 5001 0517 5431 9731 25</code></p>
            <p style="margin: 0;"><strong>BIC:</strong> INGDDEFFXXX</p>
          </div>

          <div style="background: #fef3c7; border: 1px solid #f59e0b; padding: 14px; border-radius: 8px; margin: 20px 0; font-size: 13px; color: #92400e;">
            ⏳ <strong>Wichtiger Hinweis zum Produktionsstart:</strong><br>
            Die Erstellung deines individuellen Songs beginnt unmittelbar nach Geldeingang auf meinem Konto (in der Regel 1 Werktag).
          </div>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0 0 8px;"><strong>Bestell-Nr:</strong> ${orderData.transactionId}</p>
            <p style="margin: 0 0 8px;"><strong>Bestelltes Produkt:</strong> ${orderData.orderName || 'Persönlicher Song'}</p>
            <p style="margin: 0;"><strong>Zustellung nach Fertigstellung an:</strong> ${orderData.customerEmail} ${orderData.customerPhone ? `& WhatsApp (${orderData.customerPhone})` : ''}</p>
          </div>

          <p>Sobald deine Zahlung eingegangen ist, bekommst du eine kurze Bestätigung, und ich fange mit deinem Song an.</p>
          <p style="color: #64748b; font-size: 13px; margin-top: 30px;">Herzliche Grüße,<br>Dirk von MyMusicMoment24<br><span style="font-size: 12px;">Fragen? Antworte einfach auf diese Mail oder schreib mir per WhatsApp.</span></p>
        </div>
      `;
    } else if (isEn) {
      customerSubject = `Your song order at MyMusicMoment24 (#${orderData.transactionId})`;
      customerHtml = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
          <h2 style="color: #d97706;">Thank you for your order at MyMusicMoment24! 🎵</h2>
          <p>Hi ${orderData.customerName || 'Music Lover'},</p>
          <p>Your payment of <strong>€${orderData.amount}</strong> has been received. I am now starting work on your custom song.</p>
          
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0 0 8px;"><strong>Order ID:</strong> ${orderData.transactionId}</p>
            <p style="margin: 0 0 8px;"><strong>Song:</strong> ${orderData.orderName || 'Custom Song'}</p>
            <p style="margin: 0;"><strong>Delivery to:</strong> ${orderData.customerEmail} ${orderData.customerPhone ? `& WhatsApp (${orderData.customerPhone})` : ''}</p>
          </div>

          <p><strong>What happens next:</strong> First, I will write your custom lyrics based on your story and send you a draft by email for your approval. Once you are happy with the lyrics, I will produce and master your finished MP3 song.</p>
          <p style="color: #64748b; font-size: 13px; margin-top: 30px;">Best regards,<br>Dirk from MyMusicMoment24<br><span style="font-size: 12px;">Questions? Simply reply to this email or message me on WhatsApp.</span></p>
        </div>
      `;
    } else {
      customerSubject = `Deine Song-Bestellung bei MyMusicMoment24 (#${orderData.transactionId})`;
      customerHtml = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
          <h2 style="color: #d97706;">Vielen Dank für deine Bestellung bei MyMusicMoment24! 🎵</h2>
          <p>Hallo ${orderData.customerName || 'Musikfreund'},</p>
          <p>deine Zahlung über <strong>${orderData.amount} €</strong> ist erfolgreich eingegangen. Ich fange jetzt mit deinem persönlichen Song an.</p>
          
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; margin: 20px 0;">
            <p style="margin: 0 0 8px;"><strong>Bestell-Nr:</strong> ${orderData.transactionId}</p>
            <p style="margin: 0 0 8px;"><strong>Song:</strong> ${orderData.orderName || 'Persönlicher Song'}</p>
            <p style="margin: 0;"><strong>Zustellung an:</strong> ${orderData.customerEmail} ${orderData.customerPhone ? `& WhatsApp (${orderData.customerPhone})` : ''}</p>
          </div>

          <p><strong>So geht es weiter:</strong> Ich schreibe nun zuerst deinen individuellen Songtext auf Basis deiner Angaben und schicke ihn dir vorab per E-Mail zur Freigabe. Erst wenn dir der Text gefällt, produziere ich den fertigen Song als MP3-Datei.</p>
          <p style="color: #64748b; font-size: 13px; margin-top: 30px;">Herzliche Grüße,<br>Dirk von MyMusicMoment24<br><span style="font-size: 12px;">Fragen? Antworte einfach auf diese Mail oder schreib mir per WhatsApp.</span></p>
        </div>
      `;
    }

    if (orderData.paymentCheck) {
      adminSubject = `${orderData.paymentCheck.subjectPrefix} ${adminSubject}`;
      adminHtml = `<div style="font-family: sans-serif; max-width: 650px; margin: 0 auto 12px; padding: 14px 18px; border-radius: 10px; background: ${orderData.paymentCheck.color}; color: #1e293b; font-size: 14px;"><strong>${orderData.paymentCheck.title}</strong><br>${orderData.paymentCheck.text}</div>` + adminHtml;
    }

    try {
      await transporter.sendMail({
        from: `"MyMusicMoment24" <${smtpUser}>`,
        to: adminRecipients,
        subject: storageNote + adminSubject,
        html: adminHtml,
      });
      console.log(`✉️ Benachrichtigung an Admin gesendet (${adminRecipients.join(", ")})`);

      if (orderData.customerEmail) {
        await transporter.sendMail({
          from: `"MyMusicMoment24" <${smtpUser}>`,
          to: orderData.customerEmail,
          bcc: "dirk.online.services@gmail.com",
          subject: customerSubject,
          html: customerHtml,
        });
        console.log(`✉️ Bestellbestätigung an Kunde gesendet (${orderData.customerEmail}, BCC: dirk.online.services@gmail.com)`);
      }
    } catch (mailErr) {
      console.error("⚠️ Fehler beim E-Mail-Versand:", mailErr.message);
    }
  } else {
    console.log("ℹ️ Hinweis: SMTP noch nicht konfiguriert (Auftrag sicher in data/orders.json gespeichert).");
  }
}

// 0. B2B & Cooperation Inquiry Endpoint
app.post("/api/b2b-inquiry", async (req, res) => {
  try {
    const { contactName, companyName, email, phone, inquiryType, message } = req.body;

    if (!contactName || !companyName || !email || !message) {
      return res.status(400).json({ success: false, error: "Pflichtfelder fehlen (Name, Firma, E-Mail, Nachricht)." });
    }

    const inquiryData = {
      id: `b2b-${Date.now()}`,
      createdAt: new Date().toISOString(),
      contactName,
      companyName,
      email,
      phone: phone || "Keine Angabe",
      inquiryType: inquiryType || "B2B Kooperation",
      message,
    };

    console.log(`\n💼 [NEUE B2B-KOOPERATIONSANFRAGE EINGEGANGEN]`);
    await notifyTelegram(`MyMusicMoment24: neue B2B-Anfrage\n${companyName} | ${contactName}\n${inquiryType || "B2B Kooperation"}`);
    console.log(`Firma: ${companyName} | Ansprechpartner: ${contactName} | Typ: ${inquiryType}`);
    console.log(`Kontakt: ${email}, Tel: ${phone || 'Keine'}`);

    // Persist in b2b_inquiries.json
    try {
      const inquiries = readJsonList("b2b_inquiries.json");
      inquiries.push(inquiryData);
      writeJsonList("b2b_inquiries.json", inquiries);
    } catch (storeErr) {
      console.error("🚨 B2B-Anfrage konnte nicht gespeichert werden:", storeErr.message);
    }

    // Email dispatch
    const transporter = getMailTransporter();
    if (transporter) {
      const smtpUser = process.env.SMTP_USER || "info@mymusicmoment24.de";
      const adminRecipients = ["info@mymusicmoment24.de", "dirk.online.services@gmail.com"];

      const adminHtml = `
        <div style="font-family: sans-serif; max-width: 650px; margin: 0 auto; color: #1e293b;">
          <div style="background: #1e1b4b; padding: 20px; border-radius: 10px; color: #fff; margin-bottom: 20px;">
            <h2 style="margin: 0; color: #f59e0b;">💼 Neue B2B-Kooperationsanfrage eingegangen!</h2>
            <p style="margin: 5px 0 0; font-size: 14px; color: #cbd5e1;">MyMusicMoment24 • DS Online Services</p>
          </div>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 18px; border-radius: 8px; margin-bottom: 20px;">
            <h3 style="margin: 0 0 12px; color: #334155; font-size: 16px;">Kontaktdaten:</h3>
            <p style="margin: 0 0 6px;"><strong>Ansprechpartner:</strong> ${contactName}</p>
            <p style="margin: 0 0 6px;"><strong>Unternehmen / Agentur:</strong> <span style="color: #4f46e5; font-weight: bold;">${companyName}</span></p>
            <p style="margin: 0 0 6px;"><strong>E-Mail:</strong> <a href="mailto:${email}">${email}</a></p>
            <p style="margin: 0;"><strong>Telefon / WhatsApp:</strong> ${phone || "Nicht angegeben"}</p>
          </div>

          <div style="background: #fefce8; border: 1px solid #fef08a; padding: 18px; border-radius: 8px; margin-bottom: 20px;">
            <h3 style="margin: 0 0 10px; color: #854d0e; font-size: 15px;">Gewünschte Kooperationsart:</h3>
            <p style="margin: 0; font-size: 15px; font-weight: bold; color: #a16207;">${inquiryType}</p>
          </div>

          <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 18px; border-radius: 8px; margin-bottom: 25px;">
            <h3 style="margin: 0 0 10px; color: #334155; font-size: 15px;">Projektbeschreibung & Nachricht:</h3>
            <div style="white-space: pre-wrap; font-size: 14px; line-height: 1.6; color: #1e293b;">${message}</div>
          </div>

          <div style="font-size: 12px; color: #94a3b8; border-top: 1px solid #e2e8f0; pt: 15px;">
            Eingegangen am ${new Date().toLocaleString("de-DE")} • Referenz: ${inquiryData.id}
          </div>
        </div>
      `;

      const customerHtml = `
        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
          <h2 style="color: #f59e0b;">Vielen Dank für Ihre Kooperationsanfrage! 🎵</h2>
          <p>Hallo ${contactName},</p>
          <p>danke für Ihre Anfrage für <strong>${companyName}</strong> zum Thema <em>„${inquiryType}“</em>. Ich habe sie erhalten und melde mich persönlich bei Ihnen.</p>
          <p>Dirk Schmetzer wird Ihre Projektdetails persönlich prüfen und sich innerhalb von <strong>24 Stunden</strong> mit einem passenden Vorschlag bei Ihnen melden.</p>
          
          <div style="background: #f8fafc; border: 1px solid #e2e8f0; padding: 15px; border-radius: 8px; margin: 20px 0; font-size: 13px;">
            <p style="margin: 0 0 6px;"><strong>Ihre Anfrage-Referenz:</strong> ${inquiryData.id}</p>
            <p style="margin: 0 0 6px;"><strong>Kooperationsbereich:</strong> ${inquiryType}</p>
            <p style="margin: 0;"><strong>Direktkontakt bei dringenden Fragen:</strong> WhatsApp 01590 6122744 oder <a href="mailto:info@mymusicmoment24.de">info@mymusicmoment24.de</a></p>
          </div>

          <p style="color: #64748b; font-size: 13px; margin-top: 30px;">
            Herzliche Grüße,<br>
            <strong>Dirk Schmetzer</strong><br>
            MyMusicMoment24 • DS Online Services<br>
            Stuttgart, Deutschland
          </p>
        </div>
      `;

      try {
        await transporter.sendMail({
          from: `"MyMusicMoment24 B2B" <${smtpUser}>`,
          to: adminRecipients,
          subject: `💼 Neue B2B-Kooperationsanfrage: ${companyName} (${contactName})`,
          html: adminHtml,
        });
        console.log(`✉️ B2B-Admin-Benachrichtigung gesendet (${adminRecipients.join(", ")})`);

        await transporter.sendMail({
          from: `"Dirk Schmetzer | MyMusicMoment24" <${smtpUser}>`,
          to: email,
          bcc: "dirk.online.services@gmail.com",
          subject: `Ihre Kooperationsanfrage bei MyMusicMoment24 (${companyName})`,
          html: customerHtml,
        });
        console.log(`✉️ B2B-Bestätigung an Interessent gesendet (${email})`);
      } catch (mailErr) {
        console.error("⚠️ Fehler beim B2B-Mailversand:", mailErr.message);
      }
    }

    res.json({ success: true, message: "Kooperationsanfrage erfolgreich übermittelt." });
  } catch (error) {
    console.error("Fehler bei B2B-Anfrage:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Trauerbegleitung (/trauerbegleitung): pay first (PayPal, Stripe or bank transfer), then we call back.
// Our phone number is deliberately not shown on that page. PayPal uses the MyMusicMoment24 business account.
const TRAUER_PACKAGES = {
  "10": { label: "ca. 10 Minuten", price: 49 },
  "15": { label: "ca. 15 Minuten", price: 59 },
  "20": { label: "ca. 20 Minuten", price: 69 },
};
const TRAUER_BANK = {
  holder: process.env.BANK_HOLDER || "Dirk Schmetzer",
  bank: process.env.BANK_NAME || "ING DiBa",
  iban: process.env.BANK_IBAN || process.env.VITE_BANK_IBAN || "DE92 5001 0517 5431 9731 25",
  bic: process.env.BANK_BIC || "INGDDEFFXXX",
};
const TRAUER_STRIPE_CHUNK = 490; // Stripe metadata values are limited to 500 characters

const TRAUER_FILE = "trauer_bestellungen.json";

function readTrauerOrders() {
  return readJsonList(TRAUER_FILE);
}

function saveTrauerOrder(order) {
  const list = readTrauerOrders();
  list.push(order);
  writeJsonList(TRAUER_FILE, list);
}

// Replaces the order with the same id (used when a pending PayPal order gets paid)
function updateTrauerOrder(order) {
  writeJsonList(TRAUER_FILE, readTrauerOrders().map((o) => (o.id === order.id ? order : o)));
}

const TRAUER_PROVIDER_NAMES = { stripe: "Stripe", paypal: "PayPal" };

// Validates the order form. Returns { order } or { error }.
function parseTrauerOrder(body) {
  const clip = (v, max) => String(v ?? "").trim().slice(0, max);
  const order = {
    name: clip(body.name, 120),
    phone: clip(body.phone, 40),
    email: clip(body.email, 160),
    callTime: clip(body.callTime, 200),
    funeralDate: clip(body.funeralDate, 60),
    message: clip(body.message, 2900),
    packageKey: String(body.package || ""),
  };
  const pkg = TRAUER_PACKAGES[order.packageKey];
  if (!pkg) return { error: "Bitte wählen Sie die Länge der Aufnahme." };
  if (!order.name || !order.phone || !order.email || body.consent !== true) {
    return { error: "Bitte Name, Telefonnummer, E-Mail und Einwilligung angeben." };
  }
  if (!/^[+\d][\d\s()/-]{5,}$/.test(order.phone)) return { error: "Bitte eine gültige Telefonnummer angeben." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(order.email)) return { error: "Bitte eine gültige E-Mail-Adresse angeben." };
  order.packageLabel = pkg.label;
  order.amount = pkg.price.toFixed(2);
  return { order };
}

async function sendTrauerMails(order) {
  await notifyTelegram([
    `MyMusicMoment24: Trauer-Bestellung ${order.paymentStatus === "bezahlt" ? "bezahlt" : "per Überweisung (Zahlung offen)"}`,
    `${order.packageLabel} | ${order.amount} € | ${order.paymentMethod}`,
    `Name: ${order.name} | Trauerfeier: ${order.funeralDate || "ohne Angabe"}`,
    `Rückruf: ${order.callTime || "ohne Angabe"} | Bestellung ${order.id}`,
  ].join("\n"));
  const transporter = getMailTransporter();
  if (!transporter) return;
  const smtpUser = process.env.SMTP_USER || "info@mymusicmoment24.de";
  const e = escapeHtml;
  const paid = order.paymentStatus === "bezahlt";
  const amountText = order.amount.replace(".", ",") + " €";
  const row = (label, value) => `<p style="margin:0 0 6px;"><strong>${label}:</strong> ${value ? e(value) : "–"}</p>`;
  const paymentBox = paid
    ? `<div style="background:#dcfce7;border:1px solid #86efac;padding:12px 16px;border-radius:8px;margin-bottom:16px;"><strong>Bezahlt</strong> per ${TRAUER_PROVIDER_NAMES[order.paymentMethod] || "Online-Zahlung"} (${e(order.transactionId)}). Bitte zur gewünschten Zeit anrufen.</div>`
    : `<div style="background:#fef3c7;border:1px solid #fcd34d;padding:12px 16px;border-radius:8px;margin-bottom:16px;"><strong>Überweisung offen:</strong> ${amountText} mit Verwendungszweck ${e(order.id)}. Erst nach Geldeingang anrufen.</div>`;
  const adminHtml = `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#292524;">
      <h2 style="margin:0 0 16px;">Bestellung Trauerbegleitung</h2>
      ${paymentBox}
      <div style="background:#f5f5f4;border:1px solid #e7e5e4;padding:16px;border-radius:8px;">
        ${row("Name", order.name)}
        ${row("Telefon", order.phone)}
        ${row("Erreichbar", order.callTime)}
        ${row("E-Mail", order.email)}
        ${row("Paket", `${order.packageLabel} (${amountText})`)}
        ${row("Datum der Trauerfeier", order.funeralDate)}
      </div>
      ${order.message ? `<div style="margin-top:16px;white-space:pre-wrap;line-height:1.6;">${e(order.message)}</div>` : ""}
      <p style="margin-top:20px;font-size:12px;color:#a8a29e;">Eingegangen am ${new Date().toLocaleString("de-DE")} · ${e(order.id)}</p>
    </div>`;
  const callLine = `Wir rufen Sie unter ${e(order.phone)} an${order.callTime ? ` (gewünschte Zeit: ${e(order.callTime)})` : ""}.`;
  const customerHtml = paid
    ? `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#292524;line-height:1.6;">
      <p>Guten Tag ${e(order.name)},</p>
      <p>vielen Dank für Ihre Bestellung. Ihre Zahlung über ${amountText} für eine Aufnahme mit ${e(order.packageLabel)} ist eingegangen.</p>
      <p>${callLine} Im Telefonat besprechen wir in Ruhe, was gesagt werden soll und wann Sie die Aufnahme brauchen.</p>
      <p>Falls Sie vorher etwas ergänzen möchten, antworten Sie einfach auf diese E-Mail.</p>
      <p style="margin-top:24px;">Mit herzlichen Grüßen<br>Ihr Team von MyMusicMoment24</p>
      <p style="font-size:12px;color:#a8a29e;">Bestellnummer: ${e(order.id)}</p>
    </div>`
    : `
    <div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#292524;line-height:1.6;">
      <p>Guten Tag ${e(order.name)},</p>
      <p>vielen Dank für Ihre Bestellung einer Aufnahme mit ${e(order.packageLabel)}. Bitte überweisen Sie ${amountText} auf dieses Konto:</p>
      <div style="background:#f5f5f4;border:1px solid #e7e5e4;padding:16px;border-radius:8px;">
        ${row("Empfänger", TRAUER_BANK.holder)}
        ${row("IBAN", TRAUER_BANK.iban)}
        ${row("BIC", TRAUER_BANK.bic)}
        ${row("Bank", TRAUER_BANK.bank)}
        ${row("Betrag", amountText)}
        ${row("Verwendungszweck", order.id)}
      </div>
      <p>Sobald das Geld eingegangen ist, melden wir uns. ${callLine}</p>
      <p>Wenn die Trauerfeier schon sehr bald ist, antworten Sie gern auf diese E-Mail. Dann rufen wir auch vor dem Geldeingang an.</p>
      <p style="margin-top:24px;">Mit herzlichen Grüßen<br>Ihr Team von MyMusicMoment24</p>
    </div>`;
  try {
    await transporter.sendMail({
      from: `"MyMusicMoment24" <${smtpUser}>`,
      to: ["info@mymusicmoment24.de", "dirk.online.services@gmail.com"],
      replyTo: order.email,
      subject: `${paid ? "[BEZAHLT]" : "[ÜBERWEISUNG OFFEN]"} Trauerbegleitung: ${order.name} (${order.packageLabel}, ${amountText})`,
      html: adminHtml,
    });
    await transporter.sendMail({
      from: `"MyMusicMoment24" <${smtpUser}>`,
      to: order.email,
      subject: paid ? "Ihre Bestellung bei MyMusicMoment24" : "Ihre Bestellung bei MyMusicMoment24: Angaben zur Überweisung",
      html: customerHtml,
    });
  } catch (mailErr) {
    console.error("⚠️ Fehler beim Mailversand (Trauerbegleitung):", mailErr.message);
  }
}

// Simple abuse guard: at most "max" requests per hour and IP
const trauerHits = new Map();
function tooManyRequests(hits, req, max) {
  const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60 * 60 * 1000);
  if (recent.length >= max) return true;
  hits.set(ip, [...recent, now]);
  return false;
}

// Order with payment method "stripe" (returns a Checkout URL) or "ueberweisung" (returns bank details)
app.post("/api/trauer-bestellung", async (req, res) => {
  try {
    const body = req.body || {};
    if (body.website) return res.json({ success: true }); // honeypot
    if (tooManyRequests(trauerHits, req, 10)) {
      return res.status(429).json({ success: false, error: "Zu viele Anfragen. Bitte versuchen Sie es später erneut oder schreiben Sie an info@mymusicmoment24.de." });
    }
    const { order, error } = parseTrauerOrder(body);
    if (error) return res.status(400).json({ success: false, error });
    order.id = `TR-${Date.now().toString(36).toUpperCase()}`;
    order.createdAt = new Date().toISOString();

    if (body.paymentMethod === "ueberweisung") {
      order.paymentMethod = "ueberweisung";
      order.paymentStatus = "offen";
      saveTrauerOrder(order);
      console.log(`\n🕯️ [TRAUERBEGLEITUNG ÜBERWEISUNG OFFEN] ${order.id} | ${order.packageLabel}`);
      await sendTrauerMails(order);
      return res.json({ success: true, method: "ueberweisung", orderId: order.id, amount: order.amount, bank: TRAUER_BANK });
    }

    if (body.paymentMethod === "paypal") {
      const config = paypalConfig();
      if (!config) return res.status(503).json({ success: false, error: "PayPal ist gerade nicht verfügbar. Bitte wählen Sie Kreditkarte oder Überweisung." });
      const origin = req.headers.origin || `https://${req.headers.host}`;
      // PayPal appends ?token=<order id>&PayerID=... to these URLs
      const paypalOrder = await paypalRequest(config, "POST", "/v2/checkout/orders", {
        intent: "CAPTURE",
        purchase_units: [{
          reference_id: order.id,
          custom_id: order.id,
          description: `Abschiedsworte für die Trauerfeier, ${order.packageLabel}`.slice(0, 127),
          amount: { currency_code: "EUR", value: order.amount },
        }],
        payment_source: {
          paypal: {
            experience_context: {
              brand_name: "MyMusicMoment24",
              locale: "de-DE",
              shipping_preference: "NO_SHIPPING",
              user_action: "PAY_NOW",
              return_url: `${origin}/trauerbegleitung?trauer_paypal=1`,
              cancel_url: `${origin}/trauerbegleitung?trauer_abbruch=1`,
            },
          },
        },
      });
      const approveUrl = (paypalOrder.links || []).find((l) => l.rel === "payer-action" || l.rel === "approve")?.href;
      if (!approveUrl) throw new Error("PayPal hat keinen Bezahl-Link geliefert.");
      order.paymentMethod = "paypal";
      order.paymentStatus = "paypal-ausstehend";
      order.paypalOrderId = paypalOrder.id;
      saveTrauerOrder(order);
      return res.json({ success: true, method: "paypal", url: approveUrl });
    }

    if (body.paymentMethod !== "stripe") {
      return res.status(400).json({ success: false, error: "Bitte eine Zahlungsart wählen." });
    }
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey) return res.status(503).json({ success: false, error: "Die Kartenzahlung ist gerade nicht verfügbar. Bitte wählen Sie Überweisung." });

    const stripe = new Stripe(stripeKey);
    const origin = req.headers.origin || `https://${req.headers.host}`;
    const metadata = {
      kind: "trauer",
      orderId: order.id,
      name: order.name,
      phone: order.phone,
      callTime: order.callTime,
      funeralDate: order.funeralDate,
      packageKey: order.packageKey,
    };
    for (let i = 0; i * TRAUER_STRIPE_CHUNK < order.message.length; i++) {
      metadata[`message_${i}`] = order.message.slice(i * TRAUER_STRIPE_CHUNK, (i + 1) * TRAUER_STRIPE_CHUNK);
    }
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: order.email,
      line_items: [{
        price_data: {
          currency: "eur",
          product_data: {
            name: `Abschiedsworte für die Trauerfeier, ${order.packageLabel}`,
            description: "Telefonat, Text von einer Trauerrednerin, gesprochen von unserer Sprecherin, mit ruhiger Musik",
          },
          unit_amount: Math.round(Number(order.amount) * 100),
        },
        quantity: 1,
      }],
      metadata,
      success_url: `${origin}/trauerbegleitung?trauer_session={CHECKOUT_SESSION_ID}#rueckruf`,
      cancel_url: `${origin}/trauerbegleitung?trauer_abbruch=1#rueckruf`,
    });
    res.json({ success: true, method: "stripe", url: session.url });
  } catch (error) {
    console.error("Fehler bei Trauer-Bestellung:", error);
    res.status(500).json({ success: false, error: "Die Bestellung konnte nicht gesendet werden." });
  }
});

// Saves a paid Trauer session once and sends the mails. Used by the return page and by the Stripe webhook.
// Check and save run without an await in between, so two calls at the same time cannot both save.
async function recordTrauerStripeSession(session) {
  const m = session.metadata || {};
  if (readTrauerOrders().some((o) => o.transactionId === session.id)) {
    return { order: { id: m.orderId }, already: true };
  }
  const pkg = TRAUER_PACKAGES[m.packageKey] || { label: m.packageKey, price: session.amount_total / 100 };
  const message = Object.keys(m).filter((k) => k.startsWith("message_"))
    .sort((a, b) => Number(a.split("_")[1]) - Number(b.split("_")[1])).map((k) => m[k]).join("");
  const order = {
    id: m.orderId,
    createdAt: new Date().toISOString(),
    name: m.name, phone: m.phone, callTime: m.callTime, funeralDate: m.funeralDate, message,
    email: session.customer_details?.email || session.customer_email || "",
    packageKey: m.packageKey, packageLabel: pkg.label,
    amount: (session.amount_total / 100).toFixed(2),
    paymentMethod: "stripe", paymentStatus: "bezahlt", transactionId: session.id,
  };
  try {
    saveTrauerOrder(order);
  } catch (storeErr) {
    console.error(`🚨 Trauer-Bestellung ${order.id} konnte nicht gespeichert werden:`, storeErr.message);
  }
  console.log(`\n🕯️ [TRAUERBEGLEITUNG BEZAHLT] ${order.id} | ${order.packageLabel}`);
  await sendTrauerMails(order);
  return { order, already: false };
}

// Stripe return: confirm payment once, then save and send mails
const trauerConfirming = new Set();
app.post("/api/trauer-stripe-bestaetigen", async (req, res) => {
  const sid = String(req.body?.sessionId || "");
  if (trauerConfirming.has(sid)) return res.json({ success: true, pending: true });
  trauerConfirming.add(sid);
  try {
    const sessionId = String(req.body?.sessionId || "");
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey || !sessionId.startsWith("cs_")) return res.status(400).json({ success: false });

    const stripe = new Stripe(stripeKey);
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.metadata?.kind !== "trauer" || session.payment_status !== "paid") {
      return res.json({ success: false, status: session.payment_status });
    }
    const { order, already } = await recordTrauerStripeSession(session);
    if (already) return res.json({ success: true, orderId: order.id, already: true });
    res.json({ success: true, orderId: order.id });
  } catch (error) {
    console.error("Fehler bei Trauer-Stripe-Bestätigung:", error);
    res.status(500).json({ success: false });
  } finally {
    trauerConfirming.delete(sid);
  }
});

// PayPal return: capture once, check amount and currency, then mark the saved order as paid and send mails
const trauerPaypalCapturing = new Set();
app.post("/api/trauer-paypal-bestaetigen", async (req, res) => {
  const paypalOrderId = String(req.body?.token || "");
  if (!/^[A-Z0-9]{10,30}$/.test(paypalOrderId)) return res.status(400).json({ success: false });
  if (trauerPaypalCapturing.has(paypalOrderId)) return res.json({ success: true, pending: true });
  trauerPaypalCapturing.add(paypalOrderId);
  try {
    const config = paypalConfig();
    const order = readTrauerOrders().find((o) => o.paypalOrderId === paypalOrderId);
    if (!config || !order) return res.status(404).json({ success: false });
    if (order.paymentStatus === "bezahlt") return res.json({ success: true, orderId: order.id, already: true });

    const capture = await paypalRequest(config, "POST", `/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`);
    const captured = capture?.purchase_units?.[0]?.payments?.captures?.[0];
    if (capture.status !== "COMPLETED" || !captured
        || captured.amount?.currency_code !== "EUR"
        || Number(captured.amount?.value) !== Number(order.amount)) {
      console.error(`⚠️ Trauer-PayPal-Prüfung fehlgeschlagen: ${order.id}, Status ${capture.status}, erhalten ${captured?.amount?.value}, erwartet ${order.amount}`);
      return res.json({ success: false, status: capture.status });
    }
    const paid = { ...order, paymentStatus: "bezahlt", transactionId: captured.id, paidAt: new Date().toISOString() };
    updateTrauerOrder(paid);
    console.log(`\n🕯️ [TRAUERBEGLEITUNG BEZAHLT PER PAYPAL] ${paid.id} | ${paid.packageLabel}`);
    await sendTrauerMails(paid);
    res.json({ success: true, orderId: paid.id });
  } catch (error) {
    console.error("Fehler bei Trauer-PayPal-Bestätigung:", error.message);
    res.status(500).json({ success: false });
  } finally {
    trauerPaypalCapturing.delete(paypalOrderId);
  }
});

// ---------------------------------------------------------------------------
// Widerrufsbutton (§ 356a BGB, seit 19.06.2026): online "Vertrag widerrufen" → "Widerruf bestätigen".
// Stores the declaration and sends an immediate confirmation of receipt (durable medium = e-mail).
// ---------------------------------------------------------------------------
const WITHDRAWAL_PRODUCTS = {
  song: "Persönlicher Song",
  trauer: "Abschiedsworte für die Trauerfeier",
  gutschein: "Geschenkgutschein",
  streaming: "Veröffentlichung auf Spotify & Co.",
  sonstiges: "Sonstiges",
};
const withdrawalHits = new Map(); // ip -> timestamps, simple abuse guard

function saveWithdrawal(entry) {
  const list = readJsonList("widerrufe.json");
  list.push(entry);
  writeJsonList("widerrufe.json", list);
}

app.post("/api/widerruf", async (req, res) => {
  try {
    const body = req.body || {};
    if (body.website) return res.json({ success: true }); // honeypot

    const ip = String(req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    const now = Date.now();
    const recent = (withdrawalHits.get(ip) || []).filter((t) => now - t < 60 * 60 * 1000);
    if (recent.length >= 5) {
      return res.status(429).json({ success: false, error: "Zu viele Anfragen. Bitte versuchen Sie es später erneut oder schreiben Sie an info@mymusicmoment24.de." });
    }
    withdrawalHits.set(ip, [...recent, now]);

    const clip = (v, max) => String(v ?? "").trim().slice(0, max);
    const entry = {
      name: clip(body.name, 120),
      email: clip(body.email, 160),
      orderId: clip(body.orderId, 80),
      orderDate: clip(body.orderDate, 40),
      product: WITHDRAWAL_PRODUCTS[body.product] ? body.product : "sonstiges",
      message: clip(body.message, 2000),
    };
    if (!entry.name || !entry.email) {
      return res.status(400).json({ success: false, error: "Bitte geben Sie Ihren Namen und Ihre E-Mail-Adresse an." });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry.email)) {
      return res.status(400).json({ success: false, error: "Bitte geben Sie eine gültige E-Mail-Adresse an." });
    }
    if (body.confirmed !== true) {
      return res.status(400).json({ success: false, error: "Bitte bestätigen Sie den Widerruf." });
    }
    entry.id = `WR-${now.toString(36).toUpperCase()}`;
    entry.receivedAt = new Date(now).toISOString();
    saveWithdrawal(entry);
    await notifyTelegram(`MyMusicMoment24: Widerruf eingegangen\nBitte die Mail prüfen und den Eingang bestätigen.`);

    const receivedText = new Date(now).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "long", timeStyle: "short" }) + " Uhr";
    const productLabel = WITHDRAWAL_PRODUCTS[entry.product];
    console.log(`\n↩️ [WIDERRUF] ${entry.id} | ${productLabel} | ${entry.orderId || "ohne Bestellnummer"}`);

    let mailSent = false;
    const transporter = getMailTransporter();
    if (transporter) {
      const smtpUser = process.env.SMTP_USER || "info@mymusicmoment24.de";
      const e = escapeHtml;
      const row = (label, value) => `<p style="margin:0 0 6px;"><strong>${label}:</strong> ${value ? e(value) : "–"}</p>`;
      const details = `
        <div style="background:#f5f5f4;border:1px solid #e7e5e4;padding:16px;border-radius:8px;">
          ${row("Name", entry.name)}
          ${row("E-Mail", entry.email)}
          ${row("Bestellung", productLabel)}
          ${row("Bestellnummer", entry.orderId)}
          ${row("Bestelldatum", entry.orderDate)}
          ${row("Eingegangen am", receivedText)}
          ${row("Vorgangsnummer", entry.id)}
        </div>
        ${entry.message ? `<div style="margin-top:16px;white-space:pre-wrap;line-height:1.6;">${e(entry.message)}</div>` : ""}`;
      try {
        await transporter.sendMail({
          from: `"MyMusicMoment24" <${smtpUser}>`,
          to: entry.email,
          subject: `Eingangsbestätigung Ihres Widerrufs (${entry.id})`,
          html: `
          <div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#292524;line-height:1.6;">
            <p>Guten Tag ${e(entry.name)},</p>
            <p>wir bestätigen den Eingang Ihres Widerrufs am ${receivedText}.</p>
            ${details}
            <p style="margin-top:16px;">Wir prüfen Ihren Widerruf und melden uns bei Ihnen. Besteht das Widerrufsrecht, erstatten wir Ihre Zahlung spätestens innerhalb von 14 Tagen über dieselbe Zahlungsart.</p>
            <p>Bei Fragen antworten Sie einfach auf diese E-Mail.</p>
            <p style="margin-top:24px;">Mit freundlichen Grüßen<br>Ihr Team von MyMusicMoment24</p>
            <p style="font-size:12px;color:#a8a29e;">DS Online Services – Dirk Schmetzer · Riedgrasweg 30 · 70599 Stuttgart · info@mymusicmoment24.de</p>
          </div>`,
        });
        mailSent = true;
        await transporter.sendMail({
          from: `"MyMusicMoment24" <${smtpUser}>`,
          to: ["info@mymusicmoment24.de", "dirk.online.services@gmail.com"],
          replyTo: entry.email,
          subject: `[WIDERRUF] ${productLabel}: ${entry.name}${entry.orderId ? ` (${entry.orderId})` : ""}`,
          html: `<div style="font-family:sans-serif;max-width:600px;margin:0 auto;color:#292524;"><h2 style="margin:0 0 16px;">Widerruf eingegangen</h2>${details}<p style="margin-top:16px;">Bestätigung an den Kunden: ${mailSent ? "gesendet" : "nicht gesendet"}.</p></div>`,
        });
      } catch (mailErr) {
        console.error("⚠️ Fehler beim Mailversand (Widerruf):", mailErr.message);
      }
    }

    res.json({ success: true, id: entry.id, receivedAt: entry.receivedAt, mailSent });
  } catch (error) {
    console.error("Fehler beim Widerruf:", error.message);
    res.status(500).json({ success: false, error: "Der Widerruf konnte nicht gespeichert werden. Bitte schreiben Sie uns an info@mymusicmoment24.de." });
  }
});

// 1. Standard / PayPal Order Endpoint
app.post("/api/orders", async (req, res) => {
  try {
    const body = req.body || {};
    const provider = body.paymentProvider;

    // Mit hinterlegtem PayPal-Secret laufen PayPal-Zahlungen nur über /api/paypal/capture-order
    if (provider === "paypal" && paypalConfig()) {
      return res.status(400).json({ success: false, error: "PayPal-Zahlungen werden serverseitig bestätigt." });
    }
    if (provider !== "paypal" && provider !== "bank_transfer") {
      return res.status(400).json({ success: false, error: "Unbekannte Zahlungsart." });
    }

    const { kind, amount } = priceForOrder(body);
    const orderData = {
      ...body,
      category: kind === "song" ? body.category || "song" : kind,
      amount: amount.toFixed(2),
      paymentCheck: provider === "bank_transfer"
        ? {
            subjectPrefix: "[VORKASSE OFFEN]",
            color: "#fef3c7",
            title: "Banküberweisung – Zahlung noch nicht eingegangen",
            text: `Erwarteter Betrag: ${amount.toFixed(2)} €. Erst nach Geldeingang produzieren.`,
          }
        : {
            subjectPrefix: "[⚠️ UNGEPRÜFT]",
            color: "#fee2e2",
            title: "PayPal-Zahlung nicht serverseitig geprüft",
            text: `Bitte im PayPal-Konto kontrollieren, ob ${amount.toFixed(2)} € unter Transaktion ${body.transactionId || "?"} eingegangen sind. Abhilfe: PAYPAL_CLIENT_SECRET bei Hostinger hinterlegen.`,
          },
    };
    await processOrderAndSendEmails(orderData);
    res.json({ success: true, message: "Order recorded successfully", transactionId: orderData.transactionId });
  } catch (error) {
    console.error("Fehler beim Speichern der Bestellung:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Rabattcode prüfen, ohne die gültigen Codes an den Browser zu geben
app.post("/api/validate-discount", (req, res) => {
  const rate = discountRateFor(req.body?.code);
  res.json({ valid: rate > 0, rate });
});

// PayPal: Zahlung mit serverseitig berechnetem Betrag anlegen
app.post("/api/paypal/create-order", async (req, res) => {
  const config = paypalConfig();
  if (!config) return res.status(503).json({ fallback: true });
  try {
    const { amount } = priceForOrder(req.body);
    const order = await paypalRequest(config, "POST", "/v2/checkout/orders", {
      intent: "CAPTURE",
      purchase_units: [
        {
          description: String(req.body?.orderName || "Personalisierter Song").substring(0, 120),
          amount: { currency_code: "EUR", value: amount.toFixed(2) },
        },
      ],
    });
    res.json({ id: order.id });
  } catch (error) {
    console.error("PayPal create-order:", error.message);
    res.status(500).json({ error: "PayPal-Zahlung konnte nicht angelegt werden." });
  }
});

// PayPal: Zahlung bei PayPal abschließen, Betrag prüfen, erst dann Bestellung verbuchen
app.post("/api/paypal/capture-order", async (req, res) => {
  const config = paypalConfig();
  if (!config) return res.status(503).json({ fallback: true });
  try {
    const { orderID, ...body } = req.body || {};
    if (!orderID) return res.status(400).json({ error: "Fehlende PayPal-Order-ID." });

    const capture = await paypalRequest(config, "POST", `/v2/checkout/orders/${encodeURIComponent(orderID)}/capture`);
    const captured = capture?.purchase_units?.[0]?.payments?.captures?.[0];
    const { kind, amount } = priceForOrder(body);

    if (capture.status !== "COMPLETED" || !captured
        || captured.amount?.currency_code !== "EUR"
        || Number(captured.amount?.value) !== amount) {
      console.error(`⚠️ PayPal-Prüfung fehlgeschlagen: Order ${orderID}, Status ${capture.status}, erhalten ${captured?.amount?.value}, erwartet ${amount}`);
      return res.status(400).json({ error: "Zahlung konnte nicht bestätigt werden." });
    }

    const orderData = {
      ...body,
      transactionId: captured.id || orderID,
      paymentProvider: "paypal",
      category: kind === "song" ? body.category || "song" : kind,
      amount: amount.toFixed(2),
      payer: capture.payer,
    };
    // The money is taken at this point. A problem while recording must not look like a failed payment.
    try {
      await processOrderAndSendEmails(orderData);
    } catch (recordErr) {
      console.error(`🚨 PayPal-Zahlung ${orderData.transactionId} eingegangen, Verbuchung fehlgeschlagen:`, recordErr);
    }
    res.json({ success: true, transactionId: orderData.transactionId, amount: orderData.amount });
  } catch (error) {
    console.error("PayPal capture-order:", error.message);
    res.status(500).json({ error: "Zahlung konnte nicht abgeschlossen werden." });
  }
});

// 2. Stripe: Create Checkout Session Endpoint
app.post("/api/create-stripe-checkout", async (req, res) => {
  try {
    const { 
      amount, 
      customerEmail, 
      customerName, 
      customerPhone, 
      songDetailsText, 
      orderDetails, 
      orderName,
      successUrl,
      cancelUrl,
      isStreaming
    } = req.body;

    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey) {
      return res.status(400).json({ error: "Stripe Secret Key ist noch nicht in .env hinterlegt." });
    }

    const stripe = new Stripe(stripeKey);
    const origin = req.headers.origin || "http://localhost:3000";

    const defaultSuccess = `${origin}/?session_id={CHECKOUT_SESSION_ID}&stripe_success=true`;
    const defaultCancel = `${origin}/?stripe_cancel=true`;

    const isStreamingOrder = isStreaming || orderDetails?.occasion === "streaming-release";
    // Betrag nur serverseitig berechnen; "amount" aus dem Browser wird ignoriert
    const { kind, amount: serverAmount } = priceForOrder(req.body);

    const session = await stripe.checkout.sessions.create({
      line_items: [
        {
          price_data: {
            currency: "eur",
            product_data: {
              name: orderName || (isStreamingOrder ? "Spotify & Streaming-Release (MyMusicMoment24)" : "Personalisierter Song"),
              description: isStreamingOrder 
                ? `Release auf Spotify, Apple Music, YouTube Music & Co. unter MyMusicMoment24 (${orderDetails?.songTitle || 'Individueller Titel'})`
                : (orderDetails?.genre ? `${orderDetails.genre} • ${orderDetails.voice || 'Gesang'}` : "Dein individueller Song"),
            },
            unit_amount: Math.round(serverAmount * 100),
          },
          quantity: 1,
        },
      ],
      mode: "payment",
      customer_email: customerEmail,
      metadata: {
        locale: req.body?.locale === "en" ? "en" : "de",
        customerName: customerName || "",
        customerPhone: customerPhone || "",
        songDetailsText: (songDetailsText || "").substring(0, 480),
        names: (orderDetails?.names || "").substring(0, 450),
        story: (orderDetails?.story || "").substring(0, 480),
        mood: (orderDetails?.mood || "").substring(0, 200),
        occasion: orderDetails?.occasion || "",
        genre: orderDetails?.genre || "",
        voice: orderDetails?.voice || "",
        express: orderDetails?.express ? "true" : "false",
        pdfLyrics: orderDetails?.pdfLyrics ? "true" : "false",
        isStreaming: isStreamingOrder ? "true" : "false",
        kind,
        songTitle: (orderDetails?.songTitle || "").substring(0, 200),
        language: orderDetails?.language || "Deutsch",
        explicitLyrics: orderDetails?.explicitLyrics ? "true" : "false",
        originalOrderNumber: (orderDetails?.originalOrderNumber || "").substring(0, 100),
        notes: (orderDetails?.notes || "").substring(0, 300),
        orderName: (orderName || "").substring(0, 200),
      },
      success_url: successUrl || defaultSuccess,
      cancel_url: cancelUrl || defaultCancel,
    });

    res.json({ url: session.url });
  } catch (error) {
    console.error("Fehler bei Stripe Checkout Session:", error);
    res.status(500).json({ error: error.message });
  }
});

// Builds the song order from a paid Checkout session. Used by the return page and by the Stripe webhook.
function songOrderFromStripeSession(session) {
  const metadata = session.metadata || {};
  const isStreamingOrder = metadata.isStreaming === "true" || metadata.occasion === "streaming-release";

  const orderData = {
    transactionId: session.id,
    paymentProvider: "stripe",
    locale: metadata.locale || "de",
    amount: (session.amount_total / 100).toFixed(2),
    customerName: metadata.customerName || session.customer_details?.name || "",
    customerEmail: session.customer_details?.email || session.customer_email || "",
    customerPhone: metadata.customerPhone || "",
    songDetailsText: metadata.songDetailsText || metadata.notes || "",
    category: isStreamingOrder ? "streaming" : metadata.kind === "gutschein" ? "gutschein" : "song",
    orderDetails: {
      occasion: metadata.occasion,
      names: metadata.names || "",
      story: metadata.story || "",
      mood: metadata.mood || "",
      genre: metadata.genre,
      voice: metadata.voice,
      express: metadata.express === "true",
      pdfLyrics: metadata.pdfLyrics === "true",
      songTitle: metadata.songTitle || "",
      language: metadata.language || "Deutsch",
      explicitLyrics: metadata.explicitLyrics === "true",
      originalOrderNumber: metadata.originalOrderNumber || "",
      notes: metadata.notes || "",
    },
    orderName: metadata.orderName || (isStreamingOrder ? `Spotify & Streaming-Release: „${metadata.songTitle || 'Song'}“` : "Personalisierter Song"),
  };
  return orderData;
}

// Stripe calls this itself after every successful payment, also when the customer closes the
// browser before the return page loads. Needs STRIPE_WEBHOOK_SECRET (signing secret of the endpoint).
async function handleStripeWebhook(req, res) {
  const stripeKey = process.env.STRIPE_SECRET_KEY;
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripeKey || !secret) return res.status(503).json({ error: "Webhook nicht eingerichtet." });

  let event;
  try {
    event = new Stripe(stripeKey).webhooks.constructEvent(req.body, req.headers["stripe-signature"], secret);
  } catch (err) {
    console.error("⚠️ Stripe-Webhook: Signatur ungültig:", err.message);
    return res.status(400).json({ error: "Ungültige Signatur." });
  }

  try {
    if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
      const session = event.data.object;
      if (session.payment_status === "paid") {
        if (session.metadata?.kind === "trauer") {
          const { order, already } = await recordTrauerStripeSession(session);
          console.log(`🔔 Stripe-Webhook: Trauer-Bestellung ${order.id} ${already ? "war schon gespeichert" : "gespeichert"}.`);
        } else {
          const result = await processOrderAndSendEmails(songOrderFromStripeSession(session));
          console.log(`🔔 Stripe-Webhook: Bestellung ${session.id} ${result?.duplicate ? "war schon gespeichert" : "verarbeitet"}.`);
        }
      }
    }
    res.json({ received: true });
  } catch (err) {
    // A 500 makes Stripe send the event again later
    console.error("🚨 Stripe-Webhook: Verarbeitung fehlgeschlagen:", err);
    res.status(500).json({ error: "Verarbeitung fehlgeschlagen." });
  }
}

// 3. Stripe: Verify Completed Session on Return
app.post("/api/verify-stripe-session", async (req, res) => {
  try {
    const { sessionId } = req.body;
    const stripeKey = process.env.STRIPE_SECRET_KEY;
    if (!stripeKey || !sessionId) {
      return res.status(400).json({ error: "Fehlende Session-ID oder Stripe Key." });
    }

    const stripe = new Stripe(stripeKey);
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status === "paid") {
      const orderData = songOrderFromStripeSession(session);
      await processOrderAndSendEmails(orderData);
      return res.json({ success: true, order: orderData });
    } else {
      return res.json({ success: false, status: session.payment_status });
    }
  } catch (error) {
    console.error("Fehler beim Verifizieren der Stripe-Session:", error);
    res.status(500).json({ error: error.message });
  }
});

// ---------------------------------------------------------------------------
// MCP server (Streamable HTTP, stateless, read-only) + MCP Server Card (SEP-1649)
// Endpoint: POST /mcp · Card: /.well-known/mcp/server-card.json
// Tools only return information and links. They never order, pay or send mail.
// ---------------------------------------------------------------------------
const PKG_VERSION = JSON.parse(fs.readFileSync(path.join(__dirname, "package.json"), "utf8")).version;
const MCP_PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const MCP_SERVER_INFO = { name: "mymusicmoment24", title: "MyMusicMoment24", version: PKG_VERSION };
const MCP_INSTRUCTIONS =
  "MyMusicMoment24 writes and produces personalized songs (German or English) for weddings, birthdays, anniversaries and more. " +
  "Use get_song_offer for prices and delivery, list_guides for articles, get_order_link to send the user to the configurator. " +
  "Orders and payment are always completed by the user on the website.";

const MCP_TOOLS = [
  {
    name: "get_song_offer",
    title: "Song offer and prices",
    description:
      "Returns the MyMusicMoment24 offer: personalized songs by occasion with prices in EUR, what is included, delivery time, add-ons and contact details.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: () => songOffer(),
  },
  {
    name: "list_guides",
    title: "Guide articles",
    description: "Lists the guide articles on mymusicmoment24.de (song ideas by occasion, AI music) with title, URL and summary.",
    inputSchema: {
      type: "object",
      properties: { language: { type: "string", enum: ["de", "en"], description: "Article language, default de" } },
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: ({ language } = {}) => {
      const lang = language === "en" ? "en" : "de";
      return BLOG_POSTS[lang].map((p) => ({ title: p.title, url: `${SITE}${postUrl(p)}`, description: p.excerpt || p.description || "" }));
    },
  },
  {
    name: "get_order_link",
    title: "Order link for an occasion",
    description:
      "Returns the link to the song configurator with the occasion preselected. The user enters names and story and pays on the website; this tool does not order.",
    inputSchema: {
      type: "object",
      properties: {
        occasion: {
          type: "string",
          enum: OCCASION_IDS,
          description: `Occasion: ${OCCASION_IDS.map((id) => `${id} (${OCCASION_LABELS[id]})`).join(", ")}`,
        },
        language: { type: "string", enum: ["de", "en"], description: "Website language, default de" },
      },
      required: ["occasion"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: ({ occasion, language } = {}) => {
      if (!OCCASION_IDS.includes(occasion)) throw new Error(`Unknown occasion. Use one of: ${OCCASION_IDS.join(", ")}`);
      return { occasion, url: configuratorUrl(occasion, language === "en" ? "en" : "de") };
    },
  },
];

const mcpToolList = () => MCP_TOOLS.map(({ run, ...tool }) => tool);

function setMcpCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id");
}

function mcpHandle(msg) {
  const isRequest = msg && typeof msg === "object" && msg.jsonrpc === "2.0" && typeof msg.method === "string";
  if (!isRequest) return { jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32600, message: "Invalid Request" } };
  if (msg.id === undefined || msg.id === null) return null; // notification, e.g. notifications/initialized
  const ok = (result) => ({ jsonrpc: "2.0", id: msg.id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id: msg.id, error: { code, message } });
  const params = msg.params || {};

  switch (msg.method) {
    case "initialize": {
      const requested = params.protocolVersion;
      return ok({
        protocolVersion: MCP_PROTOCOL_VERSIONS.includes(requested) ? requested : MCP_PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: MCP_SERVER_INFO,
        instructions: MCP_INSTRUCTIONS,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: mcpToolList() });
    case "tools/call": {
      const tool = MCP_TOOLS.find((t) => t.name === params.name);
      if (!tool) return fail(-32602, `Unknown tool: ${params.name}`);
      try {
        const data = tool.run(params.arguments || {});
        return ok({
          content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
          structuredContent: Array.isArray(data) ? { items: data } : data,
          isError: false,
        });
      } catch (err) {
        return ok({ content: [{ type: "text", text: err.message }], isError: true });
      }
    }
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

app.options("/mcp", (req, res) => {
  setMcpCors(res);
  res.sendStatus(204);
});

app.post("/mcp", (req, res) => {
  setMcpCors(res);
  const body = req.body;
  const batch = Array.isArray(body);
  const replies = (batch ? body : [body]).map(mcpHandle).filter(Boolean);
  if (replies.length === 0) return res.sendStatus(202);
  res.json(batch ? replies : replies[0]);
});

// Kein SSE-Stream und keine Sitzungen: GET/DELETE laut Spezifikation mit 405 ablehnen
app.all("/mcp", (req, res) => {
  setMcpCors(res);
  res.setHeader("Allow", "POST, OPTIONS");
  res.status(405).json({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Method not allowed. Use POST." } });
});

// Ungültiges JSON an /mcp als JSON-RPC-Fehler beantworten statt mit einer HTML-Seite
app.use("/mcp", (err, req, res, next) => {
  if (err?.type !== "entity.parse.failed") return next(err);
  setMcpCors(res);
  res.status(400).json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
});

app.get("/.well-known/mcp/server-card.json", (req, res) => {
  setMcpCors(res);
  res.setHeader("Cache-Control", "public, max-age=3600");
  res.json({
    version: "1.0",
    protocolVersion: MCP_PROTOCOL_VERSIONS[0],
    serverInfo: MCP_SERVER_INFO,
    name: MCP_SERVER_INFO.name,
    title: MCP_SERVER_INFO.title,
    description:
      "Read-only MCP server for MyMusicMoment24: personalized songs for weddings, birthdays and other occasions. Offer and prices, guide articles and order links.",
    websiteUrl: `${SITE}/`,
    iconUrl: `${SITE}/images/logo-icon.png`,
    documentationUrl: `${SITE}/llms.txt`,
    endpoint: `${SITE}/mcp`,
    transport: { type: "streamable-http", endpoint: `${SITE}/mcp` },
    capabilities: { tools: { listChanged: false } },
    authentication: { required: false, schemes: [] },
    instructions: MCP_INSTRUCTIONS,
    tools: mcpToolList(),
    contact: { email: CONTACT_EMAIL, url: `${SITE}/support` },
  });
});

// Serve public directory with 30-day cache for media
app.use(express.static(path.join(__dirname, "public"), {
  maxAge: "30d",
  setHeaders: (res, filePath) => {
    if (filePath.endsWith(".html") || filePath.endsWith(".xml")) {
      res.setHeader("Cache-Control", "public, max-age=3600");
    }
  }
}));

// ---------------------------------------------------------------------------
// SEO: pro Adresse eigener Titel, Beschreibung, Canonical und lesbarer Inhalt
// im HTML, damit Google & KI-Suchen die Seite auch ohne JavaScript verstehen.
// Die App ersetzt den Inhalt von #root beim Laden komplett.
// ---------------------------------------------------------------------------

const BLOG_DIR = path.join(__dirname, "content", "blog");

function loadBlogPosts(dir, lang) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith(".md"))
    .map((file) => {
      const { data, content } = matter(fs.readFileSync(path.join(dir, file), "utf8"));
      const slug = data.slug || file.replace(/\.md$/, "");
      // Doppelte H1 am Anfang entfernen (wird separat ausgegeben)
      const body = content.replace(/^\s*#\s+[^\r\n]+\r?\n+/, "");
      return { ...data, slug, lang, key: lang === "en" ? data.deSlug || slug : slug, markdown: body, html: marked.parse(body) };
    });
}

// Deutsche Artikel liegen unter /slug, englische (content/blog/en) unter /en/slug
const BLOG_POSTS = {
  de: loadBlogPosts(BLOG_DIR, "de"),
  en: loadBlogPosts(path.join(BLOG_DIR, "en"), "en"),
};
const BLOG_BY_SLUG = new Map(BLOG_POSTS.de.map((p) => [p.slug, p]));
const BLOG_BY_SLUG_EN = new Map(BLOG_POSTS.en.map((p) => [p.slug, p]));

function escapeHtml(value = "") {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function findBlogPost(cleanPath, lang) {
  if (lang === "en") return BLOG_BY_SLUG_EN.get(cleanPath.replace(/^\/en\//, "")) || null;
  return BLOG_BY_SLUG.get(cleanPath.slice(1)) || null;
}

function postUrl(post) {
  return post.lang === "en" ? `/en/${post.slug}` : `/${post.slug}`;
}

function blogLinksHtml(lang) {
  return BLOG_POSTS[lang]
    .map((p) => `<li><a href="${escapeHtml(postUrl(p))}">${escapeHtml(p.title)}</a></li>`)
    .join("");
}

// Feste Texte der statischen Shells
const CONTACT_EMAIL = "info@mymusicmoment24.de";
const CONTACT_PHONE = "+4915906122744";
const CONTACT_PHONE_LABEL = "+49 1590 6122744";

const SHELL_TEXT = {
  de: {
    guides: "Ratgeber", moreGuides: "Weitere Ratgeber", by: "Von", updated: "Aktualisiert am",
    cta: "Jetzt persönlichen Song gestalten (19,99 €)", home: "Zur Startseite", legal: "Rechtliches",
    legalLinks: [["/about", "Über uns"], ["/support", "Kontakt"], ["/impressum", "Impressum"], ["/datenschutz", "Datenschutzerklärung"], ["/terms", "AGB"], ["/widerruf", "Widerrufsbelehrung"]],
    contact: "Kontakt", otherLang: ["/en", "English version"],
  },
  en: {
    guides: "Guides", moreGuides: "More guides", by: "By", updated: "updated on",
    cta: "Create your personal song now (€19.99)", home: "Back to homepage", legal: "Legal",
    legalLinks: [["/autor-dirk-schmetzer", "About us"], ["/support", "Contact"], ["/impressum", "Legal Notice"], ["/datenschutz", "Privacy Policy"], ["/agb", "Terms and Conditions"], ["/widerruf", "Right of Withdrawal"]],
    contact: "Contact", otherLang: ["/", "Deutsche Version"],
  },
};

// Rechtliche Links auch im statischen HTML (für Crawler ohne JavaScript)
function legalLinksHtml(lang) {
  const t = SHELL_TEXT[lang];
  const items = t.legalLinks
    // /about und /terms sind 301-Kurzpfade (deutsch), nicht übersetzen
    .map(([p, label]) => `<li><a href="${p === "/about" || p === "/terms" ? p : localizePath(p, lang)}">${escapeHtml(label)}</a></li>`)
    .join("");
  return `<nav aria-label="${t.legal}"><ul>${items}</ul></nav>
          <p>${t.contact}: <a href="mailto:${CONTACT_EMAIL}">${CONTACT_EMAIL}</a> · <a href="tel:${CONTACT_PHONE}">${CONTACT_PHONE_LABEL}</a></p>`;
}

// Deklaratives WebMCP-Werkzeug (toolname/tooldescription): öffnet den Konfigurator mit Anlass.
// Steht im statischen HTML, damit Agenten es auch ohne JavaScript finden. Bestellt nichts.
function songOrderFormHtml(lang) {
  const de = lang !== "en";
  const options = OCCASION_IDS
    .map((id) => `<option value="${id}">${escapeHtml((de ? OCCASION_LABELS_DE : OCCASION_LABELS)[id])}</option>`)
    .join("");
  return `<form action="${de ? "/" : "/en"}" method="get" toolname="start_song_order"
            tooldescription="Opens the MyMusicMoment24 song configurator with the chosen occasion preselected. The user then enters genre, names and story and checks out themselves. Does not place an order.">
            <label for="anlass">${de ? "Anlass für deinen Song" : "Occasion for your song"}</label>
            <select id="anlass" name="anlass" required toolparamdescription="Occasion of the song: ${OCCASION_IDS.join(", ")}">${options}</select>
            <button type="submit">${de ? "Song gestalten" : "Create song"}</button>
          </form>`;
}

function renderHomeShell(html, lang = "de") {
  const tr = translations[lang];
  const t = SHELL_TEXT[lang];
  const faq = (tr.faq.items || [])
    .map((item) => `<h3>${escapeHtml(item.q)}</h3><p>${escapeHtml(item.a)}</p>`)
    .join("");
  const occasions = Object.values(tr.home.occasions)
    .map((o) => `<li><strong>${escapeHtml(o.label)}:</strong> ${escapeHtml(o.desc)}</li>`)
    .join("");
  const steps = tr.home.steps
    .map((s) => `<li><strong>${escapeHtml(s.title)}:</strong> ${escapeHtml(s.desc)}</li>`)
    .join("");
  const included = tr.home.priceIncluded.map((i) => `<li>${escapeHtml(i)}</li>`).join("");
  const seoContent = `
        <section class="max-w-3xl mx-auto px-4 pb-16 text-stone-700 space-y-4">
          ${songOrderFormHtml(lang)}
          <h2>${escapeHtml(tr.home.occasionsTitle)}</h2><ul>${occasions}</ul>
          <h2>${escapeHtml(tr.home.stepsTitle)}</h2><ol>${steps}</ol>
          <h2>${escapeHtml(tr.home.priceTitle)}</h2><ul>${included}</ul>
          <h2>${escapeHtml(tr.faq.title)}</h2>${faq}
          <h2>${t.guides}</h2><ul>${blogLinksHtml(lang)}</ul>
          ${legalLinksHtml(lang)}
          <p><a href="${t.otherLang[0]}" hreflang="${lang === "en" ? "de" : "en"}">${t.otherLang[1]}</a></p>
        </section>`;
  html = html.replace("<!--seo-content-->", seoContent);
  if (lang === "en") {
    // Hero der statischen Shell (index.html ist deutsch) durch die englischen Texte ersetzen
    html = html
      .replace(/(<h1[^>]*>)[\s\S]*?(<\/h1>)/, `$1\n              ${escapeHtml(tr.home.heroTitle)} <span class="block text-amber-600">${escapeHtml(tr.home.heroTitleHighlight)}</span>\n            $2`)
      .replace(/(<\/h1>\s*<p[^>]*>)[\s\S]*?(<\/p>)/, `$1${escapeHtml(tr.home.heroText)}$2`)
      .replace('alt="Hörprobe: Hochzeitslied „Für immer Heut!“"', 'alt="Audio sample: wedding song „Für immer Heut!“"');
  }
  return html;
}

function renderBlogShell(html, post) {
  const lang = post.lang;
  const t = SHELL_TEXT[lang];
  const date = post.dateModified || post.date;
  const article = `
      <div class="min-h-screen bg-[#faf8f5] text-stone-900">
        <article class="max-w-3xl mx-auto px-4 py-10 blog-content">
          <p><a href="${localizePath("/", lang)}">MyMusicMoment24</a> › ${t.guides}</p>
          <h1>${escapeHtml(post.title)}</h1>
          ${post.author ? `<p>${t.by} ${escapeHtml(post.author)}${date ? ` · ${t.updated} ${escapeHtml(date)}` : ""}</p>` : ""}
          ${post.html}
          <p><a href="${localizePath("/#konfigurator", lang)}">${t.cta}</a></p>
          <h2>${t.moreGuides}</h2><ul>${blogLinksHtml(lang)}</ul>
          ${legalLinksHtml(lang)}
        </article>
      </div>`;
  return html.replace(/<!--app-shell-start-->[\s\S]*<!--app-shell-end-->/, () => article);
}

// Vorgerenderte React-Seiten (npm run build erzeugt dist-ssr/entry-server.js).
// Wird beim ersten Seitenaufruf geladen und gecacht. KEIN top-level await: Hostinger
// (LiteSpeed lsnode) lädt server.js per require(), das bricht bei top-level await ab.
let ssrRenderPage = null;
let ssrBuildSchema = null;
let ssrLoading = null;
const ssrEntry = path.join(__dirname, "dist-ssr", "entry-server.js");

function loadSsrRenderer() {
  if (!ssrLoading) {
    ssrLoading = fs.existsSync(ssrEntry)
      ? import(pathToFileURL(ssrEntry).href)
          .then((mod) => {
            ssrRenderPage = mod.renderPage;
            ssrBuildSchema = mod.buildSchemaGraph || null;
          })
          .catch((err) => console.error("⚠️ SSR-Bundle konnte nicht geladen werden:", err.message))
      : Promise.resolve();
  }
  return ssrLoading;
}

function renderPageShell(html, meta, internalPath, lang, publicPath) {
  let rendered = null;
  if (ssrRenderPage) {
    try {
      rendered = ssrRenderPage(internalPath, lang, publicPath);
    } catch (err) {
      console.error(`⚠️ Vorrendern von ${publicPath} fehlgeschlagen:`, err.message);
    }
  }
  if (rendered) {
    return html.replace(/<!--app-shell-start-->[\s\S]*<!--app-shell-end-->/, () => rendered);
  }

  const shell = `
      <div class="min-h-screen bg-[#faf8f5] text-stone-900">
        <main class="max-w-3xl mx-auto px-4 py-10">
          <h1>${escapeHtml(meta.title.replace(/\s*\|\s*MyMusicMoment24$/, ""))}</h1>
          <p>${escapeHtml(meta.description)}</p>
          <p><a href="${localizePath("/", lang)}">${SHELL_TEXT[lang].home}</a></p>
        </main>
      </div>`;
  return html.replace(/<!--app-shell-start-->[\s\S]*<!--app-shell-end-->/, () => shell);
}

function setMeta(html, meta, lang = "de") {
  const url = `${SITE_URL}${meta.canonicalPath === "/" ? "/" : meta.canonicalPath}`;
  const image = meta.image.startsWith("http") ? meta.image : `${SITE_URL}${meta.image}`;
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const swaps = [
    [/<html lang="[^"]*">/i, `<html lang="${lang}">`],
    [/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`],
    [/<meta name="description" content="[^"]*"\s*\/?>/i, `<meta name="description" content="${description}" />`],
    [/<link rel="canonical" href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${url}" />${hreflangLinks(meta)}`],
    [/<meta property="og:locale" content="[^"]*"\s*\/?>/i, `<meta property="og:locale" content="${lang === "en" ? "en_US" : "de_DE"}" />`],
    [/<meta property="og:url" content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${url}" />`],
    [/<meta property="og:type" content="[^"]*"\s*\/?>/i, `<meta property="og:type" content="${meta.type}" />`],
    [/<meta property="og:title" content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${title}" />`],
    [/<meta property="og:description" content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${description}" />`],
    [/<meta property="og:image" content="[^"]*"\s*\/?>/i, `<meta property="og:image" content="${image}" />`],
    [/<meta name="twitter:title" content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${title}" />`],
    [/<meta name="twitter:description" content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${description}" />`],
    [/<meta name="twitter:image" content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${image}" />`],
  ];
  for (const [pattern, replacement] of swaps) html = html.replace(pattern, replacement);
  if (meta.noindex) {
    html = html.replace(/<meta name="robots" content="[^"]*"\s*\/?>/i, `<meta name="robots" content="noindex, follow" />`);
  }
  return html;
}

// hreflang-Paare (de, en, x-default = de) für Seiten, die es in beiden Sprachen gibt
function hreflangLinks(meta) {
  if (meta.noindex) return "";
  const de = alternatePath(meta.canonicalPath, "de");
  const en = alternatePath(meta.canonicalPath, "en");
  if (!de || !en) return "";
  return [
    `\n    <link rel="alternate" hreflang="de" href="${SITE_URL}${de}" />`,
    `\n    <link rel="alternate" hreflang="en" href="${SITE_URL}${en}" />`,
    `\n    <link rel="alternate" hreflang="x-default" href="${SITE_URL}${de}" />`,
  ].join("");
}

const STREAMING_PATHS = new Set(["/streaming", "/spotify", "/streaming-release"]);

// Strukturierte Daten (JSON-LD) direkt ins HTML, damit KI-Crawler ohne JavaScript sie lesen.
// Gleiche Daten wie im Browser (SchemaJsonLd.jsx); die App ersetzt das Script per id.
function injectJsonLd(html, { type, blogPost, lang }) {
  if (!ssrBuildSchema) return html;
  let json;
  try {
    json = JSON.stringify(ssrBuildSchema({ type, blogPost, isEn: lang === "en" }));
  } catch (err) {
    console.error("⚠️ JSON-LD konnte nicht erzeugt werden:", err.message);
    return html;
  }
  // "<" escapen, damit Texte das Script-Tag nicht beenden können
  const tag = `<script type="application/ld+json" id="mmm24-json-ld">${json.replace(/</g, "\\u003c")}</script>`;
  return html.replace("</head>", () => `    ${tag}\n  </head>`);
}

// Markdown-Fassung für KI-Agenten (Accept: text/markdown): Startseite und Ratgeber
function homeMarkdown(lang) {
  const tr = translations[lang];
  const t = SHELL_TEXT[lang];
  const abs = (p) => `${SITE_URL}${localizePath(p, lang)}`;
  const lines = [
    `# MyMusicMoment24: ${tr.home.heroTitle} ${tr.home.heroTitleHighlight}`,
    "",
    tr.home.heroText,
    "",
    `## ${tr.home.occasionsTitle}`,
    ...Object.values(tr.home.occasions).map((o) => `- **${o.label}:** ${o.desc}`),
    "",
    `## ${tr.home.stepsTitle}`,
    ...tr.home.steps.map((st, i) => `${i + 1}. **${st.title}:** ${st.desc}`),
    "",
    `## ${tr.home.priceTitle}`,
    ...tr.home.priceIncluded.map((i) => `- ${i}`),
    "",
    `[${t.cta}](${abs("/#konfigurator")})`,
    "",
    `## ${tr.faq.title}`,
    ...(tr.faq.items || []).flatMap((item) => [`### ${item.q}`, item.a, ""]),
    `## ${t.guides}`,
    ...BLOG_POSTS[lang].map((p) => `- [${p.title}](${SITE_URL}${postUrl(p)})`),
    "",
    `## ${t.legal}`,
    ...t.legalLinks.map(([p, label]) => `- [${label}](${abs(p)})`),
    "",
    `${t.contact}: ${CONTACT_EMAIL} · ${CONTACT_PHONE_LABEL}`,
  ];
  return lines.join("\n") + "\n";
}

function blogMarkdown(post) {
  const t = SHELL_TEXT[post.lang];
  const date = post.dateModified || post.date;
  return [
    `# ${post.title}`,
    "",
    post.author ? `${t.by} ${post.author}${date ? ` · ${t.updated} ${date}` : ""}` : "",
    "",
    post.markdown.trim(),
    "",
    `[${t.cta}](${SITE_URL}${localizePath("/#konfigurator", post.lang)})`,
    "",
  ].join("\n");
}

function wantsMarkdown(req) {
  return req.accepts(["text/html", "text/markdown"]) === "text/markdown";
}

function serveHtmlWithCanonical(req, res, htmlPath) {
  if (!fs.existsSync(htmlPath)) {
    return res.status(404).send("Build or index.html not found. Please run 'npm run build' first.");
  }
  let html = fs.readFileSync(htmlPath, "utf8");
  const cleanPath = req.path === "/" ? "/" : req.path.replace(/\/$/, "");
  const lang = langFromPath(cleanPath);
  // Interner (deutscher) Pfad, z. B. /en/privacy → /datenschutz; null = unbekannte /en-Adresse
  const internalPath = toInternalPath(cleanPath);

  const post = findBlogPost(cleanPath, lang);

  // RFC 8288 Link-Header: llms.txt und (wo vorhanden) die Markdown-Fassung
  const hasMarkdown = Boolean(post) || internalPath === "/";
  const links = [`<${SITE_URL}/llms.txt>; rel="describedby"; type="text/plain"`];
  if (hasMarkdown) links.push(`<${SITE_URL}${cleanPath}>; rel="alternate"; type="text/markdown"`);
  res.setHeader("Link", links.join(", "));
  res.vary("Accept");

  if (hasMarkdown && wantsMarkdown(req)) {
    res.setHeader("Cache-Control", "no-cache, must-revalidate");
    res.type("text/markdown; charset=utf-8");
    return res.send(post ? blogMarkdown(post) : homeMarkdown(lang));
  }

  let meta;
  let status = 200;

  if (post) {
    meta = blogPostMeta(post);
    html = renderBlogShell(html, post);
  } else if (internalPath && (meta = staticPageMeta(internalPath, lang))) {
    html = internalPath === "/"
      ? renderHomeShell(html, lang)
      : renderPageShell(html, meta, internalPath, lang, cleanPath);
  } else {
    // Unbekannte Adresse: echte 404 statt Startseite mit Status 200
    status = 404;
    meta = { ...notFoundMeta(lang), image: DEFAULT_IMAGE, canonicalPath: cleanPath, type: "website", noindex: true };
    html = renderHomeShell(html, lang);
  }

  html = setMeta(html, meta, lang);
  if (status === 200) {
    const schemaType = post ? "blog" : internalPath === "/" ? "home" : STREAMING_PATHS.has(internalPath) ? "streaming" : "page";
    html = injectJsonLd(html, { type: schemaType, blogPost: post || null, lang });
  }
  res.setHeader("Cache-Control", "no-cache, must-revalidate");
  res.status(status).send(html);
}

// Check if dist folder exists (production build)
const distDir = path.join(__dirname, "dist");
if (fs.existsSync(distDir)) {
  // Static hashed assets (/assets/...) cached for 1 year immutable
  app.use("/assets", express.static(path.join(distDir, "assets"), {
    maxAge: "1y",
    immutable: true
  }));
  app.use(express.static(distDir, {
    index: false,
    maxAge: "30d"
  }));
  app.get("*", async (req, res) => {
    await loadSsrRenderer();
    serveHtmlWithCanonical(req, res, path.join(distDir, "index.html"));
  });
} else {
  // In development / preview without dist build
  app.get("*", async (req, res) => {
    await loadSsrRenderer();
    serveHtmlWithCanonical(req, res, path.join(__dirname, "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`\n🎵 MyMusicMoment24 Server läuft auf http://localhost:${PORT}`);
  console.log(`📑 301-Redirect-Map aktiv (${Object.keys(REDIRECT_MAP).length} Routen konfiguriert)`);
});
