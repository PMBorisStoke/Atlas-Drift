/** The opening screen: where we are going, and how far along it is. */
export class LoadBar {
  private title: HTMLElement;
  private stage: HTMLElement;
  private fill: HTMLElement;
  constructor(private root: HTMLElement) {
    this.title = root.querySelector("p")!; this.stage = root.querySelector(".stage")!; this.fill = root.querySelector(".bar i")!;
  }
  show(place: string, quick = false): void {
    this.root.classList.remove("done");
    this.root.classList.toggle("travel", quick);
    this.title.textContent = place;
    this.set("", 0);
  }
  set(stage: string, f: number): void { this.stage.textContent = stage; this.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, f))})`; }
  async finish(): Promise<void> {
    this.set("", 1);
    await new Promise((r) => setTimeout(r, 200));
    this.root.classList.add("done");
  }
}
