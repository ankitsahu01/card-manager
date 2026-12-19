interface BankLogoEntry {
  match: RegExp;
  name: string;
  slug: string;
  bgClass?: string;
}

// Solid/full-bleed icons skip the white tile; transparent marks get a crisp white tile
const BANK_LOGOS: BankLogoEntry[] = [
  { match: /\bau\s*(small|bank)?\b|\baubank\b/i, name: "AU Small Finance Bank", slug: "au", bgClass: "bank-logo-plain" },
  { match: /\bairtel\b/i, name: "Airtel Payments Bank", slug: "airtel", bgClass: "bank-logo-plain" },
  { match: /\bamex\b|american express/i, name: "American Express", slug: "amex", bgClass: "bank-logo-plain" },
  { match: /\baxis\b/i, name: "Axis Bank", slug: "axis" },
  { match: /\bbob\b|baroda/i, name: "Bank of Baroda", slug: "bob" },
  { match: /\bboi\b|bank of india/i, name: "Bank of India", slug: "boi" },
  { match: /\bcanara\b/i, name: "Canara Bank", slug: "canara" },
  { match: /\bcbi\b|central bank/i, name: "Central Bank of India", slug: "cbi" },
  { match: /\bciti\b/i, name: "Citi", slug: "citi" },
  { match: /\bdbs\b/i, name: "DBS Bank", slug: "dbs", bgClass: "bank-logo-plain" },
  { match: /\bdeutsche\b/i, name: "Deutsche Bank", slug: "deutsche" },
  { match: /\bfederal\b|\bscapia\b/i, name: "Federal Bank", slug: "federal" },
  { match: /\bhdfc\b/i, name: "HDFC Bank", slug: "hdfc", bgClass: "bank-logo-plain" },
  { match: /\bhsbc\b/i, name: "HSBC", slug: "hsbc" },
  { match: /\bicici\b/i, name: "ICICI Bank", slug: "icici" },
  { match: /\bidbi\b/i, name: "IDBI Bank", slug: "idbi", bgClass: "bank-logo-plain" },
  { match: /\bidfc\b/i, name: "IDFC FIRST Bank", slug: "idfc", bgClass: "bank-logo-plain" },
  { match: /\bindian\s*bank\b/i, name: "Indian Bank", slug: "indian-bank", bgClass: "bank-logo-blue" },
  { match: /\bippb\b|india post/i, name: "India Post Payments Bank", slug: "ippb", bgClass: "bank-logo-plain" },
  { match: /\bindusind\b/i, name: "IndusInd Bank", slug: "indusind" },
  { match: /\bj\s*&\s*k\b|jammu/i, name: "J&K Bank", slug: "jk", bgClass: "bank-logo-plain" },
  { match: /\bkotak\b/i, name: "Kotak Mahindra Bank", slug: "kotak", bgClass: "bank-logo-plain" },
  { match: /\bpaytm\b/i, name: "Paytm Payments Bank", slug: "paytm" },
  { match: /\bpnb\b|punjab national/i, name: "PNB", slug: "pnb", bgClass: "bank-logo-plain" },
  { match: /\brbl\b/i, name: "RBL Bank", slug: "rbl" },
  { match: /standard chartered|\bstanchart\b/i, name: "Standard Chartered", slug: "stanchart" },
  { match: /\bsbi\b|state bank/i, name: "SBI", slug: "sbi", bgClass: "bank-logo-plain" },
  { match: /\buco\b/i, name: "UCO Bank", slug: "uco", bgClass: "bank-logo-plain" },
  { match: /\bunion(\s*bank)?\b/i, name: "Union Bank of India", slug: "union" },
  { match: /\byes(\s*bank)?\b|\byesbank\b/i, name: "Yes Bank", slug: "yes" },
];

export function BankLogo({ label }: { label: string }) {
  if (/\bone\s*card\b/i.test(label)) {
    return (
      <span className="bank-logo bank-logo-dark" title="OneCard">
        <svg width="20" height="20" viewBox="0 0 24 24" aria-label="OneCard">
          <text
            x="12"
            y="17"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="15"
            fontWeight="700"
            fontFamily="sans-serif"
          >
            1
          </text>
        </svg>
      </span>
    );
  }

  const bank = BANK_LOGOS.find((b) => b.match.test(label));
  if (!bank) return null;

  return (
    <span className={`bank-logo${bank.bgClass ? ` ${bank.bgClass}` : ""}`} title={bank.name}>
      <img
        src={`/banks/${bank.slug}.svg`}
        alt={bank.name}
        width={30}
        height={30}
        loading="lazy"
        decoding="async"
      />
    </span>
  );
}
