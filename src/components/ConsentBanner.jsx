import React, { useState, useEffect } from "react";
import { Music2, SlidersHorizontal } from "lucide-react";
import { updateConsent } from "../lib/gtmPreview";
import { useLanguage } from "../context/LanguageContext";

const STORAGE_KEY = "mmm24_cookie_consent";

// Bei Widerruf bereits gesetzte Google-Cookies entfernen (_ga*, _gcl*)
function removeCookies(prefixes) {
  if (typeof document === "undefined") return;
  const host = window.location.hostname;
  const domains = ["", host, `.${host}`, `.${host.replace(/^www\./, "")}`];
  document.cookie.split(";").forEach((entry) => {
    const name = entry.split("=")[0].trim();
    if (!prefixes.some((p) => name.startsWith(p))) return;
    domains.forEach((d) => {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ""}`;
    });
  });
}

export default function ConsentBanner() {
  const { t, lp } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [preferences, setPreferences] = useState({
    essential: true,
    analytics: false,
    marketing: false,
  });

  useEffect(() => {
    let saved = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      saved = null;
    }
    if (!saved) {
      // Erster Besuch: Banner sofort zeigen, Consent bleibt bis zur Entscheidung "denied"
      setIsOpen(true);
    } else {
      try {
        const parsed = JSON.parse(saved);
        setPreferences({ essential: true, analytics: Boolean(parsed.analytics), marketing: Boolean(parsed.marketing) });
        updateConsent(parsed);
      } catch (e) {
        setIsOpen(true);
      }
    }

    const handleReopen = () => {
      setShowSettings(true);
      setIsOpen(true);
    };
    window.addEventListener("open-cookie-settings", handleReopen);
    return () => window.removeEventListener("open-cookie-settings", handleReopen);
  }, []);

  const saveConsent = (settings) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...settings, savedAt: new Date().toISOString() }));
    } catch (e) {
      // Ohne Speicher gilt die Wahl nur für diesen Seitenaufruf
    }
    setPreferences(settings);
    updateConsent(settings);
    if (!settings.analytics) removeCookies(["_ga"]);
    if (!settings.marketing) removeCookies(["_gcl"]);
    setIsOpen(false);
    setShowSettings(false);
  };

  const handleAcceptAll = () => {
    saveConsent({ essential: true, analytics: true, marketing: true });
  };

  const handleRejectAll = () => {
    saveConsent({ essential: true, analytics: false, marketing: false });
  };

  const handleSaveCustom = () => {
    saveConsent(preferences);
  };

  if (!isOpen) return null;

  // The three categories, shown as a short explanation and, under "Auswahl treffen", as switches
  const categories = [
    { key: "essential", title: t("cookieBanner.essential"), desc: t("cookieBanner.essentialDesc"), locked: true },
    { key: "analytics", title: t("cookieBanner.analytics"), desc: t("cookieBanner.analyticsDesc") },
    { key: "marketing", title: t("cookieBanner.marketing"), desc: t("cookieBanner.marketingDesc") },
  ];

  const buttonBase = "px-3 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition";
  const dark = `${buttonBase} bg-stone-900 hover:bg-stone-700 text-white`;
  const outline = `${buttonBase} border border-stone-300 bg-white hover:border-stone-500 text-stone-900`;

  return (
    <aside
      aria-label={t("cookieBanner.title")}
      className="fixed bottom-3 left-3 right-3 md:left-auto md:right-6 md:max-w-xl z-50 bg-white/95 border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-2xl backdrop-blur-xl transition-all duration-300 animate-in fade-in slide-in-from-bottom-5 text-stone-900 max-h-[85vh] overflow-y-auto"
    >
      <div className="flex items-start gap-3">
        <div className="p-2 bg-amber-50 border border-amber-200 rounded-full text-amber-600 shrink-0">
          <Music2 className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="text-base sm:text-lg font-bold text-stone-900 leading-snug">{t("cookieBanner.title")}</h3>
          <p className="mt-1 text-xs sm:text-sm text-stone-600 leading-relaxed">{t("cookieBanner.desc")}</p>
        </div>
      </div>

      <ul className="mt-3 space-y-2">
        {categories.map(({ key, title, desc, locked }) => (
          <li key={key} className="flex items-start gap-3 rounded-xl bg-stone-50 border border-stone-200 px-3 py-2.5">
            <div className="flex-1 min-w-0">
              <span className="block text-xs sm:text-sm font-semibold text-stone-900">{title}</span>
              <span className="block text-[11px] sm:text-xs text-stone-500 leading-snug">{desc}</span>
            </div>
            {showSettings && (
              locked ? (
                <span className="shrink-0 mt-0.5 text-[11px] font-semibold text-stone-500">{t("cookieBanner.alwaysOn")}</span>
              ) : (
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences[key]}
                  aria-label={title}
                  onClick={() => setPreferences({ ...preferences, [key]: !preferences[key] })}
                  className={`relative shrink-0 mt-0.5 h-6 w-11 rounded-full transition ${preferences[key] ? "bg-amber-500" : "bg-stone-300"}`}
                >
                  <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${preferences[key] ? "translate-x-5" : ""}`} />
                </button>
              )
            )}
          </li>
        ))}
      </ul>

      {showSettings ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={handleSaveCustom} className={dark}>{t("cookieBanner.save")}</button>
          <button onClick={handleAcceptAll} className={dark}>{t("cookieBanner.acceptAll")}</button>
          <button onClick={() => setShowSettings(false)} className="col-span-2 py-1 text-xs text-stone-500 hover:text-stone-800">
            {t("cookieBanner.back")}
          </button>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button onClick={handleRejectAll} className={dark}>{t("cookieBanner.rejectAll")}</button>
          <button onClick={() => setShowSettings(true)} className={`${outline} flex items-center justify-center gap-1.5 whitespace-nowrap`}>
            <SlidersHorizontal className="w-3.5 h-3.5" /> {t("cookieBanner.settings")}
          </button>
          <button onClick={handleAcceptAll} className={dark}>{t("cookieBanner.acceptAll")}</button>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-stone-500">
        <a href={lp("/datenschutz")} className="underline decoration-dotted hover:text-stone-800 transition">
          {t("cookieBanner.privacyLink")}
        </a>
        <a href={lp("/impressum")} className="underline decoration-dotted hover:text-stone-800 transition">
          {t("cookieBanner.imprintLink")}
        </a>
      </div>
    </aside>
  );
}
