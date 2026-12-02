import { getSafeLocalStorage, safeSetLocalStorageItem } from "./storageUtils";

export type EmojiCategoryId =
  | "recent"
  | "smileys"
  | "people"
  | "animals"
  | "food"
  | "travel"
  | "activities"
  | "objects"
  | "symbols"
  | "flags";

export interface EmojiCategoryDefinition {
  id: Exclude<EmojiCategoryId, "recent">;
  labelKey: string;
  searchKeywords: string[];
  emojis: string[];
}

export const RECENT_EMOJIS_STORAGE_KEY = "luno_editor_recent_emojis";
export const MAX_RECENT_EMOJIS = 32;

function isoToFlag(code: string): string {
  const upper = code.toUpperCase();
  return String.fromCodePoint(
    0x1f1e6 + (upper.charCodeAt(0) - 65),
    0x1f1e6 + (upper.charCodeAt(1) - 65),
  );
}

/**
 * Complete ISO 3166-1 alpha-2 country & territory codes supported by Unicode Emoji flags (258 entries),
 * with Thailand & ASEAN placed first for convenience, followed by all remaining countries & territories.
 */
const ALL_ISO_FLAG_CODES: readonly string[] = [
  // Thailand & ASEAN
  "TH", "LA", "VN", "KH", "MM", "MY", "SG", "ID", "PH", "BN",
  // All remaining Unicode Emoji 15.1 regional indicator flags (A-Z)
  "AC", "AD", "AE", "AF", "AG", "AI", "AL", "AM", "AO", "AQ", "AR", "AS", "AT", "AU", "AW", "AX", "AZ",
  "BA", "BB", "BD", "BE", "BF", "BG", "BH", "BI", "BJ", "BL", "BM", "BO", "BQ", "BR", "BS", "BT", "BV", "BW", "BY", "BZ",
  "CA", "CC", "CD", "CF", "CG", "CH", "CI", "CK", "CL", "CM", "CN", "CO", "CP", "CR", "CU", "CV", "CW", "CX", "CY", "CZ",
  "DE", "DG", "DJ", "DK", "DM", "DO", "DZ",
  "EA", "EC", "EE", "EG", "EH", "ER", "ES", "ET", "EU",
  "FI", "FJ", "FK", "FM", "FO", "FR",
  "GA", "GB", "GD", "GE", "GF", "GG", "GH", "GI", "GL", "GM", "GN", "GP", "GQ", "GR", "GS", "GT", "GU", "GW", "GY",
  "HK", "HM", "HN", "HR", "HT", "HU",
  "IC", "IE", "IL", "IM", "IN", "IO", "IQ", "IR", "IS", "IT",
  "JE", "JM", "JO", "JP",
  "KE", "KG", "KI", "KM", "KN", "KP", "KR", "KW", "KY", "KZ",
  "LB", "LC", "LI", "LK", "LR", "LS", "LT", "LU", "LV", "LY",
  "MA", "MC", "MD", "ME", "MF", "MG", "MH", "MK", "ML", "MN", "MO", "MP", "MQ", "MR", "MS", "MT", "MU", "MV", "MW", "MX", "MZ",
  "NA", "NC", "NE", "NF", "NG", "NI", "NL", "NO", "NP", "NR", "NU", "NZ",
  "OM",
  "PA", "PE", "PF", "PG", "PK", "PL", "PM", "PN", "PR", "PS", "PT", "PW", "PY",
  "QA",
  "RE", "RO", "RS", "RU", "RW",
  "SA", "SB", "SC", "SD", "SE", "SH", "SI", "SJ", "SK", "SL", "SM", "SN", "SO", "SR", "SS", "ST", "SV", "SX", "SY", "SZ",
  "TA", "TC", "TD", "TF", "TG", "TJ", "TK", "TL", "TM", "TN", "TO", "TR", "TT", "TV", "TW", "TZ",
  "UA", "UG", "UM", "UN", "US", "UY", "UZ",
  "VA", "VC", "VE", "VG", "VI", "VU",
  "WF", "WS",
  "XK",
  "YE", "YT",
  "ZA", "ZM", "ZW",
];

