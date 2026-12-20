/** The same Leaflet 1.9.4 renderer is used by the web iframe and Android WebView.
 * Only the public, referrer-restricted Google key from .env (plus its Map Tiles session) is passed
 * to this document; no user credentials. User text uses textContent.
 */
const LEAFLET_CDN_CSS = '<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">';
const LEAFLET_CDN_JS = '<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js" integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script>';
// En web los archivos se sirven desde /public/leaflet y se precargan en +html.tsx.
const LEAFLET_LOCAL_CSS = '<link rel="stylesheet" href="/leaflet/leaflet.css">';
const LEAFLET_LOCAL_JS = '<script src="/leaflet/leaflet.js"></script>';
const CLUSTER_CDN_JS = '<script src="https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js"></script>';
const CLUSTER_LOCAL_JS = '<script src="/leaflet/leaflet.markercluster.js"></script>';

const MAP_TEMPLATE = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<link rel="preconnect" href="https://tile.openstreetmap.org" crossorigin>
<link rel="preconnect" href="https://tile.googleapis.com" crossorigin>
<link rel="preconnect" href="https://server.arcgisonline.com" crossorigin>
__LEAFLET_CSS__
<style>
html,body,#map{height:100%;width:100%;margin:0;background:#E9EFF7;font-family:system-ui,sans-serif}
.leaflet-container{font:12px system-ui,sans-serif}.leaflet-control-attribution{font-size:10px!important}
.eco-icon{background:transparent;border:0}.eco-pin{width:30px;height:30px;border:3px solid white;border-radius:50%;box-shadow:0 2px 8px #0F213740;display:flex;align-items:center;justify-content:center;font-size:19px;color:white;font-weight:700}
.eco-house{width:22px;height:22px;border-radius:50%;background:#16A34A;border:2px solid #fff;box-shadow:0 1px 4px #0F213740;display:flex;align-items:center;justify-content:center;font-size:12px;color:#fff}
.eco-cluster{width:40px;height:40px;border-radius:50%;background:#16A34A;border:3px solid #fff;box-shadow:0 2px 8px #0F213740;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;color:#fff}
.eco-cluster-emoji{font-size:12px;line-height:13px}.eco-cluster-count{font-size:11px;line-height:12px;font-weight:800}
.eco-fit-houses a{width:auto!important;height:30px;line-height:30px;padding:0 10px;font-size:11px;font-weight:800;color:#0B4CA8;display:flex!important;align-items:center;justify-content:center;gap:4px;text-decoration:none;white-space:nowrap}
.eco-truck{width:38px;height:38px;border-radius:13px}.eco-stop{background:#0F2137}.eco-popup{max-width:210px;white-space:normal;line-height:1.5}
.leaflet-container.leaflet-grab{cursor:grab}.leaflet-container.leaflet-dragging,.leaflet-container.leaflet-dragging .leaflet-grab{cursor:grabbing}
.eco-live .leaflet-bottom{bottom:var(--eco-bottom,16px)}
.eco-live .leaflet-top.leaflet-left{display:block;top:auto;bottom:calc(var(--eco-bottom,16px) + 50px);left:auto;right:10px;margin:0}
.eco-live .leaflet-top.leaflet-left .leaflet-control{margin:0}
.eco-live .leaflet-control-zoom a{width:42px;height:42px;line-height:40px;font-size:24px;font-weight:800}
#map.eco-drawing .leaflet-top.leaflet-left{display:block}
#notice{position:absolute;bottom:24px;left:10px;right:10px;z-index:1000;background:white;padding:8px 12px;border-radius:10px;font-size:12px;color:#64748B;pointer-events:none}
#map.eco-drawing{cursor:crosshair}
#map.eco-drawing.eco-pan{cursor:grab}
#map.eco-drawing.eco-pan:active{cursor:grabbing}
.eco-vertex{width:16px;height:16px;border-radius:50%;background:#fff;border:3px solid #0F62D6;box-shadow:0 1px 5px #0F213740}
.eco-vertex-start{background:#16A34A;border-color:#065F46}
.eco-vertex-end{background:#DC2626;border-color:#7F1D1D}
</style></head><body><div id="map" aria-label="Mapa de rutas en Pillcomarca"></div><div id="notice">Cargando mapa de Pillcomarca…</div>
<script>
(function(){
  function post(msg){
    if(window.ReactNativeWebView){window.ReactNativeWebView.postMessage(JSON.stringify(msg));return;}
    // En un iframe srcdoc, location.origin es "null" incluso con allow-same-origin.
    // El origen real es el del padre; si no se puede leer, usamos "*" y el panel
    // valida el origen y la ventana emisora antes de aceptar el mensaje.
    var target='*';
    try{var parentOrigin=window.parent&&window.parent.location&&window.parent.location.origin;if(parentOrigin&&parentOrigin!=='null')target=parentOrigin;}catch(e){}
    window.parent.postMessage(msg,target);
  }
  function send(type,coordinate){var msg={channel:'ecopillco-map',type:type};if(coordinate)msg.coordinate=coordinate;post(msg);}
  window.ecopillcoFailed=function(){document.getElementById('notice').textContent='No se pudo cargar la cartografía. Comprueba tu conexión.';send('error');};
  window.ecopillcoStart=function(){
    if(!window.L){window.ecopillcoFailed();return;}
    var map=L.map('map',{scrollWheelZoom:false,preferCanvas:true,maxZoom:18}).setView([-9.9615,-76.2442],15);
    // Arrastrar con el mouse (cursor de mano) siempre disponible en vistas de solo lectura.
    map.dragging.enable();
    var OSM_URL='https://tile.openstreetmap.org/{z}/{x}/{y}.png';
    var ESRI_IMAGERY_URL='https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}';
    var ESRI_IMAGERY_ATTR='Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community';
    var baseUrl=OSM_URL,baseAttr='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>';
    var staticLayer=L.layerGroup().addTo(map), trucks={},fences={},signature='',viewport='',selectable=false,scene=null,selection=null;
    var houseLayer=(typeof L.markerClusterGroup==='function'
      ? L.markerClusterGroup({maxClusterRadius:55,showCoverageOnHover:false,spiderfyOnMaxZoom:true,disableClusteringAtZoom:18,iconCreateFunction:clusterIcon})
      : L.layerGroup()).addTo(map);
    var draftLayer=L.layerGroup().addTo(map),edit=null,editSignature='',stroke=null,draftFit=-1;
    var baseLayer=null,baseKind='',googleLayer=null,googleKey='',googleFailedType='',baseType='roadmap',tileRequest=0,attemptedType='';
    function notice(text){var el=document.getElementById('notice');if(!el)return;el.style.display='block';el.textContent=text;}
    function hideNotice(){var el=document.getElementById('notice');if(el)el.style.display='none';}
    function removeBaseLayer(){
      if(baseLayer){map.removeLayer(baseLayer);baseLayer=null;baseKind='';}
    }
    function osmLayer(){
      if(baseLayer&&baseKind==='roadmap')return baseLayer;
      removeBaseLayer();
      baseKind='roadmap';
      baseLayer=L.tileLayer(baseUrl,{maxZoom:19,attribution:baseAttr}).addTo(map);
      baseLayer.on('tileerror',function(){notice('Cartografía sin conexión. Las rutas de prueba siguen visibles.');send('tiles');});
      baseLayer.on('load',hideNotice);
      return baseLayer;
    }
    // La cartografía base llega como plantilla de teselas desde el host. Por
    // defecto es OpenStreetMap; si se configura, apunta a un proxy propio que
    // guarda cualquier clave en el servidor (nunca en el navegador).
    function satelliteNotice(){
      notice('La vista satélite no está disponible. Mostrando el mapa de calles.');
    }
    function satelliteLayer(){
      if(baseLayer&&baseKind==='satellite')return baseLayer;
      removeBaseLayer();
      baseKind='satellite';
      // Con un proxy propio se pide la variante satélite; si no, se usa la
      // imagen satelital pública de Esri (no requiere clave ni configuración).
      var usingProxy=baseUrl!==OSM_URL;
      var url=usingProxy
        ? baseUrl+(baseUrl.indexOf('?')>=0?'&':'?')+'type=satellite'
        : ESRI_IMAGERY_URL;
      var attribution=usingProxy&&baseAttr?baseAttr:ESRI_IMAGERY_ATTR;
      notice('Cargando vista satélite…');
      // En Pillco Marca Esri solo tiene imagen hasta zoom 17: por encima de ese
      // nivel devuelve teselas grises "Map data not yet available". Con
      // maxNativeZoom Leaflet sigue pidiendo z17 y amplía la imagen al acercar,
      // en lugar de mostrar teselas vacías.
      var layerOptions={maxZoom:19,attribution:attribution};
      if(!usingProxy)layerOptions.maxNativeZoom=17;
      var layer=L.tileLayer(url,layerOptions).addTo(map);
      baseLayer=layer;
      var loaded=false;
      layer.once('tileload',function(){loaded=true;hideNotice();});
      layer.on('load',hideNotice);
      layer.on('tileerror',function(){
        if(baseLayer!==layer||loaded)return;
        removeBaseLayer();
        osmLayer();
        satelliteNotice();
        send('tiles');
      });
      return layer;
    }
    function applyTiles(config, type){
      var wanted=type==='satellite'?'satellite':'roadmap';
      // La URL de teselas puede venir de un proxy propio (sin clave en el navegador).
      if(config&&typeof config.url==='string'&&config.url&&config.url!==baseUrl){
        baseUrl=config.url;baseAttr=config.attribution||'';
        removeBaseLayer();
      }
      if(attemptedType!==wanted){attemptedType=wanted;googleFailedType='';}
      var hasGoogle=!!(config&&config.provider==='google'&&config.apiKey&&config.sessionUrl);
      if(!hasGoogle){
        if(googleLayer){map.removeLayer(googleLayer);googleLayer=null;}
        baseType=wanted;tileRequest++;
        if(wanted==='satellite')satelliteLayer();else osmLayer();
        return;
      }
      if(googleLayer&&baseType===wanted)return;
      if(googleKey!==config.apiKey){googleKey=config.apiKey;googleFailedType='';}
      if(googleFailedType===wanted){
        if(!googleLayer){if(wanted==='satellite')satelliteLayer();else osmLayer();}
        return;
      }
      baseType=wanted;
      if(googleLayer){map.removeLayer(googleLayer);googleLayer=null;}
      // No se pinta OSM mientras se crea la sesión de Google: OSM bloquea estas
      // teselas con 403 y solo generaba el parpadeo de "Access blocked".
      notice('Cargando mapa…');
      var token=++tileRequest;
      fetch(config.sessionUrl+'?key='+encodeURIComponent(config.apiKey),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mapType:wanted,language:'es-419',region:'PE'})})
        .then(function(response){if(!response.ok)throw new Error('session');return response.json();})
        .then(function(data){
          if(token!==tileRequest)return;
          if(!data||typeof data.session!=='string'||!data.session)throw new Error('session');
          // La imagen satelital de Google Tiles no cubre todos los niveles en
          // zonas rurales; ampliamos desde z20 para evitar teselas sin datos.
          var googleOptions={maxZoom:22,attribution:config.attribution||''};
          if(wanted==='satellite')googleOptions.maxNativeZoom=20;
          var layer=L.tileLayer(config.url+'?session='+encodeURIComponent(data.session)+'&key='+encodeURIComponent(config.apiKey),googleOptions).addTo(map);
          googleLayer=layer;
          layer.once('tileload',function(){hideNotice();removeBaseLayer();});
          layer.on('tileerror',function(){
            if(googleLayer!==layer)return;
            map.removeLayer(layer);googleLayer=null;googleFailedType=wanted;
            if(wanted==='satellite')satelliteLayer();else osmLayer();
            send('tiles');
          });
        })
        .catch(function(){
          if(token!==tileRequest)return;
          googleFailedType=wanted;
          if(wanted==='satellite')satelliteLayer();else osmLayer();
          send('tiles');
        });
    }
    function xy(p){return[p.latitude,p.longitude];}
    function selectAt(e){
      if(!selectable||!e.latlng)return;
      if(e.originalEvent&&e.originalEvent.ecopillcoSelected)return;
      if(e.originalEvent)e.originalEvent.ecopillcoSelected=true;
      map.closePopup();send('select',{latitude:e.latlng.lat,longitude:e.latlng.lng});
    }
    function popup(title){var node=document.createElement('div');node.className='eco-popup';node.textContent=title;return node;}
    function color(c){return /^#[a-f0-9]{6}$/i.test(c)?c:'#0F62D6';}
    function icon(kind,c){var symbol={critical:'!',recycling:'♻',segregation:'🏠',report:'⚑',selected:'📍',home:'🏠',user:'📍',truck:'🚛'}[kind]||'●';var size=kind==='truck'?44:36;
      return L.divIcon({className:'eco-icon',html:'<div class="eco-pin '+(kind==='truck'?'eco-truck':'')+'" style="background:'+color(c)+'">'+symbol+'</div>',iconSize:[size,size],iconAnchor:[size/2,size/2]});}
    function houseIcon(){return L.divIcon({className:'eco-icon',html:'<div class="eco-house">🏠</div>',iconSize:[22,22],iconAnchor:[11,11]});}
    function clusterIcon(cluster){var count=cluster.getChildCount();return L.divIcon({className:'eco-icon',html:'<div class="eco-cluster"><span class="eco-cluster-emoji">🏠</span><span class="eco-cluster-count">'+count+'</span></div>',iconSize:[40,40],iconAnchor:[20,20]});}
    /* ---- Editor de trazos: la geometría real vive en React Native ---- */
    function drawIcon(kind){
      var extra=kind==='start'?' eco-vertex-start':kind==='end'?' eco-vertex-end':'';
      return L.divIcon({className:'eco-icon',html:'<div class="eco-vertex'+extra+'"></div>',iconSize:[18,18],iconAnchor:[9,9]});
    }
    function drawEnabled(mode){return !!(edit&&edit.enabled&&edit.mode===mode);}
    function renderDraft(){
      draftLayer.clearLayers();
      if(!edit||!edit.enabled||!Array.isArray(edit.points)||!edit.points.length)return;
      var points=edit.points.map(function(p){return L.latLng(p[0],p[1]);});
      if(points.length>1)L.polyline(points,{color:color(edit.color),weight:5,opacity:.9,lineJoin:'round',lineCap:'round'}).addTo(draftLayer);
      var editable=edit.mode==='edit';
      edit.points.forEach(function(p,index){
        var kind=index===0?'start':index===edit.points.length-1?'end':'vertex';
        var marker=L.marker(L.latLng(p[0],p[1]),{draggable:editable,interactive:editable,icon:drawIcon(kind),zIndexOffset:700,keyboard:false});
        if(editable)marker.on('dragend',function(event){
          var latlng=event.target.getLatLng();
          var next=edit.points.map(function(q,position){return position===index?[latlng.lat,latlng.lng]:q;});
          post({channel:'ecopillco-map',type:'draw',action:'set',points:next});
        });
        marker.addTo(draftLayer);
      });
      if(edit.fitSignal!==draftFit){
        draftFit=edit.fitSignal;
        map.fitBounds(L.latLngBounds(points),{padding:[30,30],maxZoom:18});
      }
    }
    function startStroke(latlng){
      if(!drawEnabled('freehand')||stroke||!latlng)return;
      stroke={points:[[latlng.lat,latlng.lng]]};
      stroke.line=L.polyline(stroke.points,{color:color(edit.color),weight:5,opacity:.95,dashArray:'5 4'}).addTo(map);
    }
    function moveStroke(latlng){
      if(!stroke||!latlng)return;
      var last=stroke.points[stroke.points.length-1];
      if(Math.abs(latlng.lat-last[0])+Math.abs(latlng.lng-last[1])<0.00002)return;
      stroke.points.push([latlng.lat,latlng.lng]);
      stroke.line.addLatLng(latlng);
    }
    function endStroke(){
      if(!stroke)return;
      var points=stroke.points;
      map.removeLayer(stroke.line);
      stroke=null;
      if(points.length>1)post({channel:'ecopillco-map',type:'draw',action:'free',points:points});
    }
    function updateVehicles(vehicles, routes){
      Object.keys(trucks).forEach(function(id){if(!vehicles.some(function(v){return v.id===id;})){map.removeLayer(trucks[id]);delete trucks[id];}});
      vehicles.forEach(function(v){var c=v.outside?'#dc2626':color(v.color);var title=v.title+' · '+(v.outside?'Fuera de geocerca':v.status.replace('_',' '));
        if(!trucks[v.id]){trucks[v.id]=L.marker(xy(v.coordinate),{icon:icon('truck',c),title:title,alt:title,zIndexOffset:500}).bindPopup(popup(title)).addTo(map);trucks[v.id].ecoColor=c;}
        trucks[v.id].setLatLng(xy(v.coordinate)).setPopupContent(popup(title));
        if(trucks[v.id].ecoColor!==c){trucks[v.id].setIcon(icon('truck',c));trucks[v.id].ecoColor=c;}
        var element=trucks[v.id].getElement();if(element){element.title=title;element.setAttribute('aria-label',title);}
      });
      Object.keys(fences).forEach(function(id){var outside=vehicles.some(function(v){return v.routeId===id&&v.outside;});var route=(routes||[]).find(function(r){return r.id===id;});if(route)fences[id].setStyle({color:outside?'#dc2626':color(route.color),fillOpacity:outside?0.13:0.05});});
    }
    window.ecopillcoRender=function(next){
      if(!next||!Array.isArray(next.routes)||!Array.isArray(next.vehicles))return;
      // Los marcadores estáticos (casas del padrón) se envían una sola vez. En
      // las actualizaciones de cada segundo solo viajan rutas y vehículos.
      var previousMarkers=scene&&Array.isArray(scene.markers)?scene.markers:[];
      var hasMarkers=Array.isArray(next.markers);
      var previousMarkersSignature=scene&&typeof scene.markersSignature==='string'?scene.markersSignature:'';
      var markersSignature=hasMarkers?JSON.stringify(next.markers):previousMarkersSignature;
      next.markers=hasMarkers?next.markers:previousMarkers;
      next.markersSignature=markersSignature;
      scene=next;selectable=next.selectable;
      var nextEdit=next.edit||null;
      var nextEditSignature=nextEdit?JSON.stringify(nextEdit):'';
      if(nextEditSignature!==editSignature){
        editSignature=nextEditSignature;edit=nextEdit;
        var drawingElement=document.getElementById('map');
        if(edit&&edit.enabled){
          if(drawingElement){drawingElement.classList.add('eco-drawing');drawingElement.classList.toggle('eco-pan',edit.mode==='pan');}
          if(edit.mode==='edit'||edit.mode==='pan')map.dragging.enable();else map.dragging.disable();
          map.doubleClickZoom.disable();
          map.scrollWheelZoom.enable();
        }else{
          if(drawingElement){drawingElement.classList.remove('eco-drawing');drawingElement.classList.remove('eco-pan');}
          map.dragging.enable();
          map.doubleClickZoom.enable();
          map.scrollWheelZoom.disable();
        }
        renderDraft();
      }
      applyTiles(next.tiles,next.mapType);
      var mapElement=document.getElementById('map');
      if(mapElement){mapElement.classList.toggle('eco-live',next.chrome==='full');mapElement.style.setProperty('--eco-bottom',(next.chromeBottomInset||0)+'px');}
      var nextSignature=JSON.stringify([next.routes,markersSignature,next.showGeofence]);
      if(nextSignature!==signature){
        staticLayer.clearLayers();houseLayer.clearLayers();fences={};
        next.routes.forEach(function(route){
          if(route.points.length>1)L.polyline(route.points.map(xy),{color:color(route.color),weight:5,opacity:0.85}).bindPopup(popup(route.name)).on('click',selectAt).addTo(staticLayer);
          if(next.showGeofence&&route.geofence.length>2)fences[route.id]=L.polygon(route.geofence.map(xy),{color:color(route.color),weight:2,dashArray:'6 6',fillOpacity:0.05}).bindPopup(popup('Geocerca de prueba · '+route.sector)).on('click',selectAt).addTo(staticLayer);
          L.circleMarker(xy(route.referenceStop),{radius:6,color:'white',weight:2,fillColor:color(route.color),fillOpacity:1}).bindPopup(popup('Parada de referencia · '+route.name)).on('click',selectAt).addTo(staticLayer);
        });
        next.markers.forEach(function(p){
          if(p.kind==='segregation'){
            // Las casas se agrupan por zona y se separan al acercar el mapa.
            L.marker(xy(p.coordinate),{icon:houseIcon(),title:p.title,alt:p.title})
              .bindPopup(popup(p.title)).on('click',selectAt).addTo(houseLayer);
            return;
          }
          var c=p.kind==='recycling'?'#0F62D6':p.kind==='home'?'#0F62D6':p.kind==='user'?'#0B4CA8':p.kind==='critical'?'#dc2626':'#F28A1E';
          L.marker(xy(p.coordinate),{icon:icon(p.kind,c),title:p.title,alt:p.title}).bindPopup(popup(p.title)).on('click',selectAt).addTo(staticLayer);
        });
        signature=nextSignature;
      }
      updateVehicles(next.vehicles, next.routes);
      if(selection){map.removeLayer(selection);selection=null;}
      if(next.selected)selection=L.marker(xy(next.selected),{icon:icon('selected','#0F2137'),title:'Ubicación elegida'}).addTo(map);
      if(viewport!==next.viewportKey){
        var bounds=[];next.routes.forEach(function(r){var outline=(next.showGeofence&&r.geofence&&r.geofence.length>2)?r.geofence:r.points;outline.forEach(function(p){bounds.push(xy(p));});});
        next.vehicles.forEach(function(v){bounds.push(xy(v.coordinate));});
        if(edit&&edit.enabled&&Array.isArray(edit.points)){edit.points.forEach(function(p){bounds.push([p[0],p[1]]);});}
        if(bounds.length)map.fitBounds(bounds,{padding:[16,16],maxZoom:16});else map.setView([-9.9615,-76.2442],15);
        viewport=next.viewportKey;
      }
    };
    window.ecopillcoVehicles=function(vehicles){
      if(!Array.isArray(vehicles)||!scene)return;
      scene.vehicles=vehicles;
      updateVehicles(vehicles,Array.isArray(scene.routes)?scene.routes:[]);
    };
    map.on('click',selectAt);
    map.on('click',function(e){
      if(!drawEnabled('click')||!e.latlng)return;
      post({channel:'ecopillco-map',type:'draw',action:'append',points:[[e.latlng.lat,e.latlng.lng]]});
    });
    map.on('mousedown',function(e){startStroke(e.latlng);});
    map.on('mousemove',function(e){if(stroke)moveStroke(e.latlng);});
    map.on('mouseup',endStroke);
    document.addEventListener('mouseup',endStroke);
    var drawingContainer=map.getContainer();
    drawingContainer.addEventListener('touchstart',function(e){
      if(!drawEnabled('freehand')||!e.touches||!e.touches[0])return;
      e.preventDefault();startStroke(map.mouseEventToLatLng(e.touches[0]));
    },{passive:false});
    drawingContainer.addEventListener('touchmove',function(e){
      if(!stroke||!e.touches||!e.touches[0])return;
      e.preventDefault();moveStroke(map.mouseEventToLatLng(e.touches[0]));
    },{passive:false});
    drawingContainer.addEventListener('touchend',function(){endStroke();});
    window.addEventListener('message',function(e){if(e.source!==window.parent)return;var data=e.data;if(!data||data.channel!=='ecopillco-map')return;
      if(data.type==='scene'){clearInterval(readyPing);window.ecopillcoRender(data.scene);}
      if(data.type==='vehicles'&&window.ecopillcoVehicles)window.ecopillcoVehicles(data.vehicles);
      if(data.type==='focus'&&window.ecopillcoFocus)window.ecopillcoFocus(data.latitude,data.longitude);});
    if(window.ResizeObserver)new ResizeObserver(function(){map.invalidateSize();}).observe(document.getElementById('map'));
    window.ecopillcoRecenter=function(){viewport='';if(scene)window.ecopillcoRender(scene);};
    window.ecopillcoFocus=function(lat,lng){var la=Number(lat),lo=Number(lng);if(!map||!isFinite(la)||!isFinite(lo))return;map.setView([la,lo],17,{animate:true});};
    function fitAllHouses(){
      var points=[];
      if(scene&&Array.isArray(scene.markers)){
        scene.markers.forEach(function(p){
          if(p.kind==='segregation'&&p.coordinate)points.push(xy(p.coordinate));
        });
      }
      if(!points.length)return;
      map.fitBounds(L.latLngBounds(points),{padding:[28,28],maxZoom:17});
    }
    var FitHousesControl=L.Control.extend({
      options:{position:'bottomright'},
      onAdd:function(){
        var box=L.DomUtil.create('div','leaflet-bar eco-fit-houses');
        var link=L.DomUtil.create('a','',box);
        link.href='#';
        link.title='Ver todas las casas del padrón';
        link.setAttribute('role','button');
        link.setAttribute('aria-label','Ver todas las casas del padrón');
        link.innerHTML='<span>🏠</span><span>Ver todas</span>';
        L.DomEvent.disableClickPropagation(box);
        L.DomEvent.on(link,'click',function(event){L.DomEvent.stop(event);fitAllHouses();});
        return box;
      }
    });
    map.addControl(new FitHousesControl());
    send('ready');
    // Reintenta el aviso de mapa listo hasta recibir la escena: si el mensaje
    // inicial se pierde mientras carga la página, el mapa igual se dibuja.
    var readyPing=setInterval(function(){send('ready');},400);
    setTimeout(function(){clearInterval(readyPing);},15000);
  };
})();
</script>
__LEAFLET_JS__
__CLUSTER_JS__
<script>window.ecopillcoStart();</script>
</body></html>`;

function mapDocument(assets: 'cdn' | 'local'): string {
  const css = assets === 'local' ? LEAFLET_LOCAL_CSS : LEAFLET_CDN_CSS;
  const js = assets === 'local' ? LEAFLET_LOCAL_JS : LEAFLET_CDN_JS;
  const cluster = assets === 'local' ? CLUSTER_LOCAL_JS : CLUSTER_CDN_JS;
  return MAP_TEMPLATE
    .replace('__LEAFLET_CSS__', css)
    .replace('__LEAFLET_JS__', js)
    .replace('__CLUSTER_JS__', cluster);
}

/** Documento para el WebView nativo: mantiene Leaflet desde el CDN. */
export const MAP_DOCUMENT = mapDocument('cdn');
/** Documento para la web: Leaflet local, sin depender de unpkg.com. */
export const WEB_MAP_DOCUMENT = mapDocument('local');
