import { defineConfig } from "vite";
import path from "node:path";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import tsconfigPaths from "vite-tsconfig-paths";
import type { Plugin } from "vite";

// Packages that use Node.js APIs (Buffer, net, tls) and must never reach the browser.
// When Vite builds the client bundle, any import of these is replaced with a safe empty stub.
const SERVER_ONLY_PACKAGES = [
  "pg",
  "pg-pool",
  "pg-cloudflare",
  "pg-connection-string",
  "postgres-bytea",
  "postgres-date",
  "postgres-interval",
  "jose",
  "bcryptjs",
  "crypto",
];

// .server.ts file paths that must never reach the client bundle
const SERVER_ONLY_FILES = [
  "/src/lib/db/index.server",
  "/src/lib/auth.server",
  "/src/lib/config.server",
  "/src/lib/api/blink.server",
  "/src/lib/api/lipila.server",
  "/src/lib/api/wallet.server",
  "/src/lib/api/withdrawal-policy.server",
  "/src/lib/api/transaction-policy.server",
  "/src/lib/security.server",
];

function serverOnlyShimPlugin(): Plugin {
  const STUB = `
const noop = () => { throw new Error("Server-only module imported on client"); };
const proxyDefault = new Proxy({}, { get: () => noop });
export default proxyDefault;
// pg
export const Pool = noop;
export const Client = noop;
// jose
export const SignJWT = noop;
export const jwtVerify = noop;
export const jwtDecrypt = noop;
export const decodeJwt = noop;
export const importJWK = noop;
export const createRemoteJWKSet = noop;
// bcryptjs
export const hash = noop;
export const compare = noop;
export const hashSync = noop;
export const compareSync = noop;
export const genSalt = noop;
export const genSaltSync = noop;
// security.server re-exports
export const signTxAuthToken = noop;
export const verifyTxAuthToken = noop;
export const hashPin = noop;
export const verifyPinHash = noop;
// database
export const query = noop;
export const queryOne = noop;
export const execute = noop;
export const withTransaction = noop;
// auth and config
export const generateOtp = noop;
export const signAccessToken = noop;
export const signRefreshToken = noop;
export const verifyToken = noop;
export const getServerConfig = noop;
// payments and wallet services
export const createLightningInvoice = noop;
export const payLightningInvoice = noop;
export const payLightningAddress = noop;
export const payOnChain = noop;
export const getOnChainFee = noop;
export const confirmMockPayment = noop;
export const getLightningInvoiceStatus = noop;
export const requestPayment = noop;
export const disburseFunds = noop;
export const getLipilaStatus = noop;
export const creditWallet = noop;
export const creditVault = noop;
export const lockIntoVault = noop;
export const unlockFromVault = noop;
export const assertWithdrawalAllowed = noop;
export const assertTransactionAllowed = noop;
export const prepareWithdrawal = noop;
export const buildWithdrawalMeta = noop;
`;
  return {
    name: "server-only-shim",
    enforce: "pre",
    resolveId(id, importer, opts) {
      // opts.ssr is true when building for the server — skip shim then
      if (opts?.ssr) return null;
      if (SERVER_ONLY_PACKAGES.some((pkg) => id === pkg || id.startsWith(pkg + "/"))) {
        return "\0server-only-shim:" + id;
      }
      if (importer && id.startsWith(".") && id.endsWith(".server")) {
        const resolved = path.resolve(path.dirname(importer), id);
        if (resolved.includes(`${path.sep}src${path.sep}`) && resolved.endsWith(".server")) {
          return "\0server-only-shim:" + resolved;
        }
      }
      if (SERVER_ONLY_FILES.some((f) => id.endsWith(f) || id.includes(f))) {
        return "\0server-only-shim:" + id;
      }
      return null;
    },
    load(id) {
      if (id.startsWith("\0server-only-shim:")) {
        return STUB;
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [
    tanstackStart({
      serverFns: { disableCsrfMiddlewareWarning: true },
    }),
    react(),
    tailwindcss(),
    tsconfigPaths(),
    serverOnlyShimPlugin(),
  ],
  server: {
    host: "0.0.0.0",
    port: 5000,
    strictPort: true,
    allowedHosts: true,
  },
});
