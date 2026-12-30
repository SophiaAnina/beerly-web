export const API_URL = (process.env.NEXT_PUBLIC_API_URL || '/api').replace(/\/$/, '');

export type Atmosphere = { atmosphere_id: string; atmosphere_name: string };
export type Characteristic = { characteristic_id: string; characteristic_name: string };
export type BeerFlavor = { beer_flavor_id: string; beer_flavor_name: string };
export type BeerType = { beer_type_id: string; beer_type_name: string };
export type Brewery = { brewery_id: string; brewery_name: string };
export type BeerServing = { beer_serving_id: string; beer_serving_name: string };
export type Beer = {
  beer_id: string;
  beer_name: string;
  beer_abv: number | string | null;
  beer_is_active: boolean;
  beer_flavor?: BeerFlavor;
  brewery?: Brewery;
  beer_type?: BeerType;
};

export type Bar = {
  bar_id: string;
  bar_name: string;
  bar_address: string;
  bar_latitude: string;
  bar_longitude: string;
  created_by: string;
  atmospheres: Atmosphere[];
  characteristics: Characteristic[];
};

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = new Headers();
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);

  const response = await fetch(`${API_URL}${path}`, {
    method: options.method ?? (options.body === undefined ? 'GET' : 'POST'),
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  let data: unknown = null;

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error(`The server returned an invalid response (${response.status}).`);
    }
  }

  if (!response.ok) {
    const message = (data as { message?: string | string[] } | null)?.message;
    throw new Error(
      Array.isArray(message) ? message.join(', ') : message || `Request failed (${response.status}).`,
    );
  }

  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<{ access_token: string }>('/users/login', { body: { email, password } }),
  getBars: () => request<Bar[]>('/bars'),
  getAdminManageableBars: (token: string) => request<Bar[]>('/bars/admin/manageable', { token }),
  getBeers: () => request<Beer[]>('/beers'),
  getBeerServings: () => request<BeerServing[]>('/beer-servings'),
  getAtmospheres: () => request<Atmosphere[]>('/atmospheres'),
  getCharacteristics: () => request<Characteristic[]>('/characteristics'),
  getBeerTypes: () => request<BeerType[]>('/beer-types'),
  getBeerFlavors: () => request<BeerFlavor[]>('/beer-flavors'),
  getBreweries: () => request<Brewery[]>('/breweries'),
  createCatalogItem: (
    collection: 'beers' | 'beer-flavors' | 'breweries' | 'beer-types' | 'beer-servings' | 'atmospheres' | 'characteristics',
    body: Record<string, unknown>,
    token: string,
  ) => request<unknown>(`/${collection}`, { body, token }),
  updateCatalogItem: (
    collection: 'beers' | 'beer-flavors' | 'breweries' | 'beer-types' | 'beer-servings' | 'atmospheres' | 'characteristics',
    id: string,
    body: Record<string, unknown>,
    token: string,
  ) => request<unknown>(`/${collection}/${id}`, { method: 'PATCH', body, token }),
  deleteCatalogItem: (
    collection: 'beers' | 'beer-flavors' | 'breweries' | 'beer-types' | 'beer-servings' | 'atmospheres' | 'characteristics',
    id: string,
    token: string,
  ) => request<unknown>(`/${collection}/${id}`, { method: 'DELETE', token }),
  createManagedBar: (
    body: {
      bar_name: string;
      bar_address: string;
      bar_latitude: number;
      bar_longitude: number;
      atmosphere_id: string;
      characteristic_id: string;
      created_by: string;
    },
    token: string,
  ) => request<Bar>('/bars', { body, token }),
  updateManagedBar: (
    id: string,
    body: {
      bar_name?: string;
      bar_address?: string;
      bar_latitude?: number;
      bar_longitude?: number;
      atmosphere_ids?: string[];
      characteristic_ids?: string[];
    },
    token: string,
  ) => request<Bar>(`/bars/${id}`, { method: 'PATCH', body, token }),
  deleteManagedBar: (id: string, token: string) =>
    request<unknown>(`/bars/${id}`, { method: 'DELETE', token }),
};