const SPECIAL_AND_SUBDIVISION_FLAGS: readonly string[] = [
  "🏁", "🚩", "🎌", "🏴", "🏳️", "🏳️‍🌈", "🏳️‍⚧️", "🏴‍☠️",
  "🏴󠁧󠁢󠁥󠁮󠁧󠁿", "🏴󠁧󠁢󠁳󠁣󠁴󠁿", "🏴󠁧󠁢󠁷󠁬󠁳󠁿",
];

/**
 * Comprehensive Unicode emoji catalog organized into the 9 standard categories.
 * Deduplicated per category for fast rendering in the editor emoji picker.
 */
export const EDITOR_EMOJI_CATEGORIES: EmojiCategoryDefinition[] = [
  {
    id: "smileys",
    labelKey: "editor.emojiCatSmileys",
    searchKeywords: [
      "smiley", "smileys", "emotion", "face", "happy", "sad", "love", "heart", "laugh", "cry", "angry",
      "ใบหน้า", "อารมณ์", "ยิ้ม", "หัวเราะ", "ร้องไห้", "โกรธ", "รัก", "หัวใจ", "หน้ายิ้ม",
    ],
    emojis: [
      // Smiling & Positive
      "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂", "🙂", "🙃",
      "🫠", "😉", "😊", "😇", "🥰", "😍", "🤩", "😘", "😗", "☺️",
      "😚", "😙", "🥲", "😋", "😛", "😜", "🤪", "😝", "🤑", "🤗",
      "🤭", "🫢", "🫣", "🤫", "🤔", "🫡", "🤐", "🤨", "😐", "😑",
      "😶", "🫥", "😶‍🌫️", "😏", "😒", "🙄", "😬", "😮‍💨", "🤥", "🫨",
      // Sleepy, Unwell & Cool
      "😌", "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕", "🤢", "🤮",
      "🤧", "🥵", "🥶", "🥴", "😵", "😵‍💫", "🤯", "🤠", "🥳", "🥸",
      "😎", "🤓", "🧐",
      // Concerned, Sad & Angry
      "😕", "🫤", "😟", "🙁", "☹️", "😮", "😯", "😲", "😳", "🥺",
      "🥹", "😦", "😧", "😨", "😰", "😥", "😢", "😭", "😱", "😖",
      "😣", "😞", "😓", "😩", "😫", "🥱", "😤", "😡", "😠", "🤬",
      // Costume, Creature & Expressive
      "😈", "👿", "💀", "☠️", "💩", "🤡", "👹", "👺", "👻", "👽",
      "👾", "🤖",
      // Cat & Monkey Faces
      "😺", "😸", "😹", "😻", "😼", "😽", "🙀", "😿", "😾",
      "🙈", "🙉", "🙊",
      // Hearts & Emotion Symbols
      "💌", "💘", "💝", "💖", "💗", "💓", "💞", "💕", "💟", "❣️",
      "💔", "❤️‍🔥", "❤️‍🩹", "❤️", "🩷", "🧡", "💛", "💚", "💙", "🩵",
      "💜", "🤎", "🖤", "🩶", "🤍", "💋", "💯", "💢", "💥", "💫",
      "💦", "💨", "🕳️", "💬", "👁️‍🗨️", "🗨️", "🗯️", "💭", "💤",
    ],
  },
  {
    id: "people",
    labelKey: "editor.emojiCatPeople",
    searchKeywords: [
      "people", "person", "hand", "gesture", "body", "family", "thumbs", "clap", "pray", "work",
      "ผู้คน", "ร่างกาย", "มือ", "ท่าทาง", "ยกนิ้ว", "ปรบมือ", "ไหว้", "ครอบครัว", "อาชีพ",
    ],
    emojis: [
      // Hand Gestures
      "👋", "🤚", "🖐️", "✋", "🖖", "🫱", "🫲", "🫳", "🫴", "🫷",
      "🫸", "👌", "🤌", "🤏", "✌️", "🤞", "🫰", "🤟", "🤘", "🤙",
      "👈", "👉", "👆", "🖕", "👇", "☝️", "🫵", "👍", "👎", "✊",
      "👊", "🤛", "🤜", "👏", "🙌", "🫶", "👐", "🤲", "🤝", "🙏",
      "✍️", "💅", "🤳", "💪", "🦾", "🦿",
      // Body Parts
      "🦵", "🦶", "👂", "🦻", "👃", "🧠", "🫀", "🫁", "🦷", "🦴",
      "👀", "👁️", "👅", "👄", "🫦",
      // People & Ages
      "👶", "🧒", "👦", "👧", "🧑", "👱", "👨", "🧔", "👩", "🧓",
      "👴", "👵", "🙍", "🙎", "🙅", "🙆", "💁", "🙋", "🧏", "🙇",
      "🤦", "🤷",
      // Professions & Roles
      "👮", "🕵️", "💂", "🥷", "👷", "🫅", "🤴", "👸", "👳", "👲",
      "🧕", "🤵", "👰", "🤰", "🤱", "👼", "🎅", "🤶", "🦸", "🦹",
      "🧙", "🧚", "🧛", "🧜", "🧝", "🧞", "🧟", "🧌",
      // People Activities & Poses
      "💆", "💇", "🚶", "🧍", "🧎", "🏃", "💃", "🕺", "🕴️", "👯",
      "🧖", "🧗", "🤺", "🏇", "⛷️", "🏂", "🏌️", "🏄", "🚣", "🏊",
      "⛹️", "🏋️", "🚴", "🚵", "🤸", "🤼", "🤽", "🤾", "🤹", "🧘",
      "🛀", "🛌", "🧑‍🤝‍🧑", "👭", "👫", "👬", "💏", "💑", "👨‍👩‍👧‍👦",
      "🗣️", "👤", "👥", "🫂", "👣",
    ],
  },
  {
    id: "animals",
    labelKey: "editor.emojiCatAnimals",
    searchKeywords: [
      "animal", "animals", "nature", "pet", "dog", "cat", "bird", "flower", "plant", "tree", "leaf",
      "สัตว์", "ธรรมชาติ", "หมา", "แมว", "นก", "ปลา", "ดอกไม้", "ต้นไม้", "ใบไม้",
    ],
    emojis: [
      // Mammals
      "🐵", "🐒", "🦍", "🦧", "🐶", "🐕", "🦮", "🐩", "🐺", "🦊",
      "🦝", "🐱", "🐈", "🐈‍⬛", "🦁", "🐯", "🐅", "🐆", "🐴", "🫎",
      "🫏", "🐎", "🦄", "🦓", "🦌", "🦬", "🐮", "🐂", "🐃", "🐄",
      "🐷", "🐖", "🐗", "🐽", "🐏", "🐑", "🐐", "🐪", "🐫", "🦙",
      "🦒", "🐘", "🦣", "🦏", "🦛", "🐭", "🐁", "🐀", "🐹", "🐰",
      "🐇", "🐿️", "🦫", "🦔", "🦇", "🐻", "🐻‍❄️", "🐨", "🐼", "🦥",
      "🦦", "🦨", "🦘", "🦡", "🐾",
      // Birds
      "🦃", "🐔", "🐓", "🐣", "🐤", "🐥", "🐦", "🐧", "🕊️", "🦅",
      "🦆", "🦢", "🦉", "🦤", "🪶", "🦩", "🦚", "🦜", "🪽", "🐦‍⬛",
      "🪿",
      // Amphibians, Reptiles & Marine
      "🐸", "🐊", "🐢", "🦎", "🐍", "🐲", "🐉", "🦕", "🦖", "🐳",
      "🐋", "🐬", "🦭", "🐟", "🐠", "🐡", "🦈", "🐙", "🐚", "🪸",
      "🪼", "🦀", "🦞", "🦐", "🦑", "🦪",
      // Bugs
      "🐌", "🦋", "🐛", "🐜", "🐝", "🪲", "🐞", "🦗", "🪳", "🕷️",
      "🕸️", "🦂", "🦟", "🪰", "🪱", "🦠",
      // Plants & Flowers
      "💐", "🌸", "💮", "🪷", "🏵️", "🌹", "🥀", "🌺", "🌻", "🌼",
      "🌷", "🪻", "🌱", "🪴", "🌲", "🌳", "🌴", "🌵", "🌾", "🌿",
      "☘️", "🍀", "🍁", "🍂", "🍃", "🪹", "🪺", "🍄",
    ],
  },
  {
    id: "food",
    labelKey: "editor.emojiCatFood",
    searchKeywords: [
      "food", "drink", "fruit", "vegetable", "coffee", "tea", "cake", "pizza", "burger", "rice", "noodle",
      "อาหาร", "เครื่องดื่ม", "ผลไม้", "ผัก", "กาแฟ", "ชา", "ขนม", "เค้ก", "ข้าว", "ก๋วยเตี๋ยว",
    ],
    emojis: [
      // Fruits
      "🍇", "🍈", "🍉", "🍊", "🍋", "🍌", "🍍", "🥭", "🍎", "🍏",
      "🍐", "🍑", "🍒", "🍓", "🫐", "🥝", "🍅", "🫒", "🥥",
      // Vegetables
      "🥑", "🍆", "🥔", "🥕", "🌽", "🌶️", "🫑", "🥒", "🥬", "🥦",
      "🧄", "🧅", "🥜", "🫘", "🌰", "🫚", "🫛",
      // Prepared Food
      "🍞", "🥐", "🥖", "🫓", "🥨", "🥯", "🥞", "🧇", "🧀", "🍖",
      "🍗", "🥩", "🥓", "🍔", "🍟", "🍕", "🌭", "🥪", "🌮", "🌯",
      "🫔", "🥙", "🧆", "🥚", "🍳", "🥘", "🍲", "🫕", "🥣", "🥗",
      "🍿", "🧈", "🧂", "🥫",
      // Asian & Seafood
      "🍱", "🍘", "🍙", "🍚", "🍛", "🍜", "🍝", "🍠", "🍢", "🍣",
      "🍤", "🍥", "🥮", "🍡", "🥟", "🥠", "🥡",
      // Sweets & Desserts
      "🍦", "🍧", "🍨", "🍩", "🍪", "🎂", "🍰", "🧁", "🥧", "🍫",
      "🍬", "🍭", "🍮", "🍯",
      // Drinks
      "🍼", "🥛", "☕", "🫖", "🍵", "🍶", "🍾", "🍷", "🍸", "🍹",
      "🍺", "🍻", "🥂", "🥃", "🫗", "🥤", "🧋", "🧃", "🧉", "🧊",
      // Dishware
      "🥢", "🍽️", "🍴", "🥄", "🔪", "🫙", "🏺",
    ],
  },
  {
    id: "travel",
    labelKey: "editor.emojiCatTravel",
    searchKeywords: [
      "travel", "place", "places", "car", "plane", "train", "house", "building", "weather", "sun", "moon", "world",
      "ท่องเที่ยว", "สถานที่", "เดินทาง", "รถ", "เครื่องบิน", "บ้าน", "ตึก", "อากาศ", "พระอาทิตย์", "พระจันทร์",
    ],
    emojis: [
      // Maps & Landscapes
      "🌍", "🌎", "🌏", "🌐", "🗺️", "🗾", "🧭", "🏔️", "⛰️", "🌋",
      "🗻", "🏕️", "🏖️", "🏜️", "🏝️", "🏞️",
      // Buildings & Landmarks
      "🏟️", "🏛️", "🏗️", "🧱", "🪨", "🪵", "🛖", "🏘️", "🏚️", "🏠",
      "🏡", "🏢", "🏣", "🏤", "🏥", "🏦", "🏨", "🏩", "🏪", "🏫",
      "🏬", "🏭", "🏯", "🏰", "💒", "🗼", "🗽", "⛪", "🕌", "🛕",
      "🕍", "⛩️", "🕋", "⛲", "⛺", "🌁", "🌃", "🏙️", "🌄", "🌅",
      "🌆", "🌇", "🌉", "♨️", "🎠", "🛝", "🎡", "🎢", "💈", "🎪",
      // Transport & Vehicles
      "🚂", "🚃", "🚄", "🚅", "🚆", "🚇", "🚈", "🚉", "🚊", "🚝",
      "🚞", "🚋", "🚌", "🚍", "🚎", "🚐", "🚑", "🚒", "🚓", "🚔",
      "🚕", "🚖", "🚗", "🚘", "🚙", "🛻", "🚚", "🚛", "🚜", "🏎️",
      "🏍️", "🛵", "🦽", "🦼", "🛺", "🚲", "🛴", "🛹", "🛼", "🚏",
      "🛣️", "🛤️", "🛢️", "⛽", "🛞", "🚨", "🚥", "🚦", "🛑", "🚧",
      "⚓", "🛟", "⛵", "🛶", "🚤", "🛳️", "⛴️", "🛥️", "🚢", "✈️",
      "🛩️", "🛫", "🛬", "🪂", "💺", "🚁", "🚟", "🚠", "🚡", "🛰️",
      "🚀", "🛸",
      // Time & Sky/Weather
      "🛎️", "🧳", "⌛", "⏳", "⌚", "⏰", "⏱️", "⏲️", "🕰️", "🕛",
      "🌑", "🌒", "🌓", "🌔", "🌕", "🌖", "🌗", "🌘", "🌙", "🌚",
      "🌛", "🌜", "🌡️", "☀️", "🌝", "🌞", "🪐", "⭐", "🌟", "🌠",
      "🌌", "☁️", "⛅", "⛈️", "🌤️", "🌥️", "🌦️", "🌧️", "🌨️", "🌩️",
      "🌪️", "🌫️", "🌬️", "🌀", "🌈", "🌂", "☂️", "☔", "⛱️", "⚡",
      "❄️", "☃️", "⛄", "☄️", "🔥", "💧", "🌊",
    ],
  },
  {
    id: "activities",
    labelKey: "editor.emojiCatActivities",
    searchKeywords: [
      "activity", "activities", "sport", "sports", "game", "party", "celebration", "music", "art", "trophy", "medal",
      "กิจกรรม", "กีฬา", "เกม", "ปาร์ตี้", "ฉลอง", "ดนตรี", "ศิลปะ", "ถ้วยรางวัล", "เหรียญ",
    ],
    emojis: [
      // Celebrations & Events
      "🎃", "🎄", "🎆", "🎇", "🧨", "✨", "🎈", "🎉", "🎊", "🎋",
      "🎍", "🎎", "🎏", "🎐", "🎑", "🧧", "🎀", "🎁", "🎗️", "🎟️",
      "🎫",
      // Awards & Medals
      "🎖️", "🏆", "🏅", "🥇", "🥈", "🥉",
      // Sports
      "⚽", "⚾", "🥎", "🏀", "🏐", "🏈", "🏉", "🎾", "🥏", "🎳",
      "🏏", "🏑", "🏒", "🥍", "🏓", "🏸", "🥊", "🥋", "🥅", "⛳",
      "⛸️", "🎣", "🤿", "🎽", "🎿", "🛷", "🥌",
      // Games & Hobbies
      "🎯", "🪀", "🪁", "🔫", "🎱", "🔮", "🪄", "🎮", "🕹️", "🎰",
      "🎲", "🧩", "🧸", "🪅", "🪩", "🪆", "♠️", "♥️", "♦️", "♣️",
      "♟️", "🃏", "🀄", "🎴",
      // Arts, Crafts & Music
      "🎭", "🖼️", "🎨", "🧵", "🪡", "🧶", "🪢", "🎼", "🎵", "🎶",
      "🎙️", "🎚️", "🎛️", "🎤", "🎧", "📻", "🎷", "🪗", "🎸", "🎹",
      "🎺", "🎻", "🪕", "🥁", "🪘", "🪇", "🪈",
    ],
  },
  {
    id: "objects",
    labelKey: "editor.emojiCatObjects",
    searchKeywords: [
      "object", "objects", "tech", "computer", "phone", "book", "note", "office", "tool", "money", "lock", "key", "light",
      "สิ่งของ", "อุปกรณ์", "คอมพิวเตอร์", "มือถือ", "หนังสือ", "โน้ต", "สำนักงาน", "เครื่องมือ", "เงิน", "กุญแจ", "หลอดไฟ",
    ],
    emojis: [
      // Clothing & Accessories
      "👓", "🕶️", "🥽", "🥼", "🦺", "👔", "👕", "👖", "🧣", "🧤",
      "🧥", "🧦", "👗", "👘", "🥻", "🩱", "🩲", "🩳", "👙", "👚",
      "🪭", "👛", "👜", "👝", "🛍️", "🎒", "🩴", "👞", "👟", "🥾",
      "🥿", "👠", "👡", "🩰", "👢", "🪮", "👑", "👒", "🎩", "🎓",
      "🧢", "🪖", "⛑️", "📿", "💄", "💍", "💎",
      // Sound & Media
      "🔇", "🔈", "🔉", "🔊", "📢", "📣", "📯", "🔔", "🔕",
      // Phones, Computers & Light
      "📱", "📲", "☎️", "📞", "📟", "📠", "🔋", "🪫", "🔌", "💻",
      "🖥️", "🖨️", "⌨️", "🖱️", "🖲️", "💽", "💾", "💿", "📀", "🧮",
      "🎥", "🎞️", "📽️", "🎬", "📺", "📷", "📸", "📹", "📼", "🔍",
      "🔎", "🕯️", "💡", "🔦", "🏮", "🪔",
      // Books, Paper & Money
      "📔", "📕", "📖", "📗", "📘", "📙", "📚", "📓", "📒", "📃",
      "📜", "📄", "📰", "🗞️", "📑", "🔖", "🏷️", "💰", "🪙", "💴",
      "💵", "💶", "💷", "💸", "💳", "🧾", "💹",
      // Mail & Writing
      "✉️", "📧", "📨", "📩", "📤", "📥", "📦", "📫", "📪", "📬",
      "📭", "📮", "🗳️", "✏️", "✒️", "🖋️", "🖊️", "🖌️", "🖍️", "📝",
      // Office & Organization
      "💼", "📁", "📂", "🗂️", "📅", "📆", "🗒️", "🗓️", "📇", "📈",
      "📉", "📊", "📋", "📌", "📍", "📎", "🖇️", "📏", "📐", "✂️",
      "🗃️", "🗄️", "🗑️",
      // Lock, Tools, Science & Medical
      "🔒", "🔓", "🔏", "🔐", "🔑", "🗝️", "🔨", "🪓", "⛏️", "⚒️",
      "🛠️", "🗡️", "⚔️", "💣", "🪃", "🏹", "🛡️", "🪚", "🔧", "🪛",
      "🔩", "⚙️", "🗜️", "⚖️", "🦯", "🔗", "⛓️", "🪝", "🧰", "🧲",
      "🪜", "⚗️", "🧪", "🧫", "🧬", "🔬", "🔭", "📡", "💉", "🩸",
      "💊", "🩹", "🩼", "🩺", "🩻",
      // Household
      "🚪", "🛗", "🪞", "🪟", "🛏️", "🛋️", "🪑", "🚽", "🪠", "🚿",
      "🛁", "🪤", "🪒", "🧴", "🧷", "🧹", "🧺", "🧻", "🪣", "🧼",
      "🫧", "🪥", "🧽", "🧯", "🛒", "🚬", "⚰️", "🪦", "⚱️", "🧿",
      "🪬", "🗿", "🪧", "🪪",
    ],
  },
  {
    id: "symbols",
    labelKey: "editor.emojiCatSymbols",
    searchKeywords: [
      "symbol", "symbols", "arrow", "check", "warning", "number", "math", "shape", "color", "sign", "zodiac",
      "สัญลักษณ์", "ลูกศร", "เครื่องหมาย", "ถูก", "ผิด", "เตือน", "ตัวเลข", "รูปทรง", "สี", "ราศี",
    ],
    emojis: [
      // Transport & Warning Signs
      "🏧", "🚮", "🚰", "♿", "🚹", "🚺", "🚻", "🚼", "🚾", "🛂",
      "🛃", "🛄", "🛅", "⚠️", "🚸", "⛔", "🚫", "🚳", "🚭", "🚯",
      "🚱", "🚷", "📵", "🔞", "☢️", "☣️",
      // Arrows
      "⬆️", "↗️", "➡️", "↘️", "⬇️", "↙️", "⬅️", "↖️", "↕️", "↔️",
      "↩️", "↪️", "⤴️", "⤵️", "🔃", "🔄", "🔙", "🔚", "🔛", "🔜",
      "🔝",
      // Religion & Zodiac
      "🛐", "⚛️", "🕉️", "✡️", "☸️", "☯️", "✝️", "☦️", "☪️", "☮️",
      "🕎", "🔯", "🪯", "♈", "♉", "♊", "♋", "♌", "♍", "♎",
      "♏", "♐", "♑", "♒", "♓", "⛎",
      // AV & Media Controls
      "🔀", "🔁", "🔂", "▶️", "⏩", "⏭️", "⏯️", "◀️", "⏪", "⏮️",
      "🔼", "⏫", "🔽", "⏬", "⏸️", "⏹️", "⏺️", "⏏️", "🎦", "🔅",
      "🔆", "📶", "🛜", "📳", "📴",
      // Math, Checkmarks & Punctuation
      "♀️", "♂️", "⚧️", "✖️", "➕", "➖", "➗", "🟰", "♾️", "‼️",
      "⁉️", "❓", "❔", "❕", "❗", "〰️", "💱", "💲", "⚕️", "♻️",
      "⚜️", "🔱", "📛", "🔰", "⭕", "✅", "☑️", "✔️", "❌", "❎",
      "➰", "➿", "〽️", "✳️", "✴️", "❇️", "©️", "®️", "™️",
      // Keycaps & Alphanumeric
      "#️⃣", "*️⃣", "0️⃣", "1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣", "6️⃣", "7️⃣",
      "8️⃣", "9️⃣", "🔟", "🔠", "🔡", "🔢", "🔣", "🔤", "🅰️", "🆎",
      "🅱️", "🆑", "🆒", "🆓", "ℹ️", "🆔", "Ⓜ️", "🆕", "🆖", "🅾️",
      "🆗", "🅿️", "🆘", "🆙", "🆚", "🈁", "🈂️", "🈷️", "🈶", "🈯",
      "🉐", "🈹", "🈚", "🈲", "🉑", "🈸", "🈴", "🈳", "㊗️", "㊙️",
      "🈺", "🈵",
      // Geometric Shapes
      "🔴", "🟠", "🟡", "🟢", "🔵", "🟣", "🟤", "⚫", "⚪", "🟥",
      "🟧", "🟨", "🟩", "🟦", "🟪", "🟫", "⬛", "⬜", "◼️", "◻️",
      "◾", "◽", "▪️", "▫️", "🔶", "🔷", "🔸", "🔹", "🔺", "🔻",
      "💠", "🔘", "🔳", "🔲",
    ],
  },
  {
    id: "flags",
    labelKey: "editor.emojiCatFlags",
    searchKeywords: [
      "flag", "flags", "country", "thailand", "world", "nation",
      "ธง", "ธงชาติ", "ประเทศ", "ไทย", "โลก",
    ],
    emojis: [
      ...SPECIAL_AND_SUBDIVISION_FLAGS,
      ...ALL_ISO_FLAG_CODES.map(isoToFlag),
    ],
  },
];

// Clean up any accidental stray non-emoji entries at module initialization (defensive)
for (const cat of EDITOR_EMOJI_CATEGORIES) {
  const seen = new Set<string>();
  cat.emojis = cat.emojis.filter((item) => {
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) return false;
    seen.add(trimmed);
    return true;
  });
}

export function getRecentEmojis(): string[] {
  const storage = getSafeLocalStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(RECENT_EMOJIS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === "string" && item.trim().length > 0)
      .slice(0, MAX_RECENT_EMOJIS);
  } catch {
    return [];
  }
}

export function recordRecentEmoji(emoji: string): string[] {
  const normalized = emoji.trim();
  if (!normalized) return getRecentEmojis();
  const existing = getRecentEmojis().filter((item) => item !== normalized);
  const next = [normalized, ...existing].slice(0, MAX_RECENT_EMOJIS);
  safeSetLocalStorageItem(RECENT_EMOJIS_STORAGE_KEY, JSON.stringify(next), {
    maxEntryChars: 4096,
  });
  return next;
}
