// Equipment wiki module. EquipmentKey is the stable route/reference key; localisation controls display text.
wiki.equipments = [];
wiki.equipmentLocalisation = new Map();
wiki.equipmentsReady = false;

const baseHandleHashRouteForEquipments = handleHashRoute;
const baseLoadViewForEquipments = loadView;
window.removeEventListener('hashchange', baseHandleHashRouteForEquipments);

function equipmentLocaleRow(key) {
    return wiki.equipmentLocalisation.get(key) || {};
}

function equipmentText(key) {
    const row = equipmentLocaleRow(key).Name || {};
    return row[wiki.locale] || row.en || key;
}

function equipmentDescription(key) {
    const row = equipmentLocaleRow(key).Description || {};
    return row[wiki.locale] || row.en || '';
}

function equipmentByKey(key) {
    return wiki.equipments.find(equipment => equipment.EquipmentKey === key);
}

function renderEquipmentImage(equipment, name, detail = false) {
    const key = equipment.SpriteKey || equipment.EquipmentKey;
    const sizeClass = detail ? 'entity-image-detail' : 'entity-image-list';
    const loading = detail ? 'eager' : 'lazy';
    return `<div class="entity-image-slot ${sizeClass}"><img src="equipmentsprite/${encodeURIComponent(key)}.png" alt="${escapeHtml(name)}" loading="${loading}" decoding="async" onerror="this.style.display='none'"></div>`;
}

function equipmentReferenceLink(key) {
    if (!key) return '';
    const equipment = equipmentByKey(key);
    if (!equipment) return `<span>${escapeHtml(key)}</span>`;
    return `<span class="link equipment-link" data-equipment-key="${escapeHtml(key)}" onclick="event.stopPropagation(); loadEquipmentDetail(this.dataset.equipmentKey)">${escapeHtml(equipmentText(key))}</span>`;
}

// Upgrade Monster equipment loot references to real Equipment routes.
const baseFutureReferenceLinkForEquipments = futureReferenceLink;
futureReferenceLink = function (type, key) {
    if (type === 'equipment') return equipmentReferenceLink(key);
    return baseFutureReferenceLinkForEquipments(type, key);
};

function readableEquipmentValue(value) {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'string') return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
    return String(value);
}

function renderEquipmentUnit(unit) {
    const { Action: action, Value: value, Amount: amount } = unit;
    const stat = ui(value, readableEquipmentValue(value));
    const format = skillStatementFormat;
    let line;
    if (action === 'Set') line = format('SetTravelLevelX', stat, amount);
    else if (action === 'Immune') line = format('ImmuneX', stat, skillDescriptionText('TargetOwn'));
    else if (['Increase', 'Decrease', 'Buff', 'Debuff'].includes(action)) {
        let label = stat;
        let increase = action === 'Increase' || action === 'Buff';
        if (value === 'Monster' || value === 'Trap') label = format('XEncounterRate', stat);
        else if (value === 'FindRate') label = skillDescriptionText('LootDropRate');
        else if (value === 'MovementSpeed') {
            label = skillDescriptionText('TravelingTime');
            increase = !increase;
        } else if (value === 'Coin' || value === 'Experience') {
            label = format('XGained', value === 'Experience' ? skillDescriptionText('MonsterExperience') : stat);
        }
        // Preserve the equipment source magnitude rather than assuming a unit.
        line = format(increase ? 'IncreaseNoTargetX' : 'DecreaseNoTargetX', label, amount, '');
    } else line = [ui(action, readableEquipmentValue(action)), stat, amount].filter(v => v != null && v !== '').join(' · ');
    return line ? `<div class="equipment-unit-line">${escapeHtml(line)}</div>` : '';
}

function renderEquipmentDescription(equipment) {
    const description = equipmentDescription(equipment.EquipmentKey);
    const units = Array.isArray(equipment.Units) ? equipment.Units.map(renderEquipmentUnit).filter(Boolean).join('') : '';
    return `<div class="card detail-section equipment-description-card"><h2>${escapeHtml(ui('description', 'Description'))}</h2>${description ? `<p class="equipment-description-text">${escapeHtml(description)}</p>` : ''}${units ? `<div class="equipment-unit-list">${units}</div>` : ''}</div>`;
}

function equipmentCraftReference(key) {
    if (equipmentByKey(key)) return equipmentReferenceLink(key);
    if (typeof itemByKey === 'function' && itemByKey(key)) return itemReferenceLink(key);
    return `<span class="equipment-unresolved-ref">${escapeHtml(key)}</span>`;
}

