import {hostedDemo,demoOrigin} from "./hosted-demo.mjs";
// The application binds to loopback. Reject foreign Host values (DNS rebinding)
// and compare the browser Origin with the requested address, not Next's bind URL.
export function localOrigin(req) {
  if(hostedDemo())return demoOrigin(req);
  const host=req.headers.get("host");
  if(!host || !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/.test(host))return null;
  try {return new URL(req.nextUrl.protocol+"//"+host).origin;}
  catch {return null;}
}
