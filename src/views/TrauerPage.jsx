/**
 * DRAFT (not public): spoken farewell words for funerals ("Trauerbegleitung").
 * Not linked anywhere, noindex (pageMeta.js), not in sitemap/llms.txt.
 * Pay first (PayPal, Stripe or bank transfer, /api/trauer-bestellung), then we call. Each payment option shows a step-by-step guide.
 * No phone number of ours on this page: people request a callback instead.
 * One female speaker records every text. Candle image: /images/trauer-kerze.jpg (made in Canva).
 */
import { useEffect, useState } from "react";
import { ArrowLeft, Mic, Phone, PenLine, Headphones, Music2, Feather, Check, ChevronDown, Mail, CheckCircle2, BookOpen, ExternalLink, CreditCard, Landmark, Wallet, ShieldCheck } from "lucide-react";

import PaymentBadges, { PayPalBadge, VisaBadge, MastercardBadge, ApplePayBadge, GooglePayBadge, KlarnaBadge, SepaBadge } from "../components/PaymentBadges";
import SiteFooter from "../components/SiteFooter";

const CONTACT_EMAIL = "info@mymusicmoment24.de";

// Audiobooks of our sister project Flow der Stille (same female speaker family of offers)
const AUDIOBOOKS = [
  {
    title: "Der Tag, an dem der Schmetterling erwachte",
    part: "Teil 1",
    text: "Ein Hörbuch über Übergang, Loslassen und Hoffnung. Für die Zeit, in der sich das Leben verändert.",
    url: "https://flow-der-stille.de/hoerbuch/schmetterling",
  },
  {
    title: "Wo die Seele den Wind berührt",
    part: "Teil 2 · für die Trauer",
    text: "Sanfte Trauerbegleitung mit einer geführten Meditation. Das erste Kapitel können Sie kostenlos anhören.",
    url: "https://flow-der-stille.de/hoerbuch/wo-die-seele-den-wind-beruehrt",
  },
];

// Small, calm flags for the service area (Germany, Austria, Switzerland)
function Flag({ country }) {
  const common = "h-3 rounded-[2px] ring-1 ring-stone-300/70 shrink-0";
  if (country === "ch") {
    return (
      <svg viewBox="0 0 32 32" className={`w-3 ${common}`} aria-hidden="true">
        <rect width="32" height="32" fill="#D52B1E" />
        <rect x="13" y="6" width="6" height="20" fill="#fff" />
        <rect x="6" y="13" width="20" height="6" fill="#fff" />
      </svg>
    );
  }
  const stripes = country === "de" ? ["#000", "#DD0000", "#FFCE00"] : ["#C8102E", "#fff", "#C8102E"];
  return (
    <svg viewBox="0 0 30 18" className={`w-[18px] ${common}`} aria-hidden="true">
      {stripes.map((c, i) => <rect key={i} y={i * 6} width="30" height="6" fill={c} />)}
    </svg>
  );
}

function ServiceArea({ className = "" }) {
  return (
    <p className={`inline-flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-stone-600 ${className}`}>
      {[["de", "Deutschland"], ["at", "Österreich"], ["ch", "Schweiz"]].map(([code, name]) => (
        <span key={code} className="inline-flex items-center gap-1.5">
          <Flag country={code} />
          {name}
        </span>
      ))}
    </p>
  );
}

// Quiet image for the process column: a voice line fading into music
function VoiceVisual() {
  const bars = [6, 10, 16, 24, 18, 30, 22, 36, 28, 40, 26, 34, 20, 30, 16, 24, 12, 18, 10, 14, 8, 10, 6, 8];
  return (
    <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-stone-800 via-stone-900 to-stone-950 p-7 text-stone-100 shadow-xl">
      <div className="absolute -top-16 -right-10 h-48 w-48 rounded-full bg-amber-200/15 blur-3xl" aria-hidden="true" />
      <svg viewBox="0 0 240 60" className="relative w-full h-16" aria-hidden="true">
        {bars.map((h, i) => (
          <rect key={i} x={i * 10 + 2} y={30 - h / 2} width="4" height={h} rx="2" fill="#f5e6c8" opacity={0.35 + (i < 12 ? i / 24 : (24 - i) / 24)} />
        ))}
      </svg>
      <p className="relative mt-5 font-serif text-xl leading-snug">Ihre Erinnerungen. Eine ruhige Stimme, die sie trägt.</p>
      <p className="relative mt-2 text-sm text-stone-400">Gesprochen von einer echten Frauenstimme, unterlegt mit ruhiger Musik.</p>
    </div>
  );
}

const DELIVERABLES = [
  "MP3-Datei per E-Mail",
  "Auf Wunsch als WAV-Datei in Studioqualität",
  "Passend für Handy, Lautsprecherbox oder die Anlage des Bestatters",
];