function equipmentRecipePart(key, quantity) {
    const amount = Number(quantity);
    const quantityText = Number.isFinite(amount) && amount > 1 ? `<span class="equipment-craft-quantity"> ×${escapeHtml(amount)}</span>` : '';
    return `${equipmentCraftReference(key)}${quantityText}`;
}

function renderEquipmentRecipeLine(materials, resultKey) {
    const ingredients = materials.map(material => equipmentRecipePart(material.Key, material.Quantity)).join('<span class="equipment-recipe-plus"> + </span>');
    return `<div class="equipment-craft-row equipment-recipe-line">${ingredients}<span class="equipment-recipe-arrow"> → </span>${equipmentReferenceLink(resultKey)}</div>`;
}

function renderEquipmentCraftedFrom(equipment) {
    const materials = Array.isArray(equipment.CraftMaterials) ? equipment.CraftMaterials : [];
    const content = materials.length
        ? renderEquipmentRecipeLine(materials, equipment.EquipmentKey)
        : `<div class="equipment-none">${escapeHtml(ui('none', 'None'))}</div>`;
    return `<div class="card detail-section"><h2>${escapeHtml(ui('craftedFrom', 'Crafted From'))}</h2><div class="equipment-craft-list">${content}</div></div>`;
}

function craftsIntoForEquipment(equipmentKey) {
    const results = [];
    wiki.equipments.forEach(candidate => {
        const materials = Array.isArray(candidate.CraftMaterials) ? candidate.CraftMaterials : [];
        if (materials.some(material => material.Key === equipmentKey)) {
            results.push({ EquipmentKey: candidate.EquipmentKey, Materials: materials });
        }
    });
    return results;
}

function renderEquipmentCraftsInto(equipment) {
    const results = craftsIntoForEquipment(equipment.EquipmentKey);
    const content = results.length
        ? results.map(result => renderEquipmentRecipeLine(result.Materials, result.EquipmentKey)).join('')
        : `<div class="equipment-none">${escapeHtml(ui('none', 'None'))}</div>`;
    return `<div class="card detail-section"><h2>${escapeHtml(ui('craftsInto', 'Crafts Into'))}</h2><div class="equipment-craft-list">${content}</div></div>`;
}

function equipmentSearchText(equipment) {
    return [equipment.EquipmentKey, equipmentText(equipment.EquipmentKey), equipmentDescription(equipment.EquipmentKey), equipment.Rarity, ui('Rarity' + equipment.Rarity), equipment.Type, ui(equipment.Type), equipment.MerchantCraftType, ui(equipment.MerchantCraftType), equipment.Element, ui(equipment.Element || 'None'), equipment.Price,
        ...(equipment.CraftMaterials || []).map(material => material.Key),
        ...(equipment.Units || []).flatMap(unit => [unit.Action, unit.Value, ui(unit.Value), unit.Amount])
    ].filter(value => value !== undefined && value !== null).join(' ').toLowerCase();
}

function renderEquipments() {
    const cards = wiki.equipments.map(equipment => {
        const key = equipment.EquipmentKey;
        const name = equipmentText(key);
        const previewInfo = [
            infoRow(ui('equipment', 'Equipment'), escapeHtml(name), 'entity-primary-row'),
            infoRow(ui('rarity', 'Rarity'), escapeHtml(ui('Rarity' + equipment.Rarity, equipment.Rarity || ''))),
            infoRow(ui('type', 'Type'), escapeHtml(ui(equipment.Type, readableEquipmentValue(equipment.Type)))),
            infoRow(ui('element', 'Element'), escapeHtml(ui(equipment.Element || 'None', equipment.Element || 'None')))
        ].join('');
        return `<article class="card equipment-card entity-list-card" data-key="${escapeHtml(key)}" data-search="${escapeHtml(equipmentSearchText(equipment))}" onclick="loadEquipmentDetail(this.dataset.key)">${renderEquipmentImage(equipment, name)}<div class="info-list list-info">${previewInfo}</div></article>`;
    }).join('');
    return `<div class="header-card"><h1>${escapeHtml(ui('equipments', 'Equipment'))}</h1><p><strong>${wiki.equipments.length} ${escapeHtml(ui('entries', 'entries'))}</strong></p><input type="text" id="searchInput" class="search-input" placeholder="${escapeHtml(ui('search', 'Search...'))}" aria-label="${escapeHtml(ui('search', 'Search...'))}"></div><div class="grid" id="equipmentGrid">${cards}</div>`;
}

