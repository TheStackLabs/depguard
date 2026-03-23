const FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export class Spinner {
  private frame = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private message = '';

  start(message: string): void {
    this.message = message;
    if (!process.stdout.isTTY) {
      process.stdout.write(`${message}\n`);
      return;
    }
    this.timer = setInterval(() => {
      const frame = FRAMES[this.frame % FRAMES.length];
      process.stdout.write(`\r${frame} ${this.message}`);
      this.frame++;
    }, 80);
  }

  update(message: string): void {
    this.message = message;
  }

  stop(finalMessage?: string): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (process.stdout.isTTY) {
      process.stdout.write(`\r${''.padEnd(this.message.length + 4)}\r`);
    }
    if (finalMessage) {
      process.stdout.write(`${finalMessage}\n`);
    }
  }
}
