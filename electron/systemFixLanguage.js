const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { spawn, execFile } = require("child_process");
const {
  TH_TO_EN_MAP,
  swapKeyboardLayout,
  detectSwappedTargetLanguage,
  buildWebViewFixLanguageScript,
} = require("./thaiKeyboardMapper");

const GLOBAL_FIX_LANGUAGE_SHORTCUT = "CommandOrControl+Shift+L";

const SHORTCUT_KEY_SPECS = {
  Space: { code: "Space", vk: 0x20 },
  Tab: { code: "Tab", vk: 0x09 },
  Return: { code: "Enter", vk: 0x0d },
  Backspace: { code: "Backspace", vk: 0x08 },
  Delete: { code: "Delete", vk: 0x2e },
  Insert: { code: "Insert", vk: 0x2d },
  Home: { code: "Home", vk: 0x24 },
  End: { code: "End", vk: 0x23 },
  PageUp: { code: "PageUp", vk: 0x21 },
  PageDown: { code: "PageDown", vk: 0x22 },
  Up: { code: "ArrowUp", vk: 0x26 },
  Down: { code: "ArrowDown", vk: 0x28 },
  Left: { code: "ArrowLeft", vk: 0x25 },
  Right: { code: "ArrowRight", vk: 0x27 },
  "`": { code: "Backquote", vk: 0xc0 },
  "-": { code: "Minus", vk: 0xbd },
  "=": { code: "Equal", vk: 0xbb },
  "[": { code: "BracketLeft", vk: 0xdb },
  "]": { code: "BracketRight", vk: 0xdd },
  "\\": { code: "Backslash", vk: 0xdc },
  ";": { code: "Semicolon", vk: 0xba },
  "'": { code: "Quote", vk: 0xde },
  ",": { code: "Comma", vk: 0xbc },
  ".": { code: "Period", vk: 0xbe },
  "/": { code: "Slash", vk: 0xbf },
};

const SHIFTED_SYMBOL_TO_BASE = {
  "!": "1",
  "@": "2",
  "#": "3",
  $: "4",
  "%": "5",
  "^": "6",
  "&": "7",
  "*": "8",
  "(": "9",
  ")": "0",
  _: "-",
  "+": "=",
  "{": "[",
  "}": "]",
  "|": "\\",
  ":": ";",
  '"': "'",
  "<": ",",
  ">": ".",
  "?": "/",
  "~": "`",
};

const NAMED_KEY_ALIASES = {
  space: "Space",
  spacebar: "Space",
  tab: "Tab",
  enter: "Return",
  return: "Return",
  backspace: "Backspace",
  delete: "Delete",
  del: "Delete",
  insert: "Insert",
  ins: "Insert",
  home: "Home",
  end: "End",
  pageup: "PageUp",
  pgup: "PageUp",
  pagedown: "PageDown",
  pgdn: "PageDown",
  up: "Up",
  arrowup: "Up",
  down: "Down",
  arrowdown: "Down",
  left: "Left",
  arrowleft: "Left",
  right: "Right",
  arrowright: "Right",
  plus: "=",
  minus: "-",
  backslash: "\\",
  comma: ",",
  period: ".",
  slash: "/",
  semicolon: ";",
  quote: "'",
  backquote: "`",
};

const RESERVED_GLOBAL_ACCELERATORS = new Set([
  "Alt+Tab",
  "Alt+F4",
  "CommandOrControl+Alt+Delete",
  "CommandOrControl+C",
  "CommandOrControl+V",
  "CommandOrControl+X",
  "CommandOrControl+A",
  "CommandOrControl+Z",
  "CommandOrControl+Y",
]);

function normalizeMainAcceleratorKey(rawToken) {
  if (!rawToken || typeof rawToken !== "string") return null;
  const trimmed = rawToken.trim();
  if (!trimmed) return null;

  if (trimmed.length === 1) {
    const mapped = TH_TO_EN_MAP[trimmed] || trimmed;
    const base = SHIFTED_SYMBOL_TO_BASE[mapped] || mapped;
    if (/^[a-zA-Z]$/.test(base)) {
      const upper = base.toUpperCase();
      return { key: upper, code: `Key${upper}`, vk: upper.charCodeAt(0) };
    }
    if (/^[0-9]$/.test(base)) {
      return { key: base, code: `Digit${base}`, vk: base.charCodeAt(0) };
    }
    if (SHORTCUT_KEY_SPECS[base]) {
      return { key: base, ...SHORTCUT_KEY_SPECS[base] };
    }
    return null;
  }

  if (/^F([1-9]|1[0-2])$/i.test(trimmed)) {
    const upper = trimmed.toUpperCase();
    const fnNum = parseInt(upper.slice(1), 10);
    return { key: upper, code: upper, vk: 0x6f + fnNum };
  }

  const alias = NAMED_KEY_ALIASES[trimmed.toLowerCase()];
  if (alias && SHORTCUT_KEY_SPECS[alias]) {
    return { key: alias, ...SHORTCUT_KEY_SPECS[alias] };
  }
  return null;
}

function parseGlobalShortcutAccelerator(raw) {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const tokens = trimmed
    .split("+")
    .map((p) => p.trim())
    .filter((p, idx, arr) => p.length > 0 || (idx === arr.length - 1 && trimmed.endsWith("++")));

  if (tokens.length === 0) return null;

  let ctrl = false;
  let alt = false;
  let shift = false;
  let keySpec = null;

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (
      lower === "commandorcontrol" ||
      lower === "cmdorctrl" ||
      lower === "ctrl" ||
      lower === "control" ||
      lower === "cmd" ||
      lower === "command" ||
      lower === "mod"
    ) {
      ctrl = true;
      continue;
    }
    if (lower === "alt" || lower === "option" || lower === "opt") {
      alt = true;
      continue;
    }
    if (lower === "shift") {
      shift = true;
      continue;
    }
    const spec = normalizeMainAcceleratorKey(token === "" ? "+" : token);
    if (!spec || keySpec !== null) return null;
    keySpec = spec;
  }

  if (!keySpec) return null;

  const isFnKey = /^F([1-9]|1[0-2])$/.test(keySpec.key);
  if (!ctrl && !alt && !isFnKey) return null;

  const parts = [];
  if (ctrl) parts.push("CommandOrControl");
  if (alt) parts.push("Alt");
  if (shift) parts.push("Shift");
  parts.push(keySpec.key);
  const accelerator = parts.join("+");

  if (RESERVED_GLOBAL_ACCELERATORS.has(accelerator)) return null;

  return {
    accelerator,
    ctrl,
    alt,
    shift,
    key: keySpec.key,
    code: keySpec.code,
    vk: keySpec.vk,
  };
}

function normalizeGlobalShortcutAccelerator(raw) {
  const parsed = parseGlobalShortcutAccelerator(raw);
  return parsed ? parsed.accelerator : GLOBAL_FIX_LANGUAGE_SHORTCUT;
}

function matchesBeforeInputShortcut(input, parsed) {
  if (!input || !parsed || input.type !== "keyDown") return false;
  const ctrlOrCmd = Boolean(input.control || input.meta);
  if (ctrlOrCmd !== parsed.ctrl) return false;
  if (Boolean(input.alt) !== parsed.alt) return false;
  if (Boolean(input.shift) !== parsed.shift) return false;

  if (typeof input.code === "string" && input.code) {
    if (input.code === parsed.code) return true;
    if (parsed.key === "Return" && input.code === "NumpadEnter") return true;
    if (/^[0-9]$/.test(parsed.key) && input.code === `Numpad${parsed.key}`) return true;
  }

  if (typeof input.key === "string" && input.key) {
    const spec = normalizeMainAcceleratorKey(input.key);
    if (spec && spec.key === parsed.key) return true;
  }

  return false;
}
const WM_INPUTLANGCHANGE = 0x0051;
const WM_LUNO_FIX_LANGUAGE = 0x804c; // WM_APP + 'L'
const WM_LUNO_KEYBOARD_LANG_CHANGED = 0x804d; // WM_APP + 'M'
const HELPER_EXE_NAME = "LunoFixLang.exe";
const HELPER_CONFIG_FILE = "fix-language-helper.json";
const HELPER_STATUS_FILE = "fix-language-helper-status.json";

