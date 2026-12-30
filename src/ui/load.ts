/** Staged load bar with a CSS activity spinner, source checklist, and elapsed time. */

export type SourceState = "waiting" | "loading" | "done" | "skipped";

const SOURCE_LABEL: Record<string, string> = {
  osm: "OpenStreetMap",
  elev: "Elevation",
  footprints: "Building footprints",
  cover: "Land cover",
  aerial: "Ground colour",
  heights: "Building heights",
  canopy: "Canopy height",
  places: "Store names",
  facade: "Facade cues",
  mapillary: "Street detail",
};

const SOURCE_SLOW: Record<string, string> = {
  osm: "OpenStreetMap",
  elev: "elevation",
  footprints: "building footprints",
  cover: "land cover",
  aerial: "ground colour",
  heights: "building heights",
  canopy: "canopy data",
  places: "store names",
  facade: "facade cues",
  mapillary: "street detail",
};

export class LoadBar {
  private root: HTMLElement;
  private label: HTMLElement;
  private fill: HTMLElement;
  private pct: HTMLElement;
  private elapsedEl: HTMLElement;
  private slowEl: HTMLElement;
  private list: HTMLElement;
  private sourcesBox: HTMLElement;
  private started = Date.now();
  private stageAt = Date.now();
  private stageName = "Starting";
  private slowSource = "";
  private tick = 0;
  private sources = new Map<string, { state: SourceState; detail: string }>();

  constructor(root = document.getElementById("boot")!) {
    this.root = root;
    if (!this.root.querySelector(".pulse")) {
      const pulse = document.createElement("div");
      pulse.className = "pulse";
      pulse.setAttribute("aria-hidden", "true");
      this.root.querySelector("p")!.after(pulse);
    }
    if (!this.root.querySelector(".stage")) {
      const stage = document.createElement("p");
      stage.className = "stage";
      stage.hidden = true;
      this.root.querySelector(".pulse")!.after(stage);
    }
    if (!this.root.querySelector(".pct")) {
      const pct = document.createElement("p");
      pct.className = "pct";
      pct.hidden = true;
      this.root.querySelector(".bar")!.after(pct);
    }
    if (!this.root.querySelector(".elapsed")) {
      const elapsed = document.createElement("p");
      elapsed.className = "elapsed";
      this.root.querySelector(".pct")!.after(elapsed);
    }
    if (!this.root.querySelector(".slow")) {
      const slow = document.createElement("p");
      slow.className = "slow";
      slow.hidden = true;
      this.root.querySelector(".elapsed")!.after(slow);
    }
    if (!this.root.querySelector(".sources")) {
      const box = document.createElement("details");
      box.className = "sources";
      box.open = true;
      box.hidden = true;
      box.innerHTML = "<summary>Map sources</summary><ul></ul>";
      this.root.append(box);
    }
    this.label = this.root.querySelector(".stage")!;
    this.fill = this.root.querySelector(".bar i")!;
    this.pct = this.root.querySelector(".pct")!;
    this.elapsedEl = this.root.querySelector(".elapsed")!;
    this.slowEl = this.root.querySelector(".slow")!;
    this.sourcesBox = this.root.querySelector(".sources")!;
    this.list = this.root.querySelector(".sources ul")!;
    for (const id of Object.keys(SOURCE_LABEL)) this.sources.set(id, { state: "waiting", detail: "" });
    this.drawSources();
  }

  show(place: string, live = false): void {
    this.root.classList.remove("done", "travel");
    this.root.querySelector("p")!.textContent = place;
    this.label.hidden = false;
    this.pct.hidden = false;
    this.sourcesBox.hidden = !live;
    this.started = Date.now();
    this.stageAt = Date.now();
    this.startClock();
    this.set("Starting", 0);
  }

