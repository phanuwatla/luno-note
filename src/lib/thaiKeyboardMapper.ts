/**
 * Thai Kedmanee <-> US QWERTY Bidirectional Keyboard Mapper
 */

export const EN_TO_TH_MAP: Record<string, string> = {
  // unshifted
  "`": "_", "1": "ๅ", "2": "/", "3": "-", "4": "ภ", "5": "ถ", "6": "ุ", "7": "ึ", "8": "ค", "9": "ต", "0": "จ", "-": "ข", "=": "ช",
  "q": "ๆ", "w": "ไ", "e": "ำ", "r": "พ", "t": "ะ", "y": "ั", "u": "ี", "i": "ร", "o": "น", "p": "ย", "[": "บ", "]": "ล", "\\": "ฃ",
  "a": "ฟ", "s": "ห", "d": "ก", "f": "ด", "g": "เ", "h": "้", "j": "่", "k": "า", "l": "ส", ";": "ว", "'": "ง",
  "z": "ผ", "x": "ป", "c": "แ", "v": "อ", "b": "ิ", "n": "ื", "m": "ท", ",": "ม", ".": "ใ", "/": "ฝ",
  // shifted
  "~": "%", "!": "+", "@": "๑", "#": "๒", "$": "๓", "%": "๔", "^": "ู", "&": "฿", "*": "๕", "(": "๖", ")": "๗", "_": "๘", "+": "๙",
  "Q": "๐", "W": '"', "E": "ฎ", "R": "ฑ", "T": "ธ", "Y": "ํ", "U": "๊", "I": "ณ", "O": "ฯ", "P": "ญ", "{": "ฐ", "}": ",", "|": "ฅ",
  "A": "ฤ", "S": "ฆ", "D": "ฏ", "F": "โ", "G": "ฌ", "H": "็", "J": "๋", "K": "ษ", "L": "ศ", ":": "ซ", '"': ".",
  "Z": "(", "X": ")", "C": "ฉ", "V": "ฮ", "B": "ฺ", "N": "์", "M": "?", "<": "ฒ", ">": "ฬ", "?": "ฦ",
};

export const TH_TO_EN_MAP: Record<string, string> = {
  // unshifted
  "_": "`", "ๅ": "1", "/": "2", "-": "3", "ภ": "4", "ถ": "5", "ุ": "6", "ึ": "7", "ค": "8", "ต": "9", "จ": "0", "ข": "-", "ช": "=",
  "ๆ": "q", "ไ": "w", "ำ": "e", "พ": "r", "ะ": "t", "ั": "y", "ี": "u", "ร": "i", "น": "o", "ย": "p", "บ": "[", "ล": "]", "ฃ": "\\",
  "ฟ": "a", "ห": "s", "ก": "d", "ด": "f", "เ": "g", "้": "h", "่": "j", "า": "k", "ส": "l", "ว": ";", "ง": "'",
  "ผ": "z", "ป": "x", "แ": "c", "อ": "v", "ิ": "b", "ื": "n", "ท": "m", "ม": ",", "ใ": ".", "ฝ": "/",
  // shifted
  "%": "~", "+": "!", "๑": "@", "๒": "#", "๓": "$", "๔": "%", "ู": "^", "฿": "&", "๕": "*", "๖": "(", "๗": ")", "๘": "_", "๙": "+",
  "๐": "Q", "ฎ": "E", "ฑ": "R", "ธ": "T", "ํ": "Y", "๊": "U", "ณ": "I", "ฯ": "O", "ญ": "P", "ฐ": "{", "ฅ": "|",
  "ฤ": "A", "ฆ": "S", "ฏ": "D", "โ": "F", "ฌ": "G", "็": "H", "๋": "J", "ษ": "K", "ศ": "L", "ซ": ":",
  "(": "Z", ")": "X", "ฉ": "C", "ฮ": "V", "ฺ": "B", "์": "N", "?": "M", "ฒ": "<", "ฬ": ">", "ฦ": "?",
};

export function swapKeyboardLayout(text: string): string {
  if (!text) return text;

  let result = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    // Thai character (Unicode block 0x0E01 - 0x0E5B) -> Convert to English QWERTY
    if (code >= 0x0e01 && code <= 0x0e5b && TH_TO_EN_MAP[ch] !== undefined) {
      result += TH_TO_EN_MAP[ch];
    }
    // English/ASCII printable character -> Convert to Thai Kedmanee
    else if (EN_TO_TH_MAP[ch] !== undefined) {
      result += EN_TO_TH_MAP[ch];
    }
    // Whitespace, newline, unmapped characters, emojis remain as-is
    else {
      result += ch;
    }
  }
  return result;
}

/**
 * Determines the intended target keyboard layout ("th" or "en") after swapping
 * mistyped characters from `originalText` to `convertedText`.
 * Returns `null` when no characters were converted or direction is ambiguous.
 */
export function detectSwappedTargetLanguage(
  originalText: string,
  convertedText?: string
): "th" | "en" | null {
  if (!originalText) return null;
  const swapped = convertedText ?? swapKeyboardLayout(originalText);
  if (!swapped || swapped === originalText) return null;

  let toThCount = 0;
  let toEnCount = 0;
  for (const ch of originalText) {
    const code = ch.charCodeAt(0);
    if (code >= 0x0e01 && code <= 0x0e5b && TH_TO_EN_MAP[ch] !== undefined) {
      toEnCount++;
    } else if (EN_TO_TH_MAP[ch] !== undefined) {
      toThCount++;
    }
  }

  if (toThCount === 0 && toEnCount === 0) return null;
  if (toThCount > toEnCount) return "th";
  if (toEnCount > toThCount) return "en";

  let thaiChars = 0;
  let asciiLetters = 0;
  for (const ch of swapped) {
    const code = ch.charCodeAt(0);
    if (code >= 0x0e01 && code <= 0x0e5b) {
      thaiChars++;
    } else if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) {
      asciiLetters++;
    }
  }

  if (thaiChars > asciiLetters) return "th";
  if (asciiLetters > thaiChars) return "en";
  return null;
}

export function mapTextToLanguage(text: string, targetLang: "th" | "en" | "system"): string {
  if (targetLang === "system" || !text) return text;

  let result = "";
  if (targetLang === "th") {
    for (const ch of text) {
      result += EN_TO_TH_MAP[ch] !== undefined ? EN_TO_TH_MAP[ch] : ch;
    }
  } else if (targetLang === "en") {
    for (const ch of text) {
      result += TH_TO_EN_MAP[ch] !== undefined ? TH_TO_EN_MAP[ch] : ch;
    }
  }
  return result;
}
