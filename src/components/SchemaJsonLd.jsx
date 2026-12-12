import { useEffect } from "react";
import { PRODUCTS } from "../data/products";
import { translations } from "../i18n/translations";
import { useLanguage } from "../context/LanguageContext";

const DEFAULT_PRODUCT_REVIEWS = [
  {
    "@type": "Review",
    author: { "@type": "Person", name: "Tanja aus Stuttgart" },
    datePublished: "2026-09-14",
    reviewBody:
      "Also ich bin jedesmal hellauf begeistert, denn jedes meiner Lieder die ich für besondere Menschen benötige haben ihre Besonderheiten. Ich bin dem ganzen Team sehr dankbar! Wünsche und auch Änderungen nehmt ihr mit Gelassenheit und Humor auf. Ihr seid klasse, und jedesmal mehr als zufriedenstellend.",
    reviewRating: {
      "@type": "Rating",
      ratingValue: "5",
      bestRating: "5",
      worstRating: "1",
    },
  },
  {
    "@type": "Review",
    author: { "@type": "Person", name: "Jörn aus Neunkirchen" },
    datePublished: "2026-09-28",
    reviewBody:
      "Ich habe etwas Besonderes für einen ganz besonderen Menschen in meinem Leben gesucht – und hier das perfekte Geschenk gefunden. Wunderschöne Arbeit, mit viel Liebe gemacht. Vielen Dank!",
    reviewRating: {
      "@type": "Rating",
      ratingValue: "5",
      bestRating: "5",
      worstRating: "1",
    },
  },
  {
    "@type": "Review",
    author: { "@type": "Person", name: "Peter R." },
    datePublished: "2026-10-12",
    reviewBody:
      "Hatte nach persönlichen Songs zum 18. Geburtstag meiner Enkel gesucht und bin auf MyMusicMoment24.de gestoßen. Ein Glücksfall! Das Team hat wunderbare persönliche Songs in verschiedenen Genres für die Jungs erstellt und das in ganz kurzer Zeit.",
    reviewRating: {
      "@type": "Rating",
      ratingValue: "5",
      bestRating: "5",
      worstRating: "1",
    },
  },
];

/**
 * Helper to build Google Merchant Center & Rich Results compliant Product Schema
 */
function createProductSchema(prod) {
  const imageUrl = prod.image?.startsWith("http")
    ? prod.image
    : `https://www.mymusicmoment24.de${prod.image || "/images/hochzeit.jpg"}`;

  const canonicalUrl = prod.url || (
    prod.id === "hochzeit"
      ? "https://www.mymusicmoment24.de/individuelle-hochzeitsgeschenke"
      : prod.id === "geburtstag"
      ? "https://www.mymusicmoment24.de/personalisierte-geburtstagslieder"
      : prod.id === "jubilaeum" || prod.id === "jubilaum"
      ? "https://www.mymusicmoment24.de/jubilaum-song"
      : prod.id === "streaming"
      ? "https://www.mymusicmoment24.de/streaming"
      : "https://www.mymusicmoment24.de/#shop"
  );

  return {
    "@type": "Product",
    // Eindeutige Kennung pro Produkt, sonst verschmilzt Google mehrere Produkte zu einem
    "@id": canonicalUrl.includes("#")
      ? `https://www.mymusicmoment24.de/#product-${prod.id}`
      : `${canonicalUrl}#product-${prod.id || "song"}`,
    name: prod.title,
    image: [imageUrl],
    description: prod.description,
    sku: `MMM24-${(prod.id || "CUSTOM").toUpperCase()}`,
    mpn: `MMM24-${(prod.id || "CUSTOM").toUpperCase()}`,
    brand: {
      "@type": "Brand",
      name: "MyMusicMoment24",
    },
    offers: {
      "@type": "Offer",
      url: canonicalUrl,
      priceCurrency: "EUR",
      price: (prod.price || 19.99).toFixed(2),
      availability: "https://schema.org/InStock",
      priceValidUntil: "2027-12-31",
      itemCondition: "https://schema.org/NewCondition",
      seller: {
        "@type": "Organization",
        "@id": "https://www.mymusicmoment24.de/#organization",
        name: "MyMusicMoment24",
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "DE",
        returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
        merchantReturnDays: 0,
        returnFees: "https://schema.org/ReturnFeesCustomerResponsibility",
      },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: {
          "@type": "MonetaryAmount",
          value: "0.00",
          currency: "EUR",
        },
        shippingDestination: {
          "@type": "DefinedRegion",
          addressCountry: "DE",
        },
        deliveryTime: {
          "@type": "ShippingDeliveryTime",
          handlingTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 1,
            unitCode: "DAY",
          },
          transitTime: {
            "@type": "QuantitativeValue",
            minValue: 0,
            maxValue: 1,
            unitCode: "DAY",
          },
        },
      },
    },
    aggregateRating: {
      "@type": "AggregateRating",
      ratingValue: (prod.rating || 5.0).toFixed(1),
      reviewCount: String(prod.reviewsCount || 5),
      bestRating: "5",
      worstRating: "1",
    },
    review: prod.reviews || DEFAULT_PRODUCT_REVIEWS,
  };
}

