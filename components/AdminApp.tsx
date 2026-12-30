'use client';

import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';

import {
  api,
  Atmosphere,
  Bar,
  Beer,
  BeerFlavor,
  BeerServing,
  BeerType,
  Characteristic,
} from '@/lib/beerly-api';

type Dataset =
  | 'beers'
  | 'beer-flavors'
  | 'breweries'
  | 'beer-types'
  | 'beer-servings'
  | 'atmospheres'
  | 'characteristics'
  | 'bars';
type Section = 'beers' | 'bars';
type Row = Record<string, unknown>;
type Editor = 'text' | 'number' | 'boolean' | 'select' | 'multiselect';
type Column = { field: string; label: string; editor?: Editor; options?: Dataset };
type Change = {
  kind: 'create' | 'update' | 'delete';
  id: string;
  row: Row;
  original?: Row;
};
type DatasetSpec = {
  key: Dataset;
  section: Section;
  label: string;
  singular: string;
  collection: Exclude<Dataset, 'bars'>;
  idField: string;
  nameField: string;
  columns: Column[];
};
type TokenClaims = { role?: string; sub?: string };
type LoginState = { token: string; claims: TokenClaims };

const SPECS: Record<Dataset, DatasetSpec> = {
  beers: {
    key: 'beers',
    section: 'beers',
    label: 'Beers',
    singular: 'beer',
    collection: 'beers',
    idField: 'beer_id',
    nameField: 'beer_name',
    columns: [
      { field: 'beer_name', label: 'Beer name', editor: 'text' },
      { field: 'beer_abv', label: 'ABV', editor: 'number' },
      { field: 'beer_is_active', label: 'Active', editor: 'boolean' },
      { field: 'beer_flavor_id', label: 'Flavor', editor: 'select', options: 'beer-flavors' },
      { field: 'brewery_id', label: 'Brewery', editor: 'select', options: 'breweries' },
      { field: 'beer_type_id', label: 'Beer type', editor: 'select', options: 'beer-types' },
    ],
  },
  'beer-flavors': {
    key: 'beer-flavors',
    section: 'beers',
    label: 'Beer flavors',
    singular: 'beer flavor',
    collection: 'beer-flavors',
    idField: 'beer_flavor_id',
    nameField: 'beer_flavor_name',
    columns: [{ field: 'beer_flavor_name', label: 'Flavor', editor: 'text' }],
  },
  breweries: {
    key: 'breweries',
    section: 'beers',
    label: 'Breweries',
    singular: 'brewery',
    collection: 'breweries',
    idField: 'brewery_id',
    nameField: 'brewery_name',
    columns: [{ field: 'brewery_name', label: 'Brewery name', editor: 'text' }],
  },
  'beer-types': {
    key: 'beer-types',
    section: 'beers',
    label: 'Beer types',
    singular: 'beer type',
    collection: 'beer-types',
    idField: 'beer_type_id',
    nameField: 'beer_type_name',
    columns: [{ field: 'beer_type_name', label: 'Beer type', editor: 'text' }],
  },
  'beer-servings': {
    key: 'beer-servings',
    section: 'beers',
    label: 'Servings',
    singular: 'serving',
    collection: 'beer-servings',
    idField: 'beer_serving_id',
    nameField: 'beer_serving_name',
    columns: [{ field: 'beer_serving_name', label: 'Serving name', editor: 'text' }],
  },
  atmospheres: {
    key: 'atmospheres',
    section: 'bars',
    label: 'Atmospheres',
    singular: 'atmosphere',
    collection: 'atmospheres',
    idField: 'atmosphere_id',
    nameField: 'atmosphere_name',
    columns: [{ field: 'atmosphere_name', label: 'Atmosphere', editor: 'text' }],
  },
  characteristics: {
    key: 'characteristics',
    section: 'bars',
    label: 'Characteristics',
    singular: 'characteristic',
    collection: 'characteristics',
    idField: 'characteristic_id',
    nameField: 'characteristic_name',
    columns: [{ field: 'characteristic_name', label: 'Characteristic', editor: 'text' }],
  },
  bars: {
    key: 'bars',
    section: 'bars',
    label: 'Bars',
    singular: 'bar',
    collection: 'beers',
    idField: 'bar_id',
    nameField: 'bar_name',
    columns: [
      { field: 'bar_name', label: 'Bar name', editor: 'text' },
      { field: 'bar_address', label: 'Address', editor: 'text' },
      { field: 'bar_latitude', label: 'Latitude', editor: 'number' },
      { field: 'bar_longitude', label: 'Longitude', editor: 'number' },
      { field: 'atmosphere_ids', label: 'Atmospheres', editor: 'multiselect', options: 'atmospheres' },
      { field: 'characteristic_ids', label: 'Characteristics', editor: 'multiselect', options: 'characteristics' },
    ],
  },
};

