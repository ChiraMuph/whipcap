'use strict';
// Findet das Fenster der Claude Desktop App ueber die Win32-API (nur lesend) und
// ordnet das eigene Overlay in der Fensterreihenfolge direkt darueber ein.
const koffi = require('koffi');

const user32 = koffi.load('user32.dll');
const kernel32 = koffi.load('kernel32.dll');
const dwmapi = koffi.load('dwmapi.dll');

koffi.struct('RECT', { left: 'long', top: 'long', right: 'long', bottom: 'long' });

const FindWindowExW = user32.func('intptr_t __stdcall FindWindowExW(intptr_t parent, intptr_t after, const char16_t *cls, const char16_t *title)');
const IsWindow = user32.func('int __stdcall IsWindow(intptr_t hwnd)');
const IsWindowVisible = user32.func('int __stdcall IsWindowVisible(intptr_t hwnd)');
const IsIconic = user32.func('int __stdcall IsIconic(intptr_t hwnd)');
const GetWindow = user32.func('intptr_t __stdcall GetWindow(intptr_t hwnd, uint32_t cmd)');
const GetWindowLongPtrW = user32.func('intptr_t __stdcall GetWindowLongPtrW(intptr_t hwnd, int index)');
const GetWindowThreadProcessId = user32.func('uint32_t __stdcall GetWindowThreadProcessId(intptr_t hwnd, _Out_ uint32_t *pid)');
const SetWindowPos = user32.func('int __stdcall SetWindowPos(intptr_t hwnd, intptr_t after, int x, int y, int cx, int cy, uint32_t flags)');
const OpenProcess = kernel32.func('intptr_t __stdcall OpenProcess(uint32_t access, int inherit, uint32_t pid)');
const QueryFullProcessImageNameW = kernel32.func('int __stdcall QueryFullProcessImageNameW(intptr_t process, uint32_t flags, _Out_ uint8_t *name, _Inout_ uint32_t *size)');
const CloseHandle = kernel32.func('int __stdcall CloseHandle(intptr_t handle)');
const GetBounds = dwmapi.func('long __stdcall DwmGetWindowAttribute(intptr_t hwnd, uint32_t attr, _Out_ RECT *value, uint32_t size)');
const GetCloaked = dwmapi.func('long __stdcall DwmGetWindowAttribute(intptr_t hwnd, uint32_t attr, _Out_ uint32_t *value, uint32_t size)');

const GW_HWNDPREV = 3;
const GWL_EXSTYLE = -20;
const WS_EX_TOPMOST = 0x8;
const SWP_FLAGS = 0x0001 | 0x0002 | 0x0010 | 0x0200; // NOSIZE | NOMOVE | NOACTIVATE | NOOWNERZORDER
const PROCESS_QUERY_LIMITED_INFORMATION = 0x1000;
const DWMWA_EXTENDED_FRAME_BOUNDS = 9;
const DWMWA_CLOAKED = 14;

let cached = 0;
let lastScan = 0;

function processName(hwnd) {
  const pid = [0];
  if (!GetWindowThreadProcessId(hwnd, pid)) return '';
  const handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, pid[0]);
  if (!handle) return '';
  const buf = Buffer.alloc(2048);
  const size = [1024];
  const ok = QueryFullProcessImageNameW(handle, 0, buf, size);
  CloseHandle(handle);
  return ok ? buf.toString('utf16le', 0, size[0] * 2).split('\\').pop().toLowerCase() : '';
}

function bounds(hwnd) {
  const r = {};
  if (GetBounds(hwnd, DWMWA_EXTENDED_FRAME_BOUNDS, r, 16) !== 0) return null;
  return { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top };
}

function isShown(hwnd) {
  if (!IsWindowVisible(hwnd)) return false;
  const cloaked = [0];
  return GetCloaked(hwnd, DWMWA_CLOAKED, cloaked, 4) !== 0 || cloaked[0] === 0;
}

// Groesstes sichtbares Electron-Fenster eines Prozesses namens claude.exe
function scan() {
  let best = 0, bestArea = 0;
  let hwnd = 0;
  for (let i = 0; i < 500; i++) {
    hwnd = FindWindowExW(0, hwnd, 'Chrome_WidgetWin_1', null);
    if (!hwnd) break;
    if (!isShown(hwnd) || processName(hwnd) !== 'claude.exe') continue;
    const minimized = IsIconic(hwnd);
    const b = bounds(hwnd);
    if (!b || (!minimized && (b.width < 500 || b.height < 350))) continue;
    const area = minimized ? 1 : b.width * b.height;
    if (area > bestArea) { best = hwnd; bestArea = area; }
  }
  return best;
}

// { hwnd, rect (physische Pixel) } oder null, wenn kein Claude-Fenster zu sehen ist
function find() {
  const now = Date.now();
  const stale = cached ? !IsWindow(cached) || !isShown(cached) || now - lastScan > 2000 : now - lastScan > 500;
  if (stale) {
    cached = scan();
    lastScan = now;
  }
  if (!cached || IsIconic(cached)) return null;
  const rect = bounds(cached);
  return rect ? { hwnd: cached, rect } : null;
}

// Auch minimiert zaehlt als offen (Stand des letzten find())
const isOpen = () => cached !== 0;

// Overlay direkt ueber Claude einsortieren: andere Programme duerfen beide verdecken
function placeAbove(overlay, claude) {
  const prev = GetWindow(claude, GW_HWNDPREV);
  if (Number(prev) === Number(overlay)) return;
  const topmost = prev && (Number(GetWindowLongPtrW(prev, GWL_EXSTYLE)) & WS_EX_TOPMOST);
  SetWindowPos(overlay, !prev || topmost ? 0 : prev, 0, 0, 0, 0, SWP_FLAGS);
}

module.exports = { find, isOpen, placeAbove };