// Candle photo (Canva, 1080x1440)
function CandleVisual() {
  return (
    <div className="mx-auto w-full max-w-sm aspect-[3/4] rounded-3xl overflow-hidden bg-stone-800 shadow-xl">
      <img
        src="/images/trauer-kerze.jpg"
        alt="Brennende weiße Kerze mit Eukalyptuszweig und Blütenblättern auf einem Holztisch"
        width="1080"
        height="1440"
        fetchpriority="high"
        className="h-full w-full object-cover"
      />
    </div>
  );
}

const PACKAGES = [
  { minutes: 10, price: "49 €", note: "Für eine kurze Würdigung oder einen Abschiedsgruß" },
  { minutes: 15, price: "59 €", note: "Raum für Lebensweg, Erinnerungen und Dank", featured: true },
  { minutes: 20, price: "69 €", note: "Für eine ausführliche Rede mit mehreren Lebensstationen" },
];

// Payment options with a short step-by-step guide each, so people know what happens before they click
const PAYMENT_OPTIONS = [
  {
    value: "paypal",
    icon: Wallet,
    title: "PayPal",
    text: "Bezahlen über Ihr PayPal-Konto. Wir rufen Sie danach zur gewünschten Zeit an.",
    button: "Weiter zu PayPal",
    steps: [
      "Sie klicken unten auf „Weiter zu PayPal“. Es öffnet sich die Seite von PayPal. Die Adresse im Browser beginnt mit paypal.com.",
      "Sie melden sich bei PayPal an. Haben Sie kein PayPal-Konto, bietet PayPal meist an, als Gast mit Karte zu bezahlen.",
      "Sie sehen als Empfänger „MyMusicMoment24“ und den Betrag Ihres Pakets. Erst mit „Jetzt zahlen“ wird bezahlt.",
      "PayPal führt Sie automatisch hierher zurück. Sie sehen die Bestätigung und bekommen eine E-Mail. Wir rufen Sie zur gewünschten Zeit an.",
    ],
    note: "Ihre PayPal- und Kontodaten sehen wir nicht. Sie gehen nur an PayPal. Sie sind durch den PayPal-Käuferschutz abgesichert.",
  },
  {
    value: "stripe",
    icon: CreditCard,
    title: "Kreditkarte & Online-Zahlung",
    text: "Sicher über Stripe, auch mit Apple Pay, Google Pay, Klarna und weiteren Zahlarten aus Ihrem Land. Wir rufen Sie danach zur gewünschten Zeit an.",
    button: "Weiter zur Zahlung",
    steps: [
      "Sie klicken unten auf „Weiter zur Zahlung“. Es öffnet sich die sichere Bezahlseite unseres Zahlungsdienstes Stripe (checkout.stripe.com).",
      "Sie geben Ihre Karte ein. Bietet Ihr Gerät Apple Pay oder Google Pay an, können Sie auch damit bezahlen.",
      "Sie prüfen den Betrag und klicken auf „Bezahlen“. Je nach Bank bestätigen Sie die Zahlung kurz in Ihrer Banking-App.",
      "Sie kommen automatisch hierher zurück, sehen die Bestätigung und bekommen eine E-Mail. Wir rufen Sie zur gewünschten Zeit an.",
    ],
    note: "Ihre Kartendaten sehen wir nicht. Sie gehen verschlüsselt direkt an Stripe.",
  },
  {
    value: "ueberweisung",
    icon: Landmark,
    title: "Überweisung",
    text: "Sie bekommen die Bankdaten sofort. Wir rufen nach dem Geldeingang an.",
    button: "Zahlungspflichtig bestellen",
    steps: [
      "Sie klicken unten auf „Zahlungspflichtig bestellen“.",
      "Sie sehen sofort unsere Bankdaten und Ihre Bestellnummer. Beides bekommen Sie auch per E-Mail.",
      "Sie überweisen den Betrag und geben die Bestellnummer als Verwendungszweck an.",
      "Sobald das Geld da ist, meist nach ein bis zwei Werktagen, rufen wir Sie an.",
    ],
    note: "Ist die Trauerfeier sehr bald, antworten Sie auf unsere E-Mail. Dann rufen wir auch vor dem Geldeingang an.",
  },
];

const PAYMENT_LOGOS = {
  paypal: [PayPalBadge],
  stripe: [VisaBadge, MastercardBadge, ApplePayBadge, GooglePayBadge, KlarnaBadge],
  ueberweisung: [SepaBadge],
};
// Short strip under the order button; the footer shows every method
const TRAUER_PAYMENT_LOGOS = [PayPalBadge, VisaBadge, MastercardBadge, ApplePayBadge, GooglePayBadge, KlarnaBadge, SepaBadge];

