const isNode = typeof window === 'undefined';
const isBrowser = typeof window !== 'undefined';

class HttpClient {
  constructor(options = {}) {
    this.options = {
      baseURL: '',
      timeout: 30000,
      defaultHeaders: {},
      allowGetWithBody: true,
      ...options
    };
  }

  async request(url, options = {}) {
    const fullUrl = this.options.baseURL + url;
    const method = (options.method || 'GET').toUpperCase();
    const isGETHEAD = ['GET', 'HEAD'].includes(method);
    const hasBody = options.body !== null && options.body !== undefined;

    const requestOptions = {
      method,
      headers: {
        ...this.options.defaultHeaders,
        ...options.headers
      },
      body: options.body
    };

    if (isGETHEAD && hasBody && this.options.allowGetWithBody) {
      if (isNode) {
        return this._nodeRequest(fullUrl, requestOptions);
      } else {
        return this._browserRequest(fullUrl, requestOptions);
      }
    }

    return fetch(fullUrl, requestOptions);
  }

  _nodeRequest(url, options) {
    const http = require('http');
    const https = require('https');
    const { URL } = require('url');
    
    return new Promise((resolve, reject) => {
      const parsedUrl = new URL(url);
      const isHttps = parsedUrl.protocol === 'https:';
      const httpModule = isHttps ? https : http;
      
      const requestOptions = {
        hostname: parsedUrl.hostname,
        port: parsedUrl.port || (isHttps ? 443 : 80),
        path: parsedUrl.pathname + parsedUrl.search,
        method: options.method,
        headers: options.headers
      };
      
      const req = httpModule.request(requestOptions, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          const headers = new Map();
          Object.entries(res.headers).forEach(([k, v]) => headers.set(k, v));
          
          const response = {
            status: res.statusCode,
            statusText: res.statusMessage,
            headers,
            ok: res.statusCode >= 200 && res.statusCode < 300,
            json: () => Promise.resolve(JSON.parse(data)),
            text: () => Promise.resolve(data),
            blob: () => Promise.resolve(new Blob([data])),
            arrayBuffer: () => Promise.resolve(Buffer.from(data).buffer)
          };
          
          resolve(response);
        });
      });
      
      req.on('error', reject);
      
      if (options.body) {
        req.write(options.body);
      }
      
      req.end();
    });
  }

  _browserRequest(url, options) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      
      xhr.timeout = this.options.timeout;
      xhr.ontimeout = () => reject(new Error('Request timeout'));
      
      xhr.onload = () => {
        const headers = new Map();
        xhr.getAllResponseHeaders().split('\r\n').forEach(line => {
          const [key, value] = line.split(': ');
          if (key && value) headers.set(key.toLowerCase(), value);
        });

        const response = {
          status: xhr.status,
          statusText: xhr.statusText,
          headers,
          ok: xhr.status >= 200 && xhr.status < 300,
          json: () => Promise.resolve(JSON.parse(xhr.responseText)),
          text: () => Promise.resolve(xhr.responseText),
          blob: () => Promise.resolve(new Blob([xhr.response])),
          arrayBuffer: () => Promise.resolve(xhr.response)
        };
        
        resolve(response);
      };
      
      xhr.onerror = () => reject(new Error('Network error'));
      
      xhr.open(options.method, url);
      
      Object.entries(options.headers || {}).forEach(([key, value]) => {
        xhr.setRequestHeader(key, value);
      });
      
      xhr.send(options.body);
    });
  }

  get(url, data = null, options = {}) {
    return this.request(url, {
      ...options,
      method: 'GET',
      body: data ? (typeof data === 'string' ? data : JSON.stringify(data)) : null,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    });
  }

  post(url, data = null, options = {}) {
    return this.request(url, {
      ...options,
      method: 'POST',
      body: data ? (typeof data === 'string' ? data : JSON.stringify(data)) : null,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    });
  }

  put(url, data = null, options = {}) {
    return this.request(url, {
      ...options,
      method: 'PUT',
      body: data ? (typeof data === 'string' ? data : JSON.stringify(data)) : null,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    });
  }

  delete(url, data = null, options = {}) {
    return this.request(url, {
      ...options,
      method: 'DELETE',
      body: data ? (typeof data === 'string' ? data : JSON.stringify(data)) : null,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    });
  }
}

class FlexibleHttp extends HttpClient {
  constructor(config = {}) {
    super(config);
    
    this.interceptors = {
      request: [],
      response: []
    };
    
    this.config = {
      retries: 3,
      retryDelay: 1000,
      validateStatus: status => status >= 200 && status < 300,
      ...config
    };
  }

  addRequestInterceptor(fn) {
    this.interceptors.request.push(fn);
  }

  addResponseInterceptor(fn) {
    this.interceptors.response.push(fn);
  }

