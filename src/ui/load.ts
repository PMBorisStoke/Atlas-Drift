/** Minimal staged load bar used for baked towns and live drop-ins. */

export class LoadBar {
  private root: HTMLElement;
  private label: HTMLElement;
  private fill: HTMLElement;
  private pct: HTMLElement;

  constructor(root = document.getElementById("boot")!) {
    this.root = root;
    if (!this.root.querySelector(".stage")) {
      const stage = document.createElement("p");
      stage.className = "stage";
      stage.hidden = true;
      this.root.querySelector("p")!.after(stage);
    }
    if (!this.root.querySelector(".pct")) {
      const pct = document.createElement("p");
      pct.className = "pct";
      pct.hidden = true;
      this.root.querySelector(".bar")!.after(pct);
    }
    this.label = this.root.querySelector(".stage")!;
    this.fill = this.root.querySelector(".bar i")!;
    this.pct = this.root.querySelector(".pct")!;
  }

  show(place: string): void {
    this.root.classList.remove("done", "travel");
    this.root.querySelector("p")!.textContent = place;
    this.label.hidden = false;
    this.pct.hidden = false;
    this.set("Starting", 0);
  }

  set(stage: string, frac: number): void {
    const f = Math.max(0, Math.min(1, frac));
    this.label.hidden = false;
    this.pct.hidden = false;
    this.label.textContent = stage;
    this.fill.style.transform = `scaleX(${f})`;
    this.pct.textContent = `${Math.round(f * 100)}%`;
    this.root.dataset.stage = stage;
    this.root.dataset.progress = String(Math.round(f * 100));
  }

  async finish(): Promise<void> {
    this.set("Ready", 1);
    await new Promise((r) => setTimeout(r, 280));
    this.root.classList.add("done");
    document.body.dataset.ready = "1";
    document.body.dataset.walkable = "1";
  }

  stream(stage: string, frac: number): void {
    const f = Math.max(0, Math.min(1, frac));
    let bar = document.getElementById("stream");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "stream";
      bar.innerHTML = "<span></span><i></i>";
      document.body.append(bar);
    }
    bar.hidden = f >= 1;
    bar.querySelector("span")!.textContent = stage;
    (bar.querySelector("i") as HTMLElement).style.transform = `scaleX(${f})`;
    bar.dataset.stage = stage;
    bar.dataset.progress = String(Math.round(f * 100));
    document.body.dataset.detailProgress = String(Math.round(f * 100));
    if (f >= 1) document.body.dataset.detail = "1";
  }
}
