/** Ressort amorti : on peut changer sa cible en plein mouvement. */
export class Spring {
  velocity = 0;
  constructor(
    private stiffness: number,
    private damping: number,
    public value = 0,
  ) {}
  /** Rend vrai tant qu'il bouge. */
  step(target: number, ms: number, still = false) {
    if (still) {
      this.value = target;
      this.velocity = 0;
      return false;
    }
    for (let left = Math.min(ms, 64) / 1000; left > 0; left -= 0.004) {
      const dt = Math.min(left, 0.004);
      this.velocity += (this.stiffness * (target - this.value) - this.damping * this.velocity) * dt;
      this.value += this.velocity * dt;
    }
    if (Math.abs(target - this.value) + Math.abs(this.velocity) * 0.05 > 0.0015) return true;
    this.value = target;
    this.velocity = 0;
    return false;
  }
}
