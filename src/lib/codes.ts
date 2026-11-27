import crypto from "node:crypto";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** Patient codes are random, never derived from the phone number. */
export function patientCode() {
  let out = "";
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return `PT-${out}`;
}

export function doctorCode(clinicCode: string, seat: number) {
  return `DR-${clinicCode.replace("PHC-", "")}-${String(seat).padStart(2, "0")}`;
}

export function adminCode(clinicCode: string) {
  return `ADM-${clinicCode.replace("PHC-", "")}`;
}

export function visitCode(seq: number, when = new Date()) {
  const y = when.getFullYear();
  const m = String(when.getMonth() + 1).padStart(2, "0");
  const d = String(when.getDate()).padStart(2, "0");
  return `VS-${y}${m}${d}-${String(seq).padStart(4, "0")}`;
}