const EMPTY_DATA: Record<Dataset, Row[]> = {
  beers: [],
  'beer-flavors': [],
  breweries: [],
  'beer-types': [],
  'beer-servings': [],
  atmospheres: [],
  characteristics: [],
  bars: [],
};

const SECTION_DATASETS: Record<Section, Dataset[]> = {
  beers: ['beers', 'beer-flavors', 'breweries', 'beer-types', 'beer-servings'],
  bars: ['bars', 'atmospheres', 'characteristics'],
};

function objectOf(value: unknown): Row {
  return value !== null && typeof value === 'object' ? value as Row : {};
}

function idOf(dataset: Dataset, row: Row) {
  return String(row[SPECS[dataset].idField] ?? '');
}

function parseToken(token: string): TokenClaims | null {
  try {
    const encoded = token.split('.')[1];
    if (!encoded) return null;
    const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '='))) as unknown;
    const claims = objectOf(payload);
    return { role: typeof claims.role === 'string' ? claims.role : undefined, sub: typeof claims.sub === 'string' ? claims.sub : undefined };
  } catch {
    return null;
  }
}

function normalizeBeer(beer: Beer): Row {
  return {
    ...beer,
    beer_flavor_id: beer.beer_flavor?.beer_flavor_id ?? '',
    brewery_id: beer.brewery?.brewery_id ?? '',
    beer_type_id: beer.beer_type?.beer_type_id ?? '',
  };
}

function normalizeBar(bar: Bar): Row {
  return {
    ...bar,
    atmosphere_ids: bar.atmospheres.map((item) => item.atmosphere_id),
    characteristic_ids: bar.characteristics.map((item) => item.characteristic_id),
  };
}

async function loadAdminData(token: string) {
  const [bars, manageableBars, beers, servings, atmospheres, characteristics, beerTypes, beerFlavors, breweries] =
    await Promise.all([
      api.getBars(),
      api.getAdminManageableBars(token),
      api.getBeers(),
      api.getBeerServings(),
      api.getAtmospheres(),
      api.getCharacteristics(),
      api.getBeerTypes(),
      api.getBeerFlavors(),
      api.getBreweries(),
    ]);

  return {
    manageableBarIds: manageableBars.map((bar) => bar.bar_id),
    data: {
      bars: bars.map(normalizeBar),
      beers: beers.map(normalizeBeer),
      'beer-servings': servings.map((row: BeerServing) => ({ ...row })),
      atmospheres: atmospheres.map((row: Atmosphere) => ({ ...row })),
      characteristics: characteristics.map((row: Characteristic) => ({ ...row })),
      'beer-types': beerTypes.map((row: BeerType) => ({ ...row })),
      'beer-flavors': beerFlavors.map((row: BeerFlavor) => ({ ...row })),
      breweries: breweries.map((row) => ({ ...row })),
    } satisfies Record<Dataset, Row[]>,
  };
}

