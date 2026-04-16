export interface ChatPublicKeyJwk {
  kty: "RSA";
  n: string;
  e: string;
  alg?: string;
  ext?: boolean;
  key_ops?: string[];
}

export interface ChatPrivateKeyBox {
  salt: string;
  iv: string;
  ciphertext: string;
  iterations: number;
}

export type PhpVerifyPasswordResponse = "OK" | "AUTH_HASH_REQUIRED";
