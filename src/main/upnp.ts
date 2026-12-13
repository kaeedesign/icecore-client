// Opens a port on the home router with UPnP, so friends can reach a hosted world without anyone touching router settings.
// Only the router on this network is asked; nothing goes through other servers.
import { createSocket } from 'node:dgram';

type Gateway = { control: string; service: string; localAddress: string };
let found: Gateway | undefined;

const SEARCH_TYPES = ['urn:schemas-upnp-org:device:InternetGatewayDevice:1', 'urn:schemas-upnp-org:service:WANIPConnection:1', 'urn:schemas-upnp-org:service:WANPPPConnection:1'];

/** Asks the network for routers that speak UPnP; returns their description addresses. */
function discover(timeoutMs = 2500): Promise<Array<{ location: string; localAddress: string }>> {
  return new Promise((resolve) => {
    const socket = createSocket({ type: 'udp4', reuseAddr: true });
    const results = new Map<string, string>();
    const finish = () => { try { socket.close(); } catch { /* closed already */ } resolve([...results].map(([location, localAddress]) => ({ location, localAddress }))); };
    socket.on('error', finish);
    socket.on('message', (message) => {
      const location = /^location:\s*(\S+)/im.exec(message.toString())?.[1];
      if (location && /^http:\/\//i.test(location) && !results.has(location)) {
        // The address this computer uses towards the router: the router forwards the port to it.
        const host = new URL(location).hostname;
        const probe = createSocket('udp4');
        probe.connect(1900, host, () => {
          results.set(location, probe.address().address);
          probe.close();
        });
        probe.on('error', () => probe.close());
      }
    });
    socket.bind(0, () => {
      for (const type of SEARCH_TYPES) {
        const query = Buffer.from(`M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 2\r\nST: ${type}\r\n\r\n`);
        socket.send(query, 1900, '239.255.255.250');
      }
    });
    setTimeout(finish, timeoutMs);
  });
}

async function gateway(): Promise<Gateway> {
  if (found) return found;
  const routers = await discover();
  for (const { location, localAddress } of routers) {
    try {
      const xml = await (await fetch(location, { signal: AbortSignal.timeout(4000) })).text();
      for (const block of xml.match(/<service>[\s\S]*?<\/service>/gi) ?? []) {
        const service = /<serviceType>\s*([^<]+?)\s*<\/serviceType>/i.exec(block)?.[1];
        const control = /<controlURL>\s*([^<]+?)\s*<\/controlURL>/i.exec(block)?.[1];
        if (service && control && /WAN(IP|PPP)Connection/i.test(service)) {
          found = { control: new URL(control, location).toString(), service, localAddress };
          return found;
        }
      }
    } catch {
      // Try the next router.
    }
  }
  throw new Error('No router answered UPnP. Turn on UPnP in the router, or open the port by hand.');
}

async function soap(action: string, args: Record<string, string | number>) {
  const router = await gateway();
  const body = `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${action} xmlns:u="${router.service}">${
    Object.entries(args).map(([key, value]) => `<${key}>${String(value).replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'))}</${key}>`).join('')
  }</u:${action}></s:Body></s:Envelope>`;
  const response = await fetch(router.control, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset="utf-8"', SOAPAction: `"${router.service}#${action}"` },
    body,
    signal: AbortSignal.timeout(6000),
  });
  const text = await response.text();
  if (!response.ok) {
    const code = /<errorCode>(\d+)<\/errorCode>/.exec(text)?.[1];
    const description = /<errorDescription>([^<]*)<\/errorDescription>/.exec(text)?.[1];
    throw new Error(`The router refused (${code ?? response.status}${description ? `: ${description}` : ''}).`);
  }
  return text;
}

/** Forwards the TCP port from the router to this computer. Returns the router's public address when it tells it. */
export async function openPort(port: number, label: string): Promise<{ external?: string; local: string }> {
  const router = await gateway();
  const mapping = { NewRemoteHost: '', NewExternalPort: port, NewProtocol: 'TCP', NewInternalPort: port, NewInternalClient: router.localAddress, NewEnabled: 1, NewPortMappingDescription: label };
  try {
    await soap('AddPortMapping', { ...mapping, NewLeaseDuration: 0 });
  } catch {
    // Some routers only allow mappings that expire; the hosting loop renews them.
    await soap('AddPortMapping', { ...mapping, NewLeaseDuration: 7200 });
  }
  const external = await soap('GetExternalIPAddress', {}).then((text) => /<NewExternalIPAddress>([^<]*)<\/NewExternalIPAddress>/.exec(text)?.[1]?.trim()).catch(() => undefined);
  return { external: external || undefined, local: router.localAddress };
}

export async function closePort(port: number) {
  if (!found) return;
  await soap('DeletePortMapping', { NewRemoteHost: '', NewExternalPort: port, NewProtocol: 'TCP' }).catch(() => undefined);
}

/** A router address that is itself private means another router (or the provider, CGNAT) sits in front of it. */
export function isPrivateAddress(address: string) {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return false;
  const [a, b] = parts;
  return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254);
}

export async function localAddress() {
  return (await gateway().catch(() => undefined))?.localAddress;
}
