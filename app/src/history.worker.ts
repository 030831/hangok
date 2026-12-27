import { readHistory } from './discovery';

// Return only the aggregate. No account, payment, device or address records.
self.onmessage = async (event: MessageEvent<File>) => {
  try { self.postMessage(await readHistory(event.data)); }
  catch { self.postMessage(null); }
};
