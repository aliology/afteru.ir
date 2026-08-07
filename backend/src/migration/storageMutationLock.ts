let mutationQueue: Promise<void> = Promise.resolve();

/**
 * Serializes read-modify-write operations across the single Node process.
 * Production must run one Afteru writer instance because the underlying data
 * remains flat-file storage.
 */
export async function withStorageMutationLock<T>(operation: () => Promise<T>): Promise<T> {
  const previous = mutationQueue;
  let release: () => void = () => undefined;
  mutationQueue = new Promise<void>((resolve) => {
    release = resolve;
  });

  await previous.catch(() => undefined);
  try {
    return await operation();
  } finally {
    release();
  }
}
