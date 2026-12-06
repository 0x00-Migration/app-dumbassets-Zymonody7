// Agent-facing actions for DumbAssets on Dopame OS.
// These cover asset/component CRUD, tagging, photo & receipt uploads,
// duplication, search, and CSV/JSON export. Approved Manager AI requests
// send X-DumbAssets-Action: 1 so they work even on cold start before UI PIN unlock.

import { actions } from 'acde:actions';

const jsonHeaders = { 'Content-Type': 'application/json' };

async function api(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set('X-DumbAssets-Action', '1');
  const response = await fetch(path, { ...options, headers });
  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!response.ok) {
    const message = data && data.error ? data.error : `HTTP ${response.status}`;
    const err = new Error(message);
    err.code = response.status === 404 ? 'not_found' : 'api_error';
    throw err;
  }
  return data;
}

function registerAction(name, fn) {
  actions.handle(name, async (args = {}) => {
    try {
      return await fn(args);
    } catch (err) {
      return {
        error: {
          code: err?.code || 'failed',
          message: err?.message || String(err),
        },
      };
    }
  });
}

async function allAssets() {
  const assets = await api('/api/assets');
  return Array.isArray(assets) ? assets : [];
}

async function allComponents() {
  const components = await api('/api/subassets');
  return Array.isArray(components) ? components : [];
}

function findAsset(assets, id) {
  const asset = assets.find((item) => item.id === id);
  if (!asset) {
    const err = new Error(`asset ${id} not found`);
    err.code = 'not_found';
    throw err;
  }
  return asset;
}

function assetSummary(asset) {
  return {
    id: asset.id,
    name: asset.name,
    manufacturer: asset.manufacturer || '',
    modelNumber: asset.modelNumber || '',
    serialNumber: asset.serialNumber || '',
    price: asset.price || 0,
    tags: Array.isArray(asset.tags) ? asset.tags : [],
    photoPaths: Array.isArray(asset.photoPaths) ? asset.photoPaths : [],
    receiptPaths: Array.isArray(asset.receiptPaths) ? asset.receiptPaths : [],
    componentCount: undefined,
  };
}

