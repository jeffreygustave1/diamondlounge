import { auth, db } from "./firebase.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
import { doc, collection, setDoc, addDoc, deleteDoc, updateDoc, arrayUnion, onSnapshot, query, orderBy, limit, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

/* Diamond Lounge Watch — independent per-member video cards, shared across desktop/mobile. */
(() => {
  const launchButtons = [...document.querySelectorAll("[data-watch-launch]")];
  if (!launchButtons.length) return;

  const overlay = document.createElement("div");
  overlay.className = "dl-watch-overlay";
  overlay.hidden = true;
  overlay.innerHTML = `
    <div class="dl-watch-shell" role="dialog" aria-modal="true" aria-label="Watch activities">
      <div class="dl-watch-top">
        <div class="dl-watch-brand"><img src="diamond.gif" alt=""><span>DIAMOND LOUNGE · WATCH</span></div>
        <div class="dl-watch-top-actions"><span class="dl-watch-live-label">VOICE ACTIVITY · SHARED LINKS</span><button class="dl-watch-close" type="button" aria-label="Close Watch">×</button></div>
      </div>
      <div class="dl-watch-grid">
        <div class="dl-watch-main">
          <div class="dl-watch-player" id="dlWatchPlayer">
            <div class="dl-watch-empty"><span>◆</span><strong>YOUR WATCH LOUNGE</strong><small>Choose a video to get started</small></div>
            <div class="dl-watch-chat-glass" id="dlWatchChat"><div class="chat-label">LIVE WATCH CHAT</div><div class="dl-watch-chat-messages" id="dlWatchChatMessages"></div><form id="dlWatchChatForm" class="dl-watch-chat-form"><input id="dlWatchChatInput" maxlength="500" placeholder="Message the Watch lounge…" autocomplete="off"><button type="submit">Send</button></form></div>
          </div>
          <div class="dl-watch-video-meta"><div><h2 class="dl-watch-title">Watch together</h2><p class="dl-watch-caption" id="dlWatchStatus">Connect to a voice channel to use Watch.</p></div><button class="dl-watch-theater" id="dlWatchTheater" type="button">Theater mode</button></div>
        </div>
        <aside class="dl-watch-side">
          <h3>WATCH CONTROLS</h3>
          <div class="dl-watch-live-chat-control"><span class="dl-watch-live-pill"><i></i> LIVE</span><button type="button" class="dl-watch-chat-launch">▤ Watch chat</button></div>
          <section class="dl-watch-search dl-watch-source-card" aria-label="YouTube Music search">
            <div class="dl-watch-source-heading"><span class="dl-watch-source-icon">♫</span><div><b>YouTube Music</b><small>Official YouTube Music search or independent launch card</small></div></div>
            <form class="dl-watch-search-form" id="dlWatchMusicForm">
              <input id="dlWatchMusicInput" type="search" maxlength="160" placeholder="Search YouTube Music…" autocomplete="off" aria-label="Search YouTube Music">
              <button type="submit" id="dlWatchMusicButton">Search</button>
            </form>
            <div class="dl-watch-link-actions"><button class="dl-watch-load" id="dlMusicDeployShared" type="button">▶ Deploy for everyone</button><button class="dl-watch-load dl-watch-load-personal" id="dlMusicDeployPersonal" type="button">◉ Deploy for me only</button></div><div class="dl-watch-search-hint" id="dlWatchMusicHint">Official music search and playback open at YouTube Music.</div>
            <div class="dl-watch-search-results" id="dlWatchMusicResults" aria-live="polite"></div>
          </section>
          <section class="dl-watch-search dl-watch-source-card" aria-label="Deploy YouTube">
            <div class="dl-watch-source-heading"><span class="dl-watch-source-icon">▶</span><div><b>Deploy YouTube</b><small>Open the official YouTube app or website</small></div></div>
            <div class="dl-watch-link-actions">
              <button class="dl-watch-load" id="dlYoutubeDeployShared" type="button">▶ Deploy for everyone</button>
              <button class="dl-watch-load dl-watch-load-personal" id="dlYoutubeDeployPersonal" type="button">◉ Deploy for me only</button>
            </div>
            <div class="dl-watch-search-hint">Your room card shares a launch link, not a copy of YouTube. Search and watch using YouTube’s own controls.</div>
          </section>
          <section class="dl-watch-search dl-watch-source-card dl-watch-link-card" aria-label="Shared Video">
            <div class="dl-watch-source-heading"><span class="dl-watch-source-icon">↗</span><div><b>Shared Video</b><small>Its own card, separate from YouTube and YouTube Music</small></div></div>
            <label class="dl-watch-field-label" for="dlWatchUrl">YOUTUBE LINK</label>
            <input class="dl-watch-url" id="dlWatchUrl" type="url" placeholder="Paste a YouTube link…" autocomplete="url">
            <div class="dl-watch-link-actions">
              <button class="dl-watch-load" id="dlWatchLoad" type="button">▶ Deploy for everyone</button>
              <button class="dl-watch-load dl-watch-load-personal" id="dlWatchLoadPersonal" type="button">◉ Deploy for me only</button>
            </div>
          </section>
          <section class="dl-watch-queue dl-watch-favorites" aria-label="My saved Watch playlist">
            <div class="dl-watch-queue-heading"><div><b>♡ MY SAVED PLAYLIST</b><small>Private to your account · available in any voice room</small></div><span id="dlWatchFavoriteCount">0</span></div>
            <div id="dlWatchFavoriteItems" class="dl-watch-queue-items"><p class="dl-watch-queue-empty">Your saved songs and videos will appear here.</p></div>
          </section>
          <section class="dl-watch-queue" aria-label="Shared Watch queue">
            <div class="dl-watch-queue-heading"><div><b>♫ ROOM QUEUE</b><small>Two different members can vote to skip a queue pick</small></div><span id="dlWatchQueueCount">0</span></div>
            <div id="dlWatchQueueItems" class="dl-watch-queue-items"><p class="dl-watch-queue-empty">Join a voice room to see its shared queue.</p></div>
          </section>
          <div class="dl-watch-voice-controls" style="display:flex;gap:8px;margin:12px 0;flex-wrap:wrap">
              <button type="button" id="dlWatchMuteVoice" class="dl-watch-load">🎙 Mute microphone</button>
            <button type="button" id="dlWatchDeafenVoice" class="dl-watch-load">🔊 Deafen audio</button>
          </div>
          <div class="dl-watch-option-group">
            <button type="button" id="dlWatchBrowse">⌕ <span><b>Browse YouTube</b><small>Find something to watch</small></span><i>↗</i></button>
            <button type="button" id="dlWatchInvite">♧ <span><b>Invite to Watch</b><small>Copy your video link</small></span><i>⧉</i></button>
            <button type="button" id="dlWatchChatToggle" aria-pressed="true">▤ <span><b>Show chat overlay</b><small>Toggle the glass chat panel</small></span><i>◉</i></button>
            <button type="button" id="dlWatchReload">↻ <span><b>Open my selected video link</b><small>Use playback controls at the official source</small></span><i>↻</i></button>
            <button type="button" id="dlWatchClear">⌫ <span><b>Remove my selected Shared Video card</b><small>Other activity cards stay active</small></span><i>×</i></button>
          </div>
          <p class="dl-watch-note">Shared Video, YouTube Music, and YouTube each have their own independent card. Each opens the official source independently. A personal card never shares or alters room activity.</p>
        </aside>
      </div>
    </div>`;
  document.body.append(overlay);

  const $ = s => overlay.querySelector(s.startsWith("#") || s.startsWith(".") ? s : "#" + s);
  const close = $(".dl-watch-close"), input = $("dlWatchUrl"), player = $("dlWatchPlayer");
  const status = $("dlWatchStatus"), messages = $("dlWatchChatMessages");
  const watchSearchStyle = document.createElement("style");
  watchSearchStyle.textContent = `
    .dl-watch-search{margin:12px 0 16px;padding:12px;border:1px solid rgba(150,190,255,.2);border-radius:16px;background:linear-gradient(145deg,rgba(255,255,255,.075),rgba(115,160,235,.055));}
    .dl-watch-source-card{margin:12px 0;padding:13px;border-color:rgba(150,190,255,.24);box-shadow:0 8px 24px rgba(12,35,75,.08)}
    .dl-watch-youtube-launch-body{box-sizing:border-box;width:100%;min-height:0;overflow:auto;display:flex;flex-direction:column;align-items:stretch;gap:7px;padding:8px;text-align:left;max-height:100%}
    .dl-watch-youtube-launch-body p,.dl-watch-youtube-launch-body small{margin:0;font-size:11px;line-height:1.35;overflow-wrap:anywhere;color:inherit}
    .dl-watch-youtube-launch-body .dl-watch-load{display:block;min-width:0;text-align:center;text-decoration:none;padding:7px;margin:0;font-size:12px}
    .dl-watch-youtube-launch-body form{flex-wrap:wrap;min-width:0}.dl-watch-youtube-launch-body form input{width:100%;font-size:11px;padding:7px}.dl-watch-youtube-launch-body form button{padding:5px 8px;font-size:11px}
    .dl-watch-source-heading{display:flex;align-items:center;gap:10px;margin-bottom:11px}
    .dl-watch-source-heading>div{display:grid;gap:3px;min-width:0}
    .dl-watch-source-heading b{font-size:13px;letter-spacing:.02em}
    .dl-watch-source-heading small{font-size:11px;opacity:.68}
    .dl-watch-source-icon{display:grid;place-items:center;width:34px;height:34px;flex:none;border-radius:11px;background:rgba(115,165,255,.16);border:1px solid rgba(150,190,255,.22);font-size:17px}
    .dl-watch-search-form{display:flex;gap:7px}
    .dl-watch-search-form input{min-width:0;flex:1;border:1px solid rgba(160,195,255,.24);border-radius:10px;padding:11px;background:rgba(5,12,24,.42);color:inherit;font:inherit}
    .dl-watch-search-form button,.dl-watch-result{border:1px solid rgba(160,195,255,.22);border-radius:10px;background:rgba(105,155,245,.15);color:inherit;cursor:pointer}
    .dl-watch-search-form button{padding:0 14px;font:inherit}
    .dl-watch-link-card .dl-watch-field-label{display:block;margin:2px 0 7px;font-size:10px;letter-spacing:.1em;opacity:.7}
    .dl-watch-link-card .dl-watch-url{width:100%;box-sizing:border-box;border:1px solid rgba(160,195,255,.24);border-radius:10px;padding:11px;background:rgba(5,12,24,.42);color:inherit;font:inherit}
    .dl-watch-link-actions{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-top:9px}
    .dl-watch-link-actions .dl-watch-load{margin:0;min-width:0;padding:10px 8px;font-size:11px}
    @media(max-width:420px){.dl-watch-link-actions{grid-template-columns:1fr}}
    .dl-watch-search-hint{margin:8px 2px;color:rgba(220,232,250,.7);font-size:12px;line-height:1.45}
    .dl-watch-search-results{display:grid;gap:7px;max-height:250px;overflow:auto}
    .dl-watch-result{display:flex;align-items:center;gap:9px;padding:7px;text-align:left;width:100%;background:rgba(255,255,255,.045)}
    .dl-watch-result-row{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;padding:7px;border:1px solid rgba(150,190,255,.16);border-radius:12px;background:rgba(255,255,255,.035)}
    .dl-watch-result-actions{display:flex;gap:6px;flex-wrap:wrap}
    .dl-watch-result-actions button{flex:1 1 110px;min-width:0;border:1px solid rgba(150,190,255,.22);border-radius:9px;padding:8px 9px;background:rgba(105,155,245,.14);color:inherit;font:inherit;font-size:11px;cursor:pointer}
    .dl-watch-result-actions .dl-watch-result-personal{background:rgba(255,255,255,.07)}
    .dl-watch-result-row button:disabled{opacity:.55;cursor:wait}

    .dl-watch-result img{width:66px;height:46px;object-fit:cover;border-radius:7px;background:rgba(255,255,255,.08);flex:none}
    .dl-watch-result-copy{display:grid;gap:3px;min-width:0}
    .dl-watch-result-copy strong{font-size:12px;line-height:1.35;white-space:normal}
    .dl-watch-result-copy small{font-size:11px;opacity:.68}
    .dl-watch-result:disabled{opacity:.55;cursor:wait}
    .dl-watch-queue{margin:12px 0;padding:12px;border:1px solid rgba(150,190,255,.2);border-radius:16px;background:linear-gradient(145deg,rgba(255,255,255,.07),rgba(115,160,235,.05))}
    .dl-watch-queue-heading{display:flex;justify-content:space-between;align-items:center;margin-bottom:9px}
    .dl-watch-queue-heading>div{display:grid;gap:3px}.dl-watch-queue-heading b{font-size:12px;letter-spacing:.08em}.dl-watch-queue-heading small,.dl-watch-queue-empty{font-size:11px;opacity:.68}
    .dl-watch-queue-heading>span{border-radius:20px;padding:3px 8px;background:rgba(110,160,255,.18);font-size:11px}
    .dl-watch-queue-items{display:grid;gap:7px;max-height:280px;overflow:auto}
    .dl-watch-queue-row{display:grid;grid-template-columns:48px minmax(0,1fr) auto;align-items:center;gap:8px;padding:7px;border:1px solid rgba(160,195,255,.13);border-radius:11px;background:rgba(255,255,255,.035)}
    .dl-watch-queue-row img{width:48px;height:36px;object-fit:cover;border-radius:6px}.dl-watch-queue-copy{display:grid;gap:3px;min-width:0}.dl-watch-queue-copy b{font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dl-watch-queue-copy small{font-size:10px;opacity:.65}
    .dl-watch-queue-actions{display:flex;gap:4px;flex-wrap:wrap;justify-content:flex-end}.dl-watch-queue-actions button,.dl-watch-result-queue{border:1px solid rgba(150,190,255,.2);border-radius:8px;padding:6px 8px;background:rgba(100,155,255,.13);color:inherit;font:inherit;font-size:10px;cursor:pointer}
    .dl-watch-result-queue{margin-left:auto;flex:none}.dl-watch-queue-empty{margin:4px 2px}
    .dl-watch-queue-actions button:disabled{opacity:.42;cursor:not-allowed;filter:saturate(.5)}
    @media(max-width:900px){.dl-watch-search-results{max-height:210px}.dl-watch-queue-items{max-height:210px}}
    .dl-watch-recommendations{position:absolute;z-index:2147483000;pointer-events:auto;left:8px;top:7px;bottom:auto;display:grid;gap:7px;max-width:min(320px,90%);min-width:0}
    .dl-watch-more-button{justify-self:start;border:1px solid rgba(150,190,255,.25);border-radius:9px;padding:7px 11px;background:rgba(105,155,245,.16);color:inherit;font:inherit;font-size:11px;cursor:pointer}
    .dl-watch-more-body{position:absolute;left:0;top:38px;bottom:auto;display:grid;gap:7px;width:min(300px,82vw);max-height:220px;overflow:auto;padding:9px;border:1px solid rgba(150,190,255,.28);border-radius:12px;background:rgba(8,18,38,.96);box-shadow:0 12px 30px rgba(0,0,0,.35);min-width:0}
    .dl-watch-more-form{display:flex;gap:6px}
    .dl-watch-more-form input{min-width:0;flex:1;border:1px solid rgba(160,195,255,.24);border-radius:9px;padding:8px;background:rgba(5,12,24,.42);color:inherit;font:inherit;font-size:12px}
    .dl-watch-more-form button{border:1px solid rgba(150,190,255,.22);border-radius:9px;padding:0 10px;background:rgba(105,155,245,.16);color:inherit;font:inherit;font-size:11px}
    .dl-watch-more-hint{font-size:10px;opacity:.7}
    .dl-watch-more-results{display:grid;gap:5px;max-height:190px;overflow:auto}
    .dl-watch-more-result{display:flex;align-items:center;gap:8px;width:100%;min-width:0;padding:6px;border:1px solid rgba(150,190,255,.16);border-radius:9px;background:rgba(255,255,255,.045);color:inherit;text-align:left;cursor:pointer}
    .dl-watch-more-result img{width:58px;height:40px;object-fit:cover;border-radius:6px;flex:none}
    .dl-watch-more-result span{font-size:11px;line-height:1.3}
    .dl-watch-more-result:disabled,.dl-watch-more-form button:disabled{opacity:.55}
    .dl-watch-source-activity{overflow:hidden;min-width:0;border:1px solid rgba(135,180,255,.3);background:linear-gradient(145deg,rgba(255,255,255,.10),rgba(95,145,235,.09));}
    .dl-watch-source-activity .dl-watch-voice-title{display:flex;align-items:center;gap:8px;min-width:0;}
    .dl-watch-source-activity .dl-watch-voice-title strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
    .dl-watch-source-activity .dl-watch-video-screen{position:relative;display:flex;flex:1 1 0;width:100%;height:auto;min-height:0;max-height:none;aspect-ratio:auto;background:#050b17;border-radius:10px;overflow:hidden;}\n    .dl-watch-source-activity .dl-youtube-mini-player{position:absolute;inset:0;width:100%;height:100%;min-height:0;overflow:hidden;}\n    .dl-watch-source-activity .dl-youtube-mini-player iframe{position:absolute;inset:0;width:100%;height:100%;min-height:0;}\n    .dl-watch-source-activity .dl-youtube-mini-results{position:relative;z-index:30;inset:auto;display:grid;grid-template-columns:minmax(0,1fr);grid-auto-rows:minmax(48px,auto);flex:1 1 auto;width:100%;min-width:0;min-height:0;max-height:none;overflow-x:hidden;overflow-y:auto;gap:6px;padding:6px;border:1px solid rgba(226,205,157,.3);border-radius:10px;background:rgba(8,10,14,.96);}\n    .dl-watch-source-activity .dl-youtube-mini-result{display:flex;align-items:center;gap:8px;width:100%;padding:6px;border:0;border-bottom:1px solid rgba(255,255,255,.08);background:transparent;color:inherit;text-align:left;}
    .dl-watch-source-activity iframe{display:block;width:100%;height:100%;min-height:0;border:0;}
  `;
  document.head.append(watchSearchStyle);

  const chatPanel = $("dlWatchChat");
  chatPanel.hidden = true;
  $(".dl-watch-live-chat-control").after(chatPanel);

  // Stop dashboard swipe/navigation handlers from interpreting taps inside Watch as navigation.
  ["pointerdown","pointerup","touchstart","touchend","touchmove","click"].forEach(type =>
    overlay.addEventListener(type, event => event.stopPropagation(), { passive: type.startsWith("touch") })
  );

  let user = null;
  let queueUnsub = null, queueItems = [], favoriteUnsub = null, favoriteItems = [];
  const queueBox = $("dlWatchQueueItems"), queueCount = $("dlWatchQueueCount");
  const favoriteBox = $("dlWatchFavoriteItems"), favoriteCount = $("dlWatchFavoriteCount");
  const skipCleanupInFlight = new Set();
  let voice = { connected:false, roomId:null, selectedChannel:null };
  let voiceStage = window.diamondActiveVoiceStage || document.querySelector(".created-server-voice-stage");
  let ownTile=null,ownVideoId=null,ownShared=false,ownUrl="";
  let remoteVideosUnsub=null,remoteChatUnsub=null,chatRoom=null,queueRoom=null,activeVoiceUids=new Set(),attachedRoomId=null,attachedUid=null,presenceUnsub=null,activityUnsub=null;
  // One card registry, with separate authoritative room data and in-memory private data.
  const activityCards=new Map(),activityData=new Map(),localActivityData=new Map(),remoteVideoData=new Map(),localActivityIds=new Set();
  const muteButton = $("dlWatchMuteVoice"), deafenButton = $("dlWatchDeafenVoice");

  function setStatus(message) { status.textContent = message; }
  function parseVideo(raw) {
    try {
      const url = new URL(raw);if(!["http:","https:"].includes(url.protocol)||url.username||url.password)return null;
      const host = url.hostname.toLowerCase();
      if (host === "youtu.be") return url.pathname.slice(1).split("/")[0] || null;
      if (host === "youtube.com" || host.endsWith(".youtube.com")) {
        const videoId = url.searchParams.get("v");
        if (videoId) return videoId;
        const listId = url.searchParams.get("list");
        // YouTube Music/radio mixes use RD + the seed video's 11-character ID.
        // The mix itself is not a standard embeddable playlist, so load its seed video.
        if (listId && /^RD[A-Za-z0-9_-]{11}$/.test(listId)) return listId.slice(2);
        if (url.pathname === "/playlist" || url.pathname === "/watch") return null;
        const parts = url.pathname.split("/").filter(Boolean);
        const marker = parts[0];
        if (["embed", "shorts", "live", "v"].includes(marker)) return parts[1] || null;
        return null;
      }
    } catch {}
    return null;
  }
  function currentStage(){
    const visible=stage=>{if(!stage?.isConnected||stage.closest("[hidden]")||getComputedStyle(stage).visibility==="hidden")return false;const r=stage.getBoundingClientRect();return r.width>0&&r.height>0&&r.right>0&&r.bottom>0&&r.left<innerWidth&&r.top<innerHeight;};
    const active=window.diamondActiveVoiceStage;
    if(visible(active))return active;
    return [...document.querySelectorAll("#loungeVoiceStage,#createdServerVoiceStage")].find(visible)||(visible(voiceStage)?voiceStage:null);
  }
  function makeTile(name, personal = false) {
    const tile = document.createElement("article");
    tile.className = "created-server-voice-tile dl-watch-voice-tile";
    const heading = document.createElement("div");
    heading.className = "dl-watch-voice-title";
    const icon = document.createElement("span"); icon.textContent = "▶";
    const title = document.createElement("strong"); title.textContent = name || "Member's Watch";
    const sub = document.createElement("small");sub.className="dl-watch-scope-note"; sub.textContent = personal ? "Only visible to you" : "Shared with voice channel";
    const expand = document.createElement("button");
    expand.type = "button";
    expand.className = "dl-watch-expand-button";
    expand.textContent = "+";
    expand.setAttribute("aria-label", "Expand video card");
    expand.title = "Expand video card";
    expand.addEventListener("click", event => {
      event.preventDefault();
      event.stopPropagation();
      if (typeof window.diamondToggleMediaExpanded === "function") {
        window.diamondToggleMediaExpanded(tile);
      }
    });
    heading.append(icon, title, sub, expand);
    const screen = document.createElement("div");
    screen.className = "dl-watch-video-screen";
    tile.append(heading, screen);
    return { tile, screen, title, mute: null };
  }

  function attachWatchLinkCardMenu(card){
    if(!card?.tile||card.tile.querySelector(".dl-card-menu"))return;
    const menu=window.diamondAttachCardMenu?.(card.tile,{brightnessTargets:()=>[card.screen],volumeUnavailable:"Open the official media source to control playback and audio."});if(!menu)return;
    card.watchMenu=menu;
    const place={position:"absolute",top:"auto",left:"auto",right:"4px",bottom:"4px",width:"36px",height:"36px",margin:"0",transform:"none","z-index":"20","pointer-events":"auto"};
    for(const [property,value] of Object.entries(place))menu.root.style.setProperty(property,value,"important");
    for(const [property,value] of Object.entries({width:"36px",height:"36px","min-width":"36px","min-height":"36px",margin:"0",padding:"0"}))menu.trigger.style.setProperty(property,value,"important");
  }
  function disposeWatchTile(card){if(!card)return;card.watchMenu?.close?.();card.tile.querySelector(":scope > .dl-card-menu")?._panel?.remove();card.tile.remove();

  }

  // One compact Watch tile size is shared by VIP Lounge and every created-server room.
  // The legacy created-server-voice-stage-mobile class is also present on desktop,
  // so viewport width—not that class—determines which rules apply.
  const compactDesktopWatchTileStyles = {
    "box-sizing": "border-box",
    "aspect-ratio": "auto",
    "display": "flex",
    "flex": "0 0 300px",
    "flex-direction": "column",
    "width": "300px",
    "min-width": "300px",
    "max-width": "300px",
    "height": "220px",
    "min-height": "220px",
    "max-height": "220px",
    "grid-column": "auto",
    "grid-row": "auto",
    "justify-self": "start",
    "align-self": "start",
    "order": "0",
    "margin": "0",
    "padding": "8px",
    "gap": "6px"
  };

  function applyResponsiveWatchTileSizing(tile) {
    if (!tile) return;
    const stage=tile.closest("#loungeVoiceStage,#createdServerVoiceStage");
    if(window.DiamondVoiceStageLayout?.owns(stage)){
      // The single server-stage layout owns all outer dimensions, position,
      // grid row and gaps. Watch owns only its heading/player internals.
      // The stage owns in-flow header and screen geometry for every media type.
      // Only Watch's player, accessible scope and empty action are host-specific.
      const set=(el,values)=>{if(!el)return;for(const [p,v] of Object.entries(values))if(el.style.getPropertyValue(p)!==v||el.style.getPropertyPriority(p)!=="important")el.style.setProperty(p,v,"important");};
      set(tile,{padding:"0",gap:"0",border:"0",outline:"0","box-shadow":"none",background:"transparent","background-image":"none"});
      const title=tile.querySelector(".dl-watch-voice-title"),screen=tile.querySelector(".dl-watch-video-screen");
      const scope=title?.querySelector(".dl-watch-scope-note");if(scope){scope.id ||= "watch-scope-"+Math.random().toString(36).slice(2);tile.setAttribute("aria-describedby",scope.id);}
      if(screen){
        screen.querySelectorAll(".dl-watch-player,iframe,video").forEach(media=>set(media,{width:"100%",height:"100%","min-width":"0px","min-height":"0px","max-height":"100%","box-sizing":"border-box"}));
        const actualPlayer=screen.querySelector(".dl-watch-player");if(actualPlayer)set(actualPlayer,{position:"absolute",inset:"0px",transform:"none",translate:"none",display:"block","z-index":"1",width:"100%",height:"100%",background:"#101114",visibility:"visible",opacity:"1",overflow:"hidden"});
        const empty=screen.querySelector(".dl-watch-empty");
        if(empty){
          // One title belongs in the header, one action in the media area.
          // Remove the duplicate in-player title and subtitle, which collided
          // with the added action in compact cards under legacy CSS.
          let choose=empty.querySelector("[data-dl-watch-empty-open]");
          if(!choose){choose=document.createElement("button");choose.type="button";choose.dataset.dlWatchEmptyOpen="1";choose.textContent="Choose a video to get started";choose.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();show();});}
          if(choose.textContent!=="Choose a video to get started")choose.textContent="Choose a video to get started";if(empty.childElementCount!==1||empty.firstElementChild!==choose)empty.replaceChildren(choose);
          set(empty,{display:"grid",position:"absolute",inset:"0px",transform:"none",translate:"none","z-index":"4","place-items":"center","grid-template-columns":"minmax(0,1fr)","grid-template-rows":"minmax(0,1fr)",width:"100%",height:"100%","min-width":"0px","min-height":"0px","max-width":"100%","max-height":"100%","box-sizing":"border-box","text-align":"center",padding:"8px",gap:"0px",overflow:"hidden",background:"#101114","background-image":"none",color:"#f5eddf",opacity:"1",visibility:"visible"});
          set(choose,{display:"block",position:"static",inset:"auto",transform:"none",translate:"none","min-width":"0px","max-width":"100%","max-height":"100%","width":"100%","height":"auto","justify-self":"center","box-sizing":"border-box","white-space":"normal","overflow-wrap":"anywhere","text-align":"center","font-size":"12px","line-height":"1.35",padding:"8px",margin:"0",color:"#f5eddf",background:"transparent",border:"0","border-radius":"10px","box-shadow":"none",cursor:"pointer"});
        }
      }
      window.DiamondVoiceStageLayout.refresh(stage);return;
    }
    const desktop = window.matchMedia("(min-width: 901px)").matches;
    const expandedStage = tile.closest(".dl-media-stage-expanded");

    if (desktop) {
      const isExpanded = Boolean(expandedStage && tile.classList.contains("dl-media-expanded"));
      if (isExpanded) {
        // The shared media layout owns the expanded card's outer geometry.
        // Fit the Watch heading and player inside that geometry without
        // applying the compact 180px square dimensions to the expanded card.
        tile.style.setProperty("display", "flex", "important");
        tile.style.setProperty("flex-direction", "column", "important");
        tile.style.setProperty("box-sizing", "border-box", "important");
        tile.style.setProperty("min-width", "0", "important");
        tile.style.setProperty("overflow", "hidden", "important");
        const expandedTitle = tile.querySelector(".dl-watch-voice-title");
        const expandedScreen = tile.querySelector(".dl-watch-video-screen");
        if (expandedTitle) {
          expandedTitle.style.setProperty("display", "flex", "important");
          expandedTitle.style.setProperty("flex", "0 0 30px", "important");
          expandedTitle.style.setProperty("width", "100%", "important");
          expandedTitle.style.setProperty("min-width", "0", "important");
          expandedTitle.style.setProperty("min-height", "30px", "important");
          expandedTitle.style.setProperty("align-items", "center", "important");
          expandedTitle.style.setProperty("overflow", "hidden", "important");
          const titleText = expandedTitle.querySelector("strong");
          if (titleText) {
            titleText.style.setProperty("min-width", "0", "important");
            titleText.style.setProperty("overflow", "hidden", "important");
            titleText.style.setProperty("text-overflow", "ellipsis", "important");
            titleText.style.setProperty("white-space", "nowrap", "important");
          }
        }
        if (expandedScreen) {
          expandedScreen.style.setProperty("display", "flex", "important");
          expandedScreen.style.setProperty("flex", "1 1 0%", "important");
          expandedScreen.style.setProperty("width", "100%", "important");
          expandedScreen.style.setProperty("height", "0", "important");
          expandedScreen.style.setProperty("min-height", "0", "important");
          expandedScreen.style.setProperty("max-height", "none", "important");
          expandedScreen.style.setProperty("box-sizing", "border-box", "important");
          expandedScreen.style.setProperty("overflow", "hidden", "important");
          expandedScreen.querySelectorAll(".dl-watch-player, .dl-watch-empty, iframe, video").forEach(media => {
            media.style.setProperty("width", "100%", "important");
            media.style.setProperty("height", "100%", "important");
            media.style.setProperty("min-width", "0", "important");
            media.style.setProperty("min-height", "0", "important");
            media.style.setProperty("max-height", "100%", "important");
            media.style.setProperty("box-sizing", "border-box", "important");
          });
          const empty = expandedScreen.querySelector(".dl-watch-empty");
          if (empty) {
            empty.style.setProperty("display", "flex", "important");
            empty.style.setProperty("flex-direction", "column", "important");
            empty.style.setProperty("align-items", "center", "important");
            empty.style.setProperty("justify-content", "center", "important");
            empty.style.setProperty("text-align", "center", "important");
            empty.style.setProperty("width", "100%", "important");
            empty.style.setProperty("height", "100%", "important");
            empty.style.setProperty("min-width", "0", "important");
            empty.style.setProperty("min-height", "0", "important");
            empty.style.setProperty("padding", "clamp(12px, 3vw, 32px)", "important");
            empty.style.setProperty("overflow-wrap", "anywhere", "important");
            empty.style.setProperty("box-sizing", "border-box", "important");
          }
        }
        return;
      }
      // Match the normal participant-card footprint on every laptop/desktop width.
      Object.entries(compactDesktopWatchTileStyles).forEach(([property, value]) =>
        tile.style.setProperty(property, value, "important")
      );
      // YouTube activity needs a taller portrait-style card so the selected
      // 16:9 player has room after its heading and search controls.
      if (tile.classList.contains("dl-watch-source-activity")) {
        tile.style.setProperty("height", "300px", "important");
        tile.style.setProperty("min-height", "300px", "important");
        tile.style.setProperty("max-height", "300px", "important");
      }
      const title = tile.querySelector(".dl-watch-voice-title");
      const screen = tile.querySelector(".dl-watch-video-screen");
      if (title) {
        title.style.setProperty("flex", "0 0 22px", "important");
        title.style.setProperty("min-height", "22px", "important");
        title.style.setProperty("overflow", "hidden", "important");
      }
      if (screen) {
        screen.style.setProperty("flex", "1 1 auto", "important");
        screen.style.setProperty("width", "100%", "important");
        screen.style.setProperty("height", "auto", "important");
        screen.style.setProperty("min-height", "0", "important");
        screen.style.setProperty("max-height", "100%", "important");
        screen.style.setProperty("box-sizing", "border-box", "important");
        screen.style.setProperty("overflow", "hidden", "important");
        screen.querySelectorAll(".dl-watch-player, .dl-watch-empty, iframe, video").forEach(media => {
          media.style.setProperty("width", "100%", "important");
          media.style.setProperty("height", "100%", "important");
          media.style.setProperty("min-height", "0", "important");
          media.style.setProperty("max-height", "100%", "important");
          media.style.setProperty("box-sizing", "border-box", "important");
        });
        const compactEmpty = screen.querySelector(".dl-watch-empty");
        if (compactEmpty) {
          const set = (el, prop, value) => el.style.setProperty(prop, value, "important");
          [["position","absolute"],["inset","0"],["display","flex"],["flex-direction","column"],
           ["align-items","center"],["justify-content","center"],["gap","5px"],["padding","10px"],
           ["width","100%"],["height","100%"],["min-width","0"],["min-height","0"],
           ["box-sizing","border-box"],["text-align","center"],["overflow","hidden"],
           ["letter-spacing","0.2px"]].forEach(([p,v])=>set(compactEmpty,p,v));
          const [diamond, heading, hint] = compactEmpty.children;
          if (diamond) [["font-size","22px"],["line-height","1"],["margin","0"]].forEach(([p,v])=>set(diamond,p,v));
          if (heading) [["display","block"],["width","100%"],["max-width","100%"],["min-width","0"],
            ["font-size","10px"],["line-height","1.2"],["white-space","normal"],
            ["overflow-wrap","anywhere"],["text-align","center"]].forEach(([p,v])=>set(heading,p,v));
          if (hint) [["display","block"],["width","100%"],["max-width","100%"],["min-width","0"],
            ["font-size","9px"],["line-height","1.25"],["white-space","normal"],
            ["overflow-wrap","anywhere"],["text-align","center"]].forEach(([p,v])=>set(hint,p,v));
        }
      }
      return;
    }

    // On mobile, an expanded Watch card must use the same 16:9 outer
    // footprint as every other expanded voice card. Do not run the compact
    // desktop reset over an expanded card: that reset was undoing the shared
    // geometry after the voice-stage observer applied it.
    if (expandedStage && tile.classList.contains("dl-media-expanded")) {
      tile.style.setProperty("display", "flex", "important");
      tile.style.setProperty("flex-direction", "column", "important");
      tile.style.setProperty("position", "relative", "important");
      tile.style.setProperty("width", "100%", "important");
      tile.style.setProperty("min-width", "0", "important");
      tile.style.setProperty("max-width", "100%", "important");
      tile.style.setProperty("height", "auto", "important");
      tile.style.setProperty("min-height", "0", "important");
      tile.style.setProperty("max-height", "none", "important");
      tile.style.setProperty("aspect-ratio", "16 / 9", "important");
      tile.style.setProperty("box-sizing", "border-box", "important");
      tile.style.setProperty("overflow", "hidden", "important");
      const expandedTitle = tile.querySelector(".dl-watch-voice-title");
      const expandedScreen = tile.querySelector(".dl-watch-video-screen");
      if (expandedTitle) {
        expandedTitle.style.setProperty("flex", "0 0 30px", "important");
        expandedTitle.style.setProperty("width", "100%", "important");
        expandedTitle.style.setProperty("min-width", "0", "important");
        expandedTitle.style.setProperty("min-height", "30px", "important");
        expandedTitle.style.setProperty("overflow", "hidden", "important");
      }
      if (expandedScreen) {
        expandedScreen.style.setProperty("display", "flex", "important");
        expandedScreen.style.setProperty("flex", "1 1 0%", "important");
        expandedScreen.style.setProperty("width", "100%", "important");
        expandedScreen.style.setProperty("height", "0", "important");
        expandedScreen.style.setProperty("min-height", "0", "important");
        expandedScreen.style.setProperty("max-height", "none", "important");
        expandedScreen.style.setProperty("box-sizing", "border-box", "important");
        expandedScreen.style.setProperty("overflow", "hidden", "important");
        expandedScreen.querySelectorAll(".dl-watch-player, .dl-watch-empty, iframe, video").forEach(media => {
          media.style.setProperty("width", "100%", "important");
          media.style.setProperty("height", "100%", "important");
          media.style.setProperty("min-width", "0", "important");
          media.style.setProperty("min-height", "0", "important");
          media.style.setProperty("max-height", "100%", "important");
          media.style.setProperty("box-sizing", "border-box", "important");
        });
      }
      return;
    }
    Object.keys(compactDesktopWatchTileStyles).forEach(property =>
      tile.style.removeProperty(property)
    );
    const title = tile.querySelector(".dl-watch-voice-title");
    const screen = tile.querySelector(".dl-watch-video-screen");
    if (title) ["flex", "min-height", "overflow"].forEach(property => title.style.removeProperty(property));
    if (screen) {
      ["flex", "width", "height", "min-height", "max-height", "box-sizing", "overflow"]
        .forEach(property => screen.style.removeProperty(property));
      screen.querySelectorAll(".dl-watch-player, .dl-watch-empty, iframe, video").forEach(media => {
        ["width", "height", "min-height", "max-height", "box-sizing"]
          .forEach(property => media.style.removeProperty(property));
      });
    }
  }

  function syncResponsiveWatchTileSizing() {
    document.querySelectorAll(".dl-watch-voice-tile").forEach(applyResponsiveWatchTileSizing);
  }

  window.addEventListener("diamond-media-expanded-change", syncResponsiveWatchTileSizing);
  window.addEventListener("resize", () => {
    syncResponsiveWatchTileSizing();
  }, { passive: true });

  // Run synchronously when the stage class or Watch tile DOM changes. This
  // prevents a later render pass from leaving the old 293px inline height.
  const watchStageObserver = new MutationObserver(syncResponsiveWatchTileSizing);
  watchStageObserver.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["class"]
  });
  syncResponsiveWatchTileSizing();

  function mountOwnTile(){
    const stage=currentStage();if(!stage||!voice.connected||!user?.uid)return;
    const ownActivity=[...activityCards.values()].some(entry=>entry.uid===user.uid);
    if(ownActivity){disposeWatchTile(ownTile);ownTile=null;return;}
    if(!ownTile){
      ownTile=makeTile("Your Watch Lounge",true);
      ownTile.tile.dataset.dlWatchUid=user.uid;ownTile.tile.dataset.dlWatchCardId="placeholder:"+user.uid;
      const localPlayer=document.createElement("div");localPlayer.className="dl-watch-player";
      const empty=document.createElement("div");empty.className="dl-watch-empty";localPlayer.append(empty);ownTile.screen.append(localPlayer);
      attachWatchLinkCardMenu(ownTile);
    }
    if(ownTile.tile.parentElement!==stage)stage.prepend(ownTile.tile);
    applyResponsiveWatchTileSizing(ownTile.tile);
  }
  function removeOwnTile(){disposeWatchTile(ownTile);ownTile=null;ownVideoId=null;ownShared=false;ownUrl="";}
  function refreshWatchStage(){const stage=currentStage();if(stage)window.DiamondVoiceStageLayout?.refresh(stage);}
  function refreshVoiceButtons() {
    const state = window.diamondVoiceControls?.getState?.() || {};
    muteButton.textContent = state.muted ? "🎙 Unmute microphone" : "🎙 Mute microphone";
    muteButton.setAttribute("aria-pressed",String(!!state.muted));
    deafenButton.textContent = state.deafened ? "🔊 Restore audio" : "🔊 Deafen audio";
    deafenButton.setAttribute("aria-pressed",String(!!state.deafened));
  }
  muteButton.addEventListener("click",()=>{ window.diamondVoiceControls?.toggleMute?.(); refreshVoiceButtons(); });
  deafenButton.addEventListener("click",()=>{ window.diamondVoiceControls?.toggleDeafen?.(); refreshVoiceButtons(); });
  window.addEventListener("diamond-voice-state",refreshVoiceButtons);
  refreshVoiceButtons();

  function show() {
    overlay.hidden = false; overlay.classList.add("dl-watch-compact-open");
    launchButtons.forEach(button=>button.setAttribute("aria-expanded","true"));
    requestAnimationFrame(refreshWatchStage);
  }
  window.addEventListener("diamond-watch-open", show);
  function hide() {
    overlay.hidden = true; overlay.classList.remove("dl-watch-compact-open");
    launchButtons.forEach(button=>button.setAttribute("aria-expanded","false"));
  }
  // The launcher is an Open action, not a toggle: reopening controls must never dismiss playback.
  function toggle() { show(); }
  close.addEventListener("click",hide);
  // Close Watch when a member taps anywhere outside the Watch panel.
  // Listen on document capture so this still works if other dashboard
  // handlers stop propagation on the overlay or surrounding layout.
  const closeWatchOnOutsideTap = event => {
    if (overlay.hidden || document.documentElement.classList.contains("dl-assistant-background-locked")) return;
    // The Watch Activities launcher only opens controls; it must not dismiss the
    // activity panel during pointerdown before its click handler runs.
    if (launchButtons.some(button => button === event.target || button.contains(event.target))) return;
    const shell = overlay.querySelector(".dl-watch-shell");
    if (shell && !shell.contains(event.target)) hide();
  };
  document.addEventListener("pointerdown", closeWatchOnOutsideTap, true);
  overlay.addEventListener("click",event=>{ if(event.target===overlay) hide(); });
  document.addEventListener("keydown",event=>{ if(event.key==="Escape"&&!overlay.hidden) hide(); });
  launchButtons.forEach(button=>button.addEventListener("click",toggle));
  window.addEventListener("resize",refreshWatchStage,{passive:true});
  window.addEventListener("diamond-voice-stage",event=>{voiceStage=event.detail?.stage||null;renderAllActivities();});

  function roomVideos() { return voice.roomId ? collection(db,"voiceRooms",voice.roomId,"watch","state","videos") : null; }
  function chatCollection() { return voice.roomId ? collection(db,"voiceRooms",voice.roomId,"watch","state","messages") : null; }
  function queueCollection() { return voice.roomId ? collection(db,"voiceRooms",voice.roomId,"watch","state","queue") : null; }
  function favoritesCollection() { return user ? collection(db,"users",user.uid,"watchFavorites") : null; }
  async function saveWatchFavorite(item) {
    if(!user) { setStatus("Sign in to save a personal Watch playlist."); return; }
    if(!/^[A-Za-z0-9_-]{11}$/.test(item?.videoId||"")) return;
    try {
      await setDoc(doc(db,"users",user.uid,"watchFavorites",item.videoId),{
        uid:user.uid, videoId:item.videoId, title:String(item.title||"YouTube video").slice(0,160),
        thumbnail:String(item.thumbnail||"").slice(0,500), savedAt:serverTimestamp()
      });
      setStatus("Saved to your private playlist.");
    } catch(error) { console.error("Watch favorite save failed:",error); setStatus("Could not save this video. Check your account permissions."); }
  }
  function renderWatchFavorites() {
    if(!favoriteBox) return;
    favoriteBox.replaceChildren();
    favoriteCount.textContent=String(favoriteItems.length);
    if(!favoriteItems.length) {
      const empty=document.createElement("p"); empty.className="dl-watch-queue-empty";
      empty.textContent=user?"Your saved songs and videos will appear here.":"Sign in to keep a personal playlist.";
      favoriteBox.append(empty); return;
    }
    favoriteItems.forEach(item=>{
      const row=document.createElement("article"); row.className="dl-watch-queue-row";
      const img=document.createElement("img"); img.loading="lazy"; img.alt="";
      img.src=item.thumbnail||("https://i.ytimg.com/vi/"+item.videoId+"/mqdefault.jpg");
      const copy=document.createElement("div"); copy.className="dl-watch-queue-copy";
      const title=document.createElement("b"); title.textContent=item.title||"YouTube video";
      const meta=document.createElement("small"); meta.textContent="Saved to your playlist";
      copy.append(title,meta);
      const actions=document.createElement("div"); actions.className="dl-watch-queue-actions";
      const play=document.createElement("button"); play.type="button"; play.textContent="◉ Deploy for me";
      play.addEventListener("click",async()=>{
        const ok=await loadFromInput(false,"https://www.youtube.com/watch?v="+item.videoId);
        if(ok)setStatus("Your saved link is ready privately.");
      });
      const remove=document.createElement("button"); remove.type="button"; remove.textContent="×"; remove.setAttribute("aria-label","Remove from saved playlist");
      remove.addEventListener("click",async()=>{
        try { await deleteDoc(doc(db,"users",user.uid,"watchFavorites",item.videoId)); }
        catch(error) { console.error(error); setStatus("Could not remove this saved video."); }
      });
      actions.append(play,remove); row.append(img,copy,actions); favoriteBox.append(row);
    });
  }
  function attachFavorites() {
    favoriteUnsub?.(); favoriteUnsub=null; favoriteItems=[]; renderWatchFavorites();
    if(!user) return;
    favoriteUnsub=onSnapshot(query(favoritesCollection(),orderBy("savedAt","desc"),limit(50)),snapshot=>{
      favoriteItems=snapshot.docs.map(item=>({id:item.id,...item.data()})); renderWatchFavorites();
    },error=>{console.warn("Watch favorites listener:",error);setStatus("Your saved playlist could not be loaded.");});
  }
  async function addWatchQueueItem(item) {
    if (!voice.connected || !voice.roomId || !user) { setStatus("Join a voice channel before adding to the room queue."); return; }
    try {
      await addDoc(queueCollection(), {
        uid:user.uid, name:user.displayName||user.email||"Member",
        title:String(item.title||"YouTube video").slice(0,160),
        videoId:item.videoId, thumbnail:String(item.thumbnail||"").slice(0,500),
        votes:[user.uid], skipVotes:[], createdAt:serverTimestamp()
      });
      setStatus("Added to the shared room queue.");
    } catch(error) { console.error("Watch queue add failed:",error); setStatus("Could not add that item. Check Watch permissions."); }
  }
  function renderWatchQueue() {
    if (!queueBox) return;
    queueBox.replaceChildren();
    const sorted=[...queueItems].sort((a,b)=>(b.votes?.length||0)-(a.votes?.length||0));
    queueCount.textContent=String(sorted.length);
    if (!sorted.length) {
      const empty=document.createElement("p"); empty.className="dl-watch-queue-empty";
      empty.textContent=voice.connected?"No songs or videos queued yet. Search above and add one.":"Join a voice room to see its shared queue.";
      queueBox.append(empty); return;
    }
    sorted.forEach(item=>{
      const row=document.createElement("article"); row.className="dl-watch-queue-row";
      const img=document.createElement("img"); img.loading="lazy"; img.alt=""; img.src=item.thumbnail||("https://i.ytimg.com/vi/"+item.videoId+"/mqdefault.jpg");
      const copy=document.createElement("div"); copy.className="dl-watch-queue-copy";
      const title=document.createElement("b"); title.textContent=item.title||"YouTube video";
      const skipVotes=item.skipVotes||[];
      const quorum=2;
      const skipped=skipVotes.length>=quorum;
      if(skipped && !skipCleanupInFlight.has(item.id)) {
        skipCleanupInFlight.add(item.id);
        deleteDoc(doc(db,"voiceRooms",voice.roomId,"watch","state","queue",item.id))
          .catch(error=>{
            if(error.code!=="not-found") console.warn("Watch queue skip cleanup:",error);
          })
          .finally(()=>skipCleanupInFlight.delete(item.id));
      }
      const meta=document.createElement("small");
      meta.textContent=skipped?"Skipped by room vote · "+skipVotes.length+" votes":(item.name||"Member")+" · "+(item.votes?.length||0)+" votes";
      copy.append(title,meta);
      const actions=document.createElement("div"); actions.className="dl-watch-queue-actions";
      const vote=document.createElement("button"); vote.type="button"; vote.textContent=(item.votes||[]).includes(user?.uid)?"♥ Voted":"♡ Vote";
      vote.disabled=(item.votes||[]).includes(user?.uid)||skipped;
      vote.addEventListener("click",async()=>{
        if(!user||skipped)return;
        try { await updateDoc(doc(db,"voiceRooms",voice.roomId,"watch","state","queue",item.id),{votes:arrayUnion(user.uid)}); }
        catch(error){console.error(error);setStatus("Your queue vote could not be saved.");}
      });
      const skip=document.createElement("button"); skip.type="button";
      const alreadySkipped=(skipVotes||[]).includes(user?.uid);
      skip.textContent=skipped?"✓ Skipped":alreadySkipped?"♥ Skip voted":"↷ Skip ("+skipVotes.length+"/"+quorum+")";
      skip.disabled=skipped||alreadySkipped||!voice.connected||!activeVoiceUids.has(user?.uid);
      skip.title=skipped?"The room voted to skip this pick":alreadySkipped?"You already voted to skip this pick":"Two different voice-room members must vote to skip";
      skip.addEventListener("click",async()=>{
        if(!user||skipped||alreadySkipped)return;
        try { await updateDoc(doc(db,"voiceRooms",voice.roomId,"watch","state","queue",item.id),{skipVotes:arrayUnion(user.uid)}); }
        catch(error){console.error(error);setStatus("Your skip vote could not be saved.");}
      });
      const play=document.createElement("button"); play.type="button"; play.textContent="▶ Deploy link"; play.disabled=skipped;
      play.addEventListener("click",async()=>{
        if(skipped)return;
        const ok=await loadFromInput(true,"https://www.youtube.com/watch?v="+item.videoId);
        if(ok)setStatus("The queue selection is shared as an official link.");
      });
      actions.append(vote,skip,play);
      if(item.uid===user?.uid){
        const remove=document.createElement("button"); remove.type="button"; remove.textContent="×";
        remove.setAttribute("aria-label","Remove your queue item");
        remove.addEventListener("click",async()=>{try{await deleteDoc(doc(db,"voiceRooms",voice.roomId,"watch","state","queue",item.id));}catch(error){console.error(error);setStatus("Could not remove your queue item.");}});
        actions.append(remove);
      }
      row.append(img,copy,actions); queueBox.append(row);
    });
  }
  function detachRoom(){
    remoteVideosUnsub?.();remoteChatUnsub?.();presenceUnsub?.();queueUnsub?.();activityUnsub?.();
    remoteVideosUnsub=remoteChatUnsub=presenceUnsub=queueUnsub=activityUnsub=null;
    queueRoom=null;queueItems=[];renderWatchQueue();remoteVideoData.clear();activeVoiceUids.clear();
    chatRoom=null;messages.replaceChildren();
    for(const entry of activityCards.values())disposeWatchTile(entry);activityCards.clear();activityData.clear();localActivityData.clear();localActivityIds.clear();removeOwnTile();
  }
  function attachRoom(){
    const nextRoomId=voice.connected&&voice.roomId&&user?voice.roomId:null,nextUid=user?.uid||null;
    if(nextRoomId&&nextRoomId===attachedRoomId&&nextUid===attachedUid){renderAllActivities();return;}
    detachRoom();attachedRoomId=nextRoomId;attachedUid=nextUid;
    if(!nextRoomId){hide();overlay.classList.remove("dl-watch-theater-mode");$("dlWatchTheater").textContent="Theater mode";input.value="";setStatus("Connect to a voice channel to use Watch.");return;}
    const stillCurrent=()=>attachedRoomId===nextRoomId&&attachedUid===nextUid&&user?.uid===nextUid;
    presenceUnsub=onSnapshot(collection(db,"voiceRooms",nextRoomId,"participants"),snapshot=>{
      if(!stillCurrent())return;const now=Date.now(),fresh=new Set();
      snapshot.forEach(item=>{const member=item.data(),serverMs=member.heartbeatServerAt?.toMillis?.();const age=Math.max(0,Number.isFinite(serverMs)?now-serverMs:now-Number(member.heartbeatAt||0));if(member.uid&&age<90000)fresh.add(member.uid);});
      activeVoiceUids=fresh;renderWatchQueue();renderAllActivities();
    },error=>console.warn("Watch voice roster:",error));
    activityUnsub=onSnapshot(collection(db,"voiceRooms",nextRoomId,"watch","state","activities"),snapshot=>{
      if(!stillCurrent())return;activityData.clear();
      snapshot.forEach(item=>{const data=item.data();if(!data.uid||data.localOnly!==false||!["music","video"].includes(data.sourceType)||item.id!==activityId(data.uid,data.sourceType,true)||!validVideoId(data.videoId,true))return;activityData.set(item.id,data);});
      renderAllActivities();
    },error=>{console.error("Watch activity listener:",error);setStatus("Could not load shared Watch activities.");});
    remoteVideosUnsub=onSnapshot(roomVideos(),snapshot=>{
      if(!stillCurrent())return;remoteVideoData.clear();
      snapshot.forEach(item=>{const data=item.data();if(data.updatedBy!==item.id||!validVideoId(data.videoId))return;const id=activityId(item.id,"shared-video",true);remoteVideoData.set(id,{uid:item.id,name:String(data.name||"Member").slice(0,80),sourceType:"shared-video",videoId:data.videoId,title:"Shared Video link",localOnly:false});});
      renderAllActivities();
    },error=>{console.error("Watch video listener:",error);setStatus("Could not load shared video links.");});
    chatRoom=chatCollection();remoteChatUnsub=onSnapshot(query(chatRoom,orderBy("createdAt","asc"),limit(60)),snapshot=>{if(stillCurrent())renderChat(snapshot.docs.map(d=>d.data()));},error=>console.warn("Watch chat listener:",error));
    queueRoom=queueCollection();queueUnsub=onSnapshot(query(queueRoom,orderBy("createdAt","asc"),limit(40)),snapshot=>{if(!stillCurrent())return;queueItems=snapshot.docs.map(item=>({id:item.id,...item.data()}));renderWatchQueue();},error=>console.warn("Watch queue listener:",error));
    setStatus("Connected to "+(voice.selectedChannel||"voice")+" — Watch is ready.");renderAllActivities();
  }

  function validVideoId(videoId,empty=false){return typeof videoId==="string"&&((empty&&videoId==="")||/^[A-Za-z0-9_-]{11}$/.test(videoId));}
  function sourceLabel(sourceType){return sourceType==="music"?"YouTube Music":sourceType==="shared-video"?"Shared Video":"YouTube";}
  function youtubeOfficialUrl(videoId="",sourceType="video"){
    const origin=sourceType==="music"?"https://music.youtube.com":"https://www.youtube.com";
    return validVideoId(videoId)?origin+"/watch?v="+encodeURIComponent(videoId):origin+"/";
  }
  function officialSearchUrl(term,sourceType="video"){
    const params=new URLSearchParams(sourceType==="music"?{q:String(term||"").slice(0,160)}:{search_query:String(term||"").slice(0,160)});
    return (sourceType==="music"?"https://music.youtube.com/search?":"https://www.youtube.com/results?")+params.toString();
  }
  function activityId(uid,sourceType,shared){return uid+(shared?"_":"_local_")+sourceType;}
  function canDeployYoutube(shared,member,room){return Boolean(member?.uid&&room?.connected&&room?.roomId&&(!shared||member.isAnonymous===false));}
  function verifiedWatchUser(){return auth.currentUser?.uid===user?.uid?user:null;}
  function findActivity(id){return localActivityData.get(id)||activityData.get(id)||remoteVideoData.get(id);}
  async function deployActivityLink(sourceType,shared=false,item=null){
    if(!["video","music","shared-video"].includes(sourceType)||!canDeployYoutube(shared,verifiedWatchUser(),voice)){
      setStatus(shared?"Join voice with a member account to share. Guests may deploy personal cards.":"Join a voice channel first.");return false;
    }
    const roomId=voice.roomId,uid=user.uid,id=activityId(uid,sourceType,shared),previous=findActivity(id);
    if(!item&&previous){renderVoiceActivity(id,previous);revealVoiceActivity();return true;}
    if(item&&!validVideoId(item.videoId))return false;
    const videoId=item?.videoId||"",label=sourceLabel(sourceType);
    // A shared-video record requires a real link under the existing rule.
    // Its empty deploy is a private pending card, clearly not yet shared.
    const pendingShare=shared&&sourceType==="shared-video"&&!videoId;
    const data={uid,name:String(user.displayName||"Member").slice(0,80),sourceType,videoId,title:String(item?.title||label).slice(0,160),action:videoId?"play":"idle",updatedAt:Date.now(),localOnly:!shared||pendingShare};
    if(pendingShare)data.pendingShare=true;
    try{
      if(shared&&!pendingShare){
        if(sourceType==="shared-video"){
          // Legacy room record retains its validated schema; it represents a
          // link, never synchronized playback or an uploaded copy.
          await setDoc(doc(db,"voiceRooms",roomId,"watch","state","videos",uid),{videoId,action:"pause",position:0,updatedAt:Date.now(),updatedBy:uid,name:data.name});
        }else await setDoc(doc(db,"voiceRooms",roomId,"watch","state","activities",id),data);
      }
      if(!voice.connected||voice.roomId!==roomId||verifiedWatchUser()?.uid!==uid)return false;
      if(!shared||pendingShare){localActivityIds.add(id);localActivityData.set(id,data);}
      else{localActivityIds.delete(id);localActivityData.delete(id);(sourceType==="shared-video"?remoteVideoData:activityData).set(id,data);}
      if(sourceType==="shared-video"){ownShared=shared;ownVideoId=videoId||null;ownUrl=videoId?youtubeOfficialUrl(videoId):"";}
      renderVoiceActivity(id,data);revealVoiceActivity();
      setStatus(pendingShare?"Shared Video card ready privately. Choose a link before it is shared with the room.":shared?label+" link card deployed for everyone. Playback stays on the official source.":label+" card ready just for you. No room activity changed.");
      return true;
    }catch(error){console.error("Watch deploy failed:",error);setStatus("Could not deploy "+label+". Your existing cards were not changed.");return false;}
  }
  async function deployYoutubeLink(shared=false,item=null){return deployActivityLink("video",shared,item);}
  function revealVoiceActivity(){const room=voice.roomId,uid=user?.uid;if(!currentStage())window.diamondReturnToActiveVoiceChat?.();const refresh=()=>{if(voice.connected&&voice.roomId===room&&user?.uid===uid)renderAllActivities();};refresh();requestAnimationFrame(()=>requestAnimationFrame(refresh));setTimeout(refresh,300);hide();}
  function renderAllActivities(){
    if(!voice.connected||!user?.uid||!currentStage())return;
    const ids=new Map([...activityData,...remoteVideoData,...localActivityData]);
    for(const [id,data] of ids)if(data.uid===user.uid||(!data.localOnly&&activeVoiceUids.has(data.uid)))renderVoiceActivity(id,data);
    for(const [id,entry] of activityCards){const data=ids.get(id);if(!data||(data.uid!==user.uid&&(data.localOnly||!activeVoiceUids.has(data.uid)))){disposeWatchTile(entry);activityCards.delete(id);}}
    mountOwnTile();refreshWatchStage();
  }
  async function removeActivity(id,data,roomId=voice.roomId){
    if(verifiedWatchUser()?.uid!==data.uid||voice.roomId!==roomId)return false;
    try{
      if(!data.localOnly){
        if(!canDeployYoutube(true,user,voice))return false;
        if(data.sourceType==="shared-video")await deleteDoc(doc(db,"voiceRooms",roomId,"watch","state","videos",data.uid));
        else await deleteDoc(doc(db,"voiceRooms",roomId,"watch","state","activities",id));
      }
      if(verifiedWatchUser()?.uid!==data.uid||voice.roomId!==roomId)return false;
      localActivityIds.delete(id);localActivityData.delete(id);activityData.delete(id);remoteVideoData.delete(id);
      disposeWatchTile(activityCards.get(id));activityCards.delete(id);
      if(data.sourceType==="shared-video"&&id===activityId(data.uid,"shared-video",ownShared)){ownVideoId=null;ownUrl="";}
      mountOwnTile();setStatus(sourceLabel(data.sourceType)+" card removed.");return true;
    }catch(error){setStatus("Could not remove this card. No other activity changed.");return false;}
  }
  function renderYoutubeLauncher(id,data,stage){
    if(data.localOnly&&data.uid!==user?.uid)return;
    let entry=activityCards.get(id);const owner=data.uid===user?.uid,label=sourceLabel(data.sourceType);
    if(!entry){
      const roomId=voice.roomId;
      // Consume the empty Watch placeholder exactly once, then every other
      // source/scope keeps its own node and independent stage position.
      const card=owner&&ownTile?ownTile:makeTile(label,Boolean(data.localOnly));if(card===ownTile){ownTile=null;card.screen.replaceChildren();}
      card.tile.classList.add("dl-watch-source-activity","dl-watch-source-"+data.sourceType,"dl-watch-youtube-launch");
      card.tile.dataset.dlWatchUid=data.uid;card.tile.dataset.dlWatchActivity=data.sourceType;card.tile.dataset.dlWatchCardId=id;
      const wrapper=document.createElement("div");wrapper.className="dl-watch-youtube-launch-body";
      const visual=document.createElement("div");visual.className="dl-watch-launch-visual";visual.setAttribute("aria-hidden","true");
      const mark=document.createElement("span");mark.className="dl-watch-launch-mark";mark.textContent=data.sourceType==="music"?"♫":data.sourceType==="shared-video"?"↗":"▶";
      const visualLabel=document.createElement("span");visualLabel.className="dl-watch-launch-caption";visualLabel.textContent="Official source · external playback";visual.append(mark,visualLabel);
      const launch=document.createElement("a");launch.className="dl-watch-load dl-watch-launch-primary";launch.target="_blank";launch.rel="noopener noreferrer";
      const form=document.createElement("form");form.className="dl-watch-search-form dl-watch-launch-search";
      const field=document.createElement("input");field.type="search";field.maxLength=160;field.required=true;field.placeholder="Search or paste link";field.setAttribute("aria-label","Search "+label+" or paste an official video link");
      const search=document.createElement("button");search.type="button";search.textContent="Search";form.append(field,search);
      const results=document.createElement("a");results.className="dl-watch-load dl-watch-launch-result";results.target="_blank";results.rel="noopener noreferrer";results.hidden=true;results.style.setProperty("display","none","important");
      const note=document.createElement("p");note.className="dl-watch-link-note";note.setAttribute("role","status");note.textContent="Opens the official source. Link only, not synchronized playback.";
      const surface=document.createElement("div");surface.className="dl-watch-launch-surface";
      const controls=document.createElement("div");controls.className="dl-watch-launch-controls";controls.append(launch,form,results,note);
      surface.append(visual,controls);wrapper.append(surface);card.screen.append(wrapper);
      entry={...card,uid:data.uid,sourceType:data.sourceType,data,launch,note,field,results,roomId,wrapper,controls};
      activityCards.set(id,entry);
      const showResult=(url,label,scroll=true)=>{results.href=url;results.textContent=label;results.hidden=false;results.style.setProperty("display","block","important");if(scroll)results.scrollIntoView({block:"nearest",inline:"nearest"});};
      const hideResult=()=>{results.hidden=true;results.style.setProperty("display","none","important");};
      const runSearch=async event=>{
        event.preventDefault();event.stopPropagation();if(search.disabled)return;const term=field.value.trim();if(!term)return;
        const current=entry.data,videoId=parseVideo(term);
        if(validVideoId(videoId)){
          if(owner&&verifiedWatchUser()?.uid===current.uid&&voice.roomId===entry.roomId){search.disabled=true;try{await deployActivityLink(current.sourceType,current.pendingShare||!current.localOnly,{videoId,title:label+" link"});hideResult();}finally{search.disabled=false;}}
          else showResult(youtubeOfficialUrl(videoId,current.sourceType),"Open selected link ↗");
          return;
        }
        if(/^https?:\/\//i.test(term)){note.textContent="Paste a valid official YouTube video link, or enter a search term.";return;}
        showResult(officialSearchUrl(term,current.sourceType),"Open official search results ↗");
        note.textContent="Search results open on "+(current.sourceType==="music"?"YouTube Music":"YouTube")+".";
      };
      // Entering a query previews an official link; this never writes a room
      // record. Explicit Search/Set-link still performs the selected action.
      field.addEventListener("input",()=>{
        const term=field.value.trim();if(!term){hideResult();return;}
        const videoId=parseVideo(term);
        if(validVideoId(videoId))showResult(youtubeOfficialUrl(videoId,entry.data.sourceType),"Preview official video link ↗",false);
        else if(!/^https?:\/\//i.test(term))showResult(officialSearchUrl(term,entry.data.sourceType),"Open official search results ↗",false);
        else hideResult();
      });
      // A tightly scoped stationary pointer activation survives card scroll
      // and focus transitions. A normal click or keyboard submit remains valid;
      // dedupe the generated click after pointerup. Never trigger on a swipe.
      let pressed=null,lastPointerAction=-Infinity;
      search.addEventListener("pointerdown",event=>{if(event.isPrimary&&event.button===0)pressed={id:event.pointerId,x:event.clientX,y:event.clientY};});
      search.addEventListener("pointercancel",()=>{pressed=null;});
      search.addEventListener("pointerup",event=>{const start=pressed;pressed=null;if(start&&event.pointerId===start.id&&Math.hypot(event.clientX-start.x,event.clientY-start.y)<8){lastPointerAction=performance.now();void runSearch(event);}});
      search.addEventListener("click",event=>{if(event.detail>0&&performance.now()-lastPointerAction<700){event.preventDefault();event.stopPropagation();return;}void runSearch(event);});
      form.addEventListener("submit",runSearch);
      if(owner){const stop=document.createElement("button");stop.type="button";stop.className="dl-watch-load dl-watch-load-personal dl-watch-launch-stop";stop.addEventListener("click",async event=>{event.preventDefault();event.stopPropagation();stop.disabled=true;try{await removeActivity(id,entry.data,entry.roomId);}finally{stop.disabled=false;}});controls.append(stop);entry.stop=stop;}
      wrapper.addEventListener("pointerdown",event=>event.stopPropagation());wrapper.addEventListener("click",event=>event.stopPropagation());wrapper.addEventListener("touchstart",event=>event.stopPropagation(),{passive:true});
      attachWatchLinkCardMenu(card);
    }
    entry.data=data;entry.videoId=data.videoId||"";
    entry.title.textContent=owner?label:label+" · "+(data.name||"Member");
    const scope=entry.tile.querySelector(".dl-watch-scope-note");if(scope)scope.textContent=data.pendingShare?"Private pending link; not shared":data.localOnly?"Only visible to you":"Shared with voice channel · Link only, not synchronized playback";
    entry.launch.href=youtubeOfficialUrl(data.videoId,data.sourceType);
    entry.launch.textContent=data.videoId?"Open selected link ↗":"Open "+(data.sourceType==="music"?"YouTube Music":"YouTube")+" ↗";
    entry.wrapper.classList.toggle("dl-watch-pending",Boolean(data.pendingShare));
    if(entry.stop)entry.stop.textContent=data.localOnly?"Remove my card":"Stop sharing";
    entry.note.textContent=data.pendingShare?"Choose a link before this card is shared.":"Opens the official source. Link only, not synchronized playback.";
    if(data.pendingShare&&entry.controls.firstElementChild!==entry.note)entry.controls.prepend(entry.note);
    else if(!data.pendingShare&&entry.note.previousElementSibling!==entry.results)entry.results.insertAdjacentElement("afterend",entry.note);
    if(entry.tile.parentElement!==stage)stage.append(entry.tile);
    attachWatchLinkCardMenu(entry);applyResponsiveWatchTileSizing(entry.tile);
  }
  function renderVoiceActivity(id,data){
    if(!data||!["video","music","shared-video"].includes(data.sourceType)||(!data.localOnly&&data.uid!==user?.uid&&!activeVoiceUids.has(data.uid))||(data.localOnly&&data.uid!==user?.uid))return;
    const stage=currentStage();if(!stage)return;renderYoutubeLauncher(id,data,stage);
  }
  async function loadCatalogActivity(sourceType,item,shared=true){return deployActivityLink(sourceType,shared,item);}

  function renderChat(items) {
    messages.replaceChildren();
    items.forEach(message=>{
      const line=document.createElement("p"); line.className="dl-watch-chat-line";
      const name=document.createElement("b"); name.textContent=message.name||"Member";
      const body=document.createElement("span"); body.textContent=" "+(message.text||"");
      line.append(name,body); messages.append(line);
    });
    messages.scrollTop=messages.scrollHeight;
  }
  $("#dlWatchChatForm").addEventListener("submit",async event=>{
    event.preventDefault(); const box=$("#dlWatchChatInput"), text=box.value.trim();
    if(!text||!chatRoom||!user) return;
    box.value="";
    try { await addDoc(chatRoom,{uid:user.uid,name:user.displayName||user.email||"Member",text,createdAt:serverTimestamp()}); }
    catch(error) { setStatus("Chat message could not be sent."); console.error(error); }
  });

  // Search opens an official result URL. This app has no configured official
  // catalog API; do not scrape, frame, proxy or recreate protected playback.
  function connectOfficialMusicSearch(){
    const form=$("dlWatchMusicForm"),field=$("dlWatchMusicInput"),results=$("dlWatchMusicResults"),hint=$("dlWatchMusicHint");
    form.addEventListener("submit",event=>{event.preventDefault();const term=field.value.trim();if(!term){field.focus();return;}
      results.replaceChildren();const link=document.createElement("a");
      link.href=officialSearchUrl(term,"music");link.target="_blank";link.rel="noopener noreferrer";link.className="dl-watch-load";link.textContent="Open official YouTube Music results ↗";results.append(link);hint.textContent="Search results and playback open at the official YouTube Music service.";});
  }
  connectOfficialMusicSearch();
  $("dlYoutubeDeployShared").addEventListener("click",()=>void deployYoutubeLink(true));
  $("dlYoutubeDeployPersonal").addEventListener("click",()=>void deployYoutubeLink(false));
  function deployMusic(shared){const id=parseVideo($("dlWatchMusicInput").value.trim());return deployActivityLink("music",shared,validVideoId(id)?{videoId:id,title:"YouTube Music link"}:null);}
  $("dlMusicDeployShared").addEventListener("click",()=>void deployMusic(true));
  $("dlMusicDeployPersonal").addEventListener("click",()=>void deployMusic(false));

  window.diamondStartWatchActivityForApps=(sourceType,shared)=>deployActivityLink(sourceType,Boolean(shared));
  window.diamondStartYoutubeForApps=shared=>deployYoutubeLink(Boolean(shared));
  window.diamondYoutubeScopeAllowed=shared=>canDeployYoutube(Boolean(shared),verifiedWatchUser(),voice);
  window.diamondOfficialWatchSearchUrl=(term,sourceType)=>officialSearchUrl(term,sourceType);
  window.diamondLoadYoutubeForApps=(item,shared)=>loadCatalogActivity("video",item,Boolean(shared));

  async function loadFromInput(shared,sourceValue=input.value){
    const raw=String(sourceValue||"").trim(),videoId=raw?parseVideo(raw):"";
    if(raw&&!validVideoId(videoId)){input.setCustomValidity("Please enter a valid official YouTube video link.");input.reportValidity();return false;}
    input.setCustomValidity("");
    const ok=await deployActivityLink("shared-video",Boolean(shared),videoId?{videoId,title:"Shared Video link"}:null);
    if(ok){ownShared=Boolean(shared);const data=findActivity(activityId(user.uid,"shared-video",ownShared));ownVideoId=data?.videoId||null;ownUrl=ownVideoId?youtubeOfficialUrl(ownVideoId):"";}
    return ok;
  }
  $("dlWatchLoad").addEventListener("click",()=>loadFromInput(true));
  $("dlWatchLoadPersonal").addEventListener("click",()=>loadFromInput(false));
  input.addEventListener("keydown",event=>{ if(event.key==="Enter") $("dlWatchLoad").click(); });
  $("dlWatchBrowse").addEventListener("click",()=>window.open("https://www.youtube.com/","_blank","noopener,noreferrer"));
  $("dlWatchInvite").addEventListener("click",async()=>{
    if(!ownUrl) { setStatus("Load your video first."); return; }
    try { await navigator.clipboard.writeText(ownUrl); setStatus("Your video link was copied."); }
    catch { input.value=ownUrl; input.select(); setStatus("Copy the link from the input."); }
  });
  function toggleChat() {
    const visible=chatPanel.hidden; chatPanel.hidden=!visible;
    $("dlWatchChatToggle").setAttribute("aria-pressed",String(visible));
    $("dlWatchChatToggle").querySelector("b").textContent=visible?"Hide chat overlay":"Show chat overlay";
    $(".dl-watch-chat-launch").textContent=visible?"▤ Hide Watch chat":"▤ Watch chat";
  }
  $("dlWatchChatToggle").addEventListener("click",toggleChat);
  $(".dl-watch-chat-launch").addEventListener("click",toggleChat);
  $("dlWatchTheater").addEventListener("click",()=>{
    const active=overlay.classList.toggle("dl-watch-theater-mode");
    $("dlWatchTheater").textContent=active?"Exit theater mode":"Theater mode";
  });
  $("dlWatchReload").addEventListener("click",()=>{
    const data=user?.uid?findActivity(activityId(user.uid,"shared-video",ownShared)):null;
    if(!data?.videoId){setStatus("Select a Shared Video link first.");return;}
    window.open(youtubeOfficialUrl(data.videoId),"_blank","noopener,noreferrer");
  });
  $("dlWatchClear").addEventListener("click",async()=>{
    const id=user?.uid?activityId(user.uid,"shared-video",ownShared):null,data=id?findActivity(id):null;
    if(!data){setStatus("No selected Shared Video card to remove.");return;}
    if(await removeActivity(id,data)){ownVideoId=null;ownUrl="";}
  });

  renderWatchQueue();
  renderWatchFavorites();
  window.addEventListener("diamond-voice-state",event=>{ voice=event.detail||{}; attachRoom(); });
  onAuthStateChanged(auth,nextUser=>{ user=nextUser; attachFavorites(); if(voice.connected) attachRoom(); });
})();