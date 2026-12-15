import bls from 'bls-eth-wasm';

let ready: Promise<void> | undefined;

/**
 * One shared BLS initialization. Every path that touches the library awaits
 * this before real work, so a cold call waits for readiness instead of failing
 * or starting a second initialization. A failed attempt is retried on the next
 * call.
 */
export const ensureBls = (): Promise<void> => {
  if (!ready) {
    const attempt: Promise<void> = bls
      .init(bls.BLS12_381)
      .catch((error: unknown) => {
        if (ready === attempt) ready = undefined;
        throw error;
      });
    ready = attempt;
  }
  return ready;
};

// Start initializing on import; callers still await ensureBls().
ensureBls().catch(() => undefined);

export default bls;
