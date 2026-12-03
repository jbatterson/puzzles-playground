import{r as n,x as I,R,j as e,v as G,D as A,E as D,F as te,d as _,H as se,t as C,m as L,B as M,I as ne,J as ie,K as re,u as oe,L as B,e as ae,l as le,M as U,S as ce,w as de,i as pe}from"./client-Boh2jiGO.js";import{F as K,M as Y,P as a,D as V,s as q,a as H,t as ue,u as he,v as fe,w as me,S as xe,n as ge,m as be,T as ye,H as Z,i as $}from"./HubDiceStar-CL6fnNIJ.js";import{P as Se}from"./PlaygroundLinksModal-Dn3FiGmH.js";import{I as ve}from"./ProductilesIcon-ZJ3yyTbm.js";import{I as je}from"./SumTilesIcon-Dx_aaLCt.js";import{R as we}from"./RolyPolyIcon-C4wCZNO9.js";import{T as ze}from"./TumblebugIcon-BDU-ApBX.js";import{S as Te}from"./ScuttlebugIcon-gCNcCCo6.js";import"./tumblebugSvg-E87dmFmb.js";function ke(){if(typeof navigator>"u")return!1;const s=navigator.userAgent||"";return!!(/iPad|iPhone|iPod/.test(s)||navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1)}function Ee(){if(typeof window>"u"||typeof navigator>"u"||!ke()||navigator.standalone===!0)return!1;const s=navigator.userAgent||"";return!/CriOS|FxiOS|EdgiOS|OPiOS|OPT\/\d/.test(s)}const Oe={display:"flex",alignItems:"center",gap:"12px",padding:"10px 0",borderBottom:"1px solid rgba(26, 61, 91, 0.12)"},Pe="#6b9b3b",J=s=>({width:"44px",height:"26px",borderRadius:"999px",border:"none",padding:0,cursor:"pointer",background:s?a:H,position:"relative",flexShrink:0,transition:"background 0.2s"}),Ie=s=>({...J(s),background:s?Pe:H}),F=s=>({position:"absolute",top:"3px",left:s?"22px":"3px",width:"20px",height:"20px",borderRadius:"50%",background:"#fff",boxShadow:"0 1px 3px rgba(0,0,0,0.2)",transition:"left 0.2s"}),W={width:"32px",height:"32px",borderRadius:"6px",border:"none",display:"flex",alignItems:"center",justifyContent:"center",transition:"background 0.2s, color 0.2s"};function Ne(s,l){return s?{...W,cursor:"pointer",background:l?a:H,color:l?"#fff":a}:{...W,cursor:"default",background:ue,color:q}}function Ce({show:s,onClose:l,games:m,onSaved:d,onOpenAddToHomeGuide:x}){const[r,b]=n.useState(()=>I()),[w,v]=n.useState(!1),c=n.useCallback(()=>{const o=I();b(o),d?.()},[d]);R.useEffect(()=>{s&&b(I())},[s]),R.useEffect(()=>{v(Ee())},[]);const h=(o,f)=>{D({puzzleOn:{[o]:!!f}}),c()},P=(o,f)=>{const k=!A(o,r)[f];te(o,f,k,r)&&c()},u=r.timerOn!==!1,z=()=>{D({timerOn:!u}),c()};return e.jsxs(K,{show:s,onClose:l,intent:Y.SETTINGS,contentClassName:"suite-settings-shell",children:[e.jsx("h2",{className:"suite-settings-title",style:{margin:"0 0 8px",fontSize:"1.35rem",fontWeight:900,letterSpacing:"0.06em",textAlign:"center",color:a},children:"SETTINGS"}),e.jsxs("div",{style:{marginBottom:"18px"},children:[e.jsx("div",{style:{fontSize:"0.78rem",fontWeight:900,letterSpacing:"0.14em",color:a,marginBottom:"6px"},children:"MY PUZZLES"}),e.jsx("p",{style:{margin:0,fontSize:"0.95rem",lineHeight:1.45,color:"var(--puzzle-ink-soft, #4a5f72)"},children:"Choose which puzzles appear on your dashboard."})]}),e.jsx("div",{style:{margin:"0 -4px",padding:"0 4px"},children:m.map(({key:o,title:f,Icon:T})=>{const g=r.puzzleOn[o]!==!1,k=G(o)?A(o,r):null,N="108px";return e.jsxs("div",{style:Oe,children:[e.jsx("div",{style:{width:"40px",flexShrink:0,display:"flex",alignItems:"center",justifyContent:"center"},"aria-hidden":!0,children:T?e.jsx(T,{size:32}):null}),e.jsx("div",{style:{flex:1,minWidth:0,fontWeight:800,fontSize:"0.95rem",color:a},children:f}),e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:"12px",flexShrink:0},children:[e.jsx("button",{type:"button","aria-label":g?`Turn off ${f}`:`Turn on ${f}`,onClick:()=>h(o,!g),style:J(g),children:e.jsx("span",{style:F(g)})}),k?e.jsx("div",{style:{display:"flex",gap:"6px",width:N,justifyContent:"flex-end"},children:[0,1,2].map(y=>{const t=k[y],i=k.filter(Boolean).length===1&&t,p=g&&!(i&&t),j=g?t?"#fff":void 0:q;return e.jsx("button",{type:"button",disabled:!p,title:["Easy","Medium","Hard"][y],"aria-label":`${["Easy","Medium","Hard"][y]} ${t?"on":"off"}`,onClick:()=>p&&P(o,y),style:{...Ne(g,t),cursor:p?"pointer":"default"},children:e.jsx(V,{count:y+1,size:18,color:j})},y)})}):e.jsx("div",{style:{width:N,flexShrink:0},"aria-hidden":!0})]})]},o)})}),e.jsxs("div",{style:{marginTop:"18px",paddingTop:"18px",borderTop:"1px solid rgba(26, 61, 91, 0.12)",display:"flex",justifyContent:"center",alignItems:"center",gap:"12px",flexWrap:"wrap"},children:[e.jsx("button",{type:"button","aria-label":u?"Turn timer off":"Turn timer on",onClick:z,style:Ie(u),children:e.jsx("span",{style:F(u)})}),e.jsx("i",{className:"fa-solid fa-clock",style:{fontSize:"1.15rem",lineHeight:1,color:a},"aria-hidden":!0}),e.jsx("span",{style:{fontWeight:900,fontSize:"0.72rem",letterSpacing:"0.12em",color:a},children:u?"TIMER ON":"TIMER OFF"})]}),w&&typeof x=="function"?e.jsxs("div",{style:{marginTop:"18px",paddingTop:"18px",borderTop:"1px solid rgba(26, 61, 91, 0.12)"},children:[e.jsx("div",{style:{fontSize:"0.78rem",fontWeight:900,letterSpacing:"0.14em",color:a,marginBottom:"10px"},children:"HOME SCREEN"}),e.jsx("button",{type:"button",onClick:()=>x(),style:{width:"100%",boxSizing:"border-box",padding:"14px 16px",borderRadius:"10px",border:`2px solid ${a}`,background:"#fff",color:a,fontWeight:900,fontSize:"0.88rem",letterSpacing:"0.08em",cursor:"pointer",fontFamily:"inherit"},children:"ADD TO HOME SCREEN"})]}):null]})}const Me="/puzzles-playground/assets/apple-touch-icon-D9KrrZvg.png";function He({show:s,onClose:l}){return e.jsxs(K,{show:s,onClose:l,intent:Y.ADD_TO_HOME_SCREEN,contentClassName:"add-to-home-screen-shell",children:[e.jsx("div",{style:{display:"flex",justifyContent:"center",marginBottom:"18px"},children:e.jsx("img",{src:Me,alt:"BA Puzzles home screen icon preview",width:120,height:120,style:{width:"120px",height:"120px",borderRadius:"26px",boxShadow:"0 2px 12px rgba(26, 61, 91, 0.15), 0 1px 4px rgba(15, 10, 8, 0.08)",display:"block"}})}),e.jsx("p",{style:{margin:"0 0 14px",fontSize:"0.95rem",fontWeight:800,lineHeight:1.45,color:a,textAlign:"center"},children:"To add an app icon to your home screen:"}),e.jsxs("ol",{style:{margin:0,paddingLeft:"1.35rem",fontSize:"0.92rem",lineHeight:1.55,color:he},children:[e.jsxs("li",{style:{marginBottom:"12px"},children:["Find and click ",e.jsx("strong",{style:{color:a},children:"SHARE"})," in the Safari toolbar or menu."]}),e.jsxs("li",{style:{marginBottom:"12px"},children:["Find and click ",e.jsx("strong",{style:{color:a},children:"ADD TO HOME SCREEN"})," in the share menu. It may be tucked away in a"," ",e.jsx("strong",{style:{color:a},children:"VIEW MORE"})," menu."]}),e.jsxs("li",{children:["Click the ",e.jsx("strong",{style:{color:a},children:"ADD"})," button and you can play"," ",e.jsx("strong",{style:{color:a},children:"BA Puzzles"})," just like an app."]})]})]})}function Re({size:s=28,className:l="",bodyFill:m="#ea1e31"}){return e.jsxs("svg",{width:s,height:s,viewBox:"0 0 150 150",className:l,xmlns:"http://www.w3.org/2000/svg",children:[e.jsx("path",{d:"M140.34,80.4h-11.15c-.53-8.15-2.86-15.8-6.62-22.55l12.89-5.95c1.76-.81,2.53-2.91,1.72-4.67h0c-.81-1.76-2.91-2.53-4.67-1.72l-13.79,6.36c-7.41-9.96-18.19-17.24-30.64-20.21l3.24-8.15c3.31-.57,5.75-3.54,5.56-6.98-.2-3.71-3.37-6.55-7.07-6.36-3.71.2-6.55,3.37-6.36,7.08.07,1.38.56,2.63,1.33,3.66l-3.8,9.54c-1.77-.18-3.57-.27-5.39-.27-2.2,0-4.37.15-6.5.41l-3.85-9.68c.77-1.03,1.25-2.28,1.33-3.66.2-3.71-2.65-6.88-6.36-7.08-3.71-.2-6.88,2.65-7.08,6.36-.18,3.44,2.25,6.41,5.56,6.98l3.34,8.4c-12.17,3.16-22.66,10.49-29.87,20.36l-14.67-6.77c-1.76-.81-3.86-.04-4.67,1.72h0c-.81,1.76-.04,3.86,1.72,4.67l13.81,6.37c-3.62,6.65-5.86,14.16-6.38,22.13h-12.31c-1.94,0-3.52,1.58-3.52,3.52h0c0,1.94,1.58,3.52,3.52,3.52h12.31c.54,8.33,2.97,16.14,6.88,23l-14.31,6.6c-1.76.81-2.53,2.91-1.72,4.67s2.91,2.53,4.67,1.72l15.28-7.05c9.81,12.92,25.34,21.27,42.81,21.27s32.67-8.18,42.5-20.87l14.43,6.66c1.76.81,3.86.04,4.67-1.72s.04-3.86-1.72-4.67l-13.39-6.18c4.05-6.97,6.57-14.93,7.12-23.43h11.15c1.94,0,3.52-1.58,3.52-3.52h0c0-1.94-1.58-3.52-3.52-3.52Z"}),e.jsx("path",{fill:m,d:"M106.29,47.34c-8.52,4.24-19.16,6.77-30.71,6.77s-22.19-2.53-30.71-6.77c-10.42,8.76-17.06,21.89-17.06,36.58,0,23.54,17.03,43.09,39.44,47.03l8.33-54.21,8.33,54.21c22.41-3.94,39.44-23.49,39.44-47.03,0-14.68-6.63-27.81-17.06-36.58ZM49.31,108.21c-4.66,0-8.44-3.78-8.44-8.44s3.78-8.44,8.44-8.44,8.44,3.78,8.44,8.44-3.78,8.44-8.44,8.44ZM54.65,74.21c-3.71,0-6.73-3.01-6.73-6.73s3.01-6.73,6.73-6.73,6.73,3.01,6.73,6.73-3.01,6.73-6.73,6.73ZM89.78,67.49c0-3.71,3.01-6.73,6.73-6.73s6.73,3.01,6.73,6.73-3.01,6.73-6.73,6.73-6.73-3.01-6.73-6.73ZM101.85,108.21c-4.66,0-8.44-3.78-8.44-8.44s3.78-8.44,8.44-8.44,8.44,3.78,8.44,8.44-3.78,8.44-8.44,8.44Z"})]})}function Ae({dateKey:s}){const l="/puzzles-playground/",m=fe(s),[d,x]=n.useState(null),r=n.useRef(null),b=n.useRef(null);n.useEffect(()=>()=>{r.current&&clearTimeout(r.current)},[]);const w=n.useCallback(()=>{r.current&&(clearTimeout(r.current),r.current=null),x(null)},[]),v=n.useCallback(async()=>{if(!m)return;const c=me(s,l);if(c)try{await navigator.clipboard.writeText(c),r.current&&clearTimeout(r.current),x({fadeOut:!1}),r.current=setTimeout(()=>{x(h=>h?{...h,fadeOut:!0}:null),r.current=null},xe)}catch{}},[m,s,l]);return e.jsxs("div",{ref:b,className:"game-nav-share-wrap hp-section-share",style:{position:"relative"},children:[e.jsx("button",{type:"button",className:"game-nav-share-btn",disabled:!m,onClick:v,"aria-label":m?"Share all results":"Share all results (no progress yet)",children:e.jsx("i",{className:"fa-solid fa-share-nodes","aria-hidden":"true"})}),d!=null&&e.jsx(ge,{short:!0,fadeOut:d.fadeOut,align:"end",onDismiss:w,onTransitionEnd:c=>{c.target!==c.currentTarget||c.propertyName!=="opacity"||x(h=>h?.fadeOut?null:h)}})]})}const O="/puzzles-playground/",De=365;function _e(s,l){return G(s)?pe(s,l):!1}function Le({gameKey:s,completions:l,perfects:m,moveCounts:d,tierSlots:x,bonusUnlocked:r}){const b=de(s),w=l??[!1,!1,!1],v=m??[!1,!1,!1],c=d??[null,null,null],h=x??[0,1,2],P=r?[...h,M]:h;return e.jsx("div",{style:{display:"flex",gap:"6px",marginTop:"8px"},children:P.map(u=>{const z=w[u],o=v[u],f=c[u]!=null?c[u]:null,T=z?b?o?e.jsx(Z,{}):f!=null?String(Math.min(f,99)):e.jsx($,{}):o?e.jsx(Z,{}):e.jsx($,{}):u===M?"!":e.jsx(V,{count:u+1,size:20});return e.jsx("div",{style:{width:"28px",height:"28px",borderRadius:"6px",background:z?"#6b9b3b":H,color:z?"#fff":a,fontWeight:900,fontSize:"1rem",display:"flex",alignItems:"center",justifyContent:"center",transition:"background 0.2s"},children:T},u)})})}const E=[{key:"sumtiles",href:`${O}puzzlegames/sumtiles/`,Icon:je,title:"Sum Tiles",desc:"Slide tiles so every row and column hits its sum."},{key:"productiles",href:`${O}puzzlegames/productiles/`,Icon:ve,title:"Productiles",desc:"Slide tiles so every row and column hits its product."},{key:"rolypoly",href:`${O}puzzlegames/rolypoly/`,Icon:we,title:"Roly Poly",desc:"Swipe to roll every bug onto a yellow target."},{key:"tumblebug",href:`${O}puzzlegames/tumblebug/`,Icon:ze,title:"Tumblebug",desc:"Push tetrominoes and roll the ball into the hole."},{key:"scuttlebug",href:`${O}puzzlegames/scuttlebug/`,Icon:Te,title:"Scuttlebug",desc:"Push tetrominoes and scuttle the beetle into the hole."},{key:"scurry",href:`${O}puzzlegames/scurry/`,Icon:Re,title:"Scurry",desc:"Place bugs to fill every target square."}];function Ve(){const[s,l]=n.useState(_),m=be(s),[d,x]=n.useState(()=>I()),[r,b]=n.useState(!1),[w,v]=n.useState(!1),c=n.useCallback(()=>x(I()),[]),h=n.useMemo(()=>Object.fromEntries(E.map(t=>{const i=se(t.key,s);if(!C(t.key))return[t.key,i];const p=["1","2"].includes(L(`${t.key}:${s}:${M}`));return[t.key,[...i,p]]})),[s]),P=n.useMemo(()=>Object.fromEntries(E.map(t=>{const i=ne(t.key,s);if(!C(t.key))return[t.key,i];const p=L(`${t.key}:${s}:${M}`)==="2";return[t.key,[...i,p]]})),[s]),u=n.useMemo(()=>Object.fromEntries(E.map(t=>{const i=ie(t.key,s);return C(t.key)?[t.key,[...i,re(t.key,s)]]:[t.key,i]})),[s]),[z,o]=n.useState(0),f=n.useMemo(()=>Object.fromEntries(E.map(t=>[t.key,oe(i=>_e(t.key,i),De)])),[z,d]),T=n.useMemo(()=>E.filter(t=>B(t.key,d)),[d]),g=n.useMemo(()=>E.filter(t=>!B(t.key,d)),[d]),k=n.useMemo(()=>E.map(({key:t,title:i,Icon:p})=>({key:t,title:i,Icon:p})),[]),[N,y]=n.useState(!1);return R.useEffect(()=>{const t=()=>{l(_()),o(S=>S+1)},i=()=>{document.visibilityState==="visible"&&t()},p=S=>{S.persisted&&t()};document.addEventListener("visibilitychange",i),window.addEventListener("pageshow",p);const j=S=>{t(),S.key===ce&&c()};return window.addEventListener("storage",j),()=>{document.removeEventListener("visibilitychange",i),window.removeEventListener("pageshow",p),window.removeEventListener("storage",j)}},[c]),e.jsxs(e.Fragment,{children:[e.jsx("style",{children:`
                @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;900&display=swap');

                :root {
                    --bg: #ffffff;
                    --text: var(--puzzle-ink);
                    --muted: var(--puzzle-ink-muted);
                    --hairline: #e7e7e7;
                    --tile: #f4f4f4;
                    --tileHover: #eeeeee;
                    --shadow: 0 1px 0 rgba(26, 61, 91, 0.06);
                    --hp-card-bg: #f7f8f9;
                    --hp-card-hover: #f1f3f5;
                    --hp-card-shadow: 0 1px 0 rgba(26, 61, 91, 0.04);
                    --hp-card-focus: rgba(26, 61, 91, 0.26);
                    --radius: 10px;
                }

                * { box-sizing: border-box; }

                #root {
                    max-width: none;
                    width: 100%;
                }

                body {
                    margin: 0;
                    background: var(--bg);
                    color: var(--text);
                    font-family: 'Outfit', system-ui, -apple-system, Segoe UI, Roboto, Helvetica, Arial, sans-serif;
                    -webkit-font-smoothing: antialiased;
                }

                .hp-shell {
                    min-height: 100dvh;
                    display: flex;
                    flex-direction: column;
                }

                .hp-page {
                    flex: 1;
                    width: min(95vw, 500px);
                    max-width: min(95vw, 500px);
                    margin: 0 auto;
                    box-sizing: border-box;
                    padding: 18px 20px 48px;
                }

                .hp-intro {
                    display: flex;
                    flex-direction: column;
                    gap: 8px;
                    margin-bottom: 18px;
                }

                .hp-tagline {
                    margin: 0;
                    font-size: 15px;
                    font-weight: 600;
                    line-height: 1.4;
                    color: var(--puzzle-ink-soft);
                    max-width: 52ch;
                }

                .hp-date {
                    font-size: 13px;
                    color: var(--puzzle-ink-muted);
                    letter-spacing: 0.02em;
                }

                .hp-divider {
                    height: 2px;
                    background: var(--puzzle-grid-line);
                    margin: 18px 0;
                }

                .hp-list {
                    display: grid;
                    grid-template-columns: 1fr;
                    gap: 14px;
                }

                a.hp-card {
                    display: flex;
                    gap: 16px;
                    text-decoration: none;
                    color: inherit;
                    padding: 12px;
                    border-radius: var(--radius);
                    background: var(--hp-card-bg);
                    box-shadow: var(--hp-card-shadow);
                    transition: background 140ms ease, transform 140ms ease, box-shadow 140ms ease;
                }

                a.hp-card:hover {
                    background: var(--hp-card-hover);
                    box-shadow: 0 1px 0 rgba(26, 61, 91, 0.055);
                    transform: translateY(-1px);
                }

                a.hp-card:active {
                    transform: translateY(0px);
                    box-shadow: var(--hp-card-shadow);
                }

                .hp-iconTile {
                    width: 96px;
                    height: 96px;
                    border-radius: var(--radius);
                    display: grid;
                    place-items: center;
                    flex: 0 0 auto;
                }

                .hp-meta {
                    min-width: 0;
                    padding-top: 4px;
                }

                .hp-cardTitle {
                    font-size: 16px;
                    font-weight: 900;
                    letter-spacing: 0.1em;
                    text-transform: uppercase;
                    margin-bottom: 6px;
                }

                .hp-desc {
                    font-size: 14px;
                    line-height: 1.35;
                    color: var(--puzzle-ink-soft);
                    max-width: 52ch;
                }

                @media (max-width: 420px) {
                    .hp-iconTile { width: 84px; height: 84px; }
                }

                a.hp-card:focus-visible {
                    outline: 3px solid var(--hp-card-focus);
                    outline-offset: 3px;
                }

                .hp-tiles-section { margin-top: 22px; }
                .hp-section-heading {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 10px;
                    margin-bottom: 10px;
                }
                .hp-section-label {
                    font-size: 0.72rem;
                    font-weight: 900;
                    letter-spacing: 0.12em;
                    color: var(--puzzle-ink-muted);
                    margin-bottom: 10px;
                }
                .hp-section-heading .hp-section-label {
                    margin-bottom: 0;
                }
                .hp-section-share {
                    position: relative;
                    flex-shrink: 0;
                }
                .hp-tile-grid {
                    display: grid;
                    grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
                    gap: 10px;
                }
                a.hp-tile {
                    display: flex;
                    flex-direction: column;
                    align-items: center;
                    justify-content: center;
                    gap: 6px;
                    padding: 10px 6px;
                    border-radius: var(--radius);
                    text-decoration: none;
                    color: inherit;
                    background: var(--tile);
                    box-shadow: var(--shadow);
                    min-height: 88px;
                    transition: background 140ms ease, transform 140ms ease;
                }
                a.hp-tile:hover {
                    background: var(--tileHover);
                    transform: translateY(-1px);
                }
                .hp-tile-title {
                    font-size: 10px;
                    font-weight: 800;
                    letter-spacing: 0.06em;
                    text-align: center;
                    line-height: 1.2;
                    color: var(--puzzle-ink-soft);
                }
            `}),e.jsxs("div",{className:"hp-shell",children:[e.jsx("div",{style:{flexShrink:0,width:"100%"},children:e.jsx(ye,{title:"PUZZLES",showHome:!1,showStats:!1,titleOpensLinks:!0,hubBaLinksMenu:!0,onSettings:()=>b(!0),onCube:()=>y(!0)})}),e.jsxs("main",{className:"hp-page",children:[e.jsxs("header",{className:"hp-intro",children:[e.jsx("p",{className:"hp-tagline",children:"Daily puzzles for the breakfast table, the car ride, or the classroom warm-up."}),e.jsx("div",{className:"hp-date",children:m})]}),e.jsx("div",{className:"hp-divider"}),e.jsxs("div",{className:"hp-section-heading",children:[e.jsx("div",{className:"hp-section-label",children:"MY PUZZLES"}),e.jsx(Ae,{dateKey:s})]}),e.jsx("section",{className:"hp-list",children:T.map(({key:t,href:i,Icon:p,title:j,desc:S})=>{const X=ae(t,d),Q=C(t)&&le(t,s),ee=U(i,h[t],d,s);return e.jsxs("a",{className:"hp-card",href:ee,children:[e.jsx("div",{className:"hp-iconTile",children:e.jsx(p,{size:56})}),e.jsxs("div",{className:"hp-meta",children:[e.jsx("div",{className:"hp-cardTitle",children:j}),e.jsx("div",{className:"hp-desc",children:S}),e.jsxs("div",{style:{display:"flex",alignItems:"center",gap:"10px",flexWrap:"wrap"},children:[e.jsx(Le,{gameKey:t,completions:h[t],perfects:P[t],moveCounts:u[t],tierSlots:X,bonusUnlocked:Q}),f[t]>0&&e.jsxs("span",{style:{fontSize:"14px",color:"var(--muted)",lineHeight:1.35},children:["Streak: ",f[t]]})]})]})]},t)})}),g.length>0?e.jsxs("section",{className:"hp-tiles-section","aria-label":"Other puzzles",children:[e.jsx("div",{className:"hp-section-label",children:"OTHER PUZZLES"}),e.jsx("div",{className:"hp-tile-grid",children:g.map(({key:t,href:i,Icon:p,title:j})=>{const S=U(i,h[t],d,s);return e.jsxs("a",{className:"hp-tile",href:S,children:[e.jsx(p,{size:40}),e.jsx("span",{className:"hp-tile-title",children:j.toUpperCase()})]},t)})})]}):null]})]}),e.jsx(Ce,{show:r,onClose:()=>b(!1),games:k,onSaved:c,onOpenAddToHomeGuide:()=>{b(!1),v(!0)}}),e.jsx(He,{show:w,onClose:()=>v(!1)}),e.jsx(Se,{show:N,onClose:()=>y(!1)})]})}export{Ve as default};
