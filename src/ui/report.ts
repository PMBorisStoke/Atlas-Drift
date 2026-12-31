/** What a visitor saw and where, noted at the moment they opened the form. */
export interface Seen { place: string; lines: string[]; link: string }
interface Note extends Seen { text: string; at: string; sent?: boolean }
const KEY = "atlas-reports";

/** Problems found on the way: each is kept on this device with the exact spot and view, until all are copied out together. Nothing is sent anywhere by itself. */
export class Report {
  private el = document.createElement("form");
  private box = document.createElement("textarea");
  private seen: Seen | null = null;
  private list: Note[] = [];
  private about = document.createElement("p");
  private keep = document.createElement("button");
  private copy = document.createElement("button");
  private undo = document.createElement("button");
  onClose: () => void = () => {};
  onSay: (text: string) => void = () => {};
  constructor(hud: HTMLElement) {
    try { const l = JSON.parse(localStorage.getItem(KEY) ?? "[]"); if (Array.isArray(l)) this.list = l; } catch { /* nothing kept */ }
    const h = document.createElement("h2"), x = document.createElement("button"), row = document.createElement("div");
    this.el.className = "sheet report"; this.el.hidden = true; this.el.setAttribute("aria-label", "Report a problem"); h.textContent = "Report a problem";
    this.box.rows = 3; this.box.placeholder = "What looks wrong?"; this.box.setAttribute("aria-label", "What looks wrong?"); this.box.maxLength = 2000;
    x.type = "button"; x.className = "x"; x.textContent = "×"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", () => this.hide());
    this.keep.type = "submit"; this.keep.className = "main"; this.copy.type = this.undo.type = "button"; this.undo.className = "undo";
    row.append(this.keep, this.copy); this.el.append(h, this.about, this.box, row, this.undo, x); hud.append(this.el);
    this.el.addEventListener("submit", (e) => { e.preventDefault(); this.save(); });
    this.copy.addEventListener("click", () => void this.out());
    this.undo.addEventListener("click", () => { this.list = this.list.filter((n) => !n.sent).slice(0, -1); this.store(); this.fresh(); });
    this.box.addEventListener("input", () => this.fresh());
    // Typing must not walk or open the map.
    this.el.addEventListener("keydown", (e) => { if (e.key === "Escape") this.hide(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) this.save(); e.stopPropagation(); });
  }
  get open(): boolean { return !this.el.hidden; }
  show(seen: Seen): void { this.seen = seen; this.box.value = ""; this.el.hidden = false; this.fresh(); this.box.focus(); }
  hide(): void { if (this.el.hidden) return; this.el.hidden = true; this.box.blur(); this.onClose(); }
  private get waiting(): Note[] { return this.list.filter((n) => !n.sent); }
  private fresh(): void {
    const n = this.waiting.length, typed = !!this.box.value.trim(), all = n + (typed ? 1 : 0), old = !all && this.list.length;
    this.about.textContent = `${this.seen?.place ?? ""}. Your exact spot and view are added.`;
    this.keep.textContent = "Save for later"; this.keep.disabled = !typed;
    this.copy.textContent = old ? "Copy again" : all > 1 ? `Copy all ${all}` : "Copy"; this.copy.disabled = !all && !old;
    this.undo.hidden = !n; this.undo.textContent = n === 1 ? "1 saved. Delete it" : `${n} saved. Delete the last one`;
  }
  private add(): boolean {
    const text = this.box.value.trim(); if (!text || !this.seen) return false;
    // Reports already copied make way for new ones.
    this.list = [...this.waiting, { ...this.seen, text, at: new Date().toISOString() }]; this.box.value = ""; this.store(); return true;
  }
  private store(): void { try { localStorage.setItem(KEY, JSON.stringify(this.list)); } catch { /* kept for this visit only */ } }
  private save(): void { if (!this.add()) return; const n = this.waiting.length; this.hide(); this.onSay(n === 1 ? "Saved. Copy it from the menu when you are ready to send it." : `${n} reports saved. Copy them from the menu when you are ready.`); }
  private async out(): Promise<void> {
    this.add(); const l = this.waiting.length ? this.waiting : this.list; if (!l.length) return;
    const text = l.map((n, i) => [`Atlas report ${i + 1} of ${l.length}: ${n.text}`, `Place: ${n.place}`, ...n.lines, `Reported: ${n.at}`, n.link].join("\n")).join("\n\n");
    if (!(await put(text))) { this.box.value = text; this.box.select(); this.about.textContent = "This browser would not copy by itself. Copy the text below."; return; }
    for (const n of l) n.sent = true; this.store(); this.hide(); this.onSay(l.length === 1 ? "Copied. Paste it into the chat." : `${l.length} reports copied. Paste them into the chat.`);
  }
}
async function put(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* the older way */ }
  const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand("copy"); } catch { /* not allowed */ } t.remove(); return ok;
}
