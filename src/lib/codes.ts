import crypto from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomToken(length: number) {
  let out = "";
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

/** Patient codes are random, never derived from the phone number. */
export function patientCode() {
  return `PT-${randomToken(6)}`;
}

export function doctorCode(clinicCode: string, seat: number) {
  return `DR-${clinicCode.replace(/^PHC-/, "")}-${String(seat).padStart(2, "0")}`;
}

export function adminCode(clinicCode: string) {
  return `ADM-${clinicCode.replace(/^PHC-/, "")}`;
}

export function phcCode(seq: number) {
  return `PHC-${seq}`;
}

export function visitCode(seq?: number, when = new Date()) {
  const y = when.getFullYear();
  const m = String(when.getMonth() + 1).padStart(2, "0");
  const d = String(when.getDate()).padStart(2, "0");
  const suffix = typeof seq === "number" ? String(seq).padStart(4, "0") : randomToken(6);
  return `VS-${y}${m}${d}-${suffix}`;
}
