import { mkdirSync, rmSync, statSync } from 'node:fs';

// A lock that holds across the workers, projects and browsers of a run: a directory,
// which only one process can make.

/** A run that was killed leaves its lock behind; one this old is taken over. */
const STALE_AFTER = 5 * 60_000;
const TRY_EVERY = 250;

function ageOf(directory: string): number {
  try {
    return Date.now() - statSync(directory).mtimeMs;
  } catch {
    // Released between the try and this look.
    return 0;
  }
}

/** Waits for the lock at this path and takes it; returns what releases it. */
export async function lock(directory: string, staleAfter = STALE_AFTER): Promise<() => void> {
  for (;;) {
    try {
      mkdirSync(directory);
      return () => {
        rmSync(directory, { recursive: true, force: true });
      };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
    if (ageOf(directory) > staleAfter) {
      rmSync(directory, { recursive: true, force: true });
    } else {
      await new Promise((resolve) => setTimeout(resolve, TRY_EVERY));
    }
  }
}
