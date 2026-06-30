/**
 * Blinkenlights - a SillyTavern extension for managing variables
 * via a sliding tray above the Quick Replies bar.
 */

const MODULE_NAME = 'st-blinkenlights';
const BL_PREFIX = 'bl-';

// Track macros registered by this extension so we can clean them up.
const registeredMacros = new Set();

let eventsBound = false;
let chatChangedHandler = null;

function getContext() {
    return SillyTavern.getContext();
}

function getSettings() {
    const { extensionSettings } = getContext();
    if (!extensionSettings[MODULE_NAME]) {
        extensionSettings[MODULE_NAME] = {
            trayOpen: false,
        };
    }
    return extensionSettings[MODULE_NAME];
}

function getLocalVars() {
    const { chatMetadata } = getContext();
    if (!chatMetadata.variables) {
        chatMetadata.variables = {};
    }
    return chatMetadata.variables;
}

function getGlobalVars() {
    const { extensionSettings } = getContext();
    if (!extensionSettings.variables) {
        extensionSettings.variables = {};
    }
    if (!extensionSettings.variables.global) {
        extensionSettings.variables.global = {};
    }
    return extensionSettings.variables.global;
}

function inferType(value) {
    if (value === true || value === false || value === 'true' || value === 'false') {
        return 'bool';
    }
    if (typeof value === 'number') {
        return 'number';
    }
    if (typeof value === 'string' && value !== '' && !isNaN(Number(value))) {
        return 'number';
    }
    return 'string';
}

function convertValue(value, type) {
    switch (type) {
        case 'bool':
            if (typeof value === 'boolean') return value;
            if (typeof value === 'string') return value.toLowerCase() === 'true';
            return Boolean(value);
        case 'number':
            if (typeof value === 'number') return value;
            if (typeof value === 'string') {
                const num = Number(value);
                return isNaN(num) ? 0 : num;
            }
            return Number(value) || 0;
        case 'string':
        default:
            return String(value ?? '');
    }
}

function getVar(scope, name) {
    const store = scope === 'global' ? getGlobalVars() : getLocalVars();
    return store[name];
}

function setVar(scope, name, value) {
    const store = scope === 'global' ? getGlobalVars() : getLocalVars();
    store[name] = value;
    if (scope === 'global') {
        getContext().saveSettingsDebounced();
    } else {
        getContext().saveMetadata();
    }
}

function deleteVar(scope, name) {
    const store = scope === 'global' ? getGlobalVars() : getLocalVars();
    delete store[name];
    if (scope === 'global') {
        getContext().saveSettingsDebounced();
    } else {
        getContext().saveMetadata();
    }
}

function getBlinkenlightsVars() {
    const result = [];
    for (const [name, value] of Object.entries(getLocalVars())) {
        if (name.startsWith(BL_PREFIX)) {
            result.push({ name, value, scope: 'local' });
        }
    }
    for (const [name, value] of Object.entries(getGlobalVars())) {
        if (name.startsWith(BL_PREFIX)) {
            result.push({ name, value, scope: 'global' });
        }
    }
    return result.sort((a, b) => a.name.localeCompare(b.name));
}

