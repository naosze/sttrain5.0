import { Handler } from '@netlify/functions';

export const handler: Handler = async (event) => {
  const targetUrl = event.queryStringParameters?.url;
  
  if (!targetUrl) {
    return {
      statusCode: 400,
      body: JSON.stringify({ error: "Missing url parameter" })
    };
  }

  try {
    console.log(`Netlify Proxying: ${targetUrl}`);
    const response = await fetch(targetUrl);
    
    if (!response.ok) {
      throw new Error(`Target server returned ${response.status}`);
    }

    const data = await response.json();
    
    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Allow-Methods": "GET, OPTION"
      },
      body: JSON.stringify(data)
    };
  } catch (error: any) {
    console.error(`Netlify Proxy error: ${error.message}`);
    return {
      statusCode: 500,
      body: JSON.stringify({ error: "Failed to fetch remote resource", details: error.message })
    };
  }
};
