import { useEffect, useState } from "react";
import { getStoredLicense, storeLicense, verifyLicense, type LicenseVerdict } from "./licensing";

export interface LicenseState {
  key: string;
  verdict: LicenseVerdict;
  checking: boolean;
}

/** Verifiziert den gespeicherten Lizenzschlüssel asynchron (offline, WebCrypto). */
export function useLicense(): LicenseState & {
  applyKey: (key: string) => Promise<LicenseVerdict>;
  clearKey: () => void;
} {
  const [key, setKey] = useState(() => getStoredLicense());
  const [verdict, setVerdict] = useState<LicenseVerdict>({ status: "free" });
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let alive = true;
    const stored = getStoredLicense();
    if (!stored) {
      setVerdict({ status: "free" });
      setChecking(false);
      return;
    }
    setChecking(true);
    void verifyLicense(stored).then((v) => {
      if (alive) {
        setVerdict(v);
        setChecking(false);
      }
    });
    return () => {
      alive = false;
    };
  }, [key]);

  const applyKey = async (next: string): Promise<LicenseVerdict> => {
    const trimmed = next.trim();
    const v = await verifyLicense(trimmed);
    if (v.status === "valid" || v.status === "expired") storeLicense(trimmed);
    setKey(trimmed);
    setVerdict(v);
    setChecking(false);
    return v;
  };

  const clearKey = () => {
    storeLicense("");
    setKey("");
    setVerdict({ status: "free" });
  };

  return { key, verdict, checking, applyKey, clearKey };
}
