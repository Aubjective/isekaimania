// Item wiki module. ItemKey is the stable route/reference key; localisation controls display text.
wiki.items = [];
wiki.itemLocalisation = new Map();
wiki.itemsReady = false;

const baseHandleHashRouteForItems = handleHashRoute;
const baseLoadViewForItems = loadView;
window.removeEventListener('hashchange', baseHandleHashRouteForItems);

function itemLocaleRow(key) {
    return wiki.itemLocalisation.get(key) || {};
}

function itemText(key) {
    const row = itemLocaleRow(key).Name || {};
    return row[wiki.locale] || row.en || key;
}

function itemDescription(key) {
    const row = itemLocaleRow(key).Description || {};
    return row[wiki.locale] || row.en || '';
}

function itemByKey(key) {
    return wiki.items.find(item => item.ItemKey === key);
}

function renderItemImage(item, name, detail = false) {
    const key = item.SpriteKey || item.ItemKey;
    const sizeClass = detail ? 'entity-image-detail' : 'entity-image-list';
    const loading = detail ? 'eager' : 'lazy';
    return `<div class="entity-image-slot ${sizeClass}"><img src="itemsprite/${encodeURIComponent(key)}.png" alt="${escapeHtml(name)}" loading="${loading}" decoding="async" onerror="this.style.display='none'"></div>`;
}

function itemReferenceLink(key) {
    if (!key) return '';
    const name = itemText(key);
    const exists = !!itemByKey(key);
    if (!exists) return `<span>${escapeHtml(name)}</span>`;
    return `<span class="link item-link" data-item-key="${escapeHtml(key)}" onclick="event.stopPropagation(); loadItemDetail(this.dataset.itemKey)">${escapeHtml(name)}</span>`;
}

// Upgrade Monster loot item references to real Item routes once Items are loaded.
const baseFutureReferenceLinkForItems = futureReferenceLink;
futureReferenceLink = function (type, key) {
    if (type === 'item') return itemReferenceLink(key);
    return baseFutureReferenceLinkForItems(type, key);
};

function readableItemValue(value) {
    if (value === null || value === undefined || value === '') return '';
    if (typeof value === 'string') return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2');
    return String(value);
}

