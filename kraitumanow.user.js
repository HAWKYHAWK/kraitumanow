
// ==UserScript==
// @name         край туманов скрипт
// @namespace    catwar-duty-helper
// @version      4.7
// @description  Генератор отчётов о дежурствах
// @match        *://catwar.net/blog*
// @match        *://www.catwar.net/blog*
// @grant        GM_setClipboard
// ==/UserScript==

(function () {
    'use strict';

    const STORAGE_KEY = 'catwar_duty_helper_v3';
    const MOSCOW_TIMEZONE = 'Europe/Moscow';

    const defaults = {
        name: '',
        id: '',
        route: '',
        location: '',
        violations: '',
        start: null,
        startPlace: null,
        collapsed: false,
        position: { x: 20, y: 100 },
        size: { width: 360, height: 520 }
    };

    let data = loadData();

    function loadData() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
            return {
                ...defaults,
                ...saved,
                position: { ...defaults.position, ...(saved.position || {}) },
                size: { ...defaults.size, ...(saved.size || {}) }
            };
        } catch {
            return { ...defaults };
        }
    }

    function saveData() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    }

    function moscowParts(date = new Date()) {
        const parts = new Intl.DateTimeFormat('ru-RU', {
            timeZone: MOSCOW_TIMEZONE,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23'
        }).formatToParts(date);

        const result = {};
        parts.forEach(p => {
            if (p.type !== 'literal') result[p.type] = p.value;
        });
        return result;
    }

    function getMoscowDate(date = new Date()) {
        const p = moscowParts(date);
        return `${p.day}.${p.month}.${p.year}`;
    }

    function getMoscowTime(date = new Date()) {
        const p = moscowParts(date);
        return `${p.hour}:${p.minute}`;
    }

    function dateFromMoscow(dateValue, timeValue) {
        const dateMatch = dateValue.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
        const timeMatch = timeValue.match(/^(\d{2}):(\d{2})$/);

        if (!dateMatch || !timeMatch) return null;

        const day = Number(dateMatch[1]);
        const month = Number(dateMatch[2]);
        const year = Number(dateMatch[3]);
        const hours = Number(timeMatch[1]);
        const minutes = Number(timeMatch[2]);

        if (
            month < 1 || month > 12 ||
            day < 1 || day > 31 ||
            hours < 0 || hours > 23 ||
            minutes < 0 || minutes > 59
        ) return null;

        const check = new Date(Date.UTC(year, month - 1, day));

        if (
            check.getUTCFullYear() !== year ||
            check.getUTCMonth() !== month - 1 ||
            check.getUTCDate() !== day
        ) return null;

        return Date.UTC(year, month - 1, day, hours - 3, minutes);
    }

    function getPlace() {
        const route = $('cw-route').value.trim();
        const location = $('cw-location').value.trim();

        if (route && location) {
            alert('Заполни только одно поле: маршрут или локацию.');
            return null;
        }

        if (route) {
            return {
                type: 'маршруте',
                value: route,
                report: `Маршрут: ${route}`
            };
        }

        if (location) {
            return {
                type: 'локации',
                value: location,
                report: location
            };
        }

        alert('Укажи маршрут или локацию.');
        return null;
    }


    function copyText(text) {
        $('cw-output').value = text;
        $('cw-output-section').style.display = 'block';
    }

    function formatDuration(milliseconds) {
        const totalMinutes = Math.floor(milliseconds / 60000);
        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;

        if (hours === 0) return `${minutes} мин`;
        if (minutes === 0) return `${hours} ч`;
        return `${hours} ч ${minutes} мин`;
    }

    const style = document.createElement('style');
    style.textContent = `
        #cw-panel {
            position: fixed;
            z-index: 999999;
            left: ${data.position.x}px;
            top: ${data.position.y}px;
            width: ${data.size.width}px;
            height: ${data.size.height}px;
            min-width: 260px;
            min-height: 240px;
            max-width: calc(100vw - 12px);
            max-height: calc(100dvh - 12px);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            resize: both;
            background: #304138;
            color: #f0f0e8;
            border: 1px solid #718477;
            border-radius: 9px;
            box-shadow: 0 4px 18px #0008;
            font-family: Arial, sans-serif;
            font-size: 13px;
            box-sizing: border-box;
        }

        #cw-header {
            flex: 0 0 auto;
            display: flex;
            align-items: center;
            gap: 5px;
            padding: 9px;
            background: #26352d;
            cursor: move;
            user-select: none;
            touch-action: none;
        }

        #cw-header strong {
            flex: 1;
            font-size: 14px;
            letter-spacing: 1px;
        }

        .cw-head-btn {
            min-width: 30px;
            height: 29px;
            padding: 0 7px;
            border: 1px solid #718477;
            border-radius: 5px;
            background: #40574a;
            color: white;
            font-size: 17px;
            cursor: pointer;
            touch-action: manipulation;
        }

        #cw-content {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
            padding: 11px;
            box-sizing: border-box;
        }

        /* Свёрнутое окно — только квадрат с плюсом */
        #cw-panel.cw-collapsed {
            width: 40px !important;
            height: 40px !important;
            min-width: 40px !important;
            min-height: 40px !important;
            max-width: 40px !important;
            max-height: 40px !important;
            resize: none;
            overflow: hidden;
            border-radius: 6px;
        }

        #cw-panel.cw-collapsed #cw-content,
        #cw-panel.cw-collapsed #cw-header strong,
        #cw-panel.cw-collapsed #cw-smaller,
        #cw-panel.cw-collapsed #cw-larger {
            display: none !important;
        }

        #cw-panel.cw-collapsed #cw-header {
            width: 40px;
            height: 40px;
            min-height: 40px;
            padding: 0;
            justify-content: center;
            align-items: center;
            box-sizing: border-box;
            cursor: pointer;
        }

        #cw-panel.cw-collapsed #cw-collapse {
            display: block;
            width: 38px;
            height: 38px;
            min-width: 38px;
            padding: 0;
            margin: 0;
            border: 0;
            border-radius: 5px;
            font-size: 23px;
            line-height: 38px;
        }

        #cw-panel label {
            display: block;
            margin: 9px 0 4px;
            color: #e1e8df;
        }

        #cw-panel input,
        #cw-panel textarea {
            display: block;
            width: 100%;
            min-width: 0;
            box-sizing: border-box;
            padding: 8px;
            border: 1px solid #829487;
            border-radius: 5px;
            background: #f0f0e9;
            color: #202820;
            font-size: 14px;
        }

        #cw-panel textarea {
            min-height: 55px;
            resize: vertical;
        }

        .cw-note {
            margin-top: 5px;
            color: #c2d0c3;
            font-size: 11px;
            line-height: 1.4;
        }

        .cw-btn {
            width: 100%;
            margin-top: 10px;
            padding: 10px;
            border: 1px solid #91a594;
            border-radius: 5px;
            background: #405b49;
            color: white;
            font-size: 13px;
            cursor: pointer;
            touch-action: manipulation;
        }

        .cw-btn.secondary {
            background: #26352d;
        }

        #cw-output-section {
            display: none;
            margin-top: 12px;
            padding-top: 10px;
            border-top: 1px solid #718477;
        }

        #cw-output {
            min-height: 120px;
            line-height: 1.5;
            font-family: monospace;
            font-size: 13px;
            white-space: pre-wrap;
        }

        @media (max-width: 600px) {
            #cw-panel {
                min-width: 260px;
                min-height: 240px;
                max-width: calc(100vw - 12px);
                max-height: calc(100dvh - 12px);
                resize: none;
            }

            #cw-header {
                padding: 8px;
                gap: 4px;
            }

            .cw-head-btn {
                min-width: 36px;
                height: 36px;
                font-size: 20px;
            }

            #cw-panel input,
            #cw-panel textarea {
                padding: 10px;
                font-size: 16px;
            }

            .cw-btn {
                min-height: 42px;
                font-size: 14px;
            }
        }
    `;
    document.head.appendChild(style);

    const panel = document.createElement('div');
    panel.id = 'cw-panel';

    panel.innerHTML = `
        <div id="cw-header">
            <strong>ОТЧЕТЫ КТ</strong>
            <button class="cw-head-btn" id="cw-smaller" title="Уменьшить окно">−</button>
            <button class="cw-head-btn" id="cw-larger" title="Увеличить окно">+</button>
            <button class="cw-head-btn" id="cw-collapse" title="Свернуть окно">−</button>
        </div>

        <div id="cw-content">
            <label>Имя</label>
            <input id="cw-name" type="text" placeholder="Твоё имя">

            <label>ID</label>
            <input id="cw-id" type="text" inputmode="numeric" placeholder="Твой ID">

            <label>Маршрут</label>
            <input id="cw-route" type="text" placeholder="Название маршрута">

            <label>Локация</label>
            <input id="cw-location" type="text" placeholder="Название локации">

            <div class="cw-note">Заполняй только маршрут или локацию.</div>

            <label>Дата начала дежурства</label>
            <input id="cw-date" type="text" inputmode="numeric"
                maxlength="10" placeholder="ДД.ММ.ГГГГ">

            <label>Время начала дежурства</label>
            <input id="cw-time" type="text" inputmode="numeric"
                maxlength="5" placeholder="ЧЧ:ММ">

            <div class="cw-note">
                Оставь оба поля пустыми, чтобы использовать время компьютера.
                При ручном вводе заполни оба поля.
            </div>

            <button class="cw-btn" id="cw-start">Сформировать начало дежурства</button>

            <label>Пойманные нарушители</label>
            <textarea id="cw-violations" placeholder="Если нарушителей нет, оставь пустым"></textarea>

            <button class="cw-btn" id="cw-end">Сформировать окончание дежурства</button>

            <div id="cw-output-section">
                <label>Готовый отчёт</label>
                <textarea id="cw-output" spellcheck="false"></textarea>
                <button class="cw-btn" id="cw-copy-again">Скопировать отчёт</button>
            </div>
        </div>
    `;

    document.body.appendChild(panel);

    const $ = id => document.getElementById(id);

    $('cw-name').value = data.name;
    $('cw-id').value = data.id;
    $('cw-route').value = data.route;
    $('cw-location').value = data.location;
    $('cw-violations').value = data.violations;

    function saveInputs() {
        data.name = $('cw-name').value;
        data.id = $('cw-id').value;
        data.route = $('cw-route').value;
        data.location = $('cw-location').value;
        data.violations = $('cw-violations').value;
        saveData();
    }

    [
        'cw-name',
        'cw-id',
        'cw-route',
        'cw-location',
        'cw-violations'
    ].forEach(id => {
        $(id).addEventListener('input', saveInputs);
    });

    $('cw-date').addEventListener('input', event => {
        let value = event.target.value.replace(/\D/g, '').slice(0, 8);

        if (value.length > 4) {
            value = value.slice(0, 2) + '.' +
                value.slice(2, 4) + '.' + value.slice(4);
        } else if (value.length > 2) {
            value = value.slice(0, 2) + '.' + value.slice(2);
        }

        event.target.value = value;
    });

    $('cw-time').addEventListener('input', event => {
        let value = event.target.value.replace(/\D/g, '').slice(0, 4);

        if (value.length > 2) {
            value = value.slice(0, 2) + ':' + value.slice(2);
        }

        event.target.value = value;
    });

    $('cw-start').addEventListener('click', () => {
        saveInputs();

        if (!data.name.trim() || !data.id.trim()) {
            alert('Заполни имя и ID.');
            return;
        }

        const place = getPlace();
        if (!place) return;

        const dateValue = $('cw-date').value.trim();
        const timeValue = $('cw-time').value.trim();

        let start;

        if (!dateValue && !timeValue) {
            start = Date.now();
        } else {
            if (!dateValue || !timeValue) {
                alert('Для ручного ввода заполни и дату, и время.');
                return;
            }

            start = dateFromMoscow(dateValue, timeValue);

            if (start === null) {
                alert('Проверь дату и время. Формат: ДД.ММ.ГГГГ и ЧЧ:ММ.');
                return;
            }

            if (start > Date.now()) {
                alert('Время начала дежурства не может быть в будущем.');
                return;
            }
        }

        data.start = start;
        data.startPlace = place;
        saveData();

        const report =
            `Я, ${data.name} [${data.id}], начинаю дежурство на ${place.type}: ${place.value} в ${getMoscowTime(new Date(start))}. (По МСК)`;

        copyText(report);
    });

    $('cw-end').addEventListener('click', () => {
        saveInputs();

        if (!data.start) {
            alert('Сначала сформируй начало дежурства.');
            return;
        }

        const end = Date.now();

        if (end < data.start) {
            alert('Время окончания раньше времени начала.');
            return;
        }

        const duration = formatDuration(end - data.start);
        const startDate = getMoscowDate(new Date(data.start));
        const endDate = getMoscowDate(new Date(end));
        const startTime = getMoscowTime(new Date(data.start));
        const endTime = getMoscowTime(new Date(end));

        const place = data.startPlace;

        if (!place) {
            alert('Не удалось определить место начала дежурства. Начни дежурство заново.');
            return;
        }

        const report =
            `[b]Время и дата:[/b] с ${startTime} по ${endTime} ${startDate}${startDate !== endDate ? ` — ${endDate}` : ''}. (${duration} всего)\n` +
            `[b]Место дежурства:[/b] ${place.report}\n` +
            `[b]Пойманные нарушители:[/b] ${data.violations.trim() || 'отсутствуют'}`;

        copyText(report);
    });


    $('cw-copy-again').addEventListener('click', () => {
        const text = $('cw-output').value;

        if (!text.trim()) {
            alert('Поле отчёта пустое.');
            return;
        }

        GM_setClipboard(text, 'text');
        alert('Отчёт скопирован.');
    });


    function updateCollapse() {
        panel.classList.toggle('cw-collapsed', data.collapsed);

        $('cw-collapse').textContent = data.collapsed ? '+' : '−';
        $('cw-collapse').title = data.collapsed ? 'Развернуть окно' : 'Свернуть окно';

        if (data.collapsed) {
            panel.style.width = '40px';
            panel.style.height = '40px';
        } else {
            applySavedSize();
        }

        keepPanelOnScreen();
    }

    $('cw-collapse').addEventListener('click', () => {
        data.collapsed = !data.collapsed;
        updateCollapse();
        saveData();
    });

    updateCollapse();

    function keepPanelOnScreen() {
        const rect = panel.getBoundingClientRect();

        const maxX = Math.max(0, window.innerWidth - rect.width);
        const maxY = Math.max(0, window.innerHeight - rect.height);

        data.position.x = Math.max(0, Math.min(data.position.x, maxX));
        data.position.y = Math.max(0, Math.min(data.position.y, maxY));

        panel.style.left = `${data.position.x}px`;
        panel.style.top = `${data.position.y}px`;
    }

    function changeSize(multiplier) {
        const isMobile = window.matchMedia('(max-width: 600px)').matches;
        const rect = panel.getBoundingClientRect();
        const step = isMobile ? 0.12 : 0.10;

        const width = Math.max(260, Math.min(
            rect.width * (1 + step * multiplier),
            window.innerWidth - 12
        ));

        const height = Math.max(240, Math.min(
            rect.height * (1 + step * multiplier),
            window.innerHeight - 12
        ));

        panel.style.width = `${width}px`;
        panel.style.height = `${height}px`;

        data.size = {
            width: Math.round(width),
            height: Math.round(height)
        };

        keepPanelOnScreen();
        saveData();
    }

    $('cw-smaller').addEventListener('click', () => changeSize(-1));
    $('cw-larger').addEventListener('click', () => changeSize(1));

    function applySavedSize() {
        const width = Math.min(data.size.width, window.innerWidth - 12);
        const height = Math.min(data.size.height, window.innerHeight - 12);

        panel.style.width = `${Math.max(260, width)}px`;
        panel.style.height = `${Math.max(240, height)}px`;
    }

    applySavedSize();

    const header = $('cw-header');
    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let panelStartX = 0;
    let panelStartY = 0;

    header.addEventListener('pointerdown', event => {
        if (event.target.closest('button')) return;

        dragging = true;
        dragStartX = event.clientX;
        dragStartY = event.clientY;

        const rect = panel.getBoundingClientRect();
        panelStartX = rect.left;
        panelStartY = rect.top;

        header.setPointerCapture(event.pointerId);
    });

    header.addEventListener('pointermove', event => {
        if (!dragging) return;

        data.position.x = panelStartX + event.clientX - dragStartX;
        data.position.y = panelStartY + event.clientY - dragStartY;

        keepPanelOnScreen();
    });

    header.addEventListener('pointerup', () => {
        if (!dragging) return;
        dragging = false;
        savePosition();
    });

    header.addEventListener('pointercancel', () => {
        dragging = false;
        savePosition();
    });

    function savePosition() {
        const rect = panel.getBoundingClientRect();

        data.position = {
            x: Math.round(rect.left),
            y: Math.round(rect.top)
        };

        saveData();
    }

    if (typeof ResizeObserver !== 'undefined') {
        let resizeTimeout;

        const observer = new ResizeObserver(() => {
            if (panel.classList.contains('cw-collapsed')) return;

            clearTimeout(resizeTimeout);

            resizeTimeout = setTimeout(() => {
                const rect = panel.getBoundingClientRect();

                data.size = {
                    width: Math.round(rect.width),
                    height: Math.round(rect.height)
                };

                keepPanelOnScreen();
                saveData();
            }, 200);
        });

        observer.observe(panel);
    }

    window.addEventListener('resize', () => {
        if (!data.collapsed) {
            applySavedSize();
        }

        keepPanelOnScreen();
        savePosition();
    });

    keepPanelOnScreen();
    saveData();
})();
