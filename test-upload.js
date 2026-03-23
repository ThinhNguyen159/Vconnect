async function test() {
  try {
    const response = await fetch(`https://catbox.moe/user/api.php`, {
      method: 'OPTIONS',
      headers: {
        'Origin': 'http://localhost:3000',
        'Access-Control-Request-Method': 'POST',
      }
    });
    console.log(response.headers);
    console.log("CORS Allow Origin:", response.headers.get('access-control-allow-origin'));
  } catch(e) {
    console.log(e);
  }
}
test();