  async request(config) {
    let requestConfig = { ...this.config, ...config };
    
    for (const interceptor of this.interceptors.request) {
      requestConfig = await interceptor(requestConfig);
    }

    const { url, method = 'GET', data, headers = {}, timeout, retries } = requestConfig;
    
    let lastError;
    
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        let response = await super.request(url, {
          method,
          body: data ? (typeof data === 'string' ? data : JSON.stringify(data)) : null,
          headers: {
            'Content-Type': 'application/json',
            ...headers
          }
        });

        for (const interceptor of this.interceptors.response) {
          response = await interceptor(response);
        }

        if (!this.config.validateStatus(response.status)) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        return response;
        
      } catch (error) {
        lastError = error;
        
        if (attempt < retries) {
          await this._delay(this.config.retryDelay * (attempt + 1));
        }
      }
    }
    
    throw lastError;
  }

  _delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  get(url, data, config = {}) {
    return this.request({ ...config, url, method: 'GET', data });
  }

  post(url, data, config = {}) {
    return this.request({ ...config, url, method: 'POST', data });
  }
}

class GetWithBodyFetch {
  constructor() {
    this.originalFetch = null;
    this.patched = false;
  }

  patch() {
    if (this.patched) return;

    if (isNode) {
      this._patchNodeFetch();
    }
    
    if (isBrowser) {
      this._patchBrowserFetch();
    }
  }

  _patchNodeFetch() {
    try {
      const nodeFetch = require('node-fetch');
      this.originalFetch = global.fetch;
      
      global.fetch = async (input, init = {}) => {
        const method = (init.method || 'GET').toUpperCase();
        const isGETHEAD = ['GET', 'HEAD'].includes(method);
        const hasBody = init.body !== null && init.body !== undefined;
        
        if (isGETHEAD && hasBody) {
          return this._customNodeRequest(input, init);
        }
        
        return nodeFetch(input, init);
      };
      
      this.patched = true;
      
    } catch (error) {
      console.warn('Failed to patch Node.js fetch:', error.message);
    }
  }

  _patchBrowserFetch() {
    this.originalFetch = window.fetch;
    
    window.fetch = async (input, init = {}) => {
      const method = (init.method || 'GET').toUpperCase();
      const isGETHEAD = ['GET', 'HEAD'].includes(method);
      const hasBody = init.body !== null && init.body !== undefined;
      
      if (isGETHEAD && hasBody) {
        return this._customBrowserRequest(input, init);
      }
      
      return this.originalFetch(input, init);
    };
    
    this.patched = true;
  }

  _customNodeRequest(input, init) {
    const http = require('http');
    const https = require('https');
    const { URL } = require('url');
    
    return new Promise((resolve, reject) => {
      const url = new URL(input);
      const isHttps = url.protocol === 'https:';
      const httpModule = isHttps ? https : http;
      
      const options = {
        hostname: url.hostname,
        port: url.port || (isHttps ? 443 : 80),
        path: url.pathname + url.search,
        method: init.method || 'GET',
        headers: init.headers || {}
      };
      
      const req = httpModule.request(options, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          const headers = new Map();
          Object.entries(res.headers).forEach(([k, v]) => headers.set(k, v));
          
          const response = {
            status: res.statusCode,
            statusText: res.statusMessage,
            headers,
            ok: res.statusCode >= 200 && res.statusCode < 300,
            json: () => Promise.resolve(JSON.parse(data)),
            text: () => Promise.resolve(data)
          };
          
          resolve(response);
        });
      });
      
      req.on('error', reject);
      
      if (init.body) {
        req.write(init.body);
      }
      
      req.end();
    });
  }

  _customBrowserRequest(input, init) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      
      xhr.timeout = init.timeout || 30000;
      xhr.ontimeout = () => reject(new Error('Request timeout'));
      
      xhr.onload = () => {
        const headers = new Headers();
        xhr.getAllResponseHeaders().split('\r\n').forEach(line => {
          const [key, value] = line.split(': ');
          if (key && value) headers.set(key, value);
        });

        resolve(new Response(xhr.response, {
          status: xhr.status,
          statusText: xhr.statusText,
          headers
        }));
      };
      
      xhr.onerror = () => reject(new Error('Network error'));
      
      xhr.open(init.method || 'GET', input);
      
      Object.entries(init.headers || {}).forEach(([key, value]) => {
        xhr.setRequestHeader(key, value);
      });
      
      xhr.send(init.body);
    });
  }

  unpatch() {
    if (!this.patched) return;
    
    if (isNode && this.originalFetch) {
      global.fetch = this.originalFetch;
    }
    
    if (isBrowser && this.originalFetch) {
      window.fetch = this.originalFetch;
    }
    
    this.patched = false;
  }
}

const globalPatcher = new GetWithBodyFetch();

function enableGetWithBody() {
  globalPatcher.patch();
}

function disableGetWithBody() {
  globalPatcher.unpatch();
}

const http = new FlexibleHttp();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    HttpClient,
    FlexibleHttp,
    GetWithBodyFetch,
    enableGetWithBody,
    disableGetWithBody,
    http
  };
}

if (typeof window !== 'undefined') {
  window.FlexibleFetch = {
    HttpClient,
    FlexibleHttp,
    GetWithBodyFetch,
    enableGetWithBody,
    disableGetWithBody,
    http
  };
}
