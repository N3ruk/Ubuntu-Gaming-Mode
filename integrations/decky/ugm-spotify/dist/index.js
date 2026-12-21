const name = 'UGM Spotify';
const loader = window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit;
let api;
try { api = loader.connect(2, name); } catch { api = loader.connect(1, name); }
const status = api.callable('spotify_status');
const open = api.callable('spotify_open');
const close = api.callable('spotify_close');
const playback = api.callable('spotify_playback');
const shuffle = api.callable('spotify_shuffle');
const volume = api.callable('spotify_volume');
const h = SP_JSX.jsx;
const row = (key, children) => h(DFL.PanelSectionRow, {children}, key);
function Panel() {
  const [state, set] = SP_REACT.useState(null);
  const [message, say] = SP_REACT.useState('');
  const [busy, setBusy] = SP_REACT.useState(false);
  const lock = SP_REACT.useRef(false);
  const revision = SP_REACT.useRef(0);
  SP_REACT.useEffect(() => {
    let live = true;
    let polling = false;
    const poll = async () => {
      if (lock.current || polling) return;
      polling = true;
      const request = revision.current;
      const isCurrent = () => live && request === revision.current;
      try { const s = await status(); if (isCurrent()) set(s); }
      catch { if (isCurrent()) set({failed:true}); }
      finally { polling = false; }
    };
    void poll();
    const t = setInterval(poll, 2000);
    return () => { live = false; clearInterval(t); };
  }, []);
  async function run(call, pending, preview) {
    if (lock.current) return;
    lock.current = true;
    ++revision.current;
    setBusy(true); say(pending);
    if (preview) set({...state,...preview});
    try {
      const result = await call();
      if (!result.ok && preview) set(state);
      say(result.ok ? '' : result.reason === 'unavailable' ? 'Spotify no permite esta acción ahora.' :
        result.reason === 'unconfirmed' ? 'Spotify no confirmó el cambio.' : 'Spotify no respondió a la orden.');
      try { set(await status()); }
      catch { /* The next poll reconciles the last known state. */ }
    } catch { if (preview) set(state); say('No se pudo contactar con Spotify.'); }
    finally { lock.current = false; setBusy(false); }
  }
  const button = (key,label,call,disabled,pending='',preview=null) => row(key,h(DFL.ButtonItem,{
    disabled:busy || disabled,onClick:() => run(call,pending,preview),children:label}));
  const running = Boolean(state?.running);
  return h(DFL.PanelSection,{title:'Spotify',children:[
    row('state',h('div',{role:'status',children:!state ? 'Comprobando Spotify…' : state.failed ?
      'No se pudo comprobar Spotify.' : !state.installed ? 'Spotify no detectado.' :
      running ? 'Spotify conectado' : 'Spotify instalado, no iniciado'})),
    button('power',running ? 'Cerrar Spotify' : 'Iniciar Spotify',running ? close : open,
      !state?.installed,running ? 'Cerrando Spotify…' : 'Iniciando Spotify…'),
    button('playback',state?.playing === true ? 'Pausar' : 'Reproducir',
      () => playback(state?.playing ? 'pause' : 'play'),!running || typeof state?.playing !== 'boolean',
      '',{playing:!state?.playing}),
    button('previous','Canción anterior',() => playback('previous'),!running || !state?.can_previous),
    button('next','Siguiente canción',() => playback('next'),!running || !state?.can_next),
    button('shuffle',state?.shuffle === true ? 'Desactivar aleatorio' : 'Activar aleatorio',
      () => shuffle(!state?.shuffle),!running || typeof state?.shuffle !== 'boolean','',{shuffle:!state?.shuffle}),
    row('level',h('div',{children:Number.isInteger(state?.volume) ? 'Volumen de Spotify: '+state.volume+' %' : 'Volumen de Spotify'})),
    button('up','Subir volumen',() => volume(5),!Number.isInteger(state?.volume)),
    button('down','Bajar volumen',() => volume(-5),!Number.isInteger(state?.volume)),
    row('help',h('div',{children:'Para elegir música, abre Spotify en el móvil con la misma cuenta y en la misma red. En Dispositivos disponibles, selecciona este equipo.'})),
    row('message',h('div',{role:'status',children:message}))
  ]});
}
export default () => ({name,titleView:h('div',{children:name}),content:h(Panel,{}),icon:h('span',{'aria-hidden':true,children:'♫'})});
