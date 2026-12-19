export interface ScannedCardDetails {
  cardNumber?: string;
  expiry?: string;
  cardholderName?: string;
}

const passesLuhn = (digits: string): boolean => {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
};

const extractCardNumber = (text: string): string | undefined => {
  const candidates: string[] = [];
  const groupedMatches = text.match(/(?:\d[\s-]?){13,19}/g) ?? [];
  for (const raw of groupedMatches) {
    const digits = raw.replace(/\D/g, "");
    if (digits.length >= 13 && digits.length <= 19) {
      candidates.push(digits);
    }
  }
  const luhnMatch = candidates.find(passesLuhn);
  if (luhnMatch) return luhnMatch;
  return candidates.find((d) => d.length === 16 || d.length === 15);
};

const extractExpiry = (text: string): string | undefined => {
  const matches = [...text.matchAll(/\b(0[1-9]|1[0-2])\s*[/|-]\s*(\d{2})\b/g)];
  if (matches.length === 0) return undefined;

  // If a card shows both "VALID FROM" and "VALID THRU", pick the later date
  const parsed = matches.map((m) => ({
    formatted: `${m[1]}/${m[2]}`,
    score: Number(m[2]) * 100 + Number(m[1]),
  }));
  parsed.sort((a, b) => b.score - a.score);
  return parsed[0]?.formatted;
};

const NOISE_WORDS =
  /\b(VISA|MASTERCARD|RUPAY|AMEX|AMERICAN|EXPRESS|PLATINUM|SIGNATURE|TITANIUM|GOLD|CLASSIC|DEBIT|CREDIT|CARD|BANK|INDIA|VALID|FROM|THRU|THROUGH|GOOD|MONTH|YEAR|ELECTRONIC|USE|ONLY|INTERNATIONAL|DOMESTIC|BUSINESS|PREPAID|REWARDS|MILLENNIA|REGALIA|CORAL|SAPPHIRE|EMERALD)\b/i;

const extractHolderName = (text: string): string | undefined => {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.replace(/[^A-Za-z\s.]/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);

  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (NOISE_WORDS.test(line)) continue;
    const words = line.split(" ").filter((w) => w.length >= 2);
    if (words.length >= 2 && words.length <= 4 && line.length >= 5 && line.length <= 36) {
      return line;
    }
  }
  return undefined;
};

const preprocessImage = (file: File): Promise<Blob | File> =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxWidth = 1400;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.filter = "grayscale(1) contrast(1.35)";
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            canvas.width = 0;
            canvas.height = 0;
            resolve(blob || file);
          },
          "image/jpeg",
          0.9
        );
      } catch {
        resolve(file);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });

export const scanCardImage = async (file: File): Promise<ScannedCardDetails> => {
  const [{ createWorker }, prepared] = await Promise.all([
    import("tesseract.js"),
    preprocessImage(file),
  ]);

  const worker = await createWorker("eng");
  try {
    const {
      data: { text },
    } = await worker.recognize(prepared);

    return {
      cardNumber: extractCardNumber(text),
      expiry: extractExpiry(text),
      cardholderName: extractHolderName(text),
    };
  } finally {
    await worker.terminate();
  }
};
