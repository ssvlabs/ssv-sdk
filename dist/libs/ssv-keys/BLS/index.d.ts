import { default as bls } from 'bls-eth-wasm';
/**
 * One shared BLS initialization. Every path that touches the library awaits
 * this before real work, so a cold call waits for readiness instead of failing
 * or starting a second initialization. A failed attempt is retried on the next
 * call.
 */
export declare const ensureBls: () => Promise<void>;
export default bls;