function Icon({ kind }: { kind: 'beer' | 'bar' | 'add' | 'logout' | 'back' | 'save' }) {
  const shapes = {
    beer: <><path d="M7 3h10v3l2 2v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8l2-2z" /><path d="M7 6h10M8 11h8" /></>,
    bar: <><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6M8 10h.01M16 10h.01" /></>,
    add: <><path d="M12 5v14M5 12h14" /></>,
    logout: <><path d="M10 17l5-5-5-5m5 5H3" /><path d="M12 3h7a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-7" /></>,
    back: <><path d="m15 18-6-6 6-6" /></>,
    save: <><path d="M5 3h12l4 4v14H3V3z" /><path d="M7 3v6h10V3M7 21v-7h10v7" /></>,
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{shapes[kind]}</svg>;
}

export default function AdminApp() {
  const [authReady, setAuthReady] = useState(false);
  const [login, setLogin] = useState<LoginState | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);
  const [data, setData] = useState<Record<Dataset, Row[]>>(EMPTY_DATA);
  const [manageableBarIds, setManageableBarIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [section, setSection] = useState<Section | null>(null);
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const [changes, setChanges] = useState<Partial<Record<Dataset, Change[]>>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const token = window.localStorage.getItem('access_token');
      const claims = token ? parseToken(token) : null;
      if (token && claims?.role === 'admin') setLogin({ token, claims });
      else if (token) window.localStorage.removeItem('access_token');
      setAuthReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!login) return;
    let active = true;
    loadAdminData(login.token)
      .then(({ data: loaded, manageableBarIds: loadedBarIds }) => {
        if (active) {
          setData(loaded);
          setManageableBarIds(loadedBarIds);
        }
      })
      .catch((error: unknown) => {
        if (active) setLoadError(error instanceof Error ? error.message : 'Could not load the Beerly catalog.');
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [login]);

  const currentChanges = dataset ? changes[dataset] ?? [] : [];
  const dirty = currentChanges.some((change) => change.kind !== 'update' || JSON.stringify(change.original) !== JSON.stringify(change.row));

  useEffect(() => {
    if (!dirty) return;
    const warnBeforeLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeLeave);
    return () => window.removeEventListener('beforeunload', warnBeforeLeave);
  }, [dirty]);

  const visibleRows = useMemo(() => {
    if (!dataset) return [];
    const staged = changes[dataset] ?? [];
    const merged = data[dataset].map((row) => {
      const id = idOf(dataset, row);
      return staged.find((change) => change.id === id && change.kind !== 'create')?.row ?? row;
    });
    return [
      ...merged,
      ...staged.filter((change) => change.kind === 'create').map((change) => change.row),
    ];
  }, [data, changes, dataset]);

  async function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const response = await api.login(email.trim(), password);
      const claims = parseToken(response.access_token);
      if (claims?.role !== 'admin') {
        setLoginError('This account does not have administrator access.');
        return;
      }
      window.localStorage.setItem('access_token', response.access_token);
      setPassword('');
      setLoading(true);
      setLoadError('');
      setLogin({ token: response.access_token, claims });
    } catch (error) {
      setLoginError(error instanceof Error ? error.message : 'Could not sign in.');
    } finally {
      setLoggingIn(false);
    }
  }

  function signOut() {
    if (dirty && !window.confirm('Discard your unsaved changes and sign out?')) return;
    window.localStorage.removeItem('access_token');
    setLogin(null);
    setSection(null);
    setDataset(null);
    setChanges({});
    setSelected([]);
    setEditing([]);
    setData(EMPTY_DATA);
    setManageableBarIds([]);
    setNotice('');
    setActionError('');
  }

  function discardCurrentChanges() {
    if (!dataset) return true;
    if (dirty && !window.confirm('Discard unsaved changes? They have not been sent to the database.')) return false;
    setChanges((previous) => ({ ...previous, [dataset]: [] }));
    setSelected([]);
    setEditing([]);
    setNotice('');
    setActionError('');
    return true;
  }

  function openSection(next: Section) {
    if (!discardCurrentChanges()) return;
    setSection(next);
    setDataset(null);
  }

  function openDataset(next: Dataset) {
    if (!discardCurrentChanges()) return;
    setSection(SPECS[next].section);
    setDataset(next);
  }

  function toggleSelected(id: string) {
    setSelected((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id]);
  }

  function canManage(row: Row) {
    if (!dataset) return false;
    return dataset !== 'bars' || manageableBarIds.includes(String(row.bar_id));
  }

  function addRow() {
    if (!dataset) return;
    const spec = SPECS[dataset];
    const id = `draft:${crypto.randomUUID()}`;
    const firstId = (key: Dataset) => idOf(key, data[key][0] ?? {});
    let row: Row = { [spec.idField]: id };

    if (dataset === 'beers') {
      row = { ...row, beer_name: '', beer_abv: '', beer_is_active: true, beer_flavor_id: firstId('beer-flavors'), brewery_id: firstId('breweries'), beer_type_id: firstId('beer-types') };
    } else if (dataset === 'bars') {
      row = { ...row, bar_name: '', bar_address: '', bar_latitude: '', bar_longitude: '', atmosphere_ids: [], characteristic_ids: [], created_by: login?.claims.sub ?? '' };
    } else {
      row = { ...row, [spec.nameField]: '' };
    }

    setChanges((previous) => ({ ...previous, [dataset]: [...(previous[dataset] ?? []), { kind: 'create', id, row }] }));
    setEditing((previous) => [...previous, id]);
    setSelected([]);
    setNotice('');
    setActionError('');
  }

  function editSelected() {
    setEditing((previous) => [...new Set([...previous, ...selected])]);
  }

  function updateField(id: string, field: string, value: unknown) {
    if (!dataset) return;
    const original = data[dataset].find((item) => idOf(dataset, item) === id);
    setChanges((previous) => {
      const current = previous[dataset] ?? [];
      const existing = current.find((change) => change.id === id);
      const row = { ...(existing?.row ?? original ?? {}), [field]: value };
      const change: Change = existing
        ? { ...existing, row }
        : { kind: 'update', id, row, original };
      return { ...previous, [dataset]: existing ? current.map((item) => item.id === id ? change : item) : [...current, change] };
    });
  }

  function stageDelete() {
    if (!dataset) return;
    setChanges((previous) => {
      const current = previous[dataset] ?? [];
      const next = selected.map((id) => {
        const existing = current.find((change) => change.id === id);
        const row = existing?.row ?? data[dataset].find((item) => idOf(dataset, item) === id) ?? {};
        return { kind: 'delete' as const, id, row, original: existing?.original };
      });
      return { ...previous, [dataset]: [...current.filter((change) => !selected.includes(change.id)), ...next] };
    });
    setSelected([]);
    setEditing([]);
  }

  function createBarBody(row: Row): Parameters<typeof api.createManagedBar>[0] {
    if (!data.atmospheres.length || !data.characteristics.length) {
      throw new Error('Add at least one atmosphere and characteristic before creating a bar.');
    }
    const barName = String(row.bar_name ?? '').trim();
    const address = String(row.bar_address ?? '').trim();
    const latitude = Number(row.bar_latitude);
    const longitude = Number(row.bar_longitude);
    if (!barName || !address || !Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      throw new Error('Enter a bar name, address, latitude, and longitude.');
    }
    const createdBy = login?.claims.sub;
    if (!createdBy) throw new Error('Your admin identity is missing from the login token.');
    return {
      bar_name: barName,
      bar_address: address,
      bar_latitude: latitude,
      bar_longitude: longitude,
      atmosphere_id: idOf('atmospheres', data.atmospheres[0]),
      characteristic_id: idOf('characteristics', data.characteristics[0]),
      created_by: createdBy,
    };
  }

  function createBody(currentDataset: Exclude<Dataset, 'bars'>, row: Row): Record<string, unknown> {
    const spec = SPECS[currentDataset];
    if (currentDataset === 'beers') {
      const beerName = String(row.beer_name ?? '').trim();
      const abv = Number(row.beer_abv);
      if (!beerName || !Number.isFinite(abv) || abv < 0 || abv > 99.99) {
        throw new Error('Enter a beer name and ABV between 0 and 99.99.');
      }
      if (!row.beer_flavor_id || !row.brewery_id || !row.beer_type_id) {
        throw new Error('Choose a flavor, brewery, and beer type.');
      }
      return {
        beer_name: beerName,
        beer_abv: abv,
        beer_is_active: Boolean(row.beer_is_active),
        beer_flavor_id: row.beer_flavor_id,
        brewery_id: row.brewery_id,
        beer_type_id: row.beer_type_id,
      };
    }
    const name = String(row[spec.nameField] ?? '').trim();
    if (!name) throw new Error(`Enter a name for the ${spec.singular}.`);
    return { [spec.nameField]: name };
  }

  function updateBarBody(change: Change): Parameters<typeof api.updateManagedBar>[1] {
    const original = change.original ?? {};
    const body: Parameters<typeof api.updateManagedBar>[1] = {};
    if (change.row.bar_name !== original.bar_name && typeof change.row.bar_name === 'string') body.bar_name = change.row.bar_name;
    if (change.row.bar_address !== original.bar_address && typeof change.row.bar_address === 'string') body.bar_address = change.row.bar_address;
    if (change.row.bar_latitude !== original.bar_latitude) {
      const latitude = Number(change.row.bar_latitude);
      if (!Number.isFinite(latitude)) throw new Error('Enter a valid bar latitude.');
      body.bar_latitude = latitude;
    }
    if (change.row.bar_longitude !== original.bar_longitude) {
      const longitude = Number(change.row.bar_longitude);
      if (!Number.isFinite(longitude)) throw new Error('Enter a valid bar longitude.');
      body.bar_longitude = longitude;
    }
    if (JSON.stringify(change.row.atmosphere_ids) !== JSON.stringify(original.atmosphere_ids) && Array.isArray(change.row.atmosphere_ids)) {
      body.atmosphere_ids = change.row.atmosphere_ids.filter((id): id is string => typeof id === 'string');
    }
    if (JSON.stringify(change.row.characteristic_ids) !== JSON.stringify(original.characteristic_ids) && Array.isArray(change.row.characteristic_ids)) {
      body.characteristic_ids = change.row.characteristic_ids.filter((id): id is string => typeof id === 'string');
    }
    return body;
  }

  function updateCatalogBody(currentDataset: Exclude<Dataset, 'bars'>, change: Change): Record<string, unknown> {
    const original = change.original ?? {};
    const body: Record<string, unknown> = {};
    const spec = SPECS[currentDataset];

    for (const column of spec.columns) {
      const { field, editor } = column;
      if (JSON.stringify(change.row[field]) === JSON.stringify(original[field])) continue;

      if (editor === 'number') {
        const number = Number(change.row[field]);
        if (!Number.isFinite(number) || (field === 'beer_abv' && (number < 0 || number > 99.99))) {
          throw new Error(field === 'beer_abv' ? 'Enter an ABV between 0 and 99.99.' : `Enter a valid ${column.label.toLowerCase()}.`);
        }
        body[field] = number;
      } else if (field === 'beer_name' || field === spec.nameField) {
        const name = String(change.row[field] ?? '').trim();
        if (!name) throw new Error(`Enter a name for the ${spec.singular}.`);
        body[field] = name;
      } else {
        body[field] = change.row[field];
      }
    }

    return body;
  }

  async function saveChanges() {
    if (!dataset || !login || saving) return;
    const staged = changes[dataset] ?? [];
    const pending = staged.filter((change) => change.kind !== 'update' || JSON.stringify(change.original) !== JSON.stringify(change.row));
    if (!pending.length) return;

    setSaving(true);
    setNotice('');
    setActionError('');
    const failed: Change[] = [];
    const errors: string[] = [];
    let completed = 0;
    try {
      for (const change of pending) {
        try {
          if (change.kind === 'create') {
            if (dataset === 'bars') {
              await api.createManagedBar(createBarBody(change.row), login.token);
            } else {
              await api.createCatalogItem(SPECS[dataset].collection, createBody(dataset, change.row), login.token);
            }
          } else if (change.kind === 'update') {
            if (dataset === 'bars') await api.updateManagedBar(change.id, updateBarBody(change), login.token);
            else await api.updateCatalogItem(SPECS[dataset].collection, change.id, updateCatalogBody(dataset, change), login.token);
          } else if (dataset === 'bars') {
            await api.deleteManagedBar(change.id, login.token);
          } else {
            await api.deleteCatalogItem(SPECS[dataset].collection, change.id, login.token);
          }
          completed += 1;
        } catch (error) {
          failed.push(change);
          errors.push(error instanceof Error ? error.message : `Could not save ${SPECS[dataset].singular}.`);
        }
      }

      setChanges((previous) => ({ ...previous, [dataset]: failed }));
      setSelected([]);
      setEditing([]);
      if (completed) {
        try {
          const refreshed = await loadAdminData(login.token);
          setData(refreshed.data);
          setManageableBarIds(refreshed.manageableBarIds);
        } catch (error) {
          setActionError(`Changes were sent, but the refreshed data could not be loaded: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }
      if (errors.length) setActionError(`${completed ? `${completed} change(s) saved. ` : ''}${errors.join(' ')}`);
      else setNotice(`${completed} change${completed === 1 ? '' : 's'} saved.`);
    } finally {
      setSaving(false);
    }
  }

  function onEditorChange(event: ChangeEvent<HTMLInputElement | HTMLSelectElement>, column: Column, rowId: string) {
    if (!dataset) return;
    const target = event.currentTarget;
    let value: unknown = target.value;
    if (column.editor === 'boolean' && target instanceof HTMLInputElement) value = target.checked;
    if (column.editor === 'number') value = target.value;
    if (column.editor === 'multiselect' && target instanceof HTMLSelectElement) {
      value = Array.from(target.selectedOptions, (option) => option.value);
    }
    updateField(rowId, column.field, value);
  }

  function optionLabel(optionDataset: Dataset, row: Row) {
    return String(row[SPECS[optionDataset].nameField] ?? '');
  }

  function cellValue(row: Row, column: Column) {
    const value = row[column.field];
    if (column.editor === 'boolean') return value ? 'Active' : 'Inactive';
    if (column.editor === 'select' && column.options) {
      const found = data[column.options].find((item) => idOf(column.options!, item) === String(value ?? ''));
      return found ? optionLabel(column.options, found) : '—';
    }
    if (column.editor === 'multiselect' && column.options && Array.isArray(value)) {
      return value
        .map((id) => data[column.options!].find((item) => idOf(column.options!, item) === String(id)))
        .filter((item): item is Row => Boolean(item))
        .map((item) => optionLabel(column.options!, item))
        .join(', ') || '—';
    }
    return value === null || value === undefined || value === '' ? '—' : String(value);
  }

  function renderEditor(row: Row, rowId: string, column: Column, isNew: boolean) {
    const value = row[column.field];
    if (dataset === 'bars' && isNew && (column.field === 'atmosphere_ids' || column.field === 'characteristic_ids')) {
      return <span className="admin-muted">Set after creating</span>;
    }
    if (column.editor === 'boolean') {
      return <label className="admin-toggle"><input type="checkbox" checked={Boolean(value)} onChange={(event) => onEditorChange(event, column, rowId)} /><span>{value ? 'Active' : 'Inactive'}</span></label>;
    }
    if (column.editor === 'select' && column.options) {
      return <select value={String(value ?? '')} onChange={(event) => onEditorChange(event, column, rowId)}>
        <option value="">Choose {column.label.toLowerCase()}</option>
        {data[column.options].map((option) => <option key={idOf(column.options!, option)} value={idOf(column.options!, option)}>{optionLabel(column.options!, option)}</option>)}
      </select>;
    }
    if (column.editor === 'multiselect' && column.options) {
      return <select multiple value={Array.isArray(value) ? value.map(String) : []} onChange={(event) => onEditorChange(event, column, rowId)} aria-label={column.label}>
        {data[column.options].map((option) => <option key={idOf(column.options!, option)} value={idOf(column.options!, option)}>{optionLabel(column.options!, option)}</option>)}
      </select>;
    }
    return <input
      type={column.editor === 'number' ? 'number' : 'text'}
      min={column.field === 'beer_abv' ? 0 : undefined}
      max={column.field === 'beer_abv' ? 99.99 : undefined}
      step={column.field === 'beer_abv' ? 0.01 : 'any'}
      value={String(value ?? '')}
      onChange={(event) => onEditorChange(event, column, rowId)}
      aria-label={column.label}
    />;
  }

  if (!authReady) return <main className="admin-auth-loading"><span className="admin-spinner" /> Loading Beerly Admin</main>;

  if (!login) {
    return <main className="admin-login-page">
      <section className="admin-login-card">
        <div className="admin-brand"><Image src="/beerly-icon.png" width={26} height={39} alt="" className="admin-brand-mark" /> beerly<span className="admin-brand-dot">.</span></div>
        <p className="admin-eyebrow">ADMINISTRATION</p>
        <h1>Welcome back</h1>
        <p className="admin-login-intro">Sign in with an administrator account to manage Beerly data.</p>
        <form onSubmit={submitLogin} className="admin-login-form">
          <label>Email<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
          <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
          {loginError && <p className="admin-error" role="alert">{loginError}</p>}
          <button className="admin-primary-button" type="submit" disabled={loggingIn}>{loggingIn ? 'Signing in…' : 'Sign in'}</button>
        </form>
        <p className="admin-login-footnote">Access is verified by the Beerly backend.</p>
      </section>
    </main>;
  }

  const activeDataset = dataset ? SPECS[dataset] : null;
  const activeStage = dataset ? changes[dataset] ?? [] : [];
  const selectedRows = visibleRows.filter((row) => selected.includes(idOf(dataset!, row)));
  const canEditSelected = Boolean(dataset && selectedRows.length && selectedRows.every(canManage));
  const canDeleteSelected = canEditSelected;
  const pendingCount = activeStage.filter((change) => change.kind !== 'update' || JSON.stringify(change.original) !== JSON.stringify(change.row)).length;

  return <div className="admin-app">
    <aside className="admin-sidebar">
      <button className="admin-brand admin-brand-button" onClick={() => { if (discardCurrentChanges()) { setSection(null); setDataset(null); } }} aria-label="Beerly admin home">
        <Image src="/beerly-icon.png" width={26} height={39} alt="" className="admin-brand-mark" /> beerly<span className="admin-brand-dot">.</span>
      </button>
      <div className="admin-nav-caption">WORKSPACE</div>
      <nav className="admin-navigation" aria-label="Admin sections">
        <button className={`admin-nav-item ${section === 'beers' ? 'active' : ''}`} onClick={() => openSection('beers')}><Icon kind="beer" /> Beer data</button>
        <button className={`admin-nav-item ${section === 'bars' ? 'active' : ''}`} onClick={() => openSection('bars')}><Icon kind="bar" /> Bar data</button>
      </nav>
      <div className="admin-sidebar-note">
        <span>✦</span>
        <strong>Data stewardship</strong>
        <p>Changes are staged on this page and sent only when you save.</p>
      </div>
      <div className="admin-account">
        <span className="admin-avatar">{login.claims.role?.slice(0, 1).toUpperCase() ?? 'A'}</span>
        <div><strong>Beerly Admin</strong><small>Administrator</small></div>
        <button onClick={signOut} title="Sign out" aria-label="Sign out"><Icon kind="logout" /></button>
      </div>
    </aside>

    <main className="admin-main">
      <header className="admin-topbar">
        <div className="admin-breadcrumb">
          <span>Beerly Admin</span>
          {section && <><span className="admin-crumb-separator">/</span><strong>{section === 'beers' ? 'Beer data' : 'Bar data'}</strong></>}
          {activeDataset && <><span className="admin-crumb-separator">/</span><strong>{activeDataset.label}</strong></>}
        </div>
        <span className="admin-session-pill"><i /> SECURE SESSION</span>
      </header>

      <div className="admin-content">
        {loadError && <div className="admin-alert" role="alert">{loadError}<button onClick={() => {
          if (!login) return;
          setLoading(true);
          loadAdminData(login.token).then(({ data: loaded, manageableBarIds: loadedBarIds }) => {
            setData(loaded);
            setManageableBarIds(loadedBarIds);
            setLoadError('');
          }).catch((error: unknown) => setLoadError(error instanceof Error ? error.message : 'Could not load the Beerly catalog.')).finally(() => setLoading(false));
        }}>Retry</button></div>}

        {!section && <section className="admin-overview">
          <p className="admin-eyebrow">CONTROL CENTER</p>
          <h1>Good to see you, admin.</h1>
          <p className="admin-page-intro">Manage the reference data and venues that power the Beerly app.</p>
          <div className="admin-section-cards">
            {(['beers', 'bars'] as Section[]).map((value) => <button key={value} className="admin-section-card" onClick={() => openSection(value)}>
              <span className={`admin-section-icon ${value}`}><Icon kind={value === 'beers' ? 'beer' : 'bar'} /></span>
              <span className="admin-card-copy"><small>{value === 'beers' ? 'CATALOG' : 'VENUES'}</small><strong>{value === 'beers' ? 'Beer data' : 'Bar data'}</strong><span>{value === 'beers' ? 'Beers, flavors, breweries, types and servings' : 'Bars, atmospheres and characteristics'}</span></span>
              <span className="admin-card-arrow">→</span>
            </button>)}
          </div>
          <div className="admin-overview-tip"><span>i</span><p><strong>Save intentionally.</strong> Data changes remain local until you click “Save changes”. Leaving the page discards unsaved work.</p></div>
        </section>}

        {section && !dataset && <section className="admin-category-page">
          <button className="admin-back-link" onClick={() => { if (discardCurrentChanges()) { setSection(null); setDataset(null); } }}><Icon kind="back" /> Overview</button>
          <p className="admin-eyebrow">{section === 'beers' ? 'CATALOG' : 'VENUES'}</p>
          <h1>{section === 'beers' ? 'Beer data' : 'Bar data'}</h1>
          <p className="admin-page-intro">Choose the data table you want to manage.</p>
          <div className="admin-dataset-grid">
            {SECTION_DATASETS[section].map((key) => <button key={key} className="admin-dataset-card" onClick={() => openDataset(key)}>
              <span className="admin-dataset-number">{String(SECTION_DATASETS[section].indexOf(key) + 1).padStart(2, '0')}</span>
              <span><strong>{SPECS[key].label}</strong><small>{data[key].length} records</small></span><span className="admin-card-arrow">→</span>
            </button>)}
          </div>
        </section>}

        {activeDataset && <section className="admin-table-page">
          <button className="admin-back-link" onClick={() => { if (discardCurrentChanges()) setDataset(null); }}><Icon kind="back" /> {section === 'beers' ? 'Beer data' : 'Bar data'}</button>
          <div className="admin-table-heading">
            <div><p className="admin-eyebrow">{section === 'beers' ? 'BEER CATALOG' : 'BAR CATALOG'}</p><h1>{activeDataset.label}</h1><p className="admin-page-intro">Review records, stage changes, then save them to Beerly.</p></div>
            <button className="admin-primary-button admin-add-button" onClick={addRow} disabled={loading || (dataset === 'bars' && (!data.atmospheres.length || !data.characteristics.length))}><Icon kind="add" /> Add {activeDataset.singular}</button>
          </div>

          <div className="admin-capability-note">
            {dataset === 'bars'
              ? 'User-created bars are protected. Only bars created by an admin account can be edited or deleted.'
              : 'Add, edit and delete are supported. Records referenced by beers, offerings, or bars cannot be deleted until those references are removed.'}
            {dataset === 'bars' && <span>New bars currently save core details only; assign atmosphere and characteristic tags after creation.</span>}
          </div>

          <div className="admin-toolbar">
            <div className="admin-toolbar-left">
              <span className="admin-record-count">{loading ? 'Loading…' : `${visibleRows.length} records`}</span>
              {selected.length > 0 && <span className="admin-selection-count">{selected.length} selected</span>}
              {pendingCount > 0 && <span className="admin-pending-count">{pendingCount} unsaved</span>}
            </div>
            <div className="admin-toolbar-actions">
              <button className="admin-secondary-button" onClick={editSelected} disabled={!canEditSelected || saving}>Edit selected</button>
              <button className="admin-danger-button" onClick={stageDelete} disabled={!canDeleteSelected || saving}>Delete selected</button>
            </div>
          </div>

          {notice && <div className="admin-success" role="status">{notice}</div>}
          {actionError && <div className="admin-alert" role="alert">{actionError}</div>}

          <div className="admin-table-wrap">
            <table className="admin-data-table">
              <thead><tr>
                <th className="admin-check-cell"><span className="admin-sr-only">Select</span></th>
                {activeDataset.columns.map((column) => <th key={column.field}>{column.label}</th>)}
                <th>Status</th>
              </tr></thead>
              <tbody>
                {visibleRows.map((row) => {
                  const rowId = idOf(dataset!, row);
                  const staged = activeStage.find((change) => change.id === rowId);
                  const isNew = staged?.kind === 'create';
                  const isDeleted = staged?.kind === 'delete';
                  const isEditing = editing.includes(rowId) && !isDeleted;
                  const manageable = canManage(row);
                  return <tr key={rowId} className={`${isNew ? 'is-new' : ''} ${isDeleted ? 'is-deleted' : ''}`}>
                    <td className="admin-check-cell">{manageable && !isNew && <input type="checkbox" checked={selected.includes(rowId)} onChange={() => toggleSelected(rowId)} aria-label={`Select ${String(row[activeDataset.nameField] ?? activeDataset.singular)}`} />}</td>
                    {activeDataset.columns.map((column) => <td key={column.field}>
                      {isEditing && column.editor
                        ? renderEditor(row, rowId, column, Boolean(isNew))
                        : <span className="admin-cell-value">{cellValue(row, column)}</span>}
                    </td>)}
                    <td><span className={`admin-row-status ${isNew ? 'status-new' : isDeleted ? 'status-delete' : staged?.kind === 'update' && JSON.stringify(staged.original) !== JSON.stringify(staged.row) ? 'status-edit' : ''}`}>
                      {isNew ? 'New' : isDeleted ? 'Delete pending' : staged?.kind === 'update' && JSON.stringify(staged.original) !== JSON.stringify(staged.row) ? 'Edited' : 'Saved'}
                    </span></td>
                  </tr>;
                })}
                {!loading && visibleRows.length === 0 && <tr><td className="admin-empty-cell" colSpan={activeDataset.columns.length + 2}><span className="admin-empty-icon">◌</span><strong>No {activeDataset.label.toLowerCase()} yet</strong><small>Add the first {activeDataset.singular} to this table.</small></td></tr>}
              </tbody>
            </table>
          </div>

          <div className="admin-save-bar">
            <span>{dirty ? 'Unsaved changes will be discarded if you leave this table.' : 'No unsaved changes.'}</span>
            <button className="admin-primary-button" onClick={saveChanges} disabled={!dirty || saving}><Icon kind="save" /> {saving ? 'Saving…' : `Save changes${pendingCount ? ` (${pendingCount})` : ''}`}</button>
          </div>
        </section>}

        {loading && !dataset && <div className="admin-loading-overlay"><span className="admin-spinner" /> Loading Beerly data</div>}
      </div>
    </main>
  </div>;
}
