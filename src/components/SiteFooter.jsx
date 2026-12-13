import { useLanguage } from "../context/LanguageContext";
import PaymentBadges from "./PaymentBadges";

// Compact footer for pages outside the landing page (e.g. /trauerbegleitung):
// legal links, cookie settings, contact and the accepted payment methods.
export default function SiteFooter({ contactEmail = "info@mymusicmoment24.de", width = "max-w-6xl" }) {
  const { t, lp } = useLanguage();
  const links = [
    { href: lp("/impressum"), label: t("footer.impressum") },
    { href: lp("/datenschutz"), label: t("footer.privacy") },
    { href: lp("/agb"), label: t("footer.terms", "AGB") },
    { href: lp("/widerruf"), label: t("footer.withdrawal", "Widerrufsbelehrung") },
    { href: lp("/vertrag-widerrufen"), label: t("footer.withdrawContract", "Vertrag widerrufen") },
  ];

  return (
    <footer className="bg-slate-950 border-t border-slate-900 text-slate-400 text-xs">
      <div className={`${width} mx-auto px-4 py-10 space-y-8`}>
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-6">
          <a href={lp("/")} className="flex items-center gap-3 w-fit">
            <img src="/images/logo-icon.png" alt="" width="32" height="32" loading="lazy" className="w-8 h-8 object-contain" />
            <span>
              <span className="font-bold text-white text-base leading-tight block">
                MyMusicMoment<span className="text-amber-400">24</span>
              </span>
              <span className="text-[11px] text-slate-400 block mt-0.5">{t("nav.tagline")}</span>
            </span>
          </a>
          <ul className="flex flex-wrap gap-x-5 gap-y-2">
            {links.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="hover:text-white transition">{link.label}</a>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => window.dispatchEvent(new CustomEvent("open-cookie-settings"))}
                className="hover:text-white transition underline decoration-dotted"
              >
                {t("footer.cookieSettings")}
              </button>
            </li>
            <li>
              <a href={`mailto:${contactEmail}`} className="hover:text-white transition">{contactEmail}</a>
            </li>
          </ul>
        </div>

        <div className="space-y-3">
          <p className="text-[11px] uppercase font-bold tracking-wider text-slate-400">
            {t("footer.paymentMethods")}
          </p>
          <PaymentBadges />
        </div>

        <div className="pt-6 border-t border-slate-900 flex flex-col sm:flex-row sm:justify-between gap-2 text-[11px]">
          <p>{t("footer.allRights")}</p>
          <p>{t("footer.sslSecurity")}</p>
        </div>
      </div>
    </footer>
  );
}
