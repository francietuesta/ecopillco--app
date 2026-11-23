/** The same Leaflet 1.9.4 renderer is used by the web iframe and Android WebView.
 * Only the public, referrer-restricted Google key from .env (plus its Map Tiles session) is passed
 * to this document; no user credentials. User text uses textContent.
 */
export const MAP_DOCUMENT = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
<style>
html,body,#map{height:100%;width:100%;margin:0;background:#E9EFF7;font-family:system-ui,sans-serif}
.leaflet-container{font:12px system-ui,sans-serif}.leaflet-control-attribution{font-size:10px!important}
.eco-icon{background:transparent;border:0}.eco-pin{width:30px;height:30px;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px #0F213740;display:flex;align-items:center;justify-content:center;font-size:19px;color:white;font-weight:700}
.eco-truck{width:38px;height:38px;border-radius:13px}.eco-stop{background:#0F2137}.eco-popup{max-width:210px;white-space:normal;line-height:1.5}
.eco-live .leaflet-top.leaflet-left{display:none}.eco-live .leaflet-bottom{bottom:var(--eco-bottom,16px)}
#notice{position:absolute;bottom:24px;left:10px;right:10px;z-index:1000;background:white;padding:8px 12px;border-radius:10px;font-size:12px;color:#64748B;pointer-events:none}
</style></head><body><div id="map" aria-label="Mapa de rutas en Pillcomarca"></div><div id="notice">Cargando mapa de Pillcomarca…</div>
<script>
(function(){
  function send(type,coordinate){var msg={channel:'ecopillco-map',type:type};if(coordinate)msg.coordinate=coordinate;
    if(window.ReactNativeWebView)window.ReactNativeWebView.postMessage(JSON.stringify(msg));else window.parent.postMessage(msg,'*');}
  window.ecopillcoFailed=function(){document.getElementById('notice').textContent='No se pudo cargar la cartografía. Comprueba tu conexión.';send('error');};
  window.ecopillcoStart=function(){
    if(!window.L){window.ecopillcoFailed();return;}
    var map=L.map('map',{scrollWheelZoom:false}).setView([-9.9615,-76.2442],15);
    var OSM='https://tile.openstreetmap.org/{z}/{x}/{y}.png',OSM_ATTR='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';
    var staticLayer=L.layerGroup().addTo(map), trucks={},fences={},signature='',viewport='',selectable=false,scene=null,selection=null;
    var baseLayer=null,googleLayer=null,googleKey='',googleFailedType='',baseType='roadmap',tileRequest=0,attemptedType='';
    function notice(text){var el=document.getElementById('notice');if(!el)return;el.style.display='block';el.textContent=text;}
    function hideNotice(){var el=document.getElementById('notice');if(el)el.style.display='none';}
    function osmLayer(){
      if(baseLayer)return baseLayer;
      baseLayer=L.tileLayer(OSM,{maxZoom:19,attribution:OSM_ATTR}).addTo(map);
      baseLayer.on('tileerror',function(){notice('Cartografía sin conexión. Las rutas de prueba siguen visibles.');send('tiles');});
      baseLayer.on('load',hideNotice);
      return baseLayer;
    }
    // Google tiles use the official Map Tiles API: a session is created with the key that the host
    // reads from EXPO_PUBLIC_GOOGLE_MAPS_API_KEY (never hardcoded here). OSM stays visible until the
    // first Google tile loads and any failure keeps OSM, so the map is never left blank.
    function satelliteNotice(){
      notice('La vista satélite no está disponible. Mostrando el mapa de calles.');
    }
    function applyTiles(config, type){
      var wanted=type==='satellite'?'satellite':'roadmap';
      if(attemptedType!==wanted){attemptedType=wanted;googleFailedType='';}
      var hasGoogle=!!(config&&config.provider==='google'&&config.apiKey&&config.sessionUrl);
      if(!hasGoogle){
        if(googleLayer){map.removeLayer(googleLayer);googleLayer=null;}
        baseType=wanted;tileRequest++;
        osmLayer();
        if(wanted==='satellite')satelliteNotice();
        return;
      }
      if(googleLayer&&baseType===wanted)return;
      if(googleKey!==config.apiKey){googleKey=config.apiKey;googleFailedType='';}
      if(googleFailedType===wanted){if(!googleLayer)osmLayer();if(wanted==='satellite')satelliteNotice();return;}
      baseType=wanted;
      if(googleLayer){map.removeLayer(googleLayer);googleLayer=null;}
      if(!baseLayer)osmLayer();
      var token=++tileRequest;
      fetch(config.sessionUrl+'?key='+encodeURIComponent(config.apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mapType:wanted,language:'es-419',region:'PE'})})
        .then(function(response){if(!response.ok)throw new Error('session');return response.json();})
        .then(function(data){
          if(token!==tileRequest)return;
          if(!data||typeof data.session!=='string'||!data.session)throw new Error('session');
          var layer=L.tileLayer(config.url+'?session='+encodeURIComponent(data.session)+'&key='+encodeURIComponent(config.apiKey),{maxZoom:22,attribution:config.attribution||''}).addTo(map);
          googleLayer=layer;
          layer.once('tileload',function(){hideNotice();if(baseLayer){map.removeLayer(baseLayer);baseLayer=null;}});
          layer.on('tileerror',function(){
            if(googleLayer!==layer)return;
            map.removeLayer(layer);googleLayer=null;googleFailedType=wanted;
            osmLayer();
            if(wanted==='satellite')satelliteNotice();else notice('Cartografía sin conexión. Las rutas de prueba siguen visibles.');
            send('tiles');
          });
        })
        .catch(function(){
          if(token!==tileRequest)return;
          googleFailedType=wanted;
          osmLayer();
          if(wanted==='satellite')satelliteNotice();else notice('Cartografía sin conexión. Las rutas de prueba siguen visibles.');
          send('tiles');
        });
    }
    osmLayer();
    function xy(p){return[p.latitude,p.longitude];}
    function selectAt(e){
      if(!selectable||!e.latlng)return;
      if(e.originalEvent&&e.originalEvent.ecopillcoSelected)return;
      if(e.originalEvent)e.originalEvent.ecopillcoSelected=true;
      map.closePopup();send('select',{latitude:e.latlng.lat,longitude:e.latlng.lng});
    }
    function popup(title){var node=document.createElement('div');node.className='eco-popup';node.textContent=title;return node;}
    function color(c){return /^#[a-f0-9]{6}$/i.test(c)?c:'#0F62D6';}
    function icon(kind,c){var symbol={critical:'!',recycling:'♻',report:'⚑',selected:'⌖',home:'🏠',user:'📍',truck:'🚛'}[kind]||'●';var size=kind==='truck'?44:36;
      return L.divIcon({className:'eco-icon',html:'<div class="eco-pin '+(kind==='truck'?'eco-truck':'')+'" style="background:'+color(c)+'">'+symbol+'</div>',iconSize:[size,size],iconAnchor:[size/2,size/2]});}
    window.ecopillcoRender=function(next){
      if(!next||!Array.isArray(next.routes)||!Array.isArray(next.markers)||!Array.isArray(next.vehicles))return;
      scene=next;selectable=next.selectable;
      applyTiles(next.tiles,next.mapType);
      var mapElement=document.getElementById('map');
      if(mapElement){mapElement.classList.toggle('eco-live',next.chrome==='full');mapElement.style.setProperty('--eco-bottom',(next.chromeBottomInset||0)+'px');}
      var nextSignature=JSON.stringify([next.routes,next.markers]);
      if(nextSignature!==signature){
        staticLayer.clearLayers();fences={};
        next.routes.forEach(function(route){
          if(route.points.length>1)L.polyline(route.points.map(xy),{color:color(route.color),weight:5,opacity:0.85}).bindPopup(popup(route.name+' · ruta simulada')).on('click',selectAt).addTo(staticLayer);
          if(route.geofence.length>2)fences[route.id]=L.polygon(route.geofence.map(xy),{color:color(route.color),weight:2,dashArray:'6 6',fillOpacity:0.05}).bindPopup(popup('Geocerca de prueba · '+route.sector)).on('click',selectAt).addTo(staticLayer);
          L.circleMarker(xy(route.referenceStop),{radius:6,color:'white',weight:2,fillColor:color(route.color),fillOpacity:1}).bindPopup(popup('Parada de referencia · '+route.name)).on('click',selectAt).addTo(staticLayer);
        });
        next.markers.forEach(function(p){var c=p.kind==='recycling'?'#0F62D6':p.kind==='home'?'#0F62D6':p.kind==='user'?'#0B4CA8':p.kind==='critical'?'#dc2626':'#F28A1E';
          L.marker(xy(p.coordinate),{icon:icon(p.kind,c),title:p.title,alt:p.title}).bindPopup(popup(p.title)).on('click',selectAt).addTo(staticLayer);});
        signature=nextSignature;
      }
      Object.keys(trucks).forEach(function(id){if(!next.vehicles.some(function(v){return v.id===id;})){map.removeLayer(trucks[id]);delete trucks[id];}});
      next.vehicles.forEach(function(v){var c=v.outside?'#dc2626':color(v.color);var title=v.title+' · '+(v.outside?'Fuera de geocerca':v.status.replace('_',' '));
        if(!trucks[v.id]){trucks[v.id]=L.marker(xy(v.coordinate),{icon:icon('truck',c),title:title,alt:title,zIndexOffset:500}).bindPopup(popup(title)).addTo(map);trucks[v.id].ecoColor=c;}
        trucks[v.id].setLatLng(xy(v.coordinate)).setPopupContent(popup(title));
        if(trucks[v.id].ecoColor!==c){trucks[v.id].setIcon(icon('truck',c));trucks[v.id].ecoColor=c;}
        var element=trucks[v.id].getElement();if(element){element.title=title;element.setAttribute('aria-label',title);}
      });
      Object.keys(fences).forEach(function(id){var outside=next.vehicles.some(function(v){return v.routeId===id&&v.outside;});var route=next.routes.find(function(r){return r.id===id;});fences[id].setStyle({color:outside?'#dc2626':color(route.color),fillOpacity:outside?0.13:0.05});});
      if(selection){map.removeLayer(selection);selection=null;}
      if(next.selected)selection=L.marker(xy(next.selected),{icon:icon('selected','#0F2137'),title:'Ubicación elegida'}).addTo(map);
      if(viewport!==next.viewportKey){
        var bounds=[];next.routes.forEach(function(r){r.geofence.forEach(function(p){bounds.push(xy(p));});});
        next.vehicles.forEach(function(v){bounds.push(xy(v.coordinate));});
        if(bounds.length)map.fitBounds(bounds,{padding:[16,16],maxZoom:16});else map.setView([-9.9615,-76.2442],15);
        viewport=next.viewportKey;
      }
    };
    map.on('click',selectAt);
    window.addEventListener('message',function(e){if(e.source!==window.parent)return;var data=e.data;if(!data||data.channel!=='ecopillco-map')return;
      if(data.type==='scene')window.ecopillcoRender(data.scene);
      if(data.type==='focus'&&window.ecopillcoFocus)window.ecopillcoFocus(data.latitude,data.longitude);});
    if(window.ResizeObserver)new ResizeObserver(function(){map.invalidateSize();}).observe(document.getElementById('map'));
    window.ecopillcoRecenter=function(){viewport='';if(scene)window.ecopillcoRender(scene);};
    window.ecopillcoFocus=function(lat,lng){var la=Number(lat),lo=Number(lng);if(!map||!isFinite(la)||!isFinite(lo))return;map.setView([la,lo],17,{animate:true});};
    document.getElementById('notice').style.display='none';send('ready');
  };
})();
</script>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous" onload="window.ecopillcoStart()" onerror="window.ecopillcoFailed()"></script>
</body></html>`;