const STEPS = [
  {
    icon: Feather,
    title: "Länge wählen und bestellen",
    text: "Sie wählen, wie lang die Aufnahme werden soll, bezahlen per PayPal, Karte oder Überweisung und sagen uns, wann wir Sie anrufen dürfen.",
  },
  {
    icon: Phone,
    title: "Persönliches Telefonat",
    text: "In einem ruhigen Gespräch erzählen Sie von dem Menschen, den Sie verabschieden. Gemeinsam legen wir fest, was gesagt werden soll. Wenn Sie schon einen eigenen Text haben, besprechen wir diesen.",
  },
  {
    icon: PenLine,
    title: "Der Text zur Ansicht",
    text: "Eine ausgebildete Trauerrednerin schreibt aus Ihren Erzählungen den Text. Sie lesen ihn in Ruhe und sagen uns, was geändert werden soll.",
  },
  {
    icon: Mic,
    title: "Eingesprochen von einer Sprecherin",
    text: "Wenn der Text für Sie stimmt, spricht ihn unsere Sprecherin ein. Sie hören sich die Aufnahme an, bevor es weitergeht.",
  },
  {
    icon: Music2,
    title: "Mit Musik hinterlegt",
    text: "Zum Schluss legen wir die Aufnahme auf ruhige Musik nach Ihrem Wunsch. Sie erhalten die fertige Datei, die bei der Trauerfeier abgespielt werden kann.",
  },
];

const OCCASIONS = [
  "Bei der Urnenbeisetzung, wenn es keine große Trauerfeier gibt und trotzdem ein paar Worte gesagt werden sollen",
  "Bei einer kleinen Trauerfeier am Sarg oder einer Abschiednahme im engsten Familienkreis",
  "Bei einer Baumbestattung, Seebestattung oder Gedenkfeier ohne Trauerredner vor Ort",
  "Wenn niemand aus der Familie selbst sprechen kann oder möchte",
  "Für Angehörige, die nicht anreisen können, als Gruß zum Abspielen",
  "Als Erinnerung, die Sie später noch einmal anhören können",
];

const FAQ = [
  {
    q: "Was ist, wenn die Aufnahme etwas länger oder kürzer wird?",
    a: "Die Minuten sind ein Richtwert. Eine Aufnahme mit ca. 10 Minuten kann auch 9 oder knapp 11 Minuten dauern, je nachdem, wie viel Sie uns erzählen. Sie zahlen immer den Festpreis Ihres Pakets, auch wenn es etwas länger wird. Merken wir im Telefonat, dass Sie deutlich mehr erzählen möchten, als in Ihr Paket passt, sagen wir es Ihnen vorher. Ob Sie dann eine andere Länge wählen, entscheiden Sie.",
  },
  {
    q: "Wann und wie bezahle ich?",
    a: "Bei der Bestellung, per PayPal, Kreditkarte (auch Apple Pay und Google Pay) oder Überweisung. Danach rufen wir Sie zur gewünschten Zeit an. Bei Überweisung melden wir uns nach dem Geldeingang. Ist die Trauerfeier sehr bald, antworten Sie auf unsere E-Mail, dann rufen wir früher an.",
  },
  {
    q: "Wird der Text wirklich von einem Menschen gesprochen?",
    a: "Ja. Jede Aufnahme spricht unsere Sprecherin ein. Wir verwenden keine KI-Stimme.",
  },
  {
    q: "Wer spricht den Text ein?",
    a: "Unsere Sprecherin. Alle Aufnahmen spricht dieselbe Frau ein, mit ruhiger und warmer Stimme. Eine männliche Stimme bieten wir nicht an.",
  },
  {
    q: "Passt die Aufnahme auch zu einer Urnenbeisetzung?",
    a: "Ja. Gerade bei einer Urnenbeisetzung gibt es oft keine große Trauerfeier und keinen Redner. Die Aufnahme lässt sich am Grab über eine kleine Lautsprecherbox abspielen, in der Trauerhalle über die Anlage des Bestatters.",
  },
  {
    q: "Kann die Aufnahme bei einer Trauerfeier am Sarg abgespielt werden?",
    a: "Ja. Geben Sie die Datei vorab dem Bestatter oder der Friedhofsverwaltung. Sie wird dann wie Musik über die Anlage abgespielt.",
  },
  {
    q: "Wer schreibt den Text?",
    a: "Eine ausgebildete Trauerrednerin. Grundlage ist das Telefonat mit Ihnen. Sie bekommen den Text vorab zu lesen und können Änderungen wünschen.",
  },
  {
    q: "Kann ich meinen eigenen Text einsprechen lassen?",
    a: "Ja. Schicken Sie uns Ihren Text oder bringen Sie ihn mit ins Telefonat. Auf Wunsch geht die Trauerrednerin ihn mit Ihnen durch.",
  },
  {
    q: "Wie schnell ist die Aufnahme fertig?",
    a: "Sagen Sie uns im Telefonat, wann die Trauerfeier stattfindet. Wir richten uns nach Ihrem Termin.",
  },
  {
    q: "Welche Musik wird verwendet?",
    a: "Ruhige Musik, die zu Ihren Wünschen passt, zum Beispiel Klavier, Streicher oder Gitarre. Was Ihnen wichtig ist, besprechen wir im Telefonat.",
  },
  {
    q: "Wie erhalte ich die Aufnahme?",
    a: "Als MP3-Datei per E-Mail. Auf Wunsch bekommen Sie sie auch als WAV-Datei in Studioqualität, zum Beispiel wenn der Bestatter das wünscht. Sie können die Datei dem Bestatter geben oder bei der Feier selbst abspielen.",
  },
  {
    q: "Bieten Sie das auch in Österreich und der Schweiz an?",
    a: "Ja. Wir begleiten Familien in Deutschland, Österreich und der Schweiz. Das Telefonat, der Text und die Aufnahme sind auf Deutsch. Bezahlt wird in Euro, aus der Schweiz am einfachsten per Karte oder PayPal.",
  },
];

