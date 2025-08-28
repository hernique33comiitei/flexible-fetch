export interface FlexibleFetchConfig {
  baseURL?: string;
  timeout?: number;
  defaultHeaders?: Record<string, string>;
  allowGetWithBody?: boolean;
  retries?: number;
  retryDelay?: number;
  validateStatus?: (status: number) => boolean;
}

export interface RequestConfig extends FlexibleFetchConfig {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD';
  data?: any;
  headers?: Record<string, string>;
}

export interface RequestInterceptor {
  (config: RequestConfig): RequestConfig | Promise<RequestConfig>;
}

export interface ResponseInterceptor {
  (response: Response): Response | Promise<Response>;
}

export declare class HttpClient {
  constructor(options?: FlexibleFetchConfig);
  request(url: string, options?: Partial<RequestConfig>): Promise<Response>;
  get(url: string, data?: any, options?: Partial<RequestConfig>): Promise<Response>;
  post(url: string, data?: any, options?: Partial<RequestConfig>): Promise<Response>;
  put(url: string, data?: any, options?: Partial<RequestConfig>): Promise<Response>;
  delete(url: string, data?: any, options?: Partial<RequestConfig>): Promise<Response>;
}

export declare class FlexibleHttp extends HttpClient {
  constructor(config?: FlexibleFetchConfig);
  addRequestInterceptor(fn: RequestInterceptor): void;
  addResponseInterceptor(fn: ResponseInterceptor): void;
  request(config: RequestConfig): Promise<Response>;
  get(url: string, data?: any, config?: Partial<RequestConfig>): Promise<Response>;
  post(url: string, data?: any, config?: Partial<RequestConfig>): Promise<Response>;
}

export declare class GetWithBodyFetch {
  constructor();
  patch(): void;
  unpatch(): void;
  readonly patched: boolean;
}

export declare function enableGetWithBody(): void;
export declare function disableGetWithBody(): void;
export declare const http: FlexibleHttp;