function renderItemUnit(unit) {
    const { Action: action, Value: value, Multiplier: amount, Duration: duration } = unit;
    const target = unit.Target ? skillTargetText(unit) : '';
    const stat = ui(value, readableItemValue(value));
    const format = skillStatementFormat;
    // Item durations are source values; do not assume that they use battle seconds.
    const time = duration == null || duration === '' ? '' : format('SetDuration', duration, '');
    const terrain = ['Land', 'Sea', 'Forest', 'Mountain', 'Hot', 'Cold'].includes(value);
    let line = '';
    if (action === 'AdventureSkill' && value === 'BattleSkill') {
        const skill = wiki.activeSkills.find(entry => Number(entry.ID) === Number(amount));
        const name = skill ? activeSkillText(skill.ActiveSkillKey) : '#' + amount;
        const reference = skill ? activeSkillReferenceLink(skill.ActiveSkillKey) : escapeHtml(name);
        return `<div class="item-unit-line">${escapeHtml(ui('activeSkill', 'Active Skill'))}: ${reference}${target ? ' · ' + escapeHtml(target) : ''}${time ? ' · ' + escapeHtml(time) : ''}</div>`;
    }
    if (action === 'Recover') line = format('RecoverX', [amount, stat].join(' '));
    else if (action === 'Heal') line = format('HealX', format('XHP', amount), target);
    else if (action === 'Damage' && value === 'PhysicalAttack') line = format('DealDamageX', format('XBasedOnStat', skillDescriptionText('PhysicalDamage'), amount + '%', stat), target);
    else if (action === 'StatusDebuff') line = format('ApplyWithStacks', stat, amount, target, time);
    else if (action === 'Dispel') line = format('DispelX', stat, target);
    else if (action === 'Set' && terrain) line = format('SetTravelLevelX', stat, amount);
    else if (action === 'Set' && value === 'Merchant') line = skillDescriptionText('EncounterMerchant');
    else if (action === 'Set') line = stat;
    else if (action === 'Unlock' && value === 'TileData') {
        const tile = (wiki.tileData || []).find(entry => Number(entry.ID) === Number(amount));
        line = format('UnlockTileDataX', tile ? tileDataText(tile.TileDataKey) : '#' + amount);
    } else if (action === 'Unlock' && value === 'TileArea') line = ui('UnlockX', 'Unlock {0}').replace('{0}', ui('TileArea', 'Area') + ' #' + amount);
    else if (action === 'Unlock') line = format('EnableX', stat);
    else if (['Increase', 'Decrease', 'Buff'].includes(action)) {
        let label = stat;
        if (value === 'Monster' || value === 'Trap') label = format('XEncounterRate', stat);
        else if (value === 'Drop') label = skillDescriptionText('MonsterDropRate');
        else if (value === 'Recruit') label = skillDescriptionText(action === 'Buff' ? 'RecruitSuccessChance' : 'RecruitTriggerChance');
        else if (value === 'Energy' && action === 'Increase') label = skillDescriptionText('EnergyCapacity');
        else if (value === 'Energy' && action === 'Buff') label = skillDescriptionText('EnergyEfficiencyBuff');
        else if (value === 'Coin' || value === 'Experience') label = format('XGained', stat);
        const increase = action !== 'Decrease';
        // Preserve source magnitude without inventing units for item-specific effects.
        line = target ? format(increase ? 'IncreaseX' : 'DecreaseX', label, amount, target, time) : format(increase ? 'IncreaseNoTargetX' : 'DecreaseNoTargetX', label, amount, time);
    } else line = [ui(action, readableItemValue(action)), stat, amount, target, time].filter(v => v != null && v !== '').join(' · ');
    return line ? `<div class="item-unit-line">${escapeHtml(line)}</div>` : '';
}

function renderItemDescription(item) {
    const description = itemDescription(item.ItemKey);
    const units = Array.isArray(item.Units) ? item.Units.map(renderItemUnit).filter(Boolean).join('') : '';
    return `<div class="card detail-section item-description-card"><h2>${escapeHtml(ui('description', 'Description'))}</h2>${description ? `<p class="item-description-text">${escapeHtml(description)}</p>` : ''}${units ? `<div class="item-unit-list">${units}</div>` : ''}</div>`;
}

function itemCraftReference(key, referenceType = 'item') {
    if (referenceType === 'equipment' && typeof equipmentReferenceLink === 'function') return equipmentReferenceLink(key);
    return itemReferenceLink(key);
}

function itemRecipePart(key, quantity, referenceType = 'item') {
    const amount = Number(quantity);
    const quantityText = Number.isFinite(amount) && amount > 1 ? `<span class="item-craft-quantity"> ×${escapeHtml(amount)}</span>` : '';
    return `${itemCraftReference(key, referenceType)}${quantityText}`;
}

function renderItemRecipeLine(materials, resultKey, resultType = 'item') {
    const ingredients = materials.map(material => itemRecipePart(material.Key, material.Quantity, material.Type)).join('<span class="item-recipe-plus"> + </span>');
    return `<div class="item-craft-row item-recipe-line">${ingredients}<span class="item-recipe-arrow"> → </span>${itemCraftReference(resultKey, resultType)}</div>`;
}

function renderCraftedFrom(item) {
    const materials = Array.isArray(item.CraftMaterials) ? item.CraftMaterials : [];
    const content = materials.length
        ? renderItemRecipeLine(materials.map(material => ({ Key: material.ItemKey, Quantity: material.Quantity, Type: 'item' })), item.ItemKey, 'item')
        : `<div class="item-none">${escapeHtml(ui('none', 'None'))}</div>`;
    return `<div class="card detail-section item-crafted-from"><h2>${escapeHtml(ui('craftedFrom', 'Crafted From'))}</h2><div class="item-craft-list">${content}</div></div>`;
}

