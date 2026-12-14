import { useLanguage } from "../context/LanguageContext";
import PaymentBadges from "./PaymentBadges";

// Centred payment row shared by every footer: heading, hint and equal logo tiles
// (3 per row on phones, one centred row on wider screens).
export function FooterPayments() {
  const { t } = useLanguage();
  return (
    <div className="py-8 border-b border-slate-900 text-center">
      <h3 className="font-bold text-xs uppercase tracking-wider text-amber-400">
        {t("footer.paymentTitle", "Sichere Zahlungsarten")}
      </h3>
      <p className="mt-1 text-[11px] text-slate-400">{t("footer.paymentHint", "PayPal, Karte, Klarna und mehr")}</p>
      <PaymentBadges layout="grid" className="mt-4" />
    </div>
  );
}

function FooterColumn({ title, children, className = "" }) {
  return (
    <div className={`space-y-3 ${className}`}>
      <h3 className="font-bold text-xs uppercase tracking-wider text-amber-400">{title}</h3>
      <ul className="space-y-2 text-xs">{children}</ul>
    </div>
  );
}

function FooterLink({ href, children }) {
  return (
    <li>
      <a href={href} className="hover:text-white transition">{children}</a>
    </li>
  );
}

// Footer for pages outside the landing page (e.g. /trauerbegleitung). Same structure
// and look as the landing page footer: brand, link columns, payment row, bottom bar.
export default function SiteFooter({ contactEmail = "info@mymusicmoment24.de", width = "max-w-6xl", variant = "default" }) {
  const { t, lp } = useLanguage();
  const isTrauer = variant === "trauer";

  return (
    <footer className="bg-slate-950 border-t border-slate-900 pt-14 pb-10 text-slate-400 text-xs">
      <div className={`${width} mx-auto px-4 sm:px-6`}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-10 pb-10 border-b border-slate-900">
          {/* Brand */}
          <div className="col-span-2 lg:col-span-1 space-y-4">
            <a href={lp("/")} className="inline-flex items-center gap-3">
              <img src="/images/logo-icon.png" alt="" width="32" height="32" loading="lazy" className="w-8 h-8 object-contain shrink-0" />
              <span>
                <span className="font-bold text-white text-lg leading-tight block">
                  MyMusicMoment<span className="text-amber-400">24</span>
                </span>
                <span className="text-[11px] text-slate-400 block mt-0.5">{t("nav.tagline")}</span>
              </span>
            </a>
            <p className="leading-relaxed max-w-xs">
              {isTrauer
                ? "Persönliche Abschiedsworte, geschrieben von einer Trauerrednerin und ruhig eingesprochen. Für Trauerfeier, Urnenbeisetzung und den Abschied am Sarg."
                : t("footer.brandDesc")}
            </p>
          </div>

          {/* Offer */}
          {isTrauer ? (
            <FooterColumn title="Trauerbegleitung">
              <FooterLink href="#ablauf">So entsteht Ihre Aufnahme</FooterLink>
              <FooterLink href="#pakete">Länge und Preis</FooterLink>
              <FooterLink href="#faq">Häufige Fragen</FooterLink>
              <FooterLink href="#rueckruf">Bestellen</FooterLink>
            </FooterColumn>
          ) : (
            <FooterColumn title={t("footer.serviceGuide")}>
              <FooterLink href={lp("/")}>{t("nav.home", "Startseite")}</FooterLink>
              <FooterLink href={`${lp("/")}#konfigurator`}>{t("footer.startConfigurator")}</FooterLink>
              <FooterLink href={`${lp("/")}#faq`}>{t("footer.faq")}</FooterLink>
              <FooterLink href={lp("/support")}>{t("footer.supportLink", "WhatsApp-Support & Hilfe")}</FooterLink>
            </FooterColumn>
          )}

          {/* Legal */}
          <FooterColumn title={t("footer.legalHeader")}>
            <FooterLink href={lp("/impressum")}>{t("footer.impressum")}</FooterLink>
            <FooterLink href={lp("/datenschutz")}>{t("footer.privacy")}</FooterLink>
            <FooterLink href={lp("/agb")}>{t("footer.terms", "AGB")}</FooterLink>
            <FooterLink href={lp("/widerruf")}>{t("footer.withdrawal", "Widerrufsbelehrung")}</FooterLink>
            <FooterLink href={lp("/vertrag-widerrufen")}>{t("footer.withdrawContract", "Vertrag widerrufen")}</FooterLink>
            <li>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("open-cookie-settings"))}
                className="hover:text-white transition text-left underline decoration-dotted"
              >
                {t("footer.cookieSettings")}
              </button>
            </li>
          </FooterColumn>

          {/* Contact */}
          <FooterColumn title={t("footer.contactHeader", "Kontakt")} className="col-span-2 lg:col-span-1">
            <li>
              <a href={`mailto:${contactEmail}`} className="hover:text-white transition break-all">{contactEmail}</a>
            </li>
            {isTrauer && (
              <li className="leading-relaxed max-w-xs">
                Sie möchten lieber sprechen? Hinterlassen Sie Ihre Nummer im Formular, wir rufen Sie zur gewünschten Zeit an.
              </li>
            )}
            <li>
              <a href={lp("/")} className="hover:text-white transition">
                {isTrauer ? "Persönliche Songs für schöne Anlässe" : t("footer.allSongs", "Alle Anlässe ansehen")}
              </a>
            </li>
          </FooterColumn>
        </div>

        <FooterPayments />

        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-center sm:text-left">
          <p>{t("footer.allRights")}</p>
          <p>{t("footer.sslSecurity")}</p>
        </div>
      </div>
    </footer>
  );
}