  set(stage: string, frac: number): void {
    const f = Math.max(0, Math.min(1, frac));
    if (stage !== this.stageName) {
      this.stageName = stage;
      this.stageAt = Date.now();
      this.slowSource = sourceFromStage(stage);
    }
    this.label.hidden = false;
    this.pct.hidden = false;
    this.label.textContent = stage;
    this.fill.style.transform = `scaleX(${f})`;
    this.pct.textContent = `${Math.round(f * 100)}%`;
    this.root.dataset.stage = stage;
    this.root.dataset.progress = String(Math.round(f * 100));
    this.paintClock();
  }

  source(id: string, state: SourceState, detail = ""): void {
    this.sourcesBox.hidden = false;
    this.sources.set(id, { state, detail });
    this.drawSources();
  }

  async finish(fast = false): Promise<void> {
    this.set("Ready", 1);
    if (!fast) await new Promise((r) => setTimeout(r, 280));
    this.root.classList.add("done");
    document.body.dataset.ready = "1";
    document.body.dataset.walkable = "1";
    this.stopClock();
  }

  stream(stage: string, frac: number): void {
    const f = Math.max(0, Math.min(1, frac));
    let bar = document.getElementById("stream");
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "stream";
      bar.innerHTML = "<b class=\"pulse\" aria-hidden=\"true\"></b><span></span><em></em><i></i>";
      document.body.append(bar);
      this.startClock();
    }
    if (stage !== this.stageName) {
      this.stageName = stage;
      this.stageAt = Date.now();
      this.slowSource = sourceFromStage(stage);
    }
    bar.hidden = f >= 1;
    bar.querySelector("span")!.textContent = stage;
    (bar.querySelector("i") as HTMLElement).style.transform = `scaleX(${f})`;
    bar.dataset.stage = stage;
    bar.dataset.progress = String(Math.round(f * 100));
    document.body.dataset.detailProgress = String(Math.round(f * 100));
    this.paintClock();
    if (f >= 1) {
      document.body.dataset.detail = "1";
      this.stopClock();
    }
  }

  private startClock(): void {
    if (this.tick) return;
    this.tick = window.setInterval(() => this.paintClock(), 250);
  }

  private stopClock(): void {
    if (!this.tick) return;
    clearInterval(this.tick);
    this.tick = 0;
  }

  private paintClock(): void {
    const total = Math.max(0, Math.round((Date.now() - this.started) / 1000));
    const onStage = Date.now() - this.stageAt;
    this.elapsedEl.textContent = `${total}s`;
    const stream = document.getElementById("stream");
    if (stream?.querySelector("em")) stream.querySelector("em")!.textContent = `${total}s`;
    const slow = onStage >= 8000;
    const name = SOURCE_SLOW[this.slowSource] || this.stageName.replace(/^Reading |^Fetching |^Streaming /i, "").toLowerCase();
    this.slowEl.hidden = !slow;
    this.slowEl.textContent = slow ? `Still loading ${name}, slow server` : "";
    this.root.dataset.elapsed = String(total);
    this.root.dataset.alive = "1";
  }

  private drawSources(): void {
    this.list.replaceChildren();
    for (const [id, row] of this.sources) {
      const li = document.createElement("li");
      li.dataset.state = row.state;
      const name = SOURCE_LABEL[id] ?? id;
      const mark = row.state === "done" ? "done" : row.state === "skipped" ? "skipped" : row.state === "loading" ? "loading" : "waiting";
      li.textContent = row.detail ? `${name}: ${mark} · ${row.detail}` : `${name}: ${mark}`;
      this.list.append(li);
    }
  }
}

function sourceFromStage(stage: string): string {
  const s = stage.toLowerCase();
  if (s.includes("canopy")) return "canopy";
  if (s.includes("footprint")) return "footprints";
  if (s.includes("elevation") || s.includes("terrain") || s.includes("lidar") || s.includes("3dep")) return "elev";
  if (s.includes("street") || s.includes("openstreet") || s.includes("map data")) return "osm";
  if (s.includes("cover")) return "cover";
  if (s.includes("colour") || s.includes("color") || s.includes("aerial") || s.includes("naip")) return "aerial";
  if (s.includes("height")) return "heights";
  if (s.includes("store") || s.includes("place")) return "places";
  if (s.includes("facade")) return "facade";
  return "";
}