function craftsIntoForItem(itemKey) {
    const results = [];
    wiki.items.forEach(candidate => {
        const materials = Array.isArray(candidate.CraftMaterials) ? candidate.CraftMaterials : [];
        if (materials.some(material => material.ItemKey === itemKey)) {
            results.push({
                Type: 'item',
                Key: candidate.ItemKey,
                Materials: materials.map(material => ({ Key: material.ItemKey, Quantity: material.Quantity, Type: 'item' }))
            });
        }
    });
    if (Array.isArray(wiki.equipments)) {
        wiki.equipments.forEach(candidate => {
            const materials = Array.isArray(candidate.CraftMaterials) ? candidate.CraftMaterials : [];
            if (materials.some(material => material.Key === itemKey)) {
                results.push({
                    Type: 'equipment',
                    Key: candidate.EquipmentKey,
                    Materials: materials.map(material => ({
                        Key: material.Key,
                        Quantity: material.Quantity,
                        Type: typeof equipmentByKey === 'function' && equipmentByKey(material.Key) ? 'equipment' : 'item'
                    }))
                });
            }
        });
    }
    return results;
}

function renderCraftsInto(item) {
    const results = craftsIntoForItem(item.ItemKey);
    const content = results.length
        ? results.map(result => renderItemRecipeLine(result.Materials, result.Key, result.Type)).join('')
        : `<div class="item-none">${escapeHtml(ui('none', 'None'))}</div>`;
    return `<div class="card detail-section item-crafts-into"><h2>${escapeHtml(ui('craftsInto', 'Crafts Into'))}</h2><div class="item-craft-list">${content}</div></div>`;
}

function itemSearchText(item) {
    return [
        item.ItemKey,
        itemText(item.ItemKey),
        itemDescription(item.ItemKey),
        item.Rarity,
        ui('Rarity' + item.Rarity, item.Rarity),
        item.Type,
        ui(item.Type),
        item.Price,
        item.UseAt,
        ui('UseAt' + item.UseAt, ui(item.UseAt)),
        item.CraftType,
        ui(item.CraftType),
        ...(item.CraftMaterials || []).map(material => material.ItemKey),
        ...(item.Units || []).flatMap(unit => [unit.Action, unit.Value, ui(unit.Value), unit.Multiplier, unit.Duration, unit.Target, unit.AreaOfEffect, unit.Action === 'AdventureSkill' && unit.Value === 'BattleSkill' ? activeSkillText(wiki.activeSkills.find(skill => Number(skill.ID) === Number(unit.Multiplier))?.ActiveSkillKey || '') : ''])
    ].filter(value => value !== undefined && value !== null).join(' ').toLowerCase();
}

function renderItems() {
    const cards = wiki.items.map(item => {
        const key = item.ItemKey;
        const name = itemText(key);
        const previewInfo = [
            infoRow(ui('item', 'Item'), escapeHtml(name), 'entity-primary-row'),
            infoRow(ui('rarity', 'Rarity'), escapeHtml(ui('Rarity' + item.Rarity, item.Rarity || ''))),
            infoRow(ui('type', 'Type'), escapeHtml(ui(item.Type, readableItemValue(item.Type)))),
            infoRow(ui('price', 'Price'), escapeHtml(item.Price ?? ''))
        ].join('');
        return `<article class="card item-card entity-list-card" data-key="${escapeHtml(key)}" data-search="${escapeHtml(itemSearchText(item))}" onclick="loadItemDetail(this.dataset.key)">${renderItemImage(item, name)}<div class="info-list list-info">${previewInfo}</div></article>`;
    }).join('');
    return `<div class="header-card"><h1>${escapeHtml(ui('items', 'Items'))}</h1><p><strong>${wiki.items.length} ${escapeHtml(ui('entries', 'entries'))}</strong></p><input type="text" id="searchInput" class="search-input" placeholder="${escapeHtml(ui('search', 'Search...'))}" aria-label="${escapeHtml(ui('search', 'Search...'))}"></div><div class="grid" id="itemGrid">${cards}</div>`;
}

