import os from "node:os";
import QRCode from "qrcode";

export interface LanAccessInfo {
  hostnameLocalUrl: string;
  lanIpUrl: string | null;
  localhostUrl: string;
  primaryPhoneUrl: string;
  qrDataUrl: string;
}

function getLocalLanIpv4(): string | null {
  const ifaces = os.networkInterfaces();
  const preferredOrder = ["en0", "en1", "wlan0", "eth0"];
  const names = [
    ...preferredOrder.filter((n) => n in ifaces),
    ...Object.keys(ifaces).filter((n) => !preferredOrder.includes(n)),
  ];

  for (const name of names) {
    const entries = ifaces[name] ?? [];
    for (const entry of entries) {
      if (entry.family === "IPv4" && !entry.internal) {
        return entry.address;
      }
    }
  }
  return null;
}

export async function getLanAccessInfo(port = 3000): Promise<LanAccessInfo> {
  const rawHost = os.hostname().replace(/\.local$/i, "");
  const hostnameLocalUrl = `http://${rawHost}.local:${port}`;
  const lanIp = getLocalLanIpv4();
  const lanIpUrl = lanIp ? `http://${lanIp}:${port}` : null;
  const localhostUrl = `http://localhost:${port}`;
  const primaryPhoneUrl = lanIpUrl ?? hostnameLocalUrl;

  const qrDataUrl = await QRCode.toDataURL(hostnameLocalUrl, {
    width: 240,
    margin: 1,
    color: { dark: "#1C1B19", light: "#F7F5F0" },
  });

  return {
    hostnameLocalUrl,
    lanIpUrl,
    localhostUrl,
    primaryPhoneUrl,
    qrDataUrl,
  };
}
