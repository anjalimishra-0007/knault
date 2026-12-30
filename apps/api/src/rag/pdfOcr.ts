import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const exec = promisify(execFile);

/**
 * Sends a buffer to a local OCR tool without a shell or temporary files.
 * Bounds execution time and captured output for each stage.
 */
async function runTool(command: string, args: string[], input: Buffer, maxBuffer: number): Promise<Buffer> {
  const run = exec(command, args, {
    encoding: 'buffer',
    timeout: 30_000,
    killSignal: 'SIGKILL',
    maxBuffer,
    windowsHide: true,
  });
  const stdin = run.child.stdin;
  if (stdin) {
    // A child that exits early may close stdin before exec reports the failure.
    stdin.on('error', () => {});
    stdin.end(input);
  }

  try {
    return (await run).stdout;
  } catch (error) {
    const { code, killed } = error as NodeJS.ErrnoException & { killed?: boolean };
    if (code === 'ENOENT') throw new Error(`${command} is not installed or is missing from PATH.`);
    if (killed) throw new Error(`${command} exceeded its time or output limit.`);
    throw new Error(`${command} failed. Check that it can process the PDF and that Tesseract has English language data.`);
  }
}

/**
 * Renders one PDF page and recognizes its English text using local tools.
 * The renderer scales the image before it is passed to Tesseract.
 */
export async function recognizePdfPage(pdf: Buffer, pageNumber: number): Promise<string> {
  const page = String(pageNumber);
  const image = await runTool('pdftoppm', [
    '-f', page, '-l', page, '-singlefile', '-scale-to', '2400', '-png', '-',
  ], pdf, 24 * 1024 * 1024);
  const text = await runTool('tesseract', ['stdin', 'stdout', '-l', 'eng'], image, 1024 * 1024);
  return text.toString('utf8');
}