function getOtherLocalVars() {
    return Object.entries(getLocalVars())
        .filter(([name]) => !name.startsWith(BL_PREFIX))
        .map(([name, value]) => ({ name, value, scope: 'local' }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

function getOtherGlobalVars() {
    return Object.entries(getGlobalVars())
        .map(([name, value]) => ({ name, value, scope: 'global' }))
        .sort((a, b) => a.name.localeCompare(b.name));
}

function displayName(name) {
    return name.startsWith(BL_PREFIX) ? name.slice(BL_PREFIX.length) : name;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = String(text ?? '');
    return div.innerHTML;
}

function registerBlMacro(name, scope) {
    const ctx = getContext();
    if (ctx.macros?.register) {
        ctx.macros.register(name, {
            description: `Blinkenlights ${scope} variable`,
            handler: () => {
                const value = getVar(scope, name);
                return String(value ?? '');
            },
        });
    } else if (ctx.registerMacro) {
        ctx.registerMacro(name, () => {
            const value = getVar(scope, name);
            return String(value ?? '');
        });
    }
    registeredMacros.add(name);
}

function unregisterBlMacro(name) {
    const ctx = getContext();
    if (ctx.macros?.registry?.unregisterMacro) {
        ctx.macros.registry.unregisterMacro(name);
    } else if (ctx.unregisterMacro) {
        ctx.unregisterMacro(name);
    }
    registeredMacros.delete(name);
}

function refreshMacros() {
    for (const name of Array.from(registeredMacros)) {
        unregisterBlMacro(name);
    }
    for (const v of getBlinkenlightsVars()) {
        registerBlMacro(v.name, v.scope);
    }
}

function renderVarRow(v, editable) {
    const type = inferType(v.value);
    const display = escapeHtml(displayName(v.name));
    const scopeClass = v.scope === 'global' ? 'blinkenlights-scope-global' : 'blinkenlights-scope-local';

    let valueControl;
    if (editable && type === 'bool') {
        const checked = v.value === true || v.value === 'true' ? 'checked' : '';
        valueControl = `<label class="blinkenlights-toggle"><input type="checkbox" class="blinkenlights-bool-edit" data-name="${escapeHtml(v.name)}" data-scope="${escapeHtml(v.scope)}" ${checked}><span></span></label>`;
    } else if (editable) {
        valueControl = `<input type="${type === 'number' ? 'number' : 'text'}" class="blinkenlights-value-edit" data-name="${escapeHtml(v.name)}" data-scope="${escapeHtml(v.scope)}" value="${escapeHtml(v.value)}" data-type="${type}">`;
    } else {
        valueControl = `<span class="blinkenlights-readonly-value">${escapeHtml(v.value)}</span>`;
    }

    const deleteButton = editable
        ? `<button class="blinkenlights-var-delete menu_button" data-name="${escapeHtml(v.name)}" data-scope="${escapeHtml(v.scope)}" title="Delete">🗑</button>`
        : '';

    return `
        <div class="blinkenlights-var" data-name="${escapeHtml(v.name)}" data-scope="${escapeHtml(v.scope)}">
            <span class="blinkenlights-var-name" title="${escapeHtml(v.name)}">${display}</span>
            <span class="blinkenlights-var-scope ${scopeClass}">${escapeHtml(v.scope)}</span>
            <span class="blinkenlights-var-type">${escapeHtml(type)}</span>
            <div class="blinkenlights-var-value">${valueControl}</div>
            ${deleteButton}
        </div>
    `;
}

function renderTray() {
    const blVars = getBlinkenlightsVars();
    const localVars = getOtherLocalVars();
    const globalVars = getOtherGlobalVars();

    const blList = blVars.length
        ? blVars.map(v => renderVarRow(v, true)).join('')
        : '<div class="blinkenlights-empty">No Blinkenlights variables yet.</div>';

    const localList = localVars.length
        ? localVars.map(v => renderVarRow(v, false)).join('')
        : '<div class="blinkenlights-empty">No local variables.</div>';

    const globalList = globalVars.length
        ? globalVars.map(v => renderVarRow(v, false)).join('')
        : '<div class="blinkenlights-empty">No global variables.</div>';

    $('#blinkenlights-list-bl').html(blList);
    $('#blinkenlights-list-local').html(localList);
    $('#blinkenlights-list-global').html(globalList);
}

function toggleTray(forceOpen) {
    const tray = $('#blinkenlights-tray');
    const settings = getSettings();
    const open = forceOpen !== undefined ? forceOpen : !tray.hasClass('open');

    if (open) {
        renderTray();
        tray.addClass('open');
    } else {
        tray.removeClass('open');
    }

    settings.trayOpen = open;
    getContext().saveSettingsDebounced();
}

function buildAddForm() {
    return `
        <div class="blinkenlights-add-form">
            <input type="text" id="blinkenlights-new-name" placeholder="Variable name (no bl- prefix)" maxlength="64">
            <select id="blinkenlights-new-scope">
                <option value="local">Local</option>
                <option value="global">Global</option>
            </select>
            <select id="blinkenlights-new-type">
                <option value="bool">Boolean</option>
                <option value="string">String</option>
                <option value="number">Number</option>
            </select>
            <input type="text" id="blinkenlights-new-value" placeholder="Initial value">
            <button id="blinkenlights-create" class="menu_button">Create</button>
            <button id="blinkenlights-cancel-add" class="menu_button">Cancel</button>
        </div>
    `;
}

function injectTray() {
    if ($('#blinkenlights-tray').length) return;

    const html = `
        <div id="blinkenlights-tray" class="blinkenlights-tray">
            <div class="blinkenlights-tray-inner">
                <div class="blinkenlights-header">
                    <span>⚡ Blinkenlights</span>
                    <button class="blinkenlights-close menu_button" title="Close">×</button>
                </div>
                <div class="blinkenlights-content">
                    <div class="blinkenlights-section">
                        <div class="blinkenlights-section-header">
                            <h4>Blinkenlights Variables</h4>
                            <button id="blinkenlights-add" class="menu_button">+ Add</button>
                        </div>
                        <div class="blinkenlights-list" id="blinkenlights-list-bl"></div>
                        <div id="blinkenlights-add-area"></div>
                    </div>
                    <div class="blinkenlights-section">
                        <h4>Other Local Variables</h4>
                        <div class="blinkenlights-list" id="blinkenlights-list-local"></div>
                    </div>
                    <div class="blinkenlights-section">
                        <h4>Other Global Variables</h4>
                        <div class="blinkenlights-list" id="blinkenlights-list-global"></div>
                    </div>
                </div>
            </div>
        </div>
        <div id="blinkenlights-handle" class="blinkenlights-handle" title="Open Blinkenlights tray">
            <span>⚡ Blinkenlights</span>
        </div>
    `;

    // Try to inject directly above the Quick Replies bar in the main input area.
    const qrBar = $('#qr--bar');
    if (qrBar.length) {
        qrBar.before(html);
        return;
    }

    const sendForm = $('#send_form');
    if (sendForm.length && sendForm.children().length) {
        sendForm.children().first().before(html);
    } else if (sendForm.length) {
        sendForm.append(html);
    } else {
        console.warn('[Blinkenlights] Could not find #qr--bar or #send_form to inject tray');
    }
}

function injectMenuEntry() {
    if ($('#blinkenlights-settings').length) return;

    const html = `
        <div class="inline-drawer" id="blinkenlights-settings">
            <div class="inline-drawer-toggle inline-drawer-header">
                <b>⚡ Blinkenlights</b>
                <div class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></div>
            </div>
            <div class="inline-drawer-content">
                <p class="blinkenlights-hint">Manage variables for macros and STScript. Variables created here are stored with a <code>bl-</code> prefix.</p>
                <button id="blinkenlights-menu-toggle" class="menu_button">Open/Close Tray</button>
            </div>
        </div>
    `;

    $('#extensions_settings2').append(html);
}

function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;

    $(document).on('click.blinkenlights', '#blinkenlights-handle', () => toggleTray());
    $(document).on('click.blinkenlights', '#blinkenlights-menu-toggle', () => toggleTray());
    $(document).on('click.blinkenlights', '.blinkenlights-close', () => toggleTray(false));

    $(document).on('click.blinkenlights', '#blinkenlights-add', () => {
        if ($('#blinkenlights-add-area').children().length) return;
        $('#blinkenlights-add-area').html(buildAddForm());
        $('#blinkenlights-new-name').trigger('focus');
    });

    $(document).on('click.blinkenlights', '#blinkenlights-cancel-add', () => {
        $('#blinkenlights-add-area').empty();
    });

    $(document).on('change.blinkenlights', '#blinkenlights-new-type', () => {
        const type = $('#blinkenlights-new-type').val().toString();
        const input = $('#blinkenlights-new-value');
        if (type === 'bool') {
            input.attr('type', 'text').attr('placeholder', 'true or false');
        } else if (type === 'number') {
            input.attr('type', 'number').attr('placeholder', '0');
        } else {
            input.attr('type', 'text').attr('placeholder', 'Initial value');
        }
    });

    $(document).on('click.blinkenlights', '#blinkenlights-create', () => {
        const rawName = $('#blinkenlights-new-name').val().toString().trim();
        const scope = $('#blinkenlights-new-scope').val().toString();
        const type = $('#blinkenlights-new-type').val().toString();
        const rawValue = $('#blinkenlights-new-value').val().toString();

        if (!rawName) return;

        // Sanitize the user-facing name to a safe variable key.
        const safeName = rawName.replace(/[^a-zA-Z0-9_-]/g, '_');
        const fullName = BL_PREFIX + safeName;

        if (getVar('local', fullName) !== undefined || getVar('global', fullName) !== undefined) {
            alert(`A Blinkenlights variable named "${safeName}" already exists in local or global scope.`);
            return;
        }

        const value = convertValue(rawValue, type);
        setVar(scope, fullName, value);
        $('#blinkenlights-add-area').empty();
        renderTray();
        refreshMacros();
    });

    $(document).on('change.blinkenlights', '.blinkenlights-bool-edit', function () {
        const name = $(this).data('name');
        const scope = $(this).data('scope');
        setVar(scope, name, $(this).is(':checked'));
        refreshMacros();
    });

    $(document).on('change.blinkenlights', '.blinkenlights-value-edit', function () {
        const name = $(this).data('name');
        const scope = $(this).data('scope');
        const type = $(this).data('type');
        const value = convertValue($(this).val(), type);
        setVar(scope, name, value);
        refreshMacros();
    });

    $(document).on('click.blinkenlights', '.blinkenlights-var-delete', function () {
        const name = $(this).data('name');
        const scope = $(this).data('scope');
        if (confirm(`Delete ${scope} variable "${displayName(name)}"?`)) {
            deleteVar(scope, name);
            unregisterBlMacro(name);
            renderTray();
            refreshMacros();
        }
    });

    const { eventSource, event_types } = getContext();
    if (eventSource && event_types?.CHAT_CHANGED) {
        chatChangedHandler = () => {
            renderTray();
            refreshMacros();
        };
        eventSource.on(event_types.CHAT_CHANGED, chatChangedHandler);
    }
}

function init() {
    injectTray();
    injectMenuEntry();
    bindEvents();
    refreshMacros();

    if (getSettings().trayOpen) {
        toggleTray(true);
    }
}

export async function onActivate() {
    console.log('[Blinkenlights] Activating...');
    const { eventSource, event_types } = getContext();
    if (eventSource && event_types?.APP_INITIALIZED) {
        eventSource.on(event_types.APP_INITIALIZED, init);
    } else {
        init();
    }
}

export function onEnable() {
    console.log('[Blinkenlights] Enabled');
    init();
}

export function onDisable() {
    console.log('[Blinkenlights] Disabled');
    $('#blinkenlights-tray, #blinkenlights-handle, #blinkenlights-settings').remove();
    $(document).off('.blinkenlights');

    for (const name of Array.from(registeredMacros)) {
        unregisterBlMacro(name);
    }

    const { eventSource, event_types } = getContext();
    if (chatChangedHandler && eventSource && event_types?.CHAT_CHANGED) {
        eventSource.removeListener(event_types.CHAT_CHANGED, chatChangedHandler);
        chatChangedHandler = null;
    }

    eventsBound = false;
}