function decodeWin32PointerBuffer(buf) {
  if (!buf || !Buffer.isBuffer(buf)) return 0;
  if (buf.length >= 8 && typeof buf.readBigUInt64LE === "function") {
    return Number(buf.readBigUInt64LE(0) & 0xffffffffn);
  }
  if (buf.length >= 4) {
    return buf.readUInt32LE(0);
  }
  return 0;
}

function decodeHklLanguage(lParamBuf) {
  const raw = decodeWin32PointerBuffer(lParamBuf);
  if (!raw) return null;
  const primaryLang = (raw & 0xffff) & 0x3ff;
  return primaryLang === 0x1e ? "th" : "en";
}

function decodeLangFlagParam(wParamBuf) {
  if (!wParamBuf || !Buffer.isBuffer(wParamBuf) || wParamBuf.length === 0) return null;
  return decodeWin32PointerBuffer(wParamBuf) === 1 ? "th" : "en";
}

function isPotentialLayoutSwitchInput(input) {
  if (!input) return false;
  const code = typeof input.code === "string" ? input.code : "";
  const key = typeof input.key === "string" ? input.key : "";
  const isMetaKey =
    key === "Meta" ||
    key === "OS" ||
    code === "MetaLeft" ||
    code === "MetaRight" ||
    code === "OSLeft" ||
    code === "OSRight";
  if (isMetaKey || (input.meta && (code === "Space" || key === " "))) {
    return true;
  }
  if (code === "Backquote" || key === "`" || key === "~") {
    return !input.control && !input.alt && !input.meta;
  }
  const isShift = key === "Shift" || code === "ShiftLeft" || code === "ShiftRight";
  const isAlt = key === "Alt" || code === "AltLeft" || code === "AltRight";
  const isCtrl = key === "Control" || code === "ControlLeft" || code === "ControlRight";
  if ((input.alt && isShift) || (input.shift && isAlt)) return true;
  if ((input.control && isShift) || (input.shift && isCtrl)) return true;
  return false;
}

const WIN32_WORKER_SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;

public static class LunoWin32Input {
  [DllImport("user32.dll")]
  public static extern uint GetClipboardSequenceNumber();

  [DllImport("user32.dll")]
  public static extern short GetAsyncKeyState(int vKey);

  [DllImport("user32.dll")]
  public static extern uint MapVirtualKey(uint uCode, uint uMapType);