function loadEquipmentDetail(key, fromRoute = false) {
    const equipment = equipmentByKey(key);
    if (!equipment) return;
    if (!fromRoute && navigateHash('equipments', key)) return;

    const name = equipmentText(key);
    const basicInfo = [
        infoRow(ui('equipment', 'Equipment'), escapeHtml(name)),
        infoRow(ui('rarity', 'Rarity'), escapeHtml(ui('Rarity' + equipment.Rarity, equipment.Rarity || ''))),
        infoRow(ui('type', 'Type'), escapeHtml(ui(equipment.Type, readableEquipmentValue(equipment.Type)))),
        infoRow(ui('element', 'Element'), escapeHtml(ui(equipment.Element || 'None', equipment.Element || 'None'))),
        infoRow(ui('price', 'Price'), escapeHtml(equipment.Price ?? ''))
    ].join('');

    setActiveView('Equipments');
    document.getElementById('content').innerHTML = `<button class="back-btn" onclick="loadView('Equipments')">← ${escapeHtml(ui('back', 'Back'))}</button><div class="detail-stack"><div class="card detail-title-card equipment-title-card">${renderEquipmentImage(equipment, name, true)}<h3>${escapeHtml(name)}</h3></div><div class="card detail-section basic-info-card"><h2>${escapeHtml(ui('basicInfo', 'Basic Info'))}</h2><div class="info-list">${basicInfo}</div></div>${renderEquipmentDescription(equipment)}${renderEquipmentCraftedFrom(equipment)}${renderEquipmentCraftsInto(equipment)}</div>`;
    window.scrollTo(0, 0);
}

function renderEquipmentLoading() {
    return `<div class="header-card"><h1>${escapeHtml(ui('equipments', 'Equipment'))}</h1><p>${escapeHtml(ui('loading', 'Loading...'))}</p></div>`;
}

function equipmentRouteInfo() {
    const raw = window.location.hash.replace(/^#\/?/, '').trim();
    const parts = raw.split('/');
    const section = String(parts.shift() || '').toLowerCase();
    return { section, key: decodedRouteKey(parts) };
}

function handleEquipmentRoute() {
    const { section, key } = equipmentRouteInfo();
    if (section !== 'equipments') return false;
    if (!wiki.equipmentsReady) {
        setActiveView('Equipments');
        document.getElementById('content').innerHTML = renderEquipmentLoading();
        return true;
    }
    if (key && equipmentByKey(key)) loadEquipmentDetail(key, true);
    else loadView('Equipments', true);
    return true;
}

handleHashRoute = function () {
    if (!wiki.ready) return;
    if (handleEquipmentRoute()) return;
    baseHandleHashRouteForEquipments();
};

loadView = function (view, fromRoute = false) {
    if (view !== 'Equipments') return baseLoadViewForEquipments(view, fromRoute);
    if (!fromRoute && navigateHash('equipments')) return;
    setActiveView('Equipments');
    const content = document.getElementById('content');
    if (!wiki.equipmentsReady) content.innerHTML = renderEquipmentLoading();
    else {
        content.innerHTML = renderEquipments();
        attachListSearch('.equipment-card');
    }
    window.scrollTo(0, 0);
};

window.addEventListener('hashchange', handleHashRoute);

const equipmentDataPromise = (async () => {
    const manifest = await loadJson('data/equipments.json', { parts: [], localisationParts: [] });
    const dataParts = await Promise.all((manifest.parts || []).map(path => loadJson(path, [])));
    wiki.equipments = dataParts.flat().sort((a, b) => Number(a.ID) - Number(b.ID));

    const localisationParts = await Promise.all((manifest.localisationParts || []).map(path => loadJson(path, {})));
    localisationParts.forEach(part => Object.entries(part).forEach(([key, value]) => wiki.equipmentLocalisation.set(key, value)));
    await activeSkillDataPromise;
    wiki.equipmentsReady = true;

    const route = equipmentRouteInfo();
    if (wiki.ready && route.section === 'equipments') handleHashRoute();
    if (wiki.ready && route.section === 'items' && route.key && typeof loadItemDetail === 'function') loadItemDetail(route.key, true);
})();
