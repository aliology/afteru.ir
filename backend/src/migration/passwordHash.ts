import argon2 from "argon2";
import bcrypt from "bcryptjs";

const PHP_ARGON2_MEMORY_COST = 1 << 16;
const PHP_ARGON2_TIME_COST = 4;
const PHP_ARGON2_PARALLELISM = 2;

function normalizeBcryptHash(hash: string) {
  return hash.startsWith("$2y$") ? `$2b$${hash.slice(4)}` : hash;
}

/** Verifies PHP Argon2id hashes and legacy PHP/Node bcrypt hashes. */
export async function verifyCompatiblePasswordHash(value: string, encodedHash: unknown) {
  const hash = String(encodedHash || "").trim();
  if (value === "" || hash === "") {
    return false;
  }

  try {
    if (hash.startsWith("$argon2")) {
      return await argon2.verify(hash, value);
    }
    if (/^\$2[abxy]\$/u.test(hash)) {
      return await bcrypt.compare(value, normalizeBcryptHash(hash));
    }
  } catch {
    return false;
  }
  return false;
}

/** Creates the Argon2id parameter profile used by bootstrap.php. */
export async function hashCompatiblePassword(value: string) {
  return argon2.hash(value, {
    memoryCost: PHP_ARGON2_MEMORY_COST,
    parallelism: PHP_ARGON2_PARALLELISM,
    timeCost: PHP_ARGON2_TIME_COST,
    type: argon2.argon2id
  });
}
