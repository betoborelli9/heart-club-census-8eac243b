/**
 * [CAMINHO]: src/lib/phone.ts
 * [MÓDULO]: Telefone do WhatsApp do Embaixador: máscara por país e validação pela quantidade de dígitos do país.
 * Era interno da página antiga de Embaixadores; agora a página nova usa o mesmo (mesma regra de antes).
 */
import type { CountryDial } from "@/data/country-dials";

const formatPhoneBR = (digits: string): string => {
  const d = digits.slice(0, 11);
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 7) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
};

export const formatPhoneByCountry = (value: string, country: CountryDial): string => {
  const digits = value.replace(/\D/g, "").slice(0, country.digits[1]);
  if (!digits) return "";
  if (country.code === "BR") return formatPhoneBR(digits);
  if (digits.length <= 4) return digits;
  if (digits.length <= 7) return `${digits.slice(0, 3)} ${digits.slice(3)}`;
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
};

export const isValidPhoneByCountry = (value: string, country: CountryDial): boolean => {
  const len = value.replace(/\D/g, "").length;
  return len >= country.digits[0] && len <= country.digits[1];
};