function loadItemDetail(key, fromRoute = false) {
    const item = itemByKey(key);
    if (!item) return;
    if (!fromRoute && navigateHash('items', key)) return;

    const name = itemText(key);
    const basicInfo = [
        infoRow(ui('item', 'Item'), escapeHtml(name)),
        infoRow(ui('rarity', 'Rarity'), escapeHtml(ui('Rarity' + item.Rarity, item.Rarity || ''))),
        infoRow(ui('type', 'Type'), escapeHtml(ui(item.Type, readableItemValue(item.Type)))),
        infoRow(ui('price', 'Price'), escapeHtml(item.Price ?? '')),
        infoRow(ui('useAt', 'Use At'), escapeHtml(item.UseAt === 'Day' || item.UseAt === 'All' ? ui('UseAt' + item.UseAt, item.UseAt) : ui(item.UseAt, readableItemValue(item.UseAt)) || '—')),
        infoRow(ui('craftType', 'Craft Type'), escapeHtml(item.CraftType ? ui(item.CraftType, readableItemValue(item.CraftType)) : '—'))
    ].join('');

    setActiveView('Items');
    document.getElementById('content').innerHTML = `<button class="back-btn" onclick="loadView('Items')">← ${escapeHtml(ui('back', 'Back'))}</button><div class="detail-stack"><div class="card detail-title-card item-title-card">${renderItemImage(item, name, true)}<h3>${escapeHtml(name)}</h3></div><div class="card detail-section basic-info-card"><h2>${escapeHtml(ui('basicInfo', 'Basic Info'))}</h2><div class="info-list">${basicInfo}</div></div>${renderItemDescription(item)}${renderCraftedFrom(item)}${renderCraftsInto(item)}</div>`;
    window.scrollTo(0, 0);
}

function renderItemLoading() {
    return `<div class="header-card"><h1>${escapeHtml(ui('items', 'Items'))}</h1><p>${escapeHtml(ui('loading', 'Loading...'))}</p></div>`;
}

function itemRouteInfo() {
    const raw = window.location.hash.replace(/^#\/?/, '').trim();
    const parts = raw.split('/');
    const section = String(parts.shift() || '').toLowerCase();
    return { section, key: decodedRouteKey(parts) };
}

function handleItemRoute() {
    const { section, key } = itemRouteInfo();
    if (section !== 'items') return false;
    if (!wiki.itemsReady) {
        setActiveView('Items');
        document.getElementById('content').innerHTML = renderItemLoading();
        return true;
    }
    if (key && itemByKey(key)) loadItemDetail(key, true);
    else loadView('Items', true);
    return true;
}

handleHashRoute = function () {
    if (!wiki.ready) return;
    if (handleItemRoute()) return;
    baseHandleHashRouteForItems();
};

loadView = function (view, fromRoute = false) {
    if (view !== 'Items') return baseLoadViewForItems(view, fromRoute);
    if (!fromRoute && navigateHash('items')) return;
    setActiveView('Items');
    const content = document.getElementById('content');
    if (!wiki.itemsReady) content.innerHTML = renderItemLoading();
    else {
        content.innerHTML = renderItems();
        attachListSearch('.item-card');
    }
    window.scrollTo(0, 0);
};

window.addEventListener('hashchange', handleHashRoute);

const itemDataPromise = (async () => {
    const manifest = await loadJson('data/items.json', { parts: [], localisationParts: [] });
    const dataParts = await Promise.all((manifest.parts || []).map(path => loadJson(path, [])));
    wiki.items = dataParts.flat().sort((a, b) => Number(a.ID) - Number(b.ID));

    const localisationParts = await Promise.all((manifest.localisationParts || []).map(path => loadJson(path, {})));
    localisationParts.forEach(part => Object.entries(part).forEach(([key, value]) => wiki.itemLocalisation.set(key, value)));
    await activeSkillDataPromise;
    if (typeof tileDataPromise !== 'undefined') await tileDataPromise;
    wiki.itemsReady = true;

    if (wiki.ready && itemRouteInfo().section === 'items') handleHashRoute();
})();
