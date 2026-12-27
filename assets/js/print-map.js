// =====================================================
// CETAK PETA KARTOGRAFI - LAYOUT BIG + TEMATIK KEHUTANAN
// Grid UTM WGS84 + gratikul geografis, skala auto/manual,
// metadata peta, dan validasi sistem referensi.
// =====================================================
(function () {
    'use strict';

    const $id = id => document.getElementById(id);
    const modal = $id('printMapModal');
    if (!modal || !window.map || !window.L) return;

    const titleInput = $id('printMapTitle');
    const subtitleInput = $id('printMapSubtitle');
    const noteInput = $id('printMapNote');
    const dataSourceInput = $id('printDataSource');
    const dataYearInput = $id('printDataYear');
    const paperSize = $id('printPaperSize');
    const orientation = $id('printOrientation');
    const scaleMode = $id('printScaleMode');
    const extentMode = $id('printExtentMode');
    const scaleDenominator = $id('printScaleDenominator');
    const scaleValidation = $id('printScaleValidation');
    const utmZoneSelect = $id('printUtmZone');
    const showLegend = $id('printShowLegend');
    const showScale = $id('printShowScale');
    const showCoordinates = $id('printShowCoordinates');
    const showUtmGrid = $id('printShowUtmGrid');
    const showNorthArrow = $id('printShowNorthArrow');
    const showFilterNote = $id('printShowFilterNote');

    const printTitle = $id('printLayoutTitle');
    const printSubtitle = $id('printLayoutSubtitle');
    const printNote = $id('printLayoutNote');
    const printLegend = $id('printLegend');
    const printLegendItems = $id('printLegendItems');
    const coordinateGrid = $id('printCoordinateGrid');
    const gridSvg = $id('printGridSvg');
    const printScaleBox = $id('printScaleBox');
    const printScaleText = $id('printScaleText');
    const printScaleGraphic = $id('printScaleGraphic');
    const printNorthArrow = $id('printNorthArrow');
    const printInsetMap = $id('printInsetMap');
    const printInsetExtent = $id('printInsetExtent');
    const printInsetKalsel = $id('printInsetKalsel');
    const showInset = $id('printShowInset');
    const footerSource = $id('printFooterSource');
    const printFilterSummary = $id('printFilterSummary');
    const footerMeta = $id('printFooterMeta');

    let originalView = null;
    let originalStyle = null;
    let printPrepared = false;
    let printPageStyle = null;
    let lastValidation = { valid: true, messages: [] };

    const PAPER_MM = { A4: [210, 297], A3: [297, 420] };
    const COLORS = {
        'KSA/KPA': '#AD3FFF', KSA: '#AD3FFF', KPA: '#AD3FFF', HK: '#AD3FFF',
        HL: '#02AD00', HPT: '#8AF200', HP: '#FFFF00', HPK: '#FF5EFF', APL: '#FFFFFF'
    };

    function values(selector) {
        if (typeof window.$ === 'function') {
            const v = window.$(selector).val();
            return Array.isArray(v) ? v.filter(Boolean) : [];
        }
        const el = document.querySelector(selector);
        return el ? Array.from(el.selectedOptions || []).map(o => o.value).filter(Boolean) : [];
    }
    function esc(v) {
        return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({
            '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'
        })[c]);
    }
    function filterText() {
        const p = [];
        const kab = values('#filterKabupaten'), kaw = values('#filterF2025');
        const pbph = values('#filterNama'), ind = values('#filterIndustri');
        if (kab.length) p.push('Kabupaten: ' + kab.join(', '));
        if (kaw.length) p.push('Kawasan: ' + kaw.join(', '));
        if (pbph.length) p.push('PBPH: ' + pbph.join(', '));
        if (ind.length) p.push('Industri: ' + ind.join(', '));
        return p.length ? p.join(' • ') : 'Tampilan seluruh data yang aktif';
    }
    function paperConfig() {
        const pair = PAPER_MM[paperSize.value] || PAPER_MM.A3;
        const w = orientation.value === 'portrait' ? pair[0] : pair[1];
        const h = orientation.value === 'portrait' ? pair[1] : pair[0];
        const margin = paperSize.value === 'A3' ? 10 : 8;
        const header = paperSize.value === 'A3' ? 36 : 30;
        const footer = paperSize.value === 'A3' ? 16 : 13;
        return { paper: paperSize.value, orientation: orientation.value, w, h, margin, header, footer,
            mapW: w - margin * 2, mapH: h - margin - header - footer };
    }
    function applyPaperLayout() {
        const c = paperConfig(), root = document.documentElement.style;
        root.setProperty('--print-page-w', c.w + 'mm');
        root.setProperty('--print-page-h', c.h + 'mm');
        root.setProperty('--print-margin', c.margin + 'mm');
        root.setProperty('--print-header-h', c.header + 'mm');
        root.setProperty('--print-footer-h', c.footer + 'mm');
        root.setProperty('--print-map-w', c.mapW + 'mm');
        root.setProperty('--print-map-h', c.mapH + 'mm');
        root.setProperty('--print-map-left', c.margin + 'mm');
        root.setProperty('--print-map-top', (c.margin + c.header) + 'mm');
        if (printPageStyle) printPageStyle.remove();
        printPageStyle = document.createElement('style');
        printPageStyle.textContent = '@page { size: ' + c.paper + ' ' + c.orientation + '; margin: 0; }';
        document.head.appendChild(printPageStyle);
        return c;
    }
    function activeBounds() {
        let b = null;
        ['kawasanLayer','pbphLayer','paphLayer','kabupatenLayer','uploadedLayer','hotspotSipongiLayer'].forEach(name => {
            const layer = window[name];
            if (!layer || !map.hasLayer(layer) || !layer.getBounds) return;
            try { const x = layer.getBounds(); if (x && x.isValid()) b = b ? b.extend(x) : L.latLngBounds(x); } catch (_) {}
        });
        return b && b.isValid() ? b : map.getBounds();
    }
    function printTargetBounds() {
        // Simpan extent layar sebelum ukuran viewport peta diubah untuk layout cetak.
        return extentMode.value === 'layers' ? activeBounds() : L.latLngBounds(map.getBounds());
    }
    function setPrintViewport(c) {
        const pxPerMm = 96 / 25.4, el = map.getContainer();
        el.style.width = Math.round(c.mapW * pxPerMm) + 'px';
        el.style.height = Math.round(c.mapH * pxPerMm) + 'px';
        map.invalidateSize({ pan: false });
    }
    function utmZone(lon) { return Math.max(1, Math.min(60, Math.floor((lon + 180) / 6) + 1)); }
    function utmCrs(zone, south) {
        return '+proj=utm +zone=' + zone + (south ? ' +south' : '') + ' +datum=WGS84 +units=m +no_defs';
    }
    function selectedZone(centerLon) {
        return utmZoneSelect.value === 'auto' ? utmZone(centerLon) : Number(utmZoneSelect.value);
    }
    function getProjectionInfo() {
        const center = map.getBounds().getCenter();
        const zone = selectedZone(center.lng);
        return { center, zone, south: center.lat < 0, crs: 'WGS 84 / UTM zone ' + zone + (center.lat < 0 ? 'S' : 'N') };
    }
    function validateMap(c) {
        const info = getProjectionInfo(), b = map.getBounds();
        const westZone = utmZone(b.getWest()), eastZone = utmZone(b.getEast());
        const messages = [];
        if (showUtmGrid.checked) {
            if (typeof window.proj4 !== 'function') messages.push('Library PROJ4 tidak tersedia; grid UTM tidak dapat dihitung.');
            if (!Number.isFinite(info.zone) || info.zone < 1 || info.zone > 60) messages.push('Zona UTM harus berada pada rentang 1–60.');
            if (b.getSouth() < -80 || b.getNorth() > 84) messages.push('Sebagian extent berada di luar cakupan lintang UTM standar (-80° s.d. 84°).');
            if (westZone !== eastZone) messages.push('Cakupan peta melintasi zona UTM ' + westZone + '–' + eastZone + '. Matikan grid UTM dan gunakan grid geografis untuk peta regional, atau persempit extent ke satu zona UTM.');
        }
        if (scaleMode.value === 'manual') {
            const n = Number(scaleDenominator.value);
            if (!Number.isFinite(n) || n < 1000 || n > 5000000) messages.push('Penyebut skala manual harus antara 1.000 dan 5.000.000.');
        }
        const valid = messages.length === 0;
        lastValidation = { valid, messages, info };
        if (scaleValidation) {
            scaleValidation.textContent = messages.length ? messages.join(' ') :
                (scaleMode.value === 'manual' ? 'Skala manual valid. Periksa cakupan fitur pada muka peta.' : 'Validasi awal berhasil • ' + info.crs);
            scaleValidation.style.color = valid ? '#42634a' : '#b3261e';
        }
        return lastValidation;
    }
    function fitAtManualScale(c) {
        const n = Number(scaleDenominator.value);
        if (!Number.isFinite(n) || n <= 0) return;
        const center = map.getBounds().getCenter();
        // Leaflet EPSG:3857 resolution at zoom 0, corrected for latitude.
        const zoom = Math.log2((156543.03392804097 * Math.cos(center.lat * Math.PI / 180)) / (n * 0.0002645833333333333));
        if (Number.isFinite(zoom)) {
            // Nonaktifkan snapping sesaat agar skala manual dapat memakai fractional zoom.
            const oldSnap = map.options.zoomSnap;
            map.options.zoomSnap = 0;
            map.setZoom(Math.max(0, Math.min(19, zoom)), { animate: false });
            map.options.zoomSnap = oldSnap;
        }
    }
    function niceDistance(m) {
        // Pilih jarak 1/2/5 x 10^n di bawah target agar batang tidak melebihi lebar kotak.
        if (!Number.isFinite(m) || m <= 0) return 100;
        const power = Math.pow(10, Math.floor(Math.log10(m)));
        const normalized = m / power;
        const factor = normalized >= 5 ? 5 : normalized >= 2 ? 2 : 1;
        return factor * power;
    }
    function fmtDistance(m) { return m >= 1000 ? (m/1000).toLocaleString('id-ID') + ' km' : Math.round(m) + ' m'; }
    function mapWidthGroundMeters() {
        // Jarak geodesik menghindari distorsi satu zona UTM untuk peta regional lintas zona.
        const b = map.getBounds(), center = b.getCenter();
        // Aproksimasi panjang paralel dengan segmen geodesik kecil, bukan satu chord lintas wilayah.
        const segments = 64;
        let total = 0, previous = L.latLng(center.lat, b.getWest());
        for (let i = 1; i <= segments; i++) {
            const lon = b.getWest() + (b.getEast() - b.getWest()) * i / segments;
            const next = L.latLng(center.lat, lon);
            total += previous.distanceTo(next);
            previous = next;
        }
        return total;
    }
    function updateScale(c) {
        const widthM = mapWidthGroundMeters();
        const denom = Math.max(1, Math.round(widthM / (c.mapW / 1000)));
        // Tampilkan skala yang benar-benar dihasilkan viewport, termasuk setelah zoom manual.
        printScaleText.textContent = '1 : ' + denom.toLocaleString('id-ID');
        if (scaleMode.value === 'manual' && Math.abs(denom - Number(scaleDenominator.value)) / Number(scaleDenominator.value) > 0.02) {
            scaleValidation.textContent = 'Skala aktual berbeda lebih dari 2% dari target. Periksa ukuran cetak dan pengaturan zoom browser.';
            scaleValidation.style.color = '#b3261e';
        }
        // Batang skala dibuat sekitar 34 mm agar muat di kotak skala A3/A4.
        // Panjang batang dihitung dari jarak yang sama dengan label, tanpa pemotongan.
        const targetBarMm = 34;
        const distance = niceDistance(widthM * targetBarMm / c.mapW);
        const mm = Math.min(targetBarMm, (distance / widthM) * c.mapW);
        printScaleGraphic.innerHTML = '<div class="print-scale-bar" style="width:' + mm.toFixed(2) + 'mm"><span></span><span></span><span></span><span></span></div><div class="print-scale-labels" style="width:' + mm.toFixed(2) + 'mm"><span>0</span><span>' + fmtDistance(distance/2) + '</span><span>' + fmtDistance(distance) + '</span></div><div class="print-scale-note">Cetak pada ukuran aktual / 100%</div>';
    }
    function normalizeKawasan(k) {
        const key = String(k || '').trim().toUpperCase();
        return ['KSA','KPA','HK'].includes(key) ? 'HK' : key;
    }
    function selectedKawasan() {
        const selected = values('#filterF2025').map(normalizeKawasan).filter(Boolean);
        return selected.length ? [...new Set(selected)] : ['HL','HPT','HP','HPK','HK'];
    }
    function colorFor(k) { const key = normalizeKawasan(k); return COLORS[key] || COLORS[String(k || '').trim().toUpperCase()] || '#FFFFFF'; }
    function buildLegend() {
        const items = selectedKawasan().map(k => '<div class="print-legend-item"><span class="print-legend-swatch legend-color-' + esc(k) + '" style="background:' + colorFor(k) + '"></span><span>' + esc(k) + '</span></div>');
        if (window.pbphLayer && map.hasLayer(window.pbphLayer)) items.push('<div class="print-legend-item"><span class="print-legend-line print-legend-line--pbph"></span><span>PBPH</span></div>');
        if (window.paphLayer && map.hasLayer(window.paphLayer)) items.push('<div class="print-legend-item"><span class="print-legend-line print-legend-line--paph"></span><span>PAPH</span></div>');
        if (window.kabupatenLayer && map.hasLayer(window.kabupatenLayer)) items.push('<div class="print-legend-item"><span class="print-legend-line print-legend-line--kabupaten"></span><span>Batas Kabupaten</span></div>');
        printLegendItems.innerHTML = items.join('');
    }
    function areaSummary() {
        const wanted = new Set(selectedKawasan()), totals = {};
        wanted.forEach(k => totals[k] = 0);
        const selectedKab = new Set(values('#filterKabupaten').map(x => String(x).trim()));
        if (window.dataLuasKab && typeof window.dataLuasKab === 'object') {
            Object.entries(window.dataLuasKab).forEach(([kab,row]) => {
                if (selectedKab.size && !selectedKab.has(kab)) return;
                wanted.forEach(k => totals[k] += Number(row[k]) || 0);
            });
        }
        if (Object.values(totals).every(v => v === 0) && window.kawasanLayer && map.hasLayer(window.kawasanLayer) && window.turf) {
            window.kawasanLayer.eachLayer(layer => {
                const f = layer.feature, k = f && f.properties ? normalizeKawasan(f.properties.F2025 || '') : '';
                if (!wanted.has(k)) return;
                try { totals[k] += window.turf.area(f) / 10000; } catch (_) {}
            });
        }
        const rows = Object.entries(totals).filter(([,v]) => v > 0).map(([k,v]) =>
            '<div class="print-summary-row"><span><i style="background:' + colorFor(k) + '"></i>' + esc(k) + '</span><b>' + v.toLocaleString('id-ID',{maximumFractionDigits:2}) + ' Ha</b></div>');
        printFilterSummary.innerHTML = '<div class="print-summary-title">INFORMASI PETA</div><div class="print-summary-filter">' + esc(filterText()) + '</div>' +
            (rows.length ? rows.join('') : '<div class="print-summary-empty">Data luas tidak tersedia untuk filter aktif.</div>');
    }

    function svgEl(name, attrs) {
        const el = document.createElementNS('http://www.w3.org/2000/svg', name);
        Object.keys(attrs || {}).forEach(k => el.setAttribute(k, attrs[k]));
        return el;
    }
    function gridInterval(span, candidates) {
        const target = span / 4;
        return candidates.reduce((a,b) => Math.abs(b-target) < Math.abs(a-target) ? b : a, candidates[0]);
    }
    function adaptiveStep(span, kind) {
        const target = span / 4;
        const base = kind === 'utm' ? [100,200,500,1000,2000,5000,10000,20000,50000,100000,200000,500000,1000000] :
            [0.01,0.02,0.05,0.1,0.2,0.5,1,2,5,10,20];
        return gridInterval(span, base);
    }
    function pointXY(lat, lon) {
        const p = map.latLngToContainerPoint([lat,lon]);
        return [p.x, p.y];
    }
    function addGridLabel(text, x, y, cls) {
        const edge = cls === 'top' || cls === 'bottom' ? 'x' : 'y';
        const px = edge === 'x' ? x : y;
        const minGap = (cls === 'top' || cls === 'bottom' ? 24 : 20) * 96 / 25.4;
        const previous = Array.from(coordinateGrid.querySelectorAll('.print-grid-label.' + cls));
        if (previous.some(el => Math.abs(Number.parseFloat(edge === 'x' ? el.style.left : el.style.top) - px) < minGap)) return;
        const el = document.createElement('span');
        el.className = 'print-grid-label ' + cls;
        el.textContent = text;
        const inset = 4 * 96 / 25.4;
        el.style.left = (cls === 'right' ? x - inset : cls === 'left' ? inset : Math.max(18, Math.min(coordinateGrid.clientWidth - 18, x))) + 'px';
        el.style.top = (cls === 'top' ? inset : cls === 'bottom' ? coordinateGrid.clientHeight - inset : Math.max(10, Math.min(coordinateGrid.clientHeight - 10, y))) + 'px';
        coordinateGrid.appendChild(el);
    }
    function drawGraticule(width, height, b) {
        const lonSpan = b.getEast()-b.getWest(), latSpan = b.getNorth()-b.getSouth();
        const lonStep = adaptiveStep(lonSpan, 'geo');
        const latStep = adaptiveStep(latSpan, 'geo');
        const startLon = Math.ceil(b.getWest()/lonStep)*lonStep;
        for(let lon=startLon;lon<=b.getEast();lon+=lonStep){
            let d=''; for(let i=0;i<=30;i++){const lat=b.getSouth()+latSpan*i/30;const [x,y]=pointXY(lat,lon);d+=(i?' L ':'M ')+x+' '+y;}
            gridSvg.appendChild(svgEl('path',{d,class:'print-grid-line print-grid-geographic'}));
            const x=pointXY(b.getNorth(),lon)[0];
            addGridLabel(Math.abs(lon).toFixed(3)+'° '+(lon < 0 ? 'BB' : 'BT'),x,2,'top');
        }
        const startLat=Math.ceil(b.getSouth()/latStep)*latStep;
        for(let lat=startLat;lat<=b.getNorth();lat+=latStep){
            let d=''; for(let i=0;i<=30;i++){const lon=b.getWest()+lonSpan*i/30;const [x,y]=pointXY(lat,lon);d+=(i?' L ':'M ')+x+' '+y;}
            gridSvg.appendChild(svgEl('path',{d,class:'print-grid-line print-grid-geographic'}));
            const y=pointXY(lat,b.getWest())[1];
            addGridLabel(Math.abs(lat).toFixed(3)+'° '+(lat<0?'LS':'LU'),width-2,y,'right');
        }
    }
    function drawUtmGrid(width,height,b,info) {
        if(typeof window.proj4!=='function') return;
        const crs=utmCrs(info.zone,info.south);
        const corners=[[b.getWest(),b.getSouth()],[b.getWest(),b.getNorth()],[b.getEast(),b.getSouth()],[b.getEast(),b.getNorth()]]
            .map(ll=>proj4('EPSG:4326',crs,ll));
        const xs=corners.map(p=>p[0]), ys=corners.map(p=>p[1]);
        const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
        const step=adaptiveStep(Math.max(maxX-minX,maxY-minY),'utm');
        const xStart=Math.ceil(minX/step)*step, yStart=Math.ceil(minY/step)*step;
        for(let x=xStart;x<=maxX;x+=step){
            let d='';
            for(let i=0;i<=40;i++){
                const y=minY+(maxY-minY)*i/40, ll=proj4(crs,'EPSG:4326',[x,y]), [px,py]=pointXY(ll[1],ll[0]);
                d+=(i?' L ':'M ')+px+' '+py;
            }
            gridSvg.appendChild(svgEl('path',{d,class:'print-grid-line print-grid-utm'}));
            const ll=proj4(crs,'EPSG:4326',[x,(minY+maxY)/2]), p=pointXY(ll[1],ll[0]);
            addGridLabel('E '+Math.round(x).toLocaleString('id-ID'),p[0],height-2,'bottom');
        }
        for(let y=yStart;y<=maxY;y+=step){
            let d='';
            for(let i=0;i<=40;i++){
                const x=minX+(maxX-minX)*i/40, ll=proj4(crs,'EPSG:4326',[x,y]), [px,py]=pointXY(ll[1],ll[0]);
                d+=(i?' L ':'M ')+px+' '+py;
            }
            gridSvg.appendChild(svgEl('path',{d,class:'print-grid-line print-grid-utm'}));
            const ll=proj4(crs,'EPSG:4326',[(minX+maxX)/2,y]), p=pointXY(ll[1],ll[0]);
            addGridLabel('N '+Math.round(y).toLocaleString('id-ID'),2,p[1],'left');
        }
    }
    function createCoordinateGrid(c) {
        coordinateGrid.innerHTML='';
        gridSvg.replaceChildren();
        coordinateGrid.appendChild(gridSvg);
        if(!showCoordinates.checked && !showUtmGrid.checked) return;
        const rect=map.getContainer().getBoundingClientRect(), width=rect.width, height=rect.height;
        gridSvg.setAttribute('viewBox','0 0 '+width+' '+height);
        gridSvg.setAttribute('width',width); gridSvg.setAttribute('height',height);
        const b=map.getBounds(), info=getProjectionInfo();
        if(showCoordinates.checked) drawGraticule(width,height,b);
        if(showUtmGrid.checked) drawUtmGrid(width,height,b,info);
    }
    function updateFooterMeta() {
        const info=getProjectionInfo();
        const b=map.getBounds(), crosses=utmZone(b.getWest())!==utmZone(b.getEast());
        const epsg=(info.south?'327':'326')+String(info.zone).padStart(2,'0');
        const crs=showUtmGrid.checked && !crosses ? info.crs+' (EPSG:'+epsg+')' : 'Grid geografis WGS 84 (EPSG:4326)';
        footerMeta.textContent=crs+' • Basemap Web Mercator (EPSG:3857) • Dicetak: '+new Date().toLocaleDateString('id-ID');
        footerSource.textContent='Sumber: '+(dataSourceInput.value.trim()||'Tidak dicantumkan')+' • Tahun data: '+(dataYearInput.value.trim()||'Tidak dicantumkan');
    }
    function updateInsetMap() {
        if (!printInsetMap || !showInset) return;
        printInsetMap.hidden = !showInset.checked;
        if (!showInset.checked) return;
        const b = map.getBounds();
        const x = lon => 12 + ((lon - 95) / 46) * 196;
        const y = lat => 14 + ((6 - lat) / 17) * 82;
        const west = Math.max(95, Math.min(141, b.getWest()));
        const east = Math.max(95, Math.min(141, b.getEast()));
        const north = Math.max(-11, Math.min(6, b.getNorth()));
        const south = Math.max(-11, Math.min(6, b.getSouth()));
        const left = x(west), right = x(east), top = y(north), bottom = y(south);
        printInsetExtent.setAttribute('x', left.toFixed(1));
        printInsetExtent.setAttribute('y', top.toFixed(1));
        printInsetExtent.setAttribute('width', Math.max(2, right-left).toFixed(1));
        printInsetExtent.setAttribute('height', Math.max(2, bottom-top).toFixed(1));
        printInsetKalsel.setAttribute('cx', x(115.5).toFixed(1));
        printInsetKalsel.setAttribute('cy', y(-3.2).toFixed(1));
    }
    function updateLayout() {
        const c=applyPaperLayout();
        printTitle.textContent=(titleInput.value.trim()||'PETA INFORMASI SPASIAL').toUpperCase();
        printSubtitle.textContent=subtitleInput.value.trim()||'BALAI PENGELOLAAN HUTAN LESTARI WILAYAH XI BANJARBARU';
        printNote.textContent=noteInput.value.trim()||filterText();
        printLegend.hidden=!showLegend.checked;
        printScaleBox.hidden=!showScale.checked;
        coordinateGrid.hidden=!(showCoordinates.checked||showUtmGrid.checked);
        printNorthArrow.hidden=!showNorthArrow.checked;
        printFilterSummary.hidden=!showFilterNote.checked;
        updateInsetMap();
        document.querySelector('.print-page-info').style.display='none';
        scaleDenominator.disabled=scaleMode.value!=='manual';
        buildLegend(); areaSummary(); updateScale(c); updateFooterMeta();
        createCoordinateGrid(c); validateMap(c);
    }
    function populateUtmZones() {
        if(utmZoneSelect.options.length>1) return;
        for(let z=1;z<=60;z++){const o=document.createElement('option');o.value=String(z);o.textContent='Zona '+z;utmZoneSelect.appendChild(o);}
    }
    function preparePrint() {
        if(printPrepared) return true;
        originalView={center:map.getCenter(),zoom:map.getZoom()};
        originalStyle=map.getContainer().getAttribute('style');
        const targetBounds=printTargetBounds();
        const c=applyPaperLayout();
        setPrintViewport(c);
        // Kedua mode memakai fit-to-page terhadap extent terpilih agar framing sesuai bidang cetak.
        map.fitBounds(targetBounds,{padding:[Math.round(map.getSize().x*.035),Math.round(map.getSize().y*.035)],animate:false,maxZoom:16});
        if(scaleMode.value==='manual') fitAtManualScale(c);
        map.invalidateSize({pan:false});
        updateLayout();
        const validation=validateMap(c);
        if(!validation.valid){restore();window.alert('Peta belum dapat dicetak:\n• '+validation.messages.join('\n• '));return false;}
        printPrepared=true;
        return true;
    }
    function restore() {
        const el=map.getContainer();
        if(originalStyle===null) el.removeAttribute('style'); else if(originalStyle!==null) el.setAttribute('style',originalStyle);
        map.invalidateSize({pan:false});
        if(originalView) map.setView(originalView.center,originalView.zoom,{animate:false});
        originalView=null; originalStyle=null; printPrepared=false;
    }
    function openModal(){if(typeof window.openMapLayoutStudio==='function'){window.openMapLayoutStudio();return;}window.alert('Map Layout Studio belum siap. Silakan muat ulang halaman.');}
    function closeModal(){modal.hidden=true;}
    function printMap(){
        closeModal();
        if(!preparePrint()) return;
        setTimeout(()=>window.print(),650);
    }

    window.openPrintMapModal=openModal;
    window.closePrintMapModal=closeModal;
    window.printMapPdf=printMap;
    $id('btnOpenPrintMap').addEventListener('click',openModal);
    $id('btnClosePrintMap').addEventListener('click',closeModal);
    $id('btnCancelPrintMap').addEventListener('click',closeModal);
    $id('btnPrintMap').addEventListener('click',printMap);
    modal.addEventListener('click',e=>{if(e.target===modal)closeModal();});
    [titleInput,subtitleInput,noteInput,dataSourceInput,dataYearInput,paperSize,orientation,extentMode,scaleMode,scaleDenominator,utmZoneSelect,
        showLegend,showScale,showCoordinates,showUtmGrid,showNorthArrow,showInset,showFilterNote]
        .forEach(el=>el.addEventListener('change',updateLayout));
    scaleMode.addEventListener('change',()=>{scaleDenominator.disabled=scaleMode.value!=='manual';updateLayout();});
    window.addEventListener('beforeprint',()=>{if(!printPrepared)preparePrint();});
    window.addEventListener('afterprint',()=>setTimeout(restore,250));
})();
