export interface BankTheme {
  primaryHex: string;
  accentHex: string;
}

interface BankLogoEntry {
  match: RegExp;
  name: string;
  slug: string;
  bgClass?: string;
}

interface BankThemeEntry {
  match: RegExp;
  primaryHex: string;
  accentHex: string;
}

const DEFAULT_THEME: BankTheme = {
  primaryHex: "#1c1c1e",
  accentHex: "#ffffff",
};

// Bank theme colors (from indian_banks_theme_colors-v2.json + card issuers)
const BANK_THEMES: BankThemeEntry[] = [
  { match: /\bhdfc\b/i, primaryHex: "#004C8F", accentHex: "#ED232A" },
  { match: /\bicici\b/i, primaryHex: "#AE282E", accentHex: "#F06321" },
  { match: /\baxis\b/i, primaryHex: "#97144D", accentHex: "#AE275F" },
  { match: /\bkotak\b/i, primaryHex: "#003874", accentHex: "#ED1C24" },
  { match: /\bindusind\b/i, primaryHex: "#98272A", accentHex: "#FFFFFF" },
  { match: /\bidfc\b/i, primaryHex: "#9C1D26", accentHex: "#2E2E2E" },
  { match: /\byes(\s*bank)?\b|\byesbank\b/i, primaryHex: "#00518F", accentHex: "#D71C23" },
  { match: /\bfederal\b|\bscapia\b/i, primaryHex: "#004CBE", accentHex: "#FF9C00" },
  { match: /\brbl\b/i, primaryHex: "#21317D", accentHex: "#ED1C24" },
  { match: /\bidbi\b/i, primaryHex: "#00836C", accentHex: "#F58220" },
  { match: /\bbandhan\b/i, primaryHex: "#0A3152", accentHex: "#EF3B23" },
  { match: /south indian|\bsib\b/i, primaryHex: "#AA0000", accentHex: "#FFFFFF" },
  { match: /karur|\bkvb\b/i, primaryHex: "#00854A", accentHex: "#E7E514" },
  { match: /\bkarnataka\b|\bktk\b/i, primaryHex: "#853A93", accentHex: "#FFFFFF" },
  { match: /\bcub\b|city union/i, primaryHex: "#2E3192", accentHex: "#EC0677" },
  { match: /\bdcb\b/i, primaryHex: "#26358F", accentHex: "#00A651" },
  { match: /\bcsb\b/i, primaryHex: "#F36F21", accentHex: "#114E9F" },
  { match: /\btmb\b|tamilnad/i, primaryHex: "#C72E8F", accentHex: "#3052A1" },
  { match: /\bj\s*&\s*k\b|jammu/i, primaryHex: "#0084C4", accentHex: "#68B92E" },
  { match: /\bsbi\b|state bank/i, primaryHex: "#280071", accentHex: "#00B5EF" },
  { match: /\bpnb\b|punjab national/i, primaryHex: "#A20A3A", accentHex: "#FBBC09" },
  { match: /\bbob\b|baroda/i, primaryHex: "#F26522", accentHex: "#162B75" },
  { match: /\bcanara\b/i, primaryHex: "#0091D5", accentHex: "#FFB600" },
  { match: /\bunion(\s*bank)?\b/i, primaryHex: "#DA251C", accentHex: "#00529B" },
  { match: /\bboi\b|bank of india/i, primaryHex: "#005596", accentHex: "#F37021" },
  { match: /\bindian\s*bank\b/i, primaryHex: "#183883", accentHex: "#FEB135" },
  { match: /\bcbi\b|central bank/i, primaryHex: "#176FC1", accentHex: "#CE0F3E" },
  { match: /\biob\b|indian overseas/i, primaryHex: "#013CC8", accentHex: "#FFFFFF" },
  { match: /\buco\b/i, primaryHex: "#0044AA", accentHex: "#FFD100" },
  { match: /\bbom\b|maharashtra/i, primaryHex: "#0E88D3", accentHex: "#FFFFFF" },
  { match: /\bpsb\b|punjab.*sind/i, primaryHex: "#167947", accentHex: "#CFA550" },
  { match: /\bau\s*(small|bank)?\b|\baubank\b/i, primaryHex: "#522367", accentHex: "#EC6726" },
  { match: /\bequitas\b/i, primaryHex: "#1B3281", accentHex: "#00AEEF" },
  { match: /\bujjivan\b/i, primaryHex: "#007A78", accentHex: "#F37021" },
  { match: /\bairtel\b/i, primaryHex: "#E40000", accentHex: "#000000" },
  { match: /\bjio\b/i, primaryHex: "#0F3CC9", accentHex: "#FFFFFF" },
  { match: /\bippb\b|india post/i, primaryHex: "#9E1B32", accentHex: "#FFCC00" },
  { match: /\bamex\b|american express/i, primaryHex: "#016FD0", accentHex: "#FFFFFF" },
  { match: /\bciti\b/i, primaryHex: "#003B70", accentHex: "#EE1C25" },
  { match: /\bhsbc\b/i, primaryHex: "#1C1C1E", accentHex: "#DB0011" },
  { match: /\bpaytm\b/i, primaryHex: "#002970", accentHex: "#00BAF2" },
  { match: /standard chartered|\bstanchart\b/i, primaryHex: "#0072AA", accentHex: "#21AA47" },
  { match: /\bdbs\b/i, primaryHex: "#1C1C1E", accentHex: "#FF3333" },
  { match: /\bdeutsche\b/i, primaryHex: "#0018A8", accentHex: "#FFFFFF" },
  { match: /\bone\s*card\b/i, primaryHex: "#111827", accentHex: "#94A3B8" },
];

export const getBankTheme = (label: string): BankTheme => {
  const entry = BANK_THEMES.find((b) => b.match.test(label));
  return entry ? { primaryHex: entry.primaryHex, accentHex: entry.accentHex } : DEFAULT_THEME;
};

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
