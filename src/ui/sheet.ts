/** A small card at the foot of the view: a place, and what to do about it. */
export class Sheet {
  private el: HTMLElement;
  onClose: () => void = () => {};
  constructor(hud: HTMLElement) {
    this.el = document.createElement("section");
    this.el.className = "sheet"; this.el.hidden = true;
    hud.append(this.el);
  }
  get open(): boolean { return !this.el.hidden; }
  show(name: string, note: string, acts: [string, () => void][]): void {
    const h = document.createElement("h2"), p = document.createElement("p"), row = document.createElement("div"), x = document.createElement("button");
    h.textContent = name; p.textContent = note; p.hidden = !note;
    x.type = "button"; x.className = "x"; x.textContent = "×"; x.setAttribute("aria-label", "Close"); x.addEventListener("click", () => this.hide());
    acts.forEach(([t, f], i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = t; if (!i) b.className = "main"; b.addEventListener("click", () => { this.hide(false); f(); }); row.append(b); });
    this.el.replaceChildren(h, p, row, x);
    this.el.hidden = false;
    this.el.setAttribute("aria-label", name);
  }
  hide(tell = true): void { if (this.el.hidden) return; this.el.hidden = true; if (tell) this.onClose(); }
}
