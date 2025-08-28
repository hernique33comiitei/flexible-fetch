const { HttpClient, FlexibleHttp, enableGetWithBody } = require('../src/index');

console.log('Flexible Fetch Examples\n');

console.log('1. Global patch example');
enableGetWithBody();

console.log('2. HttpClient example');
const client = new HttpClient({
  baseURL: 'https://jsonplaceholder.typicode.com',
  defaultHeaders: {
    'User-Agent': 'flexible-fetch/1.0.0'
  }
});

client.get('/posts/1', { message: 'Hello from GET with body!' })
  .then(response => {
    console.log('HttpClient response status:', response.status);
    console.log('HttpClient response headers:', response.headers.get('content-type'));
    return response.text();
  })
  .then(text => {
    console.log('HttpClient raw response (first 200 chars):', text.substring(0, 200));
    
    if (text.startsWith('<html')) {
      console.log('HttpClient received HTML instead of JSON - possible redirect or error page');
      return;
    }
    
    try {
      const data = JSON.parse(text);
      console.log('GET with body successful:');
      console.log('Title:', data.title);
      console.log('Body:', data.body.substring(0, 50) + '...');
    } catch (error) {
      console.error('HttpClient JSON parse error:', error.message);
    }
  })
  .catch(error => {
    console.error('HttpClient Error:', error.message);
  });

console.log('3. FlexibleHttp with interceptors');
try {
  const http = new FlexibleHttp({
    timeout: 5000,
    retries: 2
  });
  console.log('FlexibleHttp instance created successfully');
  
  http.addRequestInterceptor(async (config) => {
    console.log(`Making request: ${config.method} ${config.url}`);
    if (!config.headers) config.headers = {};
    config.headers['X-Request-Time'] = Date.now();
    return config;
  });

  http.addResponseInterceptor(async (response) => {
    console.log(`Response received: ${response.status}`);
    return response;
  });
  
  console.log('Interceptors added successfully');
} catch (error) {
  console.error('FlexibleHttp initialization error:', error.message);
}

setTimeout(() => {
  console.log('Examples completed');
}, 2000);