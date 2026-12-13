/**
 * Online withdrawal function (§ 356a BGB, since 19 June 2026).
 * Reached via the "Vertrag widerrufen" link in every footer; the declaration is sent with
 * the "Widerruf bestätigen" button and confirmed right away on screen and by e-mail.
 */
import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Mail, ShieldCheck } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";

const CONTACT_EMAIL = "info@mymusicmoment24.de";

const TEXT = {
  de: {
    back: "Zur Startseite",
    eyebrow: "Widerruf",
    title: "Vertrag widerrufen",
    intro:
      "Hier können Sie einen Vertrag mit uns widerrufen. Füllen Sie die Felder aus und klicken Sie auf „Widerruf bestätigen“. Sie bekommen sofort eine Eingangsbestätigung per E-Mail.",
    hint:
      "Das Widerrufsrecht erlischt, sobald wir die Leistung vollständig erbracht haben, wenn Sie bei der Bestellung zugestimmt haben, dass wir vor Ablauf der Frist beginnen. Ob Ihr Widerruf noch möglich ist, prüfen wir und melden uns.",
    name: "Ihr Name",
    email: "E-Mail-Adresse der Bestellung",
    product: "Was haben Sie bestellt?",
    products: {
      song: "Persönlicher Song",
      trauer: "Abschiedsworte für die Trauerfeier",
      gutschein: "Geschenkgutschein",
      streaming: "Veröffentlichung auf Spotify & Co.",
      sonstiges: "Sonstiges",
    },
    orderId: "Bestellnummer (falls zur Hand)",
    orderIdPlaceholder: "z. B. aus Ihrer Bestellbestätigung",
    orderDate: "Bestelldatum (falls bekannt)",
    message: "Möchten Sie uns noch etwas mitteilen? (freiwillig)",
    statement: "Hiermit widerrufe ich den von mir abgeschlossenen Vertrag über die oben genannte Bestellung.",
    submit: "Widerruf bestätigen",
    sending: "Wird gesendet …",
    required: "Pflichtfeld",
    doneTitle: "Ihr Widerruf ist bei uns eingegangen",
    doneReceived: "Eingegangen am",
    doneId: "Vorgangsnummer",
    doneMail: "Eine Bestätigung mit allen Angaben haben wir an Ihre E-Mail-Adresse geschickt.",
    doneNoMail:
      "Die Bestätigung per E-Mail konnte gerade nicht verschickt werden. Bitte speichern oder drucken Sie diese Seite als Nachweis. Wir melden uns bei Ihnen.",
    doneNext: "Wir prüfen Ihren Widerruf und melden uns. Besteht das Widerrufsrecht, erstatten wir Ihre Zahlung spätestens innerhalb von 14 Tagen über dieselbe Zahlungsart.",
    error: "Das hat nicht geklappt. Bitte versuchen Sie es erneut oder schreiben Sie an",
    alternative: "Lieber per E-Mail?",
    belehrung: "Widerrufsbelehrung lesen",
  },
  en: {
    back: "Back to home",
    eyebrow: "Withdrawal",
    title: "Withdraw from contract",
    intro:
      "You can withdraw from a contract with us here. Fill in the fields and click “Confirm withdrawal”. You will receive a confirmation of receipt by e-mail right away.",
    hint:
      "The right of withdrawal expires once we have fully performed the service, if you agreed at checkout that we may start before the withdrawal period ends. We will check whether your withdrawal is still possible and get back to you.",
    name: "Your name",
    email: "E-mail used for the order",
    product: "What did you order?",
    products: {
      song: "Personal song",
      trauer: "Farewell words for a funeral",
      gutschein: "Gift voucher",
      streaming: "Release on Spotify & co.",
      sonstiges: "Other",
    },
    orderId: "Order number (if at hand)",
    orderIdPlaceholder: "e.g. from your order confirmation",
    orderDate: "Order date (if known)",
    message: "Anything else you would like to tell us? (optional)",
    statement: "I hereby withdraw from the contract I concluded for the order stated above.",
    submit: "Confirm withdrawal",
    sending: "Sending …",
    required: "required",
    doneTitle: "We have received your withdrawal",
    doneReceived: "Received on",
    doneId: "Reference",
    doneMail: "We have sent a confirmation with all details to your e-mail address.",
    doneNoMail:
      "The confirmation e-mail could not be sent right now. Please save or print this page as proof. We will get back to you.",
    doneNext: "We will check your withdrawal and get back to you. If the right of withdrawal applies, we will refund your payment within 14 days using the same payment method.",
    error: "Something went wrong. Please try again or write to",
    alternative: "Prefer e-mail?",
    belehrung: "Read the withdrawal policy",
  },
};

const PRODUCT_KEYS = ["song", "trauer", "gutschein", "streaming", "sonstiges"];

