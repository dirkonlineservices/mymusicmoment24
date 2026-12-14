import { SiPaypal, SiApple, SiGoogle, SiRevolut } from "react-icons/si";
import { useLanguage } from "../context/LanguageContext";

// One shared frame for every payment logo: same height, white, thin border,
// no shadow and no scale effect, so the marks stay sharp on every screen.
function Badge({ title, className = "bg-white border-slate-200", children }) {
  return (
    <span
      className={`inline-flex h-8 min-w-[3.25rem] items-center justify-center gap-1 rounded-md border px-2.5 leading-none select-none ${className}`}
      title={title}
      aria-label={title}
      role="img"
    >
      {children}
    </span>
  );
}

const word = "font-sans font-extrabold tracking-tight text-[13px]";

export function PayPalBadge() {
  return (
    <Badge title="PayPal">
      <SiPaypal className="h-4 w-4 shrink-0 text-[#003087]" aria-hidden="true" />
      <span className={`${word} text-[#003087]`}>
        Pay<span className="text-[#0079C1]">Pal</span>
      </span>
    </Badge>
  );
}

export function VisaBadge() {
  return (
    <Badge title="Visa">
      <span className="font-sans text-[15px] font-black italic tracking-wide text-[#1A1F71]">VISA</span>
    </Badge>
  );
}

export function MastercardBadge() {
  return (
    <Badge title="Mastercard">
      <svg viewBox="0 0 38 24" className="h-5 w-auto" aria-hidden="true">
        <circle cx="13" cy="12" r="10" fill="#EB001B" />
        <circle cx="25" cy="12" r="10" fill="#F79E1B" />
        <path d="M19 4a10 10 0 0 1 0 16a10 10 0 0 1 0-16z" fill="#FF5F00" />
      </svg>
    </Badge>
  );
}

export function ApplePayBadge() {
  return (
    <Badge title="Apple Pay">
      <SiApple className="h-4 w-4 shrink-0 text-black" aria-hidden="true" />
      <span className={`${word} text-black`}>Pay</span>
    </Badge>
  );
}

export function GooglePayBadge() {
  return (
    <Badge title="Google Pay">
      <SiGoogle className="h-3.5 w-3.5 shrink-0 text-[#4285F4]" aria-hidden="true" />
      <span className={`${word} text-[#3c4043]`}>Pay</span>
    </Badge>
  );
}

export function KlarnaBadge() {
  return (
    <Badge title="Klarna" className="bg-[#FFA8CD] border-[#FFA8CD]">
      <span className={`${word} text-black`}>Klarna.</span>
    </Badge>
  );
}

export function AmazonPayBadge() {
  return (
    <Badge title="Amazon Pay">
      <span className={`${word} text-[#232F3E]`}>
        amazon <span className="font-semibold">pay</span>
      </span>
    </Badge>
  );
}

export function IdealBadge() {
  return (
    <Badge title="iDEAL">
      <span className={`${word} text-[#CC0066]`}>iDEAL</span>
    </Badge>
  );
}

export function BancontactBadge() {
  return (
    <Badge title="Bancontact">
      <span className={`${word} text-[#005498]`}>Bancontact</span>
    </Badge>
  );
}

export function EpsBadge() {
  return (
    <Badge title="eps-Überweisung">
      <span className="font-sans text-[15px] font-black italic text-[#C8036F]">eps</span>
    </Badge>
  );
}

export function RevolutPayBadge() {
  return (
    <Badge title="Revolut Pay">
      <SiRevolut className="h-3.5 w-3.5 shrink-0 text-black" aria-hidden="true" />
      <span className={`${word} text-black`}>Pay</span>
    </Badge>
  );
}

export function SatispayBadge() {
  return (
    <Badge title="Satispay">
      <span className={`${word} text-[#EF4135]`}>satispay</span>
    </Badge>
  );
}

export function StripeBadge() {
  return (
    <Badge title="Stripe">
      <span className={`${word} text-[14px] lowercase text-[#635BFF]`}>stripe</span>
    </Badge>
  );
}

export function SepaBadge() {
  const { language } = useLanguage();
  return (
    <Badge title={language === "en" ? "SEPA bank transfer" : "SEPA-Überweisung"}>
      <span className="font-sans text-[13px] font-black tracking-wider text-[#003A70]">SEPA</span>
    </Badge>
  );
}

export function DebitCardBadge() {
  const { language } = useLanguage();
  const label = language === "en" ? "Debit card" : "Debitkarte";
  return (
    <Badge title={language === "en" ? "Debit card / bank card (no PayPal account needed)" : "Debitkarte / Bankkarte (ohne PayPal-Konto)"}>
      <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#006699]" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect width="20" height="14" x="2" y="5" rx="2" />
        <line x1="2" x2="22" y1="10" y2="10" />
      </svg>
      <span className={`${word} text-[12px] text-[#006699]`}>{label}</span>
    </Badge>
  );
}

// Everything a customer can pick at checkout (PayPal directly, the rest via Stripe,
// which shows the methods that fit the customer's country).
export const ALL_PAYMENT_BADGES = [
  PayPalBadge,
  VisaBadge,
  MastercardBadge,
  ApplePayBadge,
  GooglePayBadge,
  KlarnaBadge,
  AmazonPayBadge,
  RevolutPayBadge,
  IdealBadge,
  BancontactBadge,
  EpsBadge,
  SatispayBadge,
];

// layout "grid": equal tiles, 3 per row on phones, centred rows from sm up (footers).
export default function PaymentBadges({ className = "", badges = ALL_PAYMENT_BADGES, layout = "wrap" }) {
  const base = layout === "grid"
    ? "grid grid-cols-3 gap-2 w-full max-w-sm mx-auto sm:max-w-none sm:flex sm:flex-wrap sm:justify-center [&>span]:w-full sm:[&>span]:w-auto"
    : "flex flex-wrap items-center gap-1.5";
  return (
    <div className={`${base} ${className}`}>
      {badges.map((Logo, i) => <Logo key={i} />)}
    </div>
  );
}
