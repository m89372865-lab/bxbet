// Firebase ID Token verifier for Deno Edge Functions.
//
// Validates a Firebase ID token by:
// 1. Decoding the JWT header to find the signing key ID (kid)
// 2. Fetching Google's public certificates (cached in-memory by kid)
// 3. Verifying the RS256 signature with the matching public key
// 4. Checking issuer = https://securetoken.google.com/<projectId>
// 5. Checking audience = <projectId>
// 6. Checking exp > now
//
// On success returns the decoded payload (uid is in `sub`).
// On any failure throws — caller should catch and return 401.

const FIREBASE_PROJECT_ID = "gen-lang-client-0926369965";
const ISSUER = `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`;
const CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

// In-memory cert cache. Keyed by kid; refreshed when cache miss occurs.
let certCache: Record<string, CryptoKey> | null = null;
let certCacheAt = 0;
const CERT_TTL_MS = 60 * 60 * 1000; // 1 hour

const b64urlDecode = (s: string): Uint8Array => {
  const pad = s.length % 4 === 0 ? "" : "====".slice(s.length % 4);
  const b64 = (s + pad).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
};

const pemToCryptoKey = async (pem: string): Promise<CryptoKey> => {
  const b64 = pem
    .replace(/-----BEGIN CERTIFICATE-----/, "")
    .replace(/-----END CERTIFICATE-----/, "")
    .replace(/\s/g, "");
  const der = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  // The Google cert is an X.509 cert. WebCrypto can import a "spki" SubjectPublicKeyInfo,
  // but X.509 is wrapped. We extract the SPKI from the X.509 manually.
  // Easier path: use the "x.509" raw cert via DER parsing of the public key bit string.
  // For simplicity, use jose-style: import as 'spki' after extracting SPKI bytes.
  const spki = extractSpkiFromX509(der);
  return await crypto.subtle.importKey(
    "spki",
    spki,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"],
  );
};

// Minimal X.509 parser: walks the DER to find the SubjectPublicKeyInfo.
// X.509 structure: Certificate ::= SEQUENCE { tbsCert, sigAlg, sigValue }
// tbsCert ::= SEQUENCE { version?, serial, sigAlg, issuer, validity, subject, SubjectPublicKeyInfo, ... }
// SPKI is the 7th field of tbsCert (or 6th if no version).
const extractSpkiFromX509 = (der: Uint8Array): Uint8Array => {
  // Walk top-level SEQUENCE → tbsCert SEQUENCE → fields.
  // SPKI is itself a SEQUENCE that starts with another SEQUENCE { OID rsaEncryption, NULL }.
  // We scan for that OID and back up to the enclosing SEQUENCE.
  // OID 1.2.840.113549.1.1.1 (rsaEncryption) DER = 06 09 2A 86 48 86 F7 0D 01 01 01
  const oid = [0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01];
  for (let i = 0; i < der.length - oid.length; i++) {
    let match = true;
    for (let j = 0; j < oid.length; j++) {
      if (der[i + j] !== oid[j]) { match = false; break; }
    }
    if (!match) continue;
    // Found OID. The enclosing AlgorithmIdentifier SEQUENCE starts 2 bytes before
    // the OID (tag 0x30, length byte). The SPKI SEQUENCE is one level above that.
    // We need to find the SEQUENCE tag (0x30) before this AlgorithmIdentifier
    // such that its length covers the OID + the BIT STRING that follows.
    // Walk back: look for 0x30 starting at i-2, i-3, ...
    for (let k = i - 2; k >= 0; k--) {
      if (der[k] !== 0x30) continue;
      // Read length
      const { length: spkiLen, headerLen } = readDerLength(der, k + 1);
      const totalLen = 1 + headerLen + spkiLen;
      if (k + totalLen >= i + oid.length) {
        // This SEQUENCE encloses our OID. Return it.
        return der.slice(k, k + totalLen);
      }
    }
  }
  throw new Error("Could not locate SubjectPublicKeyInfo in X.509 cert");
};

const readDerLength = (der: Uint8Array, offset: number): { length: number; headerLen: number } => {
  const first = der[offset];
  if (first < 0x80) return { length: first, headerLen: 1 };
  const numBytes = first & 0x7f;
  let length = 0;
  for (let i = 0; i < numBytes; i++) length = (length << 8) | der[offset + 1 + i];
  return { length, headerLen: 1 + numBytes };
};

const refreshCerts = async () => {
  const res = await fetch(CERTS_URL);
  if (!res.ok) throw new Error(`Failed to fetch Firebase certs: ${res.status}`);
  const certs = (await res.json()) as Record<string, string>;
  const cache: Record<string, CryptoKey> = {};
  for (const [kid, pem] of Object.entries(certs)) {
    try {
      cache[kid] = await pemToCryptoKey(pem);
    } catch (e) {
      console.warn(`Failed to import cert ${kid}:`, (e as Error).message);
    }
  }
  certCache = cache;
  certCacheAt = Date.now();
};

const getCert = async (kid: string): Promise<CryptoKey | null> => {
  if (!certCache || Date.now() - certCacheAt > CERT_TTL_MS || !certCache[kid]) {
    await refreshCerts();
  }
  return certCache?.[kid] ?? null;
};

export interface FirebaseTokenPayload {
  iss: string;
  aud: string;
  sub: string; // Firebase UID
  iat: number;
  exp: number;
  email?: string;
  auth_time?: number;
  [k: string]: unknown;
}

export const verifyFirebaseToken = async (token: string): Promise<FirebaseTokenPayload> => {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Malformed token");

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(new TextDecoder().decode(b64urlDecode(headerB64)));
  const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(payloadB64))) as FirebaseTokenPayload;

  if (header.alg !== "RS256") throw new Error(`Unexpected alg: ${header.alg}`);
  if (!header.kid) throw new Error("Missing kid");

  const cert = await getCert(header.kid);
  if (!cert) throw new Error(`Unknown kid: ${header.kid}`);

  // Verify signature
  const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const sig = b64urlDecode(sigB64);
  const ok = await crypto.subtle.verify(
    { name: "RSASSA-PKCS1-v1_5" },
    cert,
    sig,
    data,
  );
  if (!ok) throw new Error("Invalid signature");

  // Validate claims
  const now = Math.floor(Date.now() / 1000);
  if (payload.exp <= now) throw new Error("Token expired");
  if (payload.iat > now + 60) throw new Error("Token used too early");
  if (payload.aud !== FIREBASE_PROJECT_ID) throw new Error(`Bad audience: ${payload.aud}`);
  if (payload.iss !== ISSUER) throw new Error(`Bad issuer: ${payload.iss}`);
  if (!payload.sub) throw new Error("Missing subject (uid)");

  return payload;
};

// Helper to extract & verify token from an incoming request's Authorization header.
// Returns the Firebase UID. Throws on any failure.
export const requireFirebaseUser = async (req: Request): Promise<string> => {
  const auth = req.headers.get("authorization") || req.headers.get("Authorization");
  if (!auth || !auth.toLowerCase().startsWith("bearer ")) {
    throw new Error("Missing Bearer token");
  }
  const token = auth.slice(7).trim();
  const payload = await verifyFirebaseToken(token);
  return payload.sub;
};