  [DllImport("user32.dll", SetLastError = true)]
  public static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);

  [DllImport("user32.dll")]
  public static extern int GetKeyboardLayoutList(int nBuff, [Out] IntPtr[] lpList);

  [DllImport("user32.dll")]
  public static extern IntPtr GetKeyboardLayout(uint idThread);

  [DllImport("user32.dll")]
  public static extern IntPtr GetForegroundWindow();

  [DllImport("user32.dll", SetLastError = true)]
  public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);

  [DllImport("user32.dll", SetLastError = true)]
  public static extern bool PostMessage(IntPtr hWnd, uint msg, IntPtr wParam, IntPtr lParam);

  [DllImport("user32.dll")]
  public static extern bool IsWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool GetGUIThreadInfo(uint idThread, ref GUITHREADINFO lpgui);

  [StructLayout(LayoutKind.Sequential)]
  public struct RECT {
    public int left;
    public int top;
    public int right;
    public int bottom;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct GUITHREADINFO {
    public int cbSize;
    public uint flags;
    public IntPtr hwndActive;
    public IntPtr hwndFocus;
    public IntPtr hwndCapture;
    public IntPtr hwndMenuOwner;
    public IntPtr hwndMoveSize;
    public IntPtr hwndCaret;
    public RECT rcCaret;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct INPUT {
    public uint type;
    public InputUnion u;
  }

  [StructLayout(LayoutKind.Explicit)]
  public struct InputUnion {
    [FieldOffset(0)] public MOUSEINPUT mi;
    [FieldOffset(0)] public KEYBDINPUT ki;
    [FieldOffset(0)] public HARDWAREINPUT hi;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct MOUSEINPUT {
    public int dx;
    public int dy;
    public uint mouseData;
    public uint dwFlags;
    public uint time;
    public IntPtr dwExtraInfo;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct KEYBDINPUT {
    public ushort wVk;
    public ushort wScan;
    public uint dwFlags;
    public uint time;
    public IntPtr dwExtraInfo;
  }

  [StructLayout(LayoutKind.Sequential)]
  public struct HARDWAREINPUT {
    public uint uMsg;
    public ushort wParamL;
    public ushort wParamH;
  }

  private const uint INPUT_KEYBOARD = 1;
  private const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
  private const uint KEYEVENTF_KEYUP = 0x0002;
  private const ushort VK_SHIFT = 0x10;
  private const ushort VK_CONTROL = 0x11;
  private const ushort VK_MENU = 0x12;
  private const ushort VK_LWIN = 0x5B;
  private const ushort VK_RWIN = 0x5C;
  private const ushort VK_LSHIFT = 0xA0;
  private const ushort VK_RSHIFT = 0xA1;
  private const ushort VK_LCONTROL = 0xA2;
  private const ushort VK_RCONTROL = 0xA3;
  private const ushort VK_LMENU = 0xA4;
  private const ushort VK_RMENU = 0xA5;
  private const ushort VK_MENU_MASK = 0xE8;
  private const ushort VK_L = 0x4C;
  private const ushort VK_C = 0x43;
  private const ushort VK_V = 0x56;

  private static bool IsKeyDown(int vk) {
    return (GetAsyncKeyState(vk) & 0x8000) != 0;
  }

  private static bool IsExtendedKey(ushort vk) {
    switch (vk) {
      case VK_RCONTROL:
      case VK_RMENU:
      case VK_LWIN:
      case VK_RWIN:
      case 0x21:
      case 0x22:
      case 0x23:
      case 0x24:
      case 0x25:
      case 0x26:
      case 0x27:
      case 0x28:
      case 0x2D:
      case 0x2E:
        return true;
      default:
        return false;
    }
  }

  private static INPUT MakeKey(ushort vk, bool keyUp) {
    INPUT inp = new INPUT();
    inp.type = INPUT_KEYBOARD;
    inp.u.ki.wVk = vk;
    inp.u.ki.wScan = vk == VK_MENU_MASK ? (ushort)0 : (ushort)MapVirtualKey(vk, 0);
    uint flags = keyUp ? KEYEVENTF_KEYUP : 0;
    if (IsExtendedKey(vk)) {
      flags |= KEYEVENTF_EXTENDEDKEY;
    }
    inp.u.ki.dwFlags = flags;
    inp.u.ki.time = 0;
    inp.u.ki.dwExtraInfo = IntPtr.Zero;
    return inp;
  }

  private static void SendSingleKey(ushort vk, bool keyUp) {
    INPUT[] single = new INPUT[] { MakeKey(vk, keyUp) };
    SendInput(1, single, Marshal.SizeOf(typeof(INPUT)));
  }

  private static void SuppressMenuActivationIfNeeded() {
    if (IsKeyDown(VK_LMENU) || IsKeyDown(VK_RMENU) || IsKeyDown(VK_MENU) || IsKeyDown(VK_LWIN) || IsKeyDown(VK_RWIN)) {
      INPUT[] mask = new INPUT[] {
        MakeKey(VK_MENU_MASK, false),
        MakeKey(VK_MENU_MASK, true)
      };
      SendInput((uint)mask.Length, mask, Marshal.SizeOf(typeof(INPUT)));
    }
  }

  private static void WaitForModifiersRelease(int maxWaitMs, ushort triggerVk) {
    SuppressMenuActivationIfNeeded();
    int[] keys = new int[] {
      VK_LSHIFT, VK_RSHIFT, VK_SHIFT,
      VK_LCONTROL, VK_RCONTROL, VK_CONTROL,
      VK_LMENU, VK_RMENU, VK_MENU,
      VK_LWIN, VK_RWIN,
      triggerVk != 0 ? (int)triggerVk : (int)VK_L
    };
    int elapsed = 0;
    while (elapsed < maxWaitMs) {
      bool anyDown = false;
      for (int i = 0; i < keys.Length; i++) {
        if (IsKeyDown(keys[i])) {
          anyDown = true;
          break;
        }
      }
      if (!anyDown) break;
      Thread.Sleep(10);
      elapsed += 10;
    }
    Thread.Sleep(25);
  }

  private static void ReleaseConflictingModifiers(ushort triggerVk) {
    List<INPUT> list = new List<INPUT>();

    bool lShift = IsKeyDown(VK_LSHIFT);
    bool rShift = IsKeyDown(VK_RSHIFT);
    if (lShift) list.Add(MakeKey(VK_LSHIFT, true));
    if (rShift) list.Add(MakeKey(VK_RSHIFT, true));
    if (!lShift && !rShift && IsKeyDown(VK_SHIFT)) list.Add(MakeKey(VK_SHIFT, true));

    bool lAlt = IsKeyDown(VK_LMENU);
    bool rAlt = IsKeyDown(VK_RMENU);
    if (lAlt) list.Add(MakeKey(VK_LMENU, true));
    if (rAlt) list.Add(MakeKey(VK_RMENU, true));
    if (!lAlt && !rAlt && IsKeyDown(VK_MENU)) list.Add(MakeKey(VK_MENU, true));

    if (IsKeyDown(VK_LWIN)) list.Add(MakeKey(VK_LWIN, true));
    if (IsKeyDown(VK_RWIN)) list.Add(MakeKey(VK_RWIN, true));

    ushort effectiveTrigger = triggerVk != 0 ? triggerVk : VK_L;
    if (effectiveTrigger != VK_LSHIFT && effectiveTrigger != VK_RSHIFT && effectiveTrigger != VK_SHIFT &&
        effectiveTrigger != VK_LMENU && effectiveTrigger != VK_RMENU && effectiveTrigger != VK_MENU &&
        effectiveTrigger != VK_LCONTROL && effectiveTrigger != VK_RCONTROL && effectiveTrigger != VK_CONTROL &&
        effectiveTrigger != VK_LWIN && effectiveTrigger != VK_RWIN &&
        IsKeyDown(effectiveTrigger)) {
      list.Add(MakeKey(effectiveTrigger, true));
    }

    bool lCtrl = IsKeyDown(VK_LCONTROL);
    bool rCtrl = IsKeyDown(VK_RCONTROL);
    if (lCtrl) list.Add(MakeKey(VK_LCONTROL, true));
    if (rCtrl) list.Add(MakeKey(VK_RCONTROL, true));
    if (!lCtrl && !rCtrl && IsKeyDown(VK_CONTROL)) list.Add(MakeKey(VK_CONTROL, true));

    if (list.Count > 0) {
      SendInput((uint)list.Count, list.ToArray(), Marshal.SizeOf(typeof(INPUT)));
      Thread.Sleep(25);
    }
  }

  private static void SendCtrlKey(ushort vk, ushort triggerVk) {
    ReleaseConflictingModifiers(triggerVk);
    SendSingleKey(VK_LCONTROL, false);
    Thread.Sleep(12);
    SendSingleKey(vk, false);
    Thread.Sleep(18);
    SendSingleKey(vk, true);
    Thread.Sleep(12);
    SendSingleKey(VK_LCONTROL, true);
  }

  private static bool WaitForClipboardSequenceChange(uint seqBefore, int waitMs) {
    int elapsed = 0;
    while (elapsed < waitMs) {
      if (GetClipboardSequenceNumber() != seqBefore) {
        Thread.Sleep(25);
        return true;
      }
      Thread.Sleep(10);
      elapsed += 10;
    }
    return false;
  }

  public static string CopySelection(int releaseWaitMs, int clipboardWaitMs, ushort triggerVk) {
    WaitForModifiersRelease(releaseWaitMs, triggerVk);
    int firstWaitMs = clipboardWaitMs > 220 ? 220 : clipboardWaitMs;
    int secondWaitMs = clipboardWaitMs > firstWaitMs ? (clipboardWaitMs - firstWaitMs) : 240;

    uint seqBefore = GetClipboardSequenceNumber();
    SendCtrlKey(VK_C, triggerVk);
    if (WaitForClipboardSequenceChange(seqBefore, firstWaitMs)) {
      return "COPIED";
    }

    Thread.Sleep(25);
    seqBefore = GetClipboardSequenceNumber();
    SendCtrlKey(VK_C, triggerVk);
    return WaitForClipboardSequenceChange(seqBefore, secondWaitMs) ? "COPIED" : "UNCHANGED";
  }

  public static string PasteClipboard(ushort triggerVk) {
    SendCtrlKey(VK_V, triggerVk);
    return "PASTED";
  }

  private static IntPtr FindBestKeyboardLayout(ushort targetPrimaryLang) {
    int count = GetKeyboardLayoutList(0, null);
    if (count <= 0) return IntPtr.Zero;
    IntPtr[] layouts = new IntPtr[count];
    int actual = GetKeyboardLayoutList(count, layouts);
    IntPtr fallbackLang = IntPtr.Zero;
    IntPtr preferredLang = IntPtr.Zero;
    ulong exactTarget = targetPrimaryLang == 0x1E ? 0x041E041EUL : 0x04090409UL;
    ushort preferredLangId = (ushort)(targetPrimaryLang == 0x1E ? 0x041E : 0x0409);

    for (int i = 0; i < actual; i++) {
      IntPtr hkl = layouts[i];
      ulong raw = (ulong)hkl.ToInt64() & 0xFFFFFFFFUL;
      ushort langId = (ushort)(raw & 0xFFFF);
      ushort primary = (ushort)(langId & 0x3FF);
      if (raw == exactTarget) return hkl;
      if (langId == preferredLangId && preferredLang == IntPtr.Zero) preferredLang = hkl;
      if (primary == targetPrimaryLang && fallbackLang == IntPtr.Zero) fallbackLang = hkl;
    }

    if (preferredLang != IntPtr.Zero) return preferredLang;
    return fallbackLang;
  }

  public static string SwitchKeyboardLayout(string targetLang, string hwndStr) {
    ushort targetPrimary;
    if (targetLang == "th") targetPrimary = 0x1E;
    else if (targetLang == "en") targetPrimary = 0x09;
    else return "UNSUPPORTED";

    IntPtr targetHkl = FindBestKeyboardLayout(targetPrimary);
    if (targetHkl == IntPtr.Zero) return "UNAVAILABLE";

    IntPtr explicitHwnd = IntPtr.Zero;
    if (!string.IsNullOrEmpty(hwndStr)) {
      long parsed;
      if (long.TryParse(hwndStr, out parsed) && parsed > 0) {
        IntPtr candidate = new IntPtr(parsed);
        if (IsWindow(candidate)) explicitHwnd = candidate;
      }
    }

    IntPtr fgHwnd = GetForegroundWindow();
    IntPtr topHwnd = explicitHwnd != IntPtr.Zero ? explicitHwnd : fgHwnd;
    uint dummyPid = 0;
    uint topTid = topHwnd != IntPtr.Zero ? GetWindowThreadProcessId(topHwnd, out dummyPid) : 0;

    GUITHREADINFO gti = new GUITHREADINFO();
    gti.cbSize = Marshal.SizeOf(typeof(GUITHREADINFO));
    IntPtr focusHwnd = IntPtr.Zero;
    if ((explicitHwnd == IntPtr.Zero || topHwnd == fgHwnd) && GetGUIThreadInfo(0, ref gti) && gti.hwndFocus != IntPtr.Zero && IsWindow(gti.hwndFocus)) {
      focusHwnd = gti.hwndFocus;
    } else if (topTid != 0 && GetGUIThreadInfo(topTid, ref gti) && gti.hwndFocus != IntPtr.Zero && IsWindow(gti.hwndFocus)) {
      focusHwnd = gti.hwndFocus;
    }

    uint focusTid = focusHwnd != IntPtr.Zero ? GetWindowThreadProcessId(focusHwnd, out dummyPid) : 0;
    uint checkTid = focusTid != 0 ? focusTid : topTid;
    if (checkTid != 0) {
      IntPtr currentHkl = GetKeyboardLayout(checkTid);
      if (currentHkl != IntPtr.Zero) {
        ushort currentPrimary = (ushort)(((ulong)currentHkl.ToInt64() & 0xFFFF) & 0x3FF);
        if (currentPrimary == targetPrimary) return "ALREADY";
      }
    }

    bool posted = false;
    if (focusHwnd != IntPtr.Zero) {
      posted |= PostMessage(focusHwnd, 0x0050, IntPtr.Zero, targetHkl);
    }
    if (topHwnd != IntPtr.Zero && topHwnd != focusHwnd) {
      posted |= PostMessage(topHwnd, 0x0050, IntPtr.Zero, targetHkl);
    }
    return posted ? "SWITCHED" : "FAILED";
  }
}
'@
[Console]::Out.WriteLine("READY")
[Console]::Out.Flush()
while ($true) {
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { break }
  $cmd = $line.Trim()
  if ($cmd -eq "EXIT") { break }
  elseif ($cmd -eq "COPY" -or $cmd.StartsWith("COPY ")) {
    $parts = $cmd.Split(' ', [System.StringSplitOptions]::RemoveEmptyEntries)
    [uint16]$vkArg = 0x4C
    if ($parts.Length -ge 2) {
      [uint16]$parsedVk = 0
      if ([uint16]::TryParse($parts[1], [ref]$parsedVk) -and $parsedVk -gt 0) {
        $vkArg = $parsedVk
      }
    }
    $res = [LunoWin32Input]::CopySelection(650, 500, $vkArg)
    [Console]::Out.WriteLine($res)
    [Console]::Out.Flush()
  }
  elseif ($cmd -eq "PASTE" -or $cmd.StartsWith("PASTE ")) {
    $parts = $cmd.Split(' ', [System.StringSplitOptions]::RemoveEmptyEntries)
    [uint16]$vkArg = 0x4C
    if ($parts.Length -ge 2) {
      [uint16]$parsedVk = 0
      if ([uint16]::TryParse($parts[1], [ref]$parsedVk) -and $parsedVk -gt 0) {
        $vkArg = $parsedVk
      }
    }
    $res = [LunoWin32Input]::PasteClipboard($vkArg)
    [Console]::Out.WriteLine($res)
    [Console]::Out.Flush()
  }
  elseif ($cmd.StartsWith("SWITCH_LANG ")) {
    $parts = $cmd.Split(' ', [System.StringSplitOptions]::RemoveEmptyEntries)
    $langArg = if ($parts.Length -ge 2) { $parts[1] } else { "" }
    $hwndArg = if ($parts.Length -ge 3) { $parts[2] } else { "" }
    $res = [LunoWin32Input]::SwitchKeyboardLayout($langArg, $hwndArg)
    [Console]::Out.WriteLine($res)
    [Console]::Out.Flush()
  }
  else {
    [Console]::Out.WriteLine("UNKNOWN")
    [Console]::Out.Flush()
  }
}
`;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sha256File(filePath) {
  try {
    const buf = fs.readFileSync(filePath);
    return crypto.createHash("sha256").update(buf).digest("hex");
  } catch {
    return null;
  }
}

function execHelperCommand(exePath, args, timeoutMs = 4000) {
  return new Promise((resolve) => {
    try {
      execFile(exePath, args, { windowsHide: true, timeout: timeoutMs }, (err, stdout, stderr) => {
        resolve({
          ok: !err,
          code: err && typeof err.code === "number" ? err.code : err ? 1 : 0,
          stdout: (stdout || "").trim(),
          stderr: (stderr || "").trim(),
        });
      });
    } catch {
      resolve({ ok: false, code: 1, stdout: "", stderr: "" });
    }
  });
}

function createWin32InputWorker(spawnImpl = spawn) {
  let child = null;
  let readyPromise = null;
  let stdoutBuffer = "";
  let pendingResolve = null;
  let pendingReject = null;
  let pendingTimer = null;
  let queue = Promise.resolve();
  let disposed = false;

  const cleanupChild = () => {
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
    if (pendingReject) {
      const reject = pendingReject;
      pendingResolve = null;
      pendingReject = null;
      reject(new Error("Win32 input worker closed"));
    }
    if (child) {
      try {
        child.stdin?.write("EXIT\n");
      } catch {
        /* ignore write failure during cleanup */
      }
      try {
        child.kill();
      } catch {
        /* ignore kill failure during cleanup */
      }
      child = null;
    }
    readyPromise = null;
    stdoutBuffer = "";
  };

  const ensureReady = () => {
    if (disposed) return Promise.reject(new Error("Win32 input worker disposed"));
    if (readyPromise && child && !child.killed) {
      return readyPromise;
    }

    readyPromise = new Promise((resolveReady, rejectReady) => {
      try {
        const encoded = Buffer.from(WIN32_WORKER_SCRIPT, "utf16le").toString("base64");
        const proc = spawnImpl(
          "powershell.exe",
          ["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-EncodedCommand", encoded],
          {
            windowsHide: true,
            stdio: ["pipe", "pipe", "pipe"],
          }
        );

        child = proc;
        stdoutBuffer = "";
        let isReady = false;

        const bootTimer = setTimeout(() => {
          if (!isReady) {
            cleanupChild();
            rejectReady(new Error("Win32 input worker startup timeout"));
          }
        }, 8000);

        proc.stdout.setEncoding("utf8");
        proc.stdout.on("data", (chunk) => {
          stdoutBuffer += chunk;
          let newlineIdx;
          while ((newlineIdx = stdoutBuffer.indexOf("\n")) !== -1) {
            const line = stdoutBuffer.slice(0, newlineIdx).trim();
            stdoutBuffer = stdoutBuffer.slice(newlineIdx + 1);
            if (!line) continue;

            if (!isReady) {
              if (line === "READY") {
                isReady = true;
                clearTimeout(bootTimer);
                resolveReady();
              }
              continue;
            }

            if (pendingResolve) {
              const resolve = pendingResolve;
              pendingResolve = null;
              pendingReject = null;
              if (pendingTimer) {
                clearTimeout(pendingTimer);
                pendingTimer = null;
              }
              resolve(line);
            }
          }
        });

        proc.on("error", (err) => {
          clearTimeout(bootTimer);
          cleanupChild();
          if (!isReady) rejectReady(err);
        });

        proc.on("exit", () => {
          clearTimeout(bootTimer);
          if (child === proc) {
            cleanupChild();
          }
          if (!isReady) {
            rejectReady(new Error("Win32 input worker exited before ready"));
          }
        });
      } catch (err) {
        cleanupChild();
        rejectReady(err);
      }
    });

    return readyPromise;
  };

  const sendCommand = (command, timeoutMs = 2000) => {
    const run = async () => {
      await ensureReady();
      if (!child || child.killed || !child.stdin) {
        throw new Error("Win32 input worker unavailable");
      }
      return await new Promise((resolve, reject) => {
        pendingResolve = resolve;
        pendingReject = reject;
        pendingTimer = setTimeout(() => {
          pendingResolve = null;
          pendingReject = null;
          pendingTimer = null;
          cleanupChild();
          reject(new Error(`Win32 input worker timeout on ${command}`));
        }, timeoutMs);
        try {
          child.stdin.write(`${command}\n`);
        } catch (err) {
          if (pendingTimer) {
            clearTimeout(pendingTimer);
            pendingTimer = null;
          }
          pendingResolve = null;
          pendingReject = null;
          cleanupChild();
          reject(err);
        }
      });
    };

    const next = queue.then(run, run);
    queue = next.catch(() => {});
    return next;
  };

  return {
    warmUp: () => {
      if (disposed) return;
      ensureReady().catch((err) => {
        console.warn("Win32 global fix-language worker warm-up failed:", err?.message || err);
      });
    },
    copySelection: (triggerVk = 0x4c) =>
      sendCommand(typeof triggerVk === "number" && triggerVk > 0 ? `COPY ${triggerVk}` : "COPY", 3500),
    pasteClipboard: (triggerVk = 0x4c) =>
      sendCommand(typeof triggerVk === "number" && triggerVk > 0 ? `PASTE ${triggerVk}` : "PASTE", 2500),
    switchKeyboardLayout: (targetLang, hwndStr = "") => {
      if (targetLang !== "th" && targetLang !== "en") return Promise.resolve("UNSUPPORTED");
      const cmd = hwndStr ? `SWITCH_LANG ${targetLang} ${hwndStr}` : `SWITCH_LANG ${targetLang}`;
      return sendCommand(cmd, 1500);
    },
    dispose: () => {
      disposed = true;
      cleanupChild();
    },
    stop: () => {
      cleanupChild();
    },
  };
}

function runOsascript(script) {
  return new Promise((resolve, reject) => {
    execFile("osascript", ["-e", script], { timeout: 2000 }, (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}

function createNativeHelperController({
  platform,
  userDataPath,
  sourceExePath,
  lunoAppPath,
  lunoPid = process.pid,
  spawnImpl = spawn,
  execHelperImpl = execHelperCommand,
}) {
  const helperDir = userDataPath ? path.join(userDataPath, "helper") : null;
  const deployedExePath = helperDir ? path.join(helperDir, HELPER_EXE_NAME) : null;
  const configPath = userDataPath ? path.join(userDataPath, HELPER_CONFIG_FILE) : null;
  const statusPath = userDataPath ? path.join(userDataPath, HELPER_STATUS_FILE) : null;

  const isSupported = () => {
    if (platform !== "win32" || !userDataPath) return false;
    return Boolean(
      (sourceExePath && fs.existsSync(sourceExePath)) ||
        (deployedExePath && fs.existsSync(deployedExePath))
    );
  };

  const resolveActiveExePath = () => {
    if (deployedExePath && fs.existsSync(deployedExePath)) return deployedExePath;
    if (sourceExePath && fs.existsSync(sourceExePath)) return sourceExePath;
    return null;
  };

  const readStatusFile = () => {
    if (!statusPath || !fs.existsSync(statusPath)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(statusPath, "utf8"));
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  };

  const readConfigFile = () => {
    if (!configPath || !fs.existsSync(configPath)) return null;
    try {
      const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  };

  const writeConfigFile = (payload) => {
    if (!configPath) return false;
    try {
      fs.mkdirSync(path.dirname(configPath), { recursive: true });
      fs.writeFileSync(configPath, JSON.stringify(payload, null, 2), "utf8");
      return true;
    } catch (err) {
      console.warn("Failed writing fix-language-helper.json:", err?.message || err);
      return false;
    }
  };

  const ensureDeployedBinary = async () => {
    if (!isSupported()) return null;
    if (!sourceExePath || !fs.existsSync(sourceExePath)) {
      return deployedExePath && fs.existsSync(deployedExePath) ? deployedExePath : null;
    }
    if (!deployedExePath) return sourceExePath;

    try {
      fs.mkdirSync(helperDir, { recursive: true });
      const srcHash = sha256File(sourceExePath);
      const dstHash = fs.existsSync(deployedExePath) ? sha256File(deployedExePath) : null;

      if (!dstHash || (srcHash && srcHash !== dstHash)) {
        if (fs.existsSync(deployedExePath)) {
          await execHelperImpl(deployedExePath, ["--stop"], 3000);
          await delay(80);
        }
        fs.copyFileSync(sourceExePath, deployedExePath);
      }
      return deployedExePath;
    } catch (err) {
      console.warn("Failed deploying LunoFixLang.exe to userData:", err?.message || err);
      return fs.existsSync(deployedExePath) ? deployedExePath : sourceExePath;
    }
  };

  const isRunning = async () => {
    const exePath = resolveActiveExePath();
    if (!exePath) return false;
    const res = await execHelperImpl(exePath, ["--status"], 2000);
    return res.ok && res.code === 0;
  };

  const isAutoStartInstalled = async () => {
    const exePath = resolveActiveExePath();
    if (!exePath) return false;
    const res = await execHelperImpl(exePath, ["--check-autostart"], 2000);
    return res.ok && res.code === 0;
  };

  const startOrSync = async ({
    enabled,
    shortcut = GLOBAL_FIX_LANGUAGE_SHORTCUT,
    switchKeyboardLayout = true,
    language,
    labels,
    installAutoStart = true,
  }) => {
    const exePath = await ensureDeployedBinary();
    if (!exePath) {
      return { running: false, registered: false, autoStart: false };
    }

    writeConfigFile({
      enabled: Boolean(enabled),
      shortcut: normalizeGlobalShortcutAccelerator(shortcut),
      switchKeyboardLayout: switchKeyboardLayout !== false,
      language: language || "en",
      lunoPid,
      lunoAppPath: lunoAppPath || "",
      labels: labels || {},
    });

    if (installAutoStart) {
      await execHelperImpl(exePath, ["--install-autostart", "--config", configPath], 3000);
    }

    const alreadyRunning = await isRunning();
    if (alreadyRunning) {
      await execHelperImpl(exePath, ["--reload"], 2000);
      await delay(120);
    } else {
      try {
        const proc = spawnImpl(exePath, ["--config", configPath], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
        if (proc && typeof proc.unref === "function") {
          proc.unref();
        }
      } catch (err) {
        console.warn("Failed launching LunoFixLang.exe:", err?.message || err);
        return { running: false, registered: false, autoStart: false };
      }
      const bootStartedAt = Date.now();
      while (Date.now() - bootStartedAt < 4000) {
        await delay(100);
        const st = readStatusFile();
        if (st && st.running && typeof st.updatedAt === "number" && st.updatedAt >= bootStartedAt - 1000) {
          break;
        }
      }
    }

    const runningNow = await isRunning();
    const statusJson = readStatusFile();
    const autoStart = await isAutoStartInstalled();
    return {
      running: runningNow,
      registered: runningNow && (statusJson ? Boolean(statusJson.registered) : true),
      autoStart,
    };
  };

  const stopAndUninstall = async ({ uninstallAutoStart = true } = {}) => {
    const exePath = resolveActiveExePath();
    if (!exePath) {
      return { running: false, registered: false, autoStart: false };
    }
    if (uninstallAutoStart) {
      await execHelperImpl(exePath, ["--uninstall-autostart"], 3000);
    }
    await execHelperImpl(exePath, ["--stop"], 3000);
    return { running: false, registered: false, autoStart: false };
  };

  const detachFromLunoOnQuit = ({
    enabled,
    shortcut = GLOBAL_FIX_LANGUAGE_SHORTCUT,
    switchKeyboardLayout = true,
    language,
    labels,
  }) => {
    if (!configPath) return;
    writeConfigFile({
      enabled: Boolean(enabled),
      shortcut: normalizeGlobalShortcutAccelerator(shortcut),
      switchKeyboardLayout: switchKeyboardLayout !== false,
      language: language || "en",
      lunoPid: 0,
      lunoAppPath: lunoAppPath || "",
      labels: labels || {},
    });
    const exePath = resolveActiveExePath();
    if (exePath) {
      try {
        const proc = spawnImpl(exePath, ["--reload"], {
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        });
        if (proc && typeof proc.unref === "function") {
          proc.unref();
        }
      } catch {
        /* ignore reload error during app quit */
      }
    }
  };

  const resolveHelperCommandExe = () =>
    sourceExePath && fs.existsSync(sourceExePath)
      ? sourceExePath
      : resolveActiveExePath();

  const switchKeyboardLayout = async (targetLang, hwndStr = "") => {
    if (platform !== "win32") return false;
    if (targetLang !== "th" && targetLang !== "en") return false;
    const exePath = resolveHelperCommandExe();
    if (!exePath) return false;
    const args = ["--switch-lang", targetLang];
    if (hwndStr) args.push(String(hwndStr));
    const res = await execHelperImpl(exePath, args, 2000);
    return Boolean(res.ok && res.code === 0);
  };

  const getKeyboardLanguage = async (hwndStr = "") => {
    if (platform !== "win32") return null;
    const exePath = resolveHelperCommandExe();
    if (!exePath) return null;
    const args = ["--get-lang"];
    if (hwndStr) args.push(String(hwndStr));
    const res = await execHelperImpl(exePath, args, 1500);
    if (!res.ok || res.code !== 0) return null;
    const out = (res.stdout || "").trim().toLowerCase();
    return out === "th" || out === "en" ? out : null;
  };

  const queryLiveStatus = async () => {
    const supported = isSupported();
    if (!supported) {
      return {
        supported: false,
        running: false,
        registered: false,
        autoStart: false,
      };
    }
    const running = await isRunning();
    const statusJson = readStatusFile();
    const autoStart = await isAutoStartInstalled();
    return {
      supported: true,
      running,
      registered: running && (statusJson ? Boolean(statusJson.registered) : false),
      autoStart,
    };
  };

  return {
    isSupported,
    readConfigFile,
    startOrSync,
    stopAndUninstall,
    detachFromLunoOnQuit,
    switchKeyboardLayout,
    getKeyboardLanguage,
    queryLiveStatus,
  };
}

function createSystemFixLanguageManager({
  BrowserWindow,
  webContents,
  globalShortcut,
  clipboard,
  Notification,
  getAppIcon,
  onKeyboardLanguageChanged = null,
  platform = process.platform,
  userDataPath = null,
  sourceExePath = null,
  lunoAppPath = "",
  lunoPid = process.pid,
  inputDriver = null,
  helperController = null,
  restoreDelayMs = 450,
} = {}) {
  let enabled = false;
  let shortcut = GLOBAL_FIX_LANGUAGE_SHORTCUT;
  let parsedShortcut = parseGlobalShortcutAccelerator(GLOBAL_FIX_LANGUAGE_SHORTCUT);
  let registeredElectronShortcut = null;
  let backgroundHelperEnabled = false;
  let switchKeyboardOnFix = true;
  let language = "en";
  let electronRegistered = false;
  let helperRunning = false;
  let helperRegistered = false;
  let helperAutoStart = false;
  let isProcessing = false;
  let lastCompletedAt = 0;
  let configureQueue = Promise.resolve();
  const lastNotifiedLangByWin = new WeakMap();
  const lastNativeLangEventSeqByWin = new WeakMap();
  const pendingRefreshTimersByWin = new WeakMap();
  const inflightGetLangByHwnd = new Map();
  let nativeLangEventSeq = 0;
  let labels = {
    title: "Fix language",
    selectTextFirst: "Select text before fixing language.",
  };

  const nativeHelper =
    helperController ||
    createNativeHelperController({
      platform,
      userDataPath,
      sourceExePath,
      lunoAppPath,
      lunoPid,
    });

  const win32Worker = !inputDriver && platform === "win32" ? createWin32InputWorker() : null;

  const driver = inputDriver || {
    warmUp: () => {
      if (win32Worker) win32Worker.warmUp();
    },
    stop: () => {
      if (win32Worker) win32Worker.stop();
    },
    dispose: () => {
      if (win32Worker) win32Worker.dispose();
    },
    copySelection: async () => {
      if (win32Worker) {
        return await win32Worker.copySelection(parsedShortcut?.vk || 0x4c);
      }
      if (platform === "darwin") {
        await delay(140);
        const before = clipboard.readText();
        await runOsascript('tell application "System Events" to keystroke "c" using command down');
        await delay(120);
        const after = clipboard.readText();
        return after && after !== before ? "COPIED" : "UNCHANGED";
      }
      return "UNSUPPORTED";
    },
    pasteClipboard: async () => {
      if (win32Worker) {
        return await win32Worker.pasteClipboard(parsedShortcut?.vk || 0x4c);
      }
      if (platform === "darwin") {
        await runOsascript('tell application "System Events" to keystroke "v" using command down');
        return "PASTED";
      }
      return "UNSUPPORTED";
    },
  };

  const snapshotClipboard = () => {
    try {
      const formats = typeof clipboard.availableFormats === "function" ? clipboard.availableFormats() : [];
      const data = {};
      const text = typeof clipboard.readText === "function" ? clipboard.readText() : "";
      if (text) data.text = text;
      const html = typeof clipboard.readHTML === "function" ? clipboard.readHTML() : "";
      if (html) data.html = html;
      const rtf = typeof clipboard.readRTF === "function" ? clipboard.readRTF() : "";
      if (rtf) data.rtf = rtf;
      if (formats.some((f) => String(f).startsWith("image/")) && typeof clipboard.readImage === "function") {
        const img = clipboard.readImage();
        if (img && typeof img.isEmpty === "function" && !img.isEmpty()) {
          data.image = img;
        }
      }
      return { data, hadContent: Object.keys(data).length > 0 };
    } catch {
      return { data: {}, hadContent: false };
    }
  };

  const restoreClipboard = (snapshot, expectedCurrentText) => {
    try {
      if (expectedCurrentText !== undefined && typeof clipboard.readText === "function") {
        if (clipboard.readText() !== expectedCurrentText) {
          return;
        }
      }
      if (!snapshot || !snapshot.hadContent) {
        if (typeof clipboard.clear === "function") {
          clipboard.clear();
        }
        return;
      }
      if (typeof clipboard.write === "function") {
        clipboard.write(snapshot.data);
      } else if (typeof snapshot.data.text === "string" && typeof clipboard.writeText === "function") {
        clipboard.writeText(snapshot.data.text);
      }
    } catch {
      /* ignore clipboard restore failures */
    }
  };

  const showSelectTextNotification = () => {
    try {
      if (Notification && typeof Notification.isSupported === "function" && Notification.isSupported()) {
        const icon = typeof getAppIcon === "function" ? getAppIcon() : undefined;
        const notif = new Notification({
          title: labels.title || "Fix language",
          body: labels.selectTextFirst || "Select text before fixing language.",
          silent: true,
          ...(icon ? { icon } : {}),
        });
        notif.show();
      }
    } catch {
      /* ignore OS notification errors */
    }
  };

  const extractNativeHwndStr = (targetWin) => {
    try {
      if (!targetWin || targetWin.isDestroyed?.() || typeof targetWin.getNativeWindowHandle !== "function") {
        return "";
      }
      const handleBuf = targetWin.getNativeWindowHandle();
      if (!Buffer.isBuffer(handleBuf)) return "";
      if (handleBuf.length >= 8 && typeof handleBuf.readBigUInt64LE === "function") {
        return handleBuf.readBigUInt64LE(0).toString();
      }
      if (handleBuf.length >= 4) {
        return String(handleBuf.readUInt32LE(0));
      }
    } catch {
      /* ignore native window handle extraction errors */
    }
    return "";
  };

  const emitWindowKeyboardLanguage = (lang, targetWin, { force = false } = {}) => {
    if (lang !== "th" && lang !== "en") return;
    if (targetWin && typeof targetWin === "object") {
      if (!force && lastNotifiedLangByWin.get(targetWin) === lang) {
        return;
      }
      lastNotifiedLangByWin.set(targetWin, lang);
    }
    if (typeof onKeyboardLanguageChanged === "function") {
      onKeyboardLanguageChanged(lang, targetWin || null);
    }
  };

  const getKeyboardLanguage = async (targetWin = null) => {
    const hwndStr = extractNativeHwndStr(targetWin);

    if (inputDriver && typeof inputDriver.getKeyboardLanguage === "function") {
      try {
        const lang = await inputDriver.getKeyboardLanguage(hwndStr);
        return lang === "th" || lang === "en" ? lang : null;
      } catch {
        return null;
      }
    }

    if (platform !== "win32") return null;

    if (typeof nativeHelper.getKeyboardLanguage === "function") {
      const cacheKey = hwndStr || "__foreground__";
      const existing = inflightGetLangByHwnd.get(cacheKey);
      if (existing) {
        return await existing;
      }
      const pending = (async () => {
        try {
          const lang = await nativeHelper.getKeyboardLanguage(hwndStr);
          return lang === "th" || lang === "en" ? lang : null;
        } catch {
          return null;
        } finally {
          inflightGetLangByHwnd.delete(cacheKey);
        }
      })();
      inflightGetLangByHwnd.set(cacheKey, pending);
      return await pending;
    }

    return null;
  };

  const refreshWindowKeyboardLanguage = async (win) => {
    if (!win || win.isDestroyed?.()) return null;
    const lang = await getKeyboardLanguage(win);
    if ((lang === "th" || lang === "en") && !win.isDestroyed?.()) {
      emitWindowKeyboardLanguage(lang, win);
    }
    return lang;
  };

  const clearPendingRefreshTimer = (win) => {
    if (!win || typeof win !== "object") return;
    const timer = pendingRefreshTimersByWin.get(win);
    if (timer) {
      clearTimeout(timer);
      pendingRefreshTimersByWin.delete(win);
    }
  };

  const scheduleFallbackKeyboardRefresh = (win) => {
    if (!win || win.isDestroyed?.() || platform !== "win32") return;
    clearPendingRefreshTimer(win);
    const seqAtTrigger = lastNativeLangEventSeqByWin.get(win) || 0;
    const timer = setTimeout(() => {
      pendingRefreshTimersByWin.delete(win);
      if (win.isDestroyed?.()) return;
      if ((lastNativeLangEventSeqByWin.get(win) || 0) > seqAtTrigger) {
        return;
      }
      void refreshWindowKeyboardLanguage(win);
    }, 75);
    pendingRefreshTimersByWin.set(win, timer);
  };

  const switchKeyboardLayout = async (targetLang, targetWin = null) => {
    if (targetLang !== "th" && targetLang !== "en") return false;
    const hwndStr = extractNativeHwndStr(targetWin);

    if (inputDriver && typeof inputDriver.switchKeyboardLayout === "function") {
      try {
        return Boolean(await inputDriver.switchKeyboardLayout(targetLang, hwndStr));
      } catch {
        return false;
      }
    }

    if (platform !== "win32") return false;

    if (typeof nativeHelper.switchKeyboardLayout === "function") {
      try {
        const helperOk = await nativeHelper.switchKeyboardLayout(targetLang, hwndStr);
        if (helperOk) return true;
      } catch {
        /* fall back to Win32 PowerShell worker if helper command failed */
      }
    }

    if (win32Worker && typeof win32Worker.switchKeyboardLayout === "function") {
      try {
        const res = await win32Worker.switchKeyboardLayout(targetLang, hwndStr);
        return res === "SWITCHED" || res === "ALREADY";
      } catch {
        return false;
      }
    }

    return false;
  };

  const fixLanguageInWebContents = async (targetWc, hostWin) => {
    if (!targetWc || targetWc.isDestroyed?.()) return "error";
    try {
      const result = await targetWc.executeJavaScript(buildWebViewFixLanguageScript(), true);
      const status = typeof result === "string" ? result : result?.status || "error";
      const targetLang = typeof result === "object" && result ? result.targetLang : null;

      if (status === "empty-selection" && hostWin && !hostWin.isDestroyed?.()) {
        hostWin.webContents.send("fix-language-feedback", { status: "empty-selection" });
      }
      if (status === "converted" && switchKeyboardOnFix && (targetLang === "th" || targetLang === "en")) {
        const switched = await switchKeyboardLayout(targetLang, hostWin);
        if (switched) {
          emitWindowKeyboardLanguage(targetLang, hostWin, { force: true });
        }
      }
      return status;
    } catch (err) {
      console.warn("Failed fixing language inside webview:", err?.message || err);
      return "error";
    }
  };

  const triggerInFocusedWindow = async (targetWin) => {
    const win =
      targetWin && !targetWin.isDestroyed?.()
        ? targetWin
        : BrowserWindow && typeof BrowserWindow.getFocusedWindow === "function"
          ? BrowserWindow.getFocusedWindow()
          : null;

    if (!win || win.isDestroyed?.()) {
      return { status: "no-focused-window" };
    }

    const focusedWc =
      webContents && typeof webContents.getFocusedWebContents === "function"
        ? webContents.getFocusedWebContents()
        : null;

    if (
      focusedWc &&
      !focusedWc.isDestroyed?.() &&
      typeof focusedWc.getType === "function" &&
      focusedWc.getType() === "webview"
    ) {
      return await fixLanguageInWebContents(focusedWc, win);
    }

    win.webContents.send("trigger-fix-language");
    return { status: "dispatched-to-renderer" };
  };

  const runExternalFixLanguage = async () => {
    if (isProcessing) return { status: "busy" };
    if (Date.now() - lastCompletedAt < 150) return { status: "cooldown" };

    isProcessing = true;
    try {
      const snapshot = snapshotClipboard();
      const copyResult = await driver.copySelection();

      if (copyResult !== "COPIED") {
        showSelectTextNotification();
        return { status: "empty-selection" };
      }

      let selectedText = typeof clipboard.readText === "function" ? clipboard.readText() : "";
      if ((!selectedText || !selectedText.trim()) && typeof clipboard.readText === "function") {
        // Retry briefly when target apps use two-phase EmptyClipboard -> SetClipboardData writes
        for (let attempt = 0; attempt < 8; attempt++) {
          await delay(25);
          const retryText = clipboard.readText();
          if (retryText && retryText.trim()) {
            selectedText = retryText;
            break;
          }
        }
      }
      if (!selectedText || !selectedText.trim()) {
        restoreClipboard(snapshot);
        showSelectTextNotification();
        return { status: "empty-selection" };
      }

      const convertedText = swapKeyboardLayout(selectedText);
      if (convertedText === selectedText) {
        restoreClipboard(snapshot);
        return { status: "unchanged" };
      }

      clipboard.writeText(convertedText);
      await delay(30);
      await driver.pasteClipboard();

      if (switchKeyboardOnFix) {
        const targetLang = detectSwappedTargetLanguage(selectedText, convertedText);
        if (targetLang) {
          await delay(45);
          const switched = await switchKeyboardLayout(targetLang, null);
          if (switched) {
            emitWindowKeyboardLanguage(targetLang, null, { force: true });
          }
        }
      }

      if (restoreDelayMs > 0) {
        setTimeout(() => {
          restoreClipboard(snapshot, convertedText);
        }, restoreDelayMs);
      } else {
        restoreClipboard(snapshot, convertedText);
      }

      return { status: "converted", originalText: selectedText, convertedText };
    } catch (err) {
      console.warn("Global fix language failed:", err?.message || err);
      return { status: "error", error: err?.message || String(err) };
    } finally {
      lastCompletedAt = Date.now();
      isProcessing = false;
    }
  };

  const handleShortcutTrigger = async () => {
    try {
      const focusedWin =
        BrowserWindow && typeof BrowserWindow.getFocusedWindow === "function"
          ? BrowserWindow.getFocusedWindow()
          : null;

      if (focusedWin && !focusedWin.isDestroyed?.()) {
        return await triggerInFocusedWindow(focusedWin);
      }

      return await runExternalFixLanguage();
    } catch (err) {
      console.warn("handleShortcutTrigger error:", err?.message || err);
      return { status: "error" };
    }
  };

  const unregisterElectronShortcut = () => {
    const targetAccelerator = registeredElectronShortcut || shortcut;
    if (electronRegistered && globalShortcut && typeof globalShortcut.unregister === "function") {
      try {
        globalShortcut.unregister(targetAccelerator);
      } catch {
        /* ignore unregister failure */
      }
    }
    electronRegistered = false;
    registeredElectronShortcut = null;
  };

  const registerElectronShortcut = () => {
    if (electronRegistered && registeredElectronShortcut !== shortcut) {
      unregisterElectronShortcut();
    }
    if (!electronRegistered && globalShortcut && typeof globalShortcut.register === "function") {
      try {
        electronRegistered = Boolean(
          globalShortcut.register(shortcut, () => {
            void handleShortcutTrigger();
          })
        );
        registeredElectronShortcut = electronRegistered ? shortcut : null;
      } catch (err) {
        console.warn("Failed registering global Fix Language shortcut:", err?.message || err);
        electronRegistered = false;
        registeredElectronShortcut = null;
      }
    }
    if (electronRegistered) {
      driver.warmUp?.();
    }
  };

  const buildStatus = () => {
    const backgroundHelperSupported = Boolean(nativeHelper.isSupported?.());
    const useHelper = enabled && backgroundHelperEnabled && backgroundHelperSupported && helperRunning;
    return {
      enabled,
      registered: useHelper ? helperRegistered : electronRegistered,
      shortcut,
      platform,
      backgroundHelperSupported,
      backgroundHelperEnabled: backgroundHelperSupported && backgroundHelperEnabled,
      backgroundHelperRunning: helperRunning,
      backgroundHelperAutoStart: helperAutoStart,
      switchKeyboardLayout: switchKeyboardOnFix,
      mode: !enabled ? "disabled" : useHelper ? "helper" : "electron",
    };
  };

  const applyConfiguration = async (config = {}) => {
    if (config && typeof config === "object") {
      if (config.language === "th" || config.language === "en") {
        language = config.language;
      }
      if (config.labels && typeof config.labels === "object") {
        labels = { ...labels };
        for (const [k, v] of Object.entries(config.labels)) {
          if (typeof v === "string" && v.trim()) {
            labels[k] = v.trim();
          }
        }
      }
      if (typeof config.shortcut === "string" && config.shortcut.trim()) {
        const nextShortcut = normalizeGlobalShortcutAccelerator(config.shortcut);
        shortcut = nextShortcut;
        parsedShortcut = parseGlobalShortcutAccelerator(nextShortcut);
      }
      if (typeof config.enabled === "boolean") {
        enabled = config.enabled;
      }
      if (typeof config.backgroundHelper === "boolean") {
        backgroundHelperEnabled = config.backgroundHelper;
      }
      if (typeof config.switchKeyboardLayout === "boolean") {
        switchKeyboardOnFix = config.switchKeyboardLayout;
      }
    }

    const helperSupported = Boolean(nativeHelper.isSupported?.());

    if (!enabled) {
      unregisterElectronShortcut();
      driver.stop?.();
      if (helperSupported) {
        const res = await nativeHelper.stopAndUninstall({ uninstallAutoStart: true });
        helperRunning = Boolean(res.running);
        helperRegistered = Boolean(res.registered);
        helperAutoStart = Boolean(res.autoStart);
      }
      return buildStatus();
    }

    if (backgroundHelperEnabled && helperSupported) {
      // Yield Electron globalShortcut so LunoFixLang.exe owns the shortcut exclusively without conflict
      unregisterElectronShortcut();
      driver.stop?.();

      const res = await nativeHelper.startOrSync({
        enabled: true,
        shortcut,
        switchKeyboardLayout: switchKeyboardOnFix,
        language,
        labels,
        installAutoStart: true,
      });
      helperRunning = Boolean(res.running);
      helperRegistered = Boolean(res.registered);
      helperAutoStart = Boolean(res.autoStart);

      if (helperRunning) {
        return buildStatus();
      }
      // Graceful fallback to Electron globalShortcut if helper failed to start
      console.warn("LunoFixLang.exe failed to start; falling back to Electron globalShortcut.");
    } else if (helperSupported) {
      const res = await nativeHelper.stopAndUninstall({ uninstallAutoStart: true });
      helperRunning = Boolean(res.running);
      helperRegistered = Boolean(res.registered);
      helperAutoStart = Boolean(res.autoStart);
    }

    registerElectronShortcut();
    return buildStatus();
  };

  const configure = (config = {}) => {
    const next = configureQueue.then(() => applyConfiguration(config), () => applyConfiguration(config));
    configureQueue = next.catch(() => {});
    return next;
  };

  const restartBackgroundHelper = () => {
    return configure({
      enabled: true,
      shortcut,
      backgroundHelper: true,
      switchKeyboardLayout: switchKeyboardOnFix,
      language,
      labels,
    });
  };

  const getStatus = async () => {
    if (nativeHelper.isSupported?.()) {
      const live = await nativeHelper.queryLiveStatus();
      helperRunning = Boolean(live.running);
      helperRegistered = Boolean(live.registered);
      helperAutoStart = Boolean(live.autoStart);
    }
    return buildStatus();
  };

  const attachWindowMessageHook = (win) => {
    if (!win || win.isDestroyed?.() || platform !== "win32") return;
    if (typeof win.hookWindowMessage === "function") {
      try {
        win.hookWindowMessage(WM_LUNO_FIX_LANGUAGE, () => {
          void triggerInFocusedWindow(win);
        });
      } catch (err) {
        console.warn("Failed hooking WM_LUNO_FIX_LANGUAGE on BrowserWindow:", err?.message || err);
      }

      try {
        win.hookWindowMessage(WM_INPUTLANGCHANGE, (_wParam, lParam) => {
          const lang = decodeHklLanguage(lParam);
          if (lang) {
            lastNativeLangEventSeqByWin.set(win, ++nativeLangEventSeq);
            emitWindowKeyboardLanguage(lang, win);
          }
        });
      } catch (err) {
        console.warn("Failed hooking WM_INPUTLANGCHANGE on BrowserWindow:", err?.message || err);
      }

      try {
        win.hookWindowMessage(WM_LUNO_KEYBOARD_LANG_CHANGED, (wParam) => {
          const lang = decodeLangFlagParam(wParam);
          if (lang) {
            lastNativeLangEventSeqByWin.set(win, ++nativeLangEventSeq);
            emitWindowKeyboardLanguage(lang, win);
          }
        });
      } catch (err) {
        console.warn("Failed hooking WM_LUNO_KEYBOARD_LANG_CHANGED on BrowserWindow:", err?.message || err);
      }
    }

    if (typeof win.on === "function") {
      win.on("focus", () => {
        void refreshWindowKeyboardLanguage(win);
      });
      win.on("closed", () => {
        clearPendingRefreshTimer(win);
        lastNotifiedLangByWin.delete(win);
        lastNativeLangEventSeqByWin.delete(win);
      });
    }

    if (win.webContents && typeof win.webContents.on === "function") {
      win.webContents.on("before-input-event", (_event, input) => {
        if (!helperRunning && isPotentialLayoutSwitchInput(input)) {
          scheduleFallbackKeyboardRefresh(win);
        }
      });
    }
  };

  const attachWebViewShortcut = (contents) => {
    if (!contents || typeof contents.on !== "function") return;
    contents.on("before-input-event", (event, input) => {
      if (!input) return;

      if (platform === "win32" && !helperRunning && isPotentialLayoutSwitchInput(input)) {
        const hostWin =
          BrowserWindow && typeof BrowserWindow.getFocusedWindow === "function"
            ? BrowserWindow.getFocusedWindow()
            : null;
        if (hostWin && !hostWin.isDestroyed?.()) {
          scheduleFallbackKeyboardRefresh(hostWin);
        }
      }

      if (!matchesBeforeInputShortcut(input, parsedShortcut)) return;

      event.preventDefault();
      if (input.isAutoRepeat) return;
      const hostWin =
        BrowserWindow && typeof BrowserWindow.getFocusedWindow === "function"
          ? BrowserWindow.getFocusedWindow()
          : null;
      void fixLanguageInWebContents(contents, hostWin);
    });
  };

  const dispose = () => {
    unregisterElectronShortcut();
    driver.dispose?.();
    // If background helper is enabled, keep it alive in the System Tray after Luno Note exits!
    // Clear lunoPid so the helper won't accidentally match a recycled OS PID later.
    if (enabled && backgroundHelperEnabled && nativeHelper.isSupported?.()) {
      nativeHelper.detachFromLunoOnQuit({
        enabled: true,
        shortcut,
        switchKeyboardLayout: switchKeyboardOnFix,
        language,
        labels,
      });
    }
  };

  return {
    configure,
    getStatus,
    restartBackgroundHelper,
    switchKeyboardLayout,
    getKeyboardLanguage,
    handleShortcutTrigger,
    triggerInFocusedWindow,
    attachWindowMessageHook,
    attachWebViewShortcut,
    dispose,
  };
}

module.exports = {
  GLOBAL_FIX_LANGUAGE_SHORTCUT,
  parseGlobalShortcutAccelerator,
  normalizeGlobalShortcutAccelerator,
  matchesBeforeInputShortcut,
  WM_INPUTLANGCHANGE,
  WM_LUNO_FIX_LANGUAGE,
  WM_LUNO_KEYBOARD_LANG_CHANGED,
  decodeHklLanguage,
  decodeLangFlagParam,
  isPotentialLayoutSwitchInput,
  createNativeHelperController,
  createSystemFixLanguageManager,
};