export default function WithdrawalPage({ onBackToHome }) {
  const { language, lp } = useLanguage();
  const tx = TEXT[language] || TEXT.de;
  const [form, setForm] = useState({ name: "", email: "", product: "song", orderId: "", orderDate: "", message: "", website: "" });
  const [status, setStatus] = useState({ state: "idle" });

  // Prefill from links such as /vertrag-widerrufen?produkt=trauer&bestellung=TR-...
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const product = params.get("produkt");
    const orderId = params.get("bestellung");
    setForm((f) => ({
      ...f,
      product: PRODUCT_KEYS.includes(product) ? product : f.product,
      orderId: orderId ? orderId.slice(0, 80) : f.orderId,
    }));
  }, []);

  const update = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setStatus({ state: "sending" });
    try {
      const res = await fetch("/api/widerruf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, confirmed: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || "");
      setStatus({ state: "done", id: data.id, receivedAt: data.receivedAt, mailSent: data.mailSent });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setStatus({ state: "error", error: err.message });
    }
  };

  const input = "mt-1.5 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-stone-900 focus:outline-none focus:ring-2 focus:ring-stone-400";
  const label = "block text-sm font-medium text-stone-700";
  const receivedText = status.receivedAt
    ? new Date(status.receivedAt).toLocaleString(language === "en" ? "en-GB" : "de-DE", { dateStyle: "long", timeStyle: "short" })
    : "";

  return (
    <div className="min-h-screen bg-[#f7f5f1] text-stone-800">
      <header className="bg-white border-b border-stone-200">
        <div className="max-w-3xl mx-auto px-4 h-16 flex items-center">
          <button onClick={onBackToHome} className="inline-flex items-center gap-2 text-sm text-stone-600 hover:text-stone-900">
            <ArrowLeft className="w-4 h-4" /> {tx.back}
          </button>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-12 sm:py-16">
        <p className="text-xs uppercase tracking-[0.2em] text-stone-500">{tx.eyebrow}</p>
        <h1 className="mt-2 text-3xl sm:text-4xl font-bold text-stone-900">{tx.title}</h1>

        {status.state === "done" ? (
          <div className="mt-8 rounded-2xl bg-white border border-stone-200 p-6 sm:p-8">
            <CheckCircle2 className="w-9 h-9 text-emerald-600" />
            <h2 className="mt-3 text-xl font-semibold text-stone-900">{tx.doneTitle}</h2>
            <dl className="mt-4 grid sm:grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl bg-[#f7f5f1] border border-stone-200 px-4 py-3">
                <dt className="text-stone-500">{tx.doneReceived}</dt>
                <dd className="font-semibold text-stone-900">{receivedText}</dd>
              </div>
              <div className="rounded-xl bg-[#f7f5f1] border border-stone-200 px-4 py-3">
                <dt className="text-stone-500">{tx.doneId}</dt>
                <dd className="font-semibold text-stone-900">{status.id}</dd>
              </div>
            </dl>
            <p className="mt-4 text-stone-700">{status.mailSent ? tx.doneMail : tx.doneNoMail}</p>
            <p className="mt-2 text-stone-600">{tx.doneNext}</p>
          </div>
        ) : (
          <>
            <p className="mt-4 text-stone-600 leading-relaxed">{tx.intro}</p>
            <p className="mt-3 flex gap-2 text-sm text-stone-500 leading-relaxed">
              <ShieldCheck className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{tx.hint}</span>
            </p>

            <form onSubmit={submit} className="mt-8 rounded-2xl bg-white border border-stone-200 p-6 sm:p-8 grid sm:grid-cols-2 gap-5">
              <label className={label}>
                {tx.name} *
                <input required value={form.name} onChange={update("name")} autoComplete="name" className={input} />
              </label>
              <label className={label}>
                {tx.email} *
                <input required type="email" value={form.email} onChange={update("email")} autoComplete="email" className={input} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                {tx.product} *
                <select value={form.product} onChange={update("product")} className={input}>
                  {PRODUCT_KEYS.map((key) => (
                    <option key={key} value={key}>{tx.products[key]}</option>
                  ))}
                </select>
              </label>
              <label className={label}>
                {tx.orderId}
                <input value={form.orderId} onChange={update("orderId")} placeholder={tx.orderIdPlaceholder} className={input} />
              </label>
              <label className={label}>
                {tx.orderDate}
                <input type="date" value={form.orderDate} onChange={update("orderDate")} className={input} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                {tx.message}
                <textarea rows={3} value={form.message} onChange={update("message")} className={input} />
              </label>
              {/* Honeypot, invisible for visitors */}
              <input type="text" name="website" value={form.website} onChange={update("website")} tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

              <p className="sm:col-span-2 rounded-xl bg-[#f7f5f1] border border-stone-200 px-4 py-3 text-stone-800">{tx.statement}</p>

              {status.state === "error" && (
                <p className="sm:col-span-2 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
                  {status.error || <>{tx.error} <a href={`mailto:${CONTACT_EMAIL}`} className="underline">{CONTACT_EMAIL}</a>.</>}
                </p>
              )}

              <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center gap-4">
                <button
                  type="submit"
                  disabled={status.state === "sending"}
                  className="rounded-full bg-stone-900 px-8 py-3.5 text-white font-semibold hover:bg-stone-700 transition disabled:opacity-60"
                >
                  {status.state === "sending" ? tx.sending : tx.submit}
                </button>
                <p className="text-sm text-stone-500">
                  {tx.alternative}{" "}
                  <a href={`mailto:${CONTACT_EMAIL}?subject=Widerruf`} className="inline-flex items-center gap-1 underline">
                    <Mail className="w-3.5 h-3.5" /> {CONTACT_EMAIL}
                  </a>
                </p>
              </div>
            </form>
          </>
        )}

        <p className="mt-8 text-sm">
          <a href={lp("/widerruf")} className="text-stone-600 underline hover:text-stone-900">{tx.belehrung}</a>
        </p>
      </main>
    </div>
  );
}
