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

const repairDigits = (raw: string): string =>
  raw
    .replace(/[OoQD]/g, "0")
    .replace(/[Il|!]/g, "1")
    .replace(/[Zz]/g, "2")
    .replace(/[Ss]/g, "5")
    .replace(/G/g, "6")
    .replace(/B/g, "8")
    .replace(/\D/g, "");

const extractCardNumber = (text: string): string | undefined => {
  const candidates: string[] = [];

  // 1. Standard grouped digits on a single line
  const grouped = text.match(/(?:[0-9OoQDIl|!ZzSsGB][\s-]?){13,19}/g) ?? [];
  for (const raw of grouped) {
    const digits = repairDigits(raw);
    if (digits.length >= 13 && digits.length <= 19) {
      candidates.push(digits);
    }
  }

  // 2. Vertical / multi-line 4-digit chunks (e.g. 4 lines of 4 digits)
  const fourDigitGroups = text.match(/\b[0-9OoQDIl|!ZzSsGB]{4}\b/g) ?? [];
  if (fourDigitGroups.length >= 4) {
    const repaired = fourDigitGroups.map(repairDigits).filter((g) => g.length === 4);
    for (let i = 0; i <= repaired.length - 4; i += 1) {
      candidates.push(repaired.slice(i, i + 4).join(""));
    }
  }

  const luhnMatch = candidates.find(passesLuhn);
  if (luhnMatch) return luhnMatch;
  return candidates.find((d) => d.length === 16 || d.length === 15);
};

const extractExpiry = (text: string): string | undefined => {
  const matches = [...text.matchAll(/\b(0[1-9]|1[0-2])\s*[/|-]\s*(\d{2})\b/g)];
  if (matches.length === 0) return undefined;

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

interface PreparedImages {
  normal: Blob | File;
  inverted: Blob | File;
}

const toBlob = (canvas: HTMLCanvasElement, fallback: File): Promise<Blob | File> =>
  new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob || fallback), "image/jpeg", 0.92);
  });

const preprocessImage = (file: File): Promise<PreparedImages> =>
  new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      const canvas = document.createElement("canvas");
      try {
        const maxWidth = 1200;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          resolve({ normal: file, inverted: file });
          return;
        }

        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;

        // Pixel-level grayscale + contrast stretch (works on iOS Safari too)
        let min = 255;
        let max = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          if (lum < min) min = lum;
          if (lum > max) max = lum;
        }
        const range = Math.max(1, max - min);

        for (let i = 0; i < data.length; i += 4) {
          const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          const norm = Math.min(255, Math.max(0, ((lum - min) / range) * 255));
          // Slight S-curve contrast boost
          const v = norm < 128 ? (norm * norm) / 128 : 255 - ((255 - norm) * (255 - norm)) / 128;
          data[i] = v;
          data[i + 1] = v;
          data[i + 2] = v;
        }

        ctx.putImageData(imageData, 0, 0);
        const normal = await toBlob(canvas, file);

        // Inverted variant for light/silver text on dark cards
        for (let i = 0; i < data.length; i += 4) {
          const inv = 255 - data[i];
          data[i] = inv;
          data[i + 1] = inv;
          data[i + 2] = inv;
        }
        ctx.putImageData(imageData, 0, 0);
        const inverted = await toBlob(canvas, file);

        resolve({ normal, inverted });
      } catch {
        resolve({ normal: file, inverted: file });
      } finally {
        canvas.width = 0;
        canvas.height = 0;
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ normal: file, inverted: file });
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
    const first = await worker.recognize(prepared.normal);
    let cardNumber = extractCardNumber(first.data.text);
    let expiry = extractExpiry(first.data.text);
    let cardholderName = extractHolderName(first.data.text);

    // If number or expiry wasn't found, run a digits-focused pass on the inverted image
    if (!cardNumber || !expiry) {
      await worker.setParameters({
        tessedit_char_whitelist: "0123456789/ ",
      });
      const digitsPass = await worker.recognize(prepared.inverted);
      if (!cardNumber) cardNumber = extractCardNumber(digitsPass.data.text);
      if (!expiry) expiry = extractExpiry(digitsPass.data.text);

      // If still no number, try digits-only on normal image
      if (!cardNumber) {
        const normalDigits = await worker.recognize(prepared.normal);
        cardNumber = extractCardNumber(normalDigits.data.text);
        if (!expiry) expiry = extractExpiry(normalDigits.data.text);
      }
    }

    return { cardNumber, expiry, cardholderName };
  } finally {
    await worker.terminate();
  }
};
