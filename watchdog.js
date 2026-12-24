/* Diamond Lounge auth/entry bridge. DiamondChat owns Watchdog UI/collector. */
import { auth } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import { mountLoungeWatchdog } from "./watchdog-lounge-mount.mjs?v=3";
mountLoungeWatchdog({auth,subscribe:callback=>onAuthStateChanged(auth,callback)});