export default function TrauerPage({ onBackToHome }) {
  const [openFaq, setOpenFaq] = useState(0);
  const [form, setForm] = useState({
    name: "", phone: "", callTime: "", email: "", package: "", paymentMethod: "paypal", funeralDate: "", message: "", consent: false, website: "",
  });
  const [status, setStatus] = useState({ state: "idle", error: "" });
  const selected = PACKAGES.find((p) => String(p.minutes) === form.package);
  const payment = PAYMENT_OPTIONS.find((p) => p.value === form.paymentMethod);

  // Return from Stripe Checkout or PayPal: confirm payment, or show that it was cancelled
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("trauer_session");
    const paypalToken = params.get("trauer_paypal") ? params.get("token") : null;
    const cancelled = params.get("trauer_abbruch");
    if (!sessionId && !paypalToken && !cancelled) return;
    window.history.replaceState(null, "", "/trauerbegleitung#rueckruf");
    const scroll = () => setTimeout(() => document.getElementById("rueckruf")?.scrollIntoView({ behavior: "smooth" }), 100);
    if (cancelled) {
      setStatus({ state: "error", error: "Die Zahlung wurde abgebrochen. Es wurde nichts abgebucht. Sie können es erneut versuchen oder eine andere Zahlungsart wählen." });
      scroll();
      return;
    }
    setStatus({ state: "confirming", error: "" });
    scroll();
    fetch(paypalToken ? "/api/trauer-paypal-bestaetigen" : "/api/trauer-stripe-bestaetigen", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(paypalToken ? { token: paypalToken } : { sessionId }),
    })
      .then((r) => r.json())
      .then((data) => {
        if (data.success) setStatus({ state: "paid", error: "", orderId: data.orderId });
        else setStatus({ state: "error", error: "Wir konnten die Zahlung noch nicht bestätigen. Bitte schreiben Sie uns kurz, wir prüfen das sofort." });
      })
      .catch(() => setStatus({ state: "error", error: "Wir konnten die Zahlung noch nicht bestätigen. Bitte schreiben Sie uns kurz, wir prüfen das sofort." }));
  }, []);

  const update = (field) => (e) =>
    setForm((prev) => ({ ...prev, [field]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const choosePackage = (minutes) => (e) => {
    e.preventDefault();
    setForm((prev) => ({ ...prev, package: String(minutes) }));
    document.getElementById("rueckruf")?.scrollIntoView({ behavior: "smooth" });
  };

  const submit = async (e) => {
    e.preventDefault();
    setStatus({ state: "sending", error: "" });
    try {
      const res = await fetch("/api/trauer-bestellung", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || "Die Bestellung konnte nicht gesendet werden.");
      if ((data.method === "stripe" || data.method === "paypal") && data.url) {
        window.location.href = data.url;
        return;
      }
      setStatus({ state: "bank", error: "", orderId: data.orderId, amount: data.amount, bank: data.bank });
    } catch (err) {
      setStatus({ state: "error", error: err.message });
    }
  };

  const inputClass =
    "mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-stone-900 placeholder:text-stone-400 focus:border-stone-600 focus:outline-none focus:ring-2 focus:ring-stone-200";

  return (
    <div className="min-h-screen bg-[#f7f5f1] text-stone-800">
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <button
            onClick={onBackToHome}
            className="flex items-center gap-2 text-xs sm:text-sm text-stone-500 hover:text-stone-900 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Zur Startseite</span>
          </button>
          <button onClick={onBackToHome} className="flex items-center gap-2.5 text-sm font-bold text-stone-900">
            <img src="/images/logo-icon.png" alt="MyMusicMoment24 Logo" className="w-8 h-8 object-contain" width="32" height="32" />
            <span>MyMusicMoment<span className="text-amber-500">24</span></span>
          </button>
          <a href="#rueckruf" className="hidden sm:flex items-center gap-2 text-sm text-stone-600 hover:text-stone-900">
            <Phone className="w-4 h-4" />
            <span>Bestellen</span>
          </a>
        </div>
      </header>

      {/* Hero */}
      <section className="max-w-5xl mx-auto px-4 pt-12 pb-14 grid lg:grid-cols-[1.2fr_1fr] gap-10 items-center">
        <div className="text-center lg:text-left">
        <p className="text-xs uppercase tracking-[0.2em] text-stone-500">Trauerbegleitung</p>
        <ServiceArea className="mt-2 mb-5" />
        <h1 className="font-serif text-4xl sm:text-5xl text-stone-900 leading-tight">
          Abschiedsworte für die Trauerfeier
        </h1>
        <p className="mt-6 text-lg text-stone-600 leading-relaxed">
          Eine ausgebildete Trauerrednerin schreibt mit Ihnen eine persönliche Trauerrede über den Menschen, den Sie
          verabschieden. Unsere Sprecherin spricht sie ein, wir hinterlegen sie mit ruhiger Musik, und Sie erhalten
          eine Aufnahme für die Trauerfeier, die Urnenbeisetzung oder den Abschied am Sarg.
        </p>
        <div className="mt-8 inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-4 py-2 text-sm text-stone-700">
          <Mic className="w-4 h-4 text-stone-500" />
          <span>Eingesprochen von einer echten Frauenstimme, keine KI-Stimme</span>
        </div>
        <div className="mt-10 flex flex-col sm:flex-row gap-3 justify-center lg:justify-start">
          <a href="#pakete" className="rounded-full bg-stone-900 px-7 py-3.5 text-white font-semibold hover:bg-stone-700 transition">
            Länge und Preis wählen
          </a>
          <a href="#rueckruf" className="rounded-full border border-stone-300 bg-white px-7 py-3.5 font-semibold text-stone-800 hover:border-stone-500 transition">
            Bestellen
          </a>
        </div>
        </div>
        <CandleVisual />
      </section>

      {/* Three promises */}
      <section className="max-w-5xl mx-auto px-4 pb-16 grid sm:grid-cols-3 gap-4">
        {[
          { icon: Phone, title: "Ein persönliches Gespräch", text: "Wir rufen Sie zu einer Zeit an, die Ihnen passt, und hören zu. Was gesagt werden soll, klären wir gemeinsam." },
          { icon: PenLine, title: "Geschrieben von einer Trauerrednerin", text: "Der Text entsteht aus Ihren Erinnerungen. Sie lesen ihn, bevor er gesprochen wird." },
          { icon: Mic, title: "Gesprochen von einer Sprecherin", text: "Eine echte Frauenstimme mit Wärme und Ruhe. Sie hören die Aufnahme vorab." },
        ].map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl bg-white border border-stone-200 p-6">
            <Icon className="w-6 h-6 text-stone-500" />
            <h2 className="mt-4 font-semibold text-stone-900">{title}</h2>
            <p className="mt-2 text-sm text-stone-600 leading-relaxed">{text}</p>
          </div>
        ))}
      </section>

      {/* Process */}
      <section id="ablauf" className="bg-white border-y border-stone-200 scroll-mt-20">
        <div className="max-w-5xl mx-auto px-4 py-16 grid lg:grid-cols-[1fr_1.6fr] gap-10 lg:gap-16">
          <div className="text-center lg:text-left lg:sticky lg:top-24 self-start">
            <h2 className="font-serif text-3xl text-stone-900">So entsteht Ihre Aufnahme</h2>
            <p className="mt-3 text-stone-600">Fünf Schritte. Bei jedem Schritt entscheiden Sie mit.</p>
            <div className="mt-8 hidden sm:block text-left">
              <VoiceVisual />
            </div>
            <div className="mt-6 rounded-2xl border border-stone-200 bg-[#f7f5f1] p-6 text-left">
              <p className="font-semibold text-stone-900">Das erhalten Sie</p>
              <ul className="mt-3 space-y-2.5 text-sm text-stone-700">
                {DELIVERABLES.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <Check className="w-4 h-4 mt-0.5 shrink-0 text-stone-500" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <ol className="space-y-8">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="flex gap-5">
                <div className="flex flex-col items-center">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-stone-300 bg-[#f7f5f1]">
                    <Icon className="w-5 h-5 text-stone-600" />
                  </span>
                  {i < STEPS.length - 1 && <span className="mt-2 w-px flex-1 bg-stone-200" />}
                </div>
                <div className="pb-2">
                  <p className="text-xs uppercase tracking-wider text-stone-400">Schritt {i + 1}</p>
                  <h3 className="mt-1 font-semibold text-stone-900">{title}</h3>
                  <p className="mt-1.5 text-stone-600 leading-relaxed">{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Packages */}
      <section id="pakete" className="max-w-5xl mx-auto px-4 py-16 scroll-mt-20">
        <h2 className="font-serif text-3xl text-stone-900 text-center">Länge und Preis</h2>
        <p className="mt-3 text-center text-stone-600">
          Festpreis. Telefonat, Text, Sprecheraufnahme und Musik sind immer enthalten.
        </p>
        <p className="mt-2 max-w-2xl mx-auto text-center text-sm text-stone-500 leading-relaxed">
          Die Minuten sind ein Richtwert für die Länge der Aufnahme. Wird sie etwas länger, zum Beispiel 10 Minuten und
          30 Sekunden, zahlen Sie trotzdem nur Ihr Paket. Nachzahlen müssen Sie nie.
        </p>
        <div className="mt-10 grid sm:grid-cols-3 gap-4">
          {PACKAGES.map(({ minutes, price, note, featured }) => (
            <a
              key={minutes}
              href="#rueckruf"
              onClick={choosePackage(minutes)}
              aria-label={`Ca. ${minutes} Minuten für ${price} wählen`}
              className={`group rounded-2xl p-7 flex flex-col cursor-pointer transition duration-200 hover:-translate-y-1 hover:shadow-xl focus:outline-none focus-visible:ring-4 focus-visible:ring-stone-300 ${
                featured
                  ? "bg-stone-900 text-white border border-stone-900 hover:bg-stone-800"
                  : "bg-white border border-stone-200 hover:border-stone-500"
              } ${form.package === String(minutes) ? (featured ? "ring-4 ring-stone-400" : "ring-4 ring-stone-300") : ""}`}
            >
              <p className={`text-sm ${featured ? "text-stone-300" : "text-stone-500"}`}>Aufnahme mit</p>
              <p className="mt-1 text-2xl font-semibold">ca. {minutes} Minuten</p>
              <p className="mt-4 text-4xl font-bold">{price}</p>
              <p className={`mt-1 text-xs ${featured ? "text-stone-400" : "text-stone-500"}`}>gemäß § 19 UStG ohne Umsatzsteuer</p>
              <p className={`mt-4 text-sm leading-relaxed ${featured ? "text-stone-300" : "text-stone-600"}`}>{note}</p>
              <ul className={`mt-5 space-y-2 text-sm ${featured ? "text-stone-200" : "text-stone-700"}`}>
                {["Persönliches Telefonat", "Text von einer Trauerrednerin", "Gesprochen von unserer Sprecherin", "Hinterlegt mit ruhiger Musik", "Audiodatei als MP3, auf Wunsch WAV"].map((item) => (
                  <li key={item} className="flex gap-2">
                    <Check className="w-4 h-4 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <span
                className={`mt-7 rounded-full px-5 py-3 text-center font-semibold transition ${
                  featured ? "bg-white text-stone-900 group-hover:bg-stone-200" : "bg-stone-900 text-white group-hover:bg-stone-700"
                }`}
              >
                {form.package === String(minutes) ? "Ausgewählt" : `${minutes} Minuten wählen`}
              </span>
            </a>
          ))}
        </div>
      </section>

      {/* When */}
      <section className="max-w-5xl mx-auto px-4 pb-16">
        <h2 className="font-serif text-3xl text-stone-900 text-center">Für Urnenbeisetzung, Trauerfeier und Abschied am Sarg</h2>
        <ul className="mt-8 grid sm:grid-cols-2 gap-3">
          {OCCASIONS.map((item) => (
            <li key={item} className="flex items-center gap-3 rounded-xl bg-white border border-stone-200 px-5 py-4 sm:min-h-[5.5rem] text-stone-700">
              <Headphones className="w-5 h-5 shrink-0 text-stone-400" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>

      {/* Flow der Stille audiobooks */}
      <section className="bg-white border-y border-stone-200 mb-16">
        <div className="max-w-5xl mx-auto px-4 py-16">
          <p className="text-xs uppercase tracking-[0.2em] text-stone-500 text-center">Nach dem Abschied</p>
          <h2 className="mt-3 font-serif text-3xl text-stone-900 text-center">Hörbücher für die Zeit der Trauer</h2>
          <p className="mt-3 max-w-2xl mx-auto text-center text-stone-600">
            Bei Flow der Stille, unserem Angebot für Ruhe und Achtsamkeit, gibt es die Schmetterlings-Reihe. Der zweite
            Teil ist eigens für Trauernde entstanden.
          </p>
          <div className="mt-10 grid sm:grid-cols-2 gap-4">
            {AUDIOBOOKS.map(({ title, part, text, url }) => (
              <a
                key={url}
                href={url}
                target="_blank"
                rel="noopener"
                className="group rounded-2xl border border-stone-200 bg-[#f7f5f1] p-6 hover:border-stone-400 transition flex flex-col"
              >
                <div className="flex items-center gap-2 text-sm text-stone-500">
                  <BookOpen className="w-4 h-4" />
                  <span>{part}</span>
                </div>
                <h3 className="mt-3 font-serif text-xl text-stone-900">{title}</h3>
                <p className="mt-2 text-stone-600 leading-relaxed flex-1">{text}</p>
                <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-stone-800 group-hover:underline">
                  Bei Flow der Stille anhören <ExternalLink className="w-3.5 h-3.5" />
                </span>
              </a>
            ))}
          </div>
          <p className="mt-6 text-center text-sm">
            <a href="https://flow-der-stille.de/hoerbuecher" target="_blank" rel="noopener" className="text-stone-600 underline hover:text-stone-900">
              Alle Hörbücher von Flow der Stille
            </a>
          </p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="max-w-5xl mx-auto px-4 pb-16 scroll-mt-20">
        <h2 className="font-serif text-3xl text-stone-900 text-center">Häufige Fragen</h2>
        <div className="mt-8 lg:columns-2 gap-3">
          {FAQ.map(({ q, a }, i) => (
            <div key={q} className="mb-3 break-inside-avoid rounded-2xl bg-white border border-stone-200">
              <button
                onClick={() => setOpenFaq(openFaq === i ? null : i)}
                className="w-full flex items-center justify-between gap-4 px-6 py-5 lg:min-h-[5.5rem] text-left font-medium text-stone-900"
                aria-expanded={openFaq === i}
              >
                <span>{q}</span>
                <ChevronDown className={`w-5 h-5 shrink-0 text-stone-400 transition ${openFaq === i ? "rotate-180" : ""}`} />
              </button>
              {openFaq === i && <p className="px-6 pb-5 -mt-1 text-stone-600 leading-relaxed">{a}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* Order form: pay first, then we call */}
      <section id="rueckruf" className="max-w-5xl mx-auto px-4 pb-16 scroll-mt-20">
        <div className="rounded-2xl bg-white border border-stone-200 p-6 sm:p-10">
          <h2 className="font-serif text-3xl text-stone-900 text-center">Bestellen</h2>
          <p className="mt-3 text-center text-stone-600">
            Wählen Sie die Länge, hinterlassen Sie Ihre Nummer und wann es Ihnen passt. Nach der Zahlung rufen wir
            Sie zu dieser Zeit an und besprechen alles in Ruhe.
          </p>

          {status.state === "confirming" ? (
            <div className="mt-8 rounded-xl bg-[#f7f5f1] border border-stone-200 p-6 text-center text-stone-600">
              Ihre Zahlung wird bestätigt …
            </div>
          ) : status.state === "paid" ? (
            <div className="mt-8 rounded-xl bg-[#f7f5f1] border border-stone-200 p-6 text-center">
              <CheckCircle2 className="w-8 h-8 mx-auto text-stone-600" />
              <p className="mt-3 font-semibold text-stone-900">Vielen Dank. Ihre Zahlung ist eingegangen.</p>
              <p className="mt-2 text-stone-600">
                Wir rufen Sie zur gewünschten Zeit an. Eine Bestätigung ist per E-Mail unterwegs.
              </p>
              {status.orderId && <p className="mt-3 text-sm text-stone-400">Bestellnummer: {status.orderId}</p>}
            </div>
          ) : status.state === "bank" ? (
            <div className="mt-8 rounded-xl bg-[#f7f5f1] border border-stone-200 p-6">
              <CheckCircle2 className="w-8 h-8 mx-auto text-stone-600" />
              <p className="mt-3 text-center font-semibold text-stone-900">Vielen Dank. Ihre Bestellung ist angekommen.</p>
              <p className="mt-2 text-center text-stone-600">
                Bitte überweisen Sie den Betrag auf dieses Konto. Die Angaben haben wir Ihnen auch per E-Mail geschickt.
              </p>
              <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm max-w-md mx-auto">
                <dt className="text-stone-500">Empfänger</dt><dd className="font-medium text-stone-900">{status.bank?.holder}</dd>
                <dt className="text-stone-500">IBAN</dt><dd className="font-medium text-stone-900">{status.bank?.iban}</dd>
                <dt className="text-stone-500">BIC</dt><dd className="font-medium text-stone-900">{status.bank?.bic}</dd>
                <dt className="text-stone-500">Betrag</dt><dd className="font-medium text-stone-900">{String(status.amount).replace(".", ",")} €</dd>
                <dt className="text-stone-500">Verwendungszweck</dt><dd className="font-semibold text-stone-900">{status.orderId}</dd>
              </dl>
              <p className="mt-6 text-center text-sm text-stone-600">
                Sobald das Geld eingegangen ist, rufen wir Sie an. Ist die Trauerfeier sehr bald, antworten Sie auf
                unsere E-Mail, dann melden wir uns früher.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-8 grid gap-5 sm:grid-cols-2">
              <label className="block text-sm font-medium text-stone-700">
                Ihr Name *
                <input required value={form.name} onChange={update("name")} autoComplete="name" className={inputClass} />
              </label>
              <label className="block text-sm font-medium text-stone-700">
                Telefonnummer *
                <input required type="tel" value={form.phone} onChange={update("phone")} autoComplete="tel" className={inputClass} />
              </label>
              <label className="block text-sm font-medium text-stone-700 sm:col-span-2">
                Wann dürfen wir Sie anrufen?
                <input value={form.callTime} onChange={update("callTime")} placeholder="z. B. werktags ab 17 Uhr oder Samstagvormittag" className={inputClass} />
              </label>
              <label className="block text-sm font-medium text-stone-700">
                E-Mail (für Bestätigung und Aufnahme) *
                <input required type="email" value={form.email} onChange={update("email")} autoComplete="email" className={inputClass} />
              </label>
              <label className="block text-sm font-medium text-stone-700">
                Länge der Aufnahme *
                <select required value={form.package} onChange={update("package")} className={inputClass}>
                  <option value="" disabled>Bitte wählen</option>
                  {PACKAGES.map(({ minutes, price }) => (
                    <option key={minutes} value={String(minutes)}>{`ca. ${minutes} Minuten (${price})`}</option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium text-stone-700 sm:col-span-2">
                Datum der Trauerfeier, falls schon bekannt
                <input value={form.funeralDate} onChange={update("funeralDate")} placeholder="z. B. 18. Januar" className={inputClass} />
              </label>
              <label className="block text-sm font-medium text-stone-700 sm:col-span-2">
                Möchten Sie uns vorab etwas mitteilen?
                <textarea rows={4} value={form.message} onChange={update("message")} className={inputClass} />
              </label>
              <fieldset className="sm:col-span-2">
                <legend className="text-sm font-medium text-stone-700">Zahlungsart *</legend>
                <div className="mt-2 grid gap-3">
                  {PAYMENT_OPTIONS.map(({ value, icon: Icon, title, text }) => (
                    <label
                      key={value}
                      className={`flex gap-3 rounded-xl border p-4 cursor-pointer transition ${
                        form.paymentMethod === value ? "border-stone-800 bg-[#f7f5f1]" : "border-stone-200 hover:border-stone-400"
                      }`}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={value}
                        checked={form.paymentMethod === value}
                        onChange={update("paymentMethod")}
                        className="mt-1 h-4 w-4 shrink-0 accent-stone-800"
                      />
                      <span className="flex-1">
                        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                          <span className="flex items-center gap-2 font-semibold text-stone-900">
                            <Icon className="w-4 h-4 text-stone-500" /> {title}
                          </span>
                          <span className="flex flex-wrap items-center gap-1.5">
                            {PAYMENT_LOGOS[value].map((Logo, i) => <Logo key={i} />)}
                          </span>
                        </span>
                        <span className="mt-1 block text-sm text-stone-600">{text}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {/* Step-by-step guide for the chosen payment method, so people know what happens next */}
              {payment && (
                <div className="sm:col-span-2 rounded-xl border border-stone-200 bg-[#f7f5f1] p-5">
                  <p className="font-semibold text-stone-900">So läuft die Zahlung mit {payment.title} ab</p>
                  <ol className="mt-3 space-y-2.5">
                    {payment.steps.map((step, i) => (
                      <li key={i} className="flex gap-3 text-sm text-stone-700 leading-relaxed">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white border border-stone-300 text-xs font-semibold text-stone-700">
                          {i + 1}
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ol>
                  <p className="mt-4 flex gap-2 text-sm text-stone-600">
                    <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0 text-stone-500" />
                    <span>{payment.note}</span>
                  </p>
                </div>
              )}
              {/* Honeypot gegen Spam, für Besucher unsichtbar */}
              <input type="text" name="website" value={form.website} onChange={update("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />
              <label className="flex gap-3 text-sm text-stone-600 sm:col-span-2">
                <input type="checkbox" required checked={form.consent} onChange={update("consent")} className="mt-1 h-4 w-4 shrink-0 accent-stone-800" />
                <span>
                  Ich stimme den <a href="/agb" className="underline">AGB</a> und der{" "}
                  <a href="/datenschutz" className="underline">Datenschutzerklärung</a> zu und bin einverstanden, dass
                  meine Angaben für die Bestellung und den Rückruf verwendet werden. Ich verlange ausdrücklich, dass Sie
                  vor Ablauf der <a href="/widerruf" className="underline">Widerrufsfrist</a> mit der Ausführung beginnen,
                  und weiß, dass mein Widerrufsrecht erlischt, sobald die Leistung vollständig erbracht ist. *
                </span>
              </label>
              {status.state === "error" && (
                <p className="sm:col-span-2 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">{status.error}</p>
              )}
              <div className="sm:col-span-2 flex flex-col items-center gap-3">
                <button
                  type="submit"
                  disabled={status.state === "sending"}
                  className="rounded-full bg-stone-900 px-8 py-3.5 text-white font-semibold hover:bg-stone-700 transition disabled:opacity-60"
                >
                  {status.state === "sending"
                    ? "Wird gesendet …"
                    : `${payment?.button || "Zahlungspflichtig bestellen"}${selected ? ` (${selected.price})` : ""}`}
                </button>
                {/* Accepted payment methods, as in other online shops */}
                <PaymentBadges className="justify-center" badges={TRAUER_PAYMENT_LOGOS} />
                <p className="text-sm text-stone-500">
                  Lieber schriftlich?{" "}
                  <a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent("Frage zu Abschiedsworten")}`} className="inline-flex items-center gap-1 underline">
                    <Mail className="w-3.5 h-3.5" /> {CONTACT_EMAIL}
                  </a>
                </p>
              </div>
            </form>
          )}
        </div>
      </section>
      <SiteFooter variant="trauer" contactEmail={CONTACT_EMAIL} width="max-w-5xl" />
    </div>
  );
}
