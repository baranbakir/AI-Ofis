import fs from 'node:fs';

const POLL_MS = 400;
const CHUNK = 64 * 1024;

/**
 * Bir .jsonl dosyasına eklenen satırları izler. Dosya henüz yoksa oluşmasını bekler,
 * kısalırsa (yeniden yazma/döndürme) baştan okur, yarım satırı tamamlanana dek tutar.
 * fs.watch yerine yoklama kullanılır; ağ sürücülerinde ve Windows'ta tutarlı çalışır.
 */
export class JsonlWatcher {
  private file: string;
  private onLine: (value: unknown) => void;
  private onError: (message: string) => void;
  private offset = 0;
  private rest: Buffer = Buffer.alloc(0);
  private timer: NodeJS.Timeout | null = null;

  constructor(file: string, onLine: (value: unknown) => void, onError: (message: string) => void) {
    this.file = file;
    this.onLine = onLine;
    this.onError = onError;
  }

  start(fromStart: boolean): void {
    this.stop();
    this.rest = Buffer.alloc(0);
    this.offset = fromStart ? 0 : (fs.statSync(this.file, { throwIfNoEntry: false })?.size ?? 0);
    this.poll();
    this.timer = setInterval(() => this.poll(), POLL_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private poll(): void {
    try {
      const size = fs.statSync(this.file, { throwIfNoEntry: false })?.size ?? 0;
      if (size < this.offset) { this.offset = 0; this.rest = Buffer.alloc(0); }
      if (size > this.offset) this.read(size);
    } catch (e) {
      this.onError(`Could not read the JSONL file: ${(e as Error).message}`);
    }
  }

  private read(size: number): void {
    const fd = fs.openSync(this.file, 'r');
    try {
      const buffer = Buffer.alloc(CHUNK);
      while (this.offset < size) {
        const n = fs.readSync(fd, buffer, 0, Math.min(CHUNK, size - this.offset), this.offset);
        if (n === 0) break;
        this.offset += n;
        // Bayt düzeyinde böl: çok baytlı bir karakter iki okumaya yayılabilir.
        this.rest = Buffer.concat([this.rest, buffer.subarray(0, n)]);
        let end: number;
        while ((end = this.rest.indexOf(10)) >= 0) {
          this.line(this.rest.subarray(0, end).toString('utf8'));
          this.rest = this.rest.subarray(end + 1);
        }
      }
    } finally {
      fs.closeSync(fd);
    }
  }

  private line(raw: string): void {
    const text = raw.replace(/^\uFEFF/, '').trim();
    if (!text) return;
    let value: unknown;
    try { value = JSON.parse(text); } catch {
      this.onError(`Skipped a JSONL line (invalid JSON): ${text.slice(0, 80)}`);
      return;
    }
    this.onLine(value);
  }
}