/**
 * Builds the full JSON-LD graph for a page. Pure function: used by the component
 * in the browser and by server.js (via the SSR bundle), so crawlers without
 * JavaScript get the same structured data in the delivered HTML.
 * type: "home" | "blog" | "streaming" | "page" (organization only)
 */
export function buildSchemaGraph({ type = "home", blogPost = null, isEn = false } = {}) {
    const schemaItems = [];

    // 1. Organization & LocalBusiness Schema (Always Present)
    const organizationSchema = {
      "@type": "LocalBusiness",
      "@id": "https://www.mymusicmoment24.de/#organization",
      name: "MyMusicMoment24",
      legalName: "Dirk Schmetzer - DS Online Services",
      url: "https://www.mymusicmoment24.de",
      logo: {
        "@type": "ImageObject",
        url: "https://www.mymusicmoment24.de/images/logo.png",
        width: "512",
        height: "512",
      },
      image: "https://www.mymusicmoment24.de/images/hochzeit.jpg",
      description: isEn
        ? "Personalized custom songs with AI and human quality control. Your one-of-a-kind musical gift for weddings, birthdays and anniversaries."
        : "Personalisierte Musikstücke und Songs mit KI und echter menschlicher Qualitätsprüfung. Dein Unikat für Hochzeit, Geburtstag und Jubiläum.",
      telephone: "+49-1590-6122744",
      email: "info@mymusicmoment24.de",
      priceRange: "€€",
      currenciesAccepted: "EUR",
      paymentAccepted: "PayPal, Kreditkarte, Debitkarte, Apple Pay, SEPA-Lastschrift, Banküberweisung",
      address: {
        "@type": "PostalAddress",
        streetAddress: "Riedgrasweg 30",
        addressLocality: "Stuttgart",
        postalCode: "70599",
        addressCountry: "DE",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: 48.7183,
        longitude: 9.2081,
      },
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
          opens: "09:00",
          closes: "18:00",
        },
      ],
      founder: {
        "@type": "Person",
        "@id": "https://www.mymusicmoment24.de/autor-dirk-schmetzer#person",
        name: "Dirk Schmetzer",
        jobTitle: isEn ? "Founder, Music Producer & Web Developer" : "Gründer, Musikproduzent & Webentwickler",
        image: "https://www.mymusicmoment24.de/images/dirk-schmetzer.png",
        sameAs: [
          "https://www.mymusicmoment24.de/autor-dirk-schmetzer",
          "https://www.youtube.com/@MyMusicMoment24",
        ],
      },
      // External profiles of the same business (agents use these to confirm the entity)
      sameAs: [
        "https://www.youtube.com/@MyMusicMoment24",
        "https://www.instagram.com/mymusicmoment24/",
        "https://www.tiktok.com/@mymusicmoment24",
        "https://www.facebook.com/456377284235858",
      ],
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "info@mymusicmoment24.de",
        telephone: "+49-1590-6122744",
        availableLanguage: ["German", "English"],
      },
    };

    schemaItems.push(organizationSchema);

    // WebSite node: names the site and its publisher for agents and search engines
    schemaItems.push({
      "@type": "WebSite",
      "@id": "https://www.mymusicmoment24.de/#website",
      url: isEn ? "https://www.mymusicmoment24.de/en" : "https://www.mymusicmoment24.de/",
      name: "MyMusicMoment24",
      inLanguage: isEn ? "en" : "de",
      publisher: { "@id": "https://www.mymusicmoment24.de/#organization" },
    });

    // 2. All Individual Catalog Products (Resolves Google Merchant Center missing prices & availability)
    // Nur einzeln kaufbare Produkte; Zusatzoptionen (Express, Song-Urkunde) gibt es nur im Konfigurator
    const allCatalogProducts = [
      ...PRODUCTS.filter((p) => p.id !== "urkunde"),
      {
        id: "gutschein",
        title: isEn ? "Gift Voucher for a Custom Song" : "Geschenkgutschein für ein Wunschlied",
        price: 19.99,
        image: "/images/gutschein.jpg",
        url: isEn ? "https://www.mymusicmoment24.de/en#gutschein" : "https://www.mymusicmoment24.de/#gutschein",
        description: isEn
          ? "Gift voucher for a custom song of your choice, delivered as a printable PDF by email, redeemable for any occasion and music genre."
          : "Geschenkgutschein für einen persönlichen Song nach Wahl, als druckfertiges PDF per E-Mail, einlösbar für jeden Anlass und jedes Genre.",
      },
      {
        id: "streaming",
        title: "Spotify & Streaming-Release (Apple Music, YouTube Music)",
        price: 4.99,
        image: "/images/logo.png",
        url: isEn ? "https://www.mymusicmoment24.de/en/streaming" : "https://www.mymusicmoment24.de/streaming",
        description: isEn
          ? "Official release of your personalized song on Spotify, Apple Music, YouTube Music & Amazon Music."
          : "Offizielle Veröffentlichung deines personalisierten Songs auf Spotify, Apple Music, YouTube Music & Amazon Music.",
      },
    ];

    if (type === "home") {
      // Add all products to Schema on homepage
      allCatalogProducts.forEach((p) => {
        schemaItems.push(createProductSchema(p));
      });

      const faqSource = isEn ? translations.en?.faq?.items : translations.de?.faq?.items;
      // FAQ Schema
      const faqSchema = {
        "@type": "FAQPage",
        "@id": isEn ? "https://www.mymusicmoment24.de/en#faq" : "https://www.mymusicmoment24.de/#faq",
        // Gleiche Fragen und Antworten wie die sichtbare FAQ auf der Startseite
        mainEntity: (faqSource || translations.de.faq.items || []).map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      };

      schemaItems.push(faqSchema);
    } else if (type === "blog" && blogPost) {
      // Öffentliche Adresse (englische Artikel unter /en/...); Produktzuordnung über den deutschen Slug
      const postPath = blogPost.lang === "en" ? `en/${blogPost.slug}` : blogPost.slug;
      const postKey = blogPost.key || blogPost.slug;
      // BlogPosting Schema
      const blogPostingSchema = {
        "@type": "BlogPosting",
        "@id": `https://www.mymusicmoment24.de/${postPath}#article`,
        headline: blogPost.title,
        inLanguage: blogPost.lang === "en" ? "en" : "de",
        description: blogPost.excerpt,
        image: (() => {
          const img = blogPost.image || blogPost.coverImage;
          if (!img) return "https://www.mymusicmoment24.de/images/hochzeit.jpg";
          return img.startsWith("http") ? img : `https://www.mymusicmoment24.de${img}`;
        })(),
        author: {
          "@type": "Person",
          "@id": "https://www.mymusicmoment24.de/autor-dirk-schmetzer#person",
          name: blogPost.author || "Dirk Schmetzer",
          url: "https://www.mymusicmoment24.de/autor-dirk-schmetzer",
        },
        datePublished: blogPost.date,
        dateModified: blogPost.dateModified || blogPost.date,
        publisher: {
          "@type": "Organization",
          "@id": "https://www.mymusicmoment24.de/#organization",
          name: "MyMusicMoment24",
          logo: {
            "@type": "ImageObject",
            url: "https://www.mymusicmoment24.de/images/logo.png",
          },
        },
        mainEntityOfPage: {
          "@type": "WebPage",
          "@id": `https://www.mymusicmoment24.de/${postPath}`,
        },
      };

      schemaItems.push(blogPostingSchema);

      // Match blog post with corresponding product for Google Merchant Center
      if (postKey.includes("geburtstag")) {
        const p = allCatalogProducts.find((x) => x.id === "geburtstag");
        if (p) schemaItems.push(createProductSchema({ ...p, url: `https://www.mymusicmoment24.de/${postPath}` }));
      } else if (postKey.includes("hochzeit")) {
        const p = allCatalogProducts.find((x) => x.id === "hochzeit");
        if (p) schemaItems.push(createProductSchema({ ...p, url: `https://www.mymusicmoment24.de/${postPath}` }));
      } else if (postKey.includes("jubilaum") || postKey.includes("jubilaeum")) {
        const p = allCatalogProducts.find((x) => x.id === "jubilaeum");
        if (p) schemaItems.push(createProductSchema({ ...p, url: `https://www.mymusicmoment24.de/${postPath}` }));
      } else {
        // Fallback song product
        const p = allCatalogProducts.find((x) => x.id === "hochzeit");
        if (p) schemaItems.push(createProductSchema({ ...p, url: `https://www.mymusicmoment24.de/${postPath}` }));
      }
    } else if (type === "streaming") {
      const streamingProd = allCatalogProducts.find((x) => x.id === "streaming");
      if (streamingProd) schemaItems.push(createProductSchema(streamingProd));
    }

    return {
      "@context": "https://schema.org",
      "@graph": schemaItems,
    };
}

export default function SchemaJsonLd({ type = "home", blogPost = null }) {
  const { language } = useLanguage();
  const isEn = language === "en";

  useEffect(() => {
    // Insert into DOM head as @graph (Google recommended).
    // server.js already writes a script with this id; it is replaced here, not duplicated.
    const scriptId = "mmm24-json-ld";
    let existingScript = document.getElementById(scriptId);
    if (!existingScript) {
      existingScript = document.createElement("script");
      existingScript.id = scriptId;
      existingScript.type = "application/ld+json";
      document.head.appendChild(existingScript);
    }
    existingScript.text = JSON.stringify(buildSchemaGraph({ type, blogPost, isEn }));

    return () => {
      const script = document.getElementById(scriptId);
      if (script) script.remove();
    };
  }, [type, blogPost, isEn]);

  return null;
}