// Read every asset, optionally filtered by a free-text query and/or a tag.
registerAction('search_assets', async (args = {}) => {
  const query = String(args.query || '').trim().toLowerCase();
  const tag = String(args.tag || '').trim().toLowerCase();
  const assets = await allAssets();
  const components = await allComponents();

  const matches = assets.filter((asset) => {
    const tags = Array.isArray(asset.tags) ? asset.tags : [];
    if (tag && !tags.some((value) => String(value).toLowerCase() === tag)) return false;
    if (!query) return true;
    const haystack = [
      asset.name,
      asset.manufacturer,
      asset.modelNumber,
      asset.serialNumber,
      asset.description,
      ...tags,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  });

  const output = matches.map((asset) => {
    const summary = assetSummary(asset);
    summary.componentCount = components.filter((item) => item.parentId === asset.id).length;
    return summary;
  });
  return { ok: true, output: { count: output.length, assets: output } };
});

registerAction('get_asset', async (args = {}) => {
  const id = String(args.assetId || '').trim();
  if (!id) throw new Error('assetId is required');
  const assets = await allAssets();
  const components = await allComponents();
  const asset = findAsset(assets, id);
  return {
    ok: true,
    output: {
      asset,
      components: components.filter((item) => item.parentId === id),
    },
  };
});

registerAction('create_asset', async (args = {}) => {
  const name = String(args.name || '').trim();
  if (!name) throw new Error('name is required');
  const tags = Array.isArray(args.tags)
    ? args.tags.map((tag) => String(tag).trim()).filter(Boolean)
    : [];
  const asset = {
    name,
    manufacturer: args.manufacturer ? String(args.manufacturer) : '',
    modelNumber: args.modelNumber ? String(args.modelNumber) : '',
    serialNumber: args.serialNumber ? String(args.serialNumber) : '',
    purchaseDate: args.purchaseDate ? String(args.purchaseDate) : '',
    price: Number(args.price) || 0,
    quantity: Number(args.quantity) || 1,
    warranty: { scope: '', expirationDate: '', isLifetime: false },
    link: args.link ? String(args.link) : '',
    description: args.description ? String(args.description) : '',
    tags,
    maintenanceEvents: [],
    photoPaths: [],
    receiptPaths: [],
    manualPaths: [],
    photoInfo: [],
    receiptInfo: [],
    manualInfo: [],
  };
  const created = await api('/api/asset', {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify(asset),
  });
  await globalThis.__dumbassetsRefresh?.();
  return { ok: true, output: created };
});

registerAction('add_component', async (args = {}) => {
  const assetId = String(args.assetId || '').trim();
  const name = String(args.name || '').trim();
  if (!assetId) throw new Error('assetId is required');
  if (!name) throw new Error('name is required');
  const assets = await allAssets();
  findAsset(assets, assetId);
  const component = {
    parentId: assetId,
    name,
    manufacturer: args.manufacturer ? String(args.manufacturer) : '',
    modelNumber: args.modelNumber ? String(args.modelNumber) : '',
    serialNumber: args.serialNumber ? String(args.serialNumber) : '',
    purchaseDate: args.purchaseDate ? String(args.purchaseDate) : '',
    price: Number(args.price) || 0,
    quantity: Number(args.quantity) || 1,
    link: args.link ? String(args.link) : '',
    description: args.description ? String(args.description) : '',
    tags: Array.isArray(args.tags)
      ? args.tags.map((tag) => String(tag).trim()).filter(Boolean)
      : [],
    maintenanceEvents: [],
    photoPaths: [],
    receiptPaths: [],
    manualPaths: [],
    photoInfo: [],
    receiptInfo: [],
    manualInfo: [],
  };
  const created = await api('/api/subasset', {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify(component),
  });
  await globalThis.__dumbassetsRefresh?.();
  return { ok: true, output: created };
});

registerAction('add_tag', async (args = {}) => {
  const assetId = String(args.assetId || '').trim();
  const tag = String(args.tag || '').trim();
  if (!assetId) throw new Error('assetId is required');
  if (!tag) throw new Error('tag is required');
  const assets = await allAssets();
  const asset = findAsset(assets, assetId);
  const tags = Array.isArray(asset.tags) ? asset.tags : [];
  if (!tags.some((value) => String(value).toLowerCase() === tag.toLowerCase())) {
    tags.push(tag);
  }
  asset.tags = tags;
  const updated = await api(`/api/assets/${encodeURIComponent(assetId)}`, {
    method: 'PUT',
    headers: jsonHeaders,
    body: JSON.stringify(asset),
  });
  await globalThis.__dumbassetsRefresh?.();
  return { ok: true, output: { id: assetId, tags: updated.tags || tags } };
});

// Fetch an image over http(s), store it through the app's own upload endpoint,
// then attach the stored path to the asset.
registerAction('attach_photo', async (args = {}) => {
  const assetId = String(args.assetId || '').trim();
  const url = String(args.url || '').trim();
  if (!assetId) throw new Error('assetId is required');
  if (!/^https?:\/\//i.test(url)) throw new Error('url must be http(s)');

  const assets = await allAssets();
  const asset = findAsset(assets, assetId);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`could not fetch image: HTTP ${response.status}`);
  const blob = await response.blob();
  if (!blob.type.startsWith('image/')) throw new Error('url did not return an image');
  const filename = String(args.filename || 'photo.png').replace(/[^\w.-]+/g, '-');
  const form = new FormData();
  form.append('photo', blob, filename);
  const uploaded = await api('/api/upload/image', { method: 'POST', body: form });
  const file = uploaded && Array.isArray(uploaded.files) ? uploaded.files[0] : null;
  if (!file || !file.path) throw new Error('upload returned no file');

  asset.photoPaths = Array.isArray(asset.photoPaths) ? asset.photoPaths : [];
  asset.photoInfo = Array.isArray(asset.photoInfo) ? asset.photoInfo : [];
  asset.photoPaths.push(file.path);
  asset.photoInfo.push(file.fileInfo || {});
  if (!asset.photoPath) asset.photoPath = file.path;
  await api(`/api/assets/${encodeURIComponent(assetId)}`, {
    method: 'PUT',
    headers: jsonHeaders,
    body: JSON.stringify(asset),
  });
  await globalThis.__dumbassetsRefresh?.();
  return { ok: true, output: { assetId, path: file.path, fileInfo: file.fileInfo || {} } };
});

// Fetch a PDF or image receipt over http(s), upload via /api/upload/receipt,
// and attach to the asset.
registerAction('attach_receipt', async (args = {}) => {
  const assetId = String(args.assetId || '').trim();
  const url = String(args.url || '').trim();
  if (!assetId) throw new Error('assetId is required');
  if (!/^https?:\/\//i.test(url)) throw new Error('url must be http(s)');

  const assets = await allAssets();
  const asset = findAsset(assets, assetId);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`could not fetch receipt: HTTP ${response.status}`);
  const blob = await response.blob();
  const contentType = (blob.type || '').toLowerCase();
  const isPdf = contentType === 'application/pdf' || /\.pdf($|\?)/i.test(url) || /\.pdf$/i.test(String(args.filename || ''));
  const isImage = contentType.startsWith('image/') || /\.(png|jpe?g|gif|webp)($|\?)/i.test(url);
  if (!isPdf && !isImage) {
    throw new Error('url did not return a PDF or image receipt');
  }
  const defaultName = isPdf ? 'receipt.pdf' : 'receipt.png';
  const filename = String(args.filename || defaultName).replace(/[^\w.-]+/g, '-');
  const form = new FormData();
  form.append('receipt', blob, filename);
  const uploaded = await api('/api/upload/receipt', { method: 'POST', body: form });
  const file = uploaded && Array.isArray(uploaded.files) ? uploaded.files[0] : null;
  if (!file || !file.path) throw new Error('upload returned no file');

  asset.receiptPaths = Array.isArray(asset.receiptPaths) ? asset.receiptPaths : [];
  asset.receiptInfo = Array.isArray(asset.receiptInfo) ? asset.receiptInfo : [];
  asset.receiptPaths.push(file.path);
  asset.receiptInfo.push(file.fileInfo || {});
  if (!asset.receiptPath) asset.receiptPath = file.path;
  await api(`/api/assets/${encodeURIComponent(assetId)}`, {
    method: 'PUT',
    headers: jsonHeaders,
    body: JSON.stringify(asset),
  });
  await globalThis.__dumbassetsRefresh?.();
  return { ok: true, output: { assetId, path: file.path, fileInfo: file.fileInfo || {} } };
});

// Clone an existing asset's metadata (with serialNumber and attachments cleared).
registerAction('duplicate_asset', async (args = {}) => {
  const assetId = String(args.assetId || '').trim();
  if (!assetId) throw new Error('assetId is required');
  const assets = await allAssets();
  const source = findAsset(assets, assetId);
  const name = args.name ? String(args.name).trim() : `${source.name} (Copy)`;
  if (!name) throw new Error('name cannot be empty');

  const clone = {
    name,
    manufacturer: source.manufacturer || '',
    modelNumber: source.modelNumber || '',
    serialNumber: '',
    purchaseDate: source.purchaseDate || '',
    price: Number(source.price) || 0,
    quantity: Number(source.quantity) || 1,
    warranty: source.warranty ? { ...source.warranty } : { scope: '', expirationDate: '', isLifetime: false },
    ...(source.secondaryWarranty ? { secondaryWarranty: { ...source.secondaryWarranty } } : {}),
    link: source.link || '',
    description: source.description || '',
    notes: source.notes || '',
    tags: Array.isArray(source.tags) ? [...source.tags] : [],
    maintenanceEvents: Array.isArray(source.maintenanceEvents)
      ? source.maintenanceEvents.map((ev) => ({ ...ev }))
      : [],
    photoPaths: [],
    receiptPaths: [],
    manualPaths: [],
    photoInfo: [],
    receiptInfo: [],
    manualInfo: [],
  };

  const created = await api('/api/asset', {
    method: 'POST',
    headers: jsonHeaders,
    body: JSON.stringify(clone),
  });
  await globalThis.__dumbassetsRefresh?.();
  return { ok: true, output: created };
});

// Export all assets and components as JSON or CSV.
registerAction('export_assets', async (args = {}) => {
  const format = String(args.format || 'json').trim().toLowerCase();
  if (format !== 'json' && format !== 'csv') {
    throw new Error('format must be "json" or "csv"');
  }
  if (format === 'csv') {
    const content = await api('/api/export/csv');
    return { ok: true, output: { format: 'csv', content } };
  }
  const data = await api('/api/export/json');
  return { ok: true, output: data };
});
