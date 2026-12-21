import axios from 'axios';

// Public data only. One shared Nominatim queue per server process.
const cache = new Map<string, { until: number, value: any }>();
const pending = new Map<string, Promise<any>>();
const cooldown = new Map<string, number>();
let queue = Promise.resolve();
let queued = 0;
let nextLookup = 0;

export async function publicGet(url: string, options = {}) {
  const host = new URL(url).hostname;
  const geo = host === 'nominatim.openstreetmap.org';
  const cached = cache.get(url);
  if (cached && cached.until > Date.now()) return cached.value;
  if (pending.has(url)) return pending.get(url);

  const request = Promise.resolve().then(async () => {
    const check = (until: number) => {
      const seconds = Math.ceil((until - Date.now()) / 1000);
      if (seconds > 0) throw Object.assign(new Error('Busy'), { seconds });
    };
    check(cooldown.get(host) || 0);
    if (geo) {
      if (queued >= 5) throw Object.assign(new Error('Busy'), { seconds: 6 });
      queued++;
      queue = queue.then(async () => {
        const wait = nextLookup - Date.now();
        if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
        nextLookup = Date.now() + 1050;
        queued--;
      });
      await queue;
      check(cooldown.get(host) || 0);
    }
    try {
      const { data } = await axios.get(url, { ...options, timeout: 10000 });
      const value = { data };
      cache.delete(url);
      if (cache.size >= 512) cache.delete(cache.keys().next().value!);
      cache.set(url, { value, until: Date.now() + (geo ? 86400000 : 600000) });
      return value;
    } catch (error: any) {
      if (error.response?.status !== 429) throw error;
      const header = error.response.headers?.['retry-after'];
      const until = /^\d+$/.test(header)
        ? Date.now() + Number(header) * 1000 : Date.parse(header);
      const retry = Math.max(Date.now() + 1000, until || Date.now() + 60000, cooldown.get(host) || 0);
      cooldown.set(host, retry);
      check(retry);
      throw error;
    }
  }).finally(() => pending.delete(url));
  pending.set(url, request);
  return request;
}
