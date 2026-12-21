// ==UserScript==
// @name         КРАЙ ТУМАНОВ СКРИПТ
// @namespace    catwar-duty-helper
// @version      4.0
// @description  Создание отчётов о дежурствах
// @match        *://catwar.net/blog*
// @match        *://www.catwar.net/blog*
// @grant        GM_setClipboard
// ==/UserScript==

(function () {
    'use strict';

    const KEY = 'catwar_duty_helper_v3';

    const defaults = {
        name: '',
        id: '',
        route: '',
        location: '',
        violations: '',
        start: null,
        position: null
    };

    let data;
    try {
        data = {
            ...defaults,
            ...JSON.parse(localStorage.getItem(KEY) || '{}')
        };
    } catch {
        data = { ...defaults };
    }

    function save() {
        localStorage.setItem(KEY, JSON.stringify(data));
    }


    function moscow(date = new Date()) {
        const parts = new Intl.DateTimeFormat('ru-RU', {
            timeZone: 'Europe/Moscow',
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23'
        }).formatToParts(date);

        return Object.fromEntries(
            parts.map(p => [p.type, p.value])
        );
    }

    function time(date) {
        const p = moscow(date);
        return `${p.hour}:${p.minute}`;
    }

    function dateText(date) {
        const p = moscow(date);
        return `${p.day}.${p.month}.${p.year.slice(-2)}`;
    }

 
    function dutyPlace() {
        const route = data.route.trim();
        const location = data.location.trim();

        if (route && location) return null;
        if (route) return {
            type: 'маршруте',
            value: route,
            report: `Маршрут ${route}`
        };

        if (location) return {
            type: 'локации',
            value: location,
            report: location
        };

        return null;
    }

    const panel = document.createElement('div');
    panel.id = 'cw-duty-panel';

    panel.innerHTML = `
      <div id="cw-head">
        <span>ОТЧЕТЫ КТ</span>
        <button id="cw-hide">−</button>
      </div>

      <div id="cw-body">

        <div class="cw-section">Личные данные</div>

        <label>Имя</label>
        <input id="cw-name" placeholder="Игровое имя">

        <label>ID</label>
        <input id="cw-id" placeholder="Твой ID">

        <div class="cw-section">Место дежурства</div>

        <label>Маршрут</label>
        <input id="cw-route" placeholder="Например, №1">

        <label>Локация</label>
        <input id="cw-location" placeholder="Например, Скалистые уступы">

        <div class="cw-section">Начало дежурства</div>

        <button id="cw-start">▶ Зафиксировать начало</button>

        <div id="cw-start-info">Дежурство не начато</div>

        <textarea id="cw-start-output"
          readonly placeholder="Отчёт о начале"></textarea>

        <button id="cw-copy-start">Копировать начало</button>

        <div class="cw-section">Завершение дежурства</div>

        <label>Пойманные нарушители</label>
        <textarea id="cw-violations"
          placeholder="Отсутствуют или ссылки на доказательства"></textarea>

        <button id="cw-finish">■ Завершить и создать отчёт</button>

        <textarea id="cw-end-output"
          readonly placeholder="Конечный отчёт"></textarea>

        <button id="cw-copy-end">Копировать окончание</button>

        <div class="cw-footer">
          Данные сохраняются автоматически.
        </div>
      </div>
    `;

    const style = document.createElement('style');

    style.textContent = `
      #cw-duty-panel {
        position: fixed;
        z-index: 999999;
        width: 310px;
        max-height: 85vh;
        overflow-y: auto;
        background: #304138;
        color: #f0f0e9;
        border: 2px solid #87978a;
        border-radius: 9px;
        box-shadow: 0 4px 20px #0009;
        font: 13px Arial, sans-serif;
      }

      #cw-head {
        padding: 12px;
        background: #202e26;
        cursor: move;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-weight: bold;
        user-select: none;
        position: sticky;
        top: 0;
      }

      #cw-duty-panel #cw-hide {
        width: 28px;
        margin: 0;
        padding: 3px;
      }

      #cw-body { padding: 12px; }

      #cw-duty-panel label {
        display: block;
        margin-top: 9px;
        color: #d3ded2;
      }

      #cw-duty-panel input,
      #cw-duty-panel textarea {
        box-sizing: border-box;
        width: 100%;
        margin-top: 5px;
        padding: 8px;
        border: 1px solid #89998e;
        border-radius: 5px;
        background: #e9eee9;
        color: #222;
        font: 13px Arial;
      }

      #cw-duty-panel textarea {
        min-height: 65px;
        resize: vertical;
      }

      #cw-duty-panel button {
        box-sizing: border-box;
        width: 100%;
        margin-top: 9px;
        padding: 9px;
        border: none;
        border-radius: 5px;
        background: #718c76;
        color: white;
        cursor: pointer;
        font-weight: bold;
      }

      #cw-duty-panel button:disabled {
        opacity: .5;
        cursor: default;
      }

      #cw-duty-panel .cw-section {
        margin-top: 15px;
        padding: 8px;
        background: #435b4b;
        border-radius: 4px;
        font-weight: bold;
      }

      #cw-duty-panel #cw-start-info {
        margin-top: 10px;
        color: #c6d3c7;
        font-size: 12px;
      }

      #cw-duty-panel textarea[readonly] {
        background: #f0f0e9;
        color: #202820;
      }

      #cw-duty-panel .cw-footer {
        margin-top: 12px;
        font-size: 11px;
        color: #c6d3c7;
      }

      #cw-duty-panel.cw-collapsed #cw-body {
        display: none;
      }
    `;

    document.head.appendChild(style);
    document.body.appendChild(panel);

    const $ = id => panel.querySelector('#cw-' + id);

    // Загрузка и сохранение данных
    ['name', 'id', 'route', 'location', 'violations'].forEach(key => {
        $(key).value = data[key] || '';

        $(key).addEventListener('input', () => {
            data[key] = $(key).value;
            save();
        });
    });

  
    if (data.position) {
        panel.style.left = data.position.x + 'px';
        panel.style.top = data.position.y + 'px';
    } else {
        panel.style.right = '15px';
        panel.style.bottom = '15px';
    }

    const head = $('head');
    let dragging = false;
    let dx = 0;
    let dy = 0;

    head.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;

        dragging = true;

        const rect = panel.getBoundingClientRect();
        dx = e.clientX - rect.left;
        dy = e.clientY - rect.top;

        panel.style.left = rect.left + 'px';
        panel.style.top = rect.top + 'px';
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';

        head.setPointerCapture(e.pointerId);
    });

    head.addEventListener('pointermove', e => {
        if (!dragging) return;

        const x = Math.max(0, Math.min(
            innerWidth - panel.offsetWidth,
            e.clientX - dx
        ));

        const y = Math.max(0, Math.min(
            innerHeight - 40,
            e.clientY - dy
        ));

        panel.style.left = x + 'px';
        panel.style.top = y + 'px';
    });

    head.addEventListener('pointerup', () => {
        if (!dragging) return;

        dragging = false;

        data.position = {
            x: parseInt(panel.style.left),
            y: parseInt(panel.style.top)
        };

        save();
    });

    $('hide').onclick = () => {
        panel.classList.toggle('cw-collapsed');
        $('hide').textContent =
            panel.classList.contains('cw-collapsed') ? '+' : '−';
    };

   
    function renderStart() {
        if (!data.start) {
            $('start-info').textContent = 'Дежурство не начато';
            $('start-output').value = '';
            $('start').disabled = false;
            $('finish').disabled = true;
            return;
        }

        const start = new Date(data.start);
        const place = dutyPlace();

        $('start-info').textContent =
            `Начало: ${dateText(start)} в ${time(start)} МСК`;

        $('start-output').value = place
            ? `Я, ${data.name} [${data.id}], начинаю дежурство на ${place.type}: ${place.value} в ${time(start)}. (По МСК)`
            : 'Проверь заполнение маршрута или локации.';

        $('start').disabled = true;
        $('finish').disabled = false;
    }

    $('start').onclick = () => {
        if (!data.name.trim() || !data.id.trim()) {
            alert('Заполни имя и ID!');
            return;
        }

        const place = dutyPlace();

        if (!place) {
            alert('Заполни только одно поле: маршрут ИЛИ локацию!');
            return;
        }

        if (data.start &&
            !confirm('Начать новое дежурство вместо текущего?')) {
            return;
        }

        data.start = Date.now();
        save();
        renderStart();
    };

  
    $('finish').onclick = () => {
        if (!data.start) return;

        const place = dutyPlace();

        if (!place) {
            alert('Проверь маршрут и локацию: должно быть заполнено только одно поле!');
            return;
        }

        if (!confirm('Зафиксировать окончание дежурства сейчас?')) {
            return;
        }

        const start = new Date(data.start);
        const end = new Date();

        const totalMinutes = Math.floor(
            (end.getTime() - start.getTime()) / 60000
        );

        const hours = Math.floor(totalMinutes / 60);
        const minutes = totalMinutes % 60;

        const duration = hours > 0
            ? `${hours} ч. ${minutes} мин.`
            : `${minutes} мин.`;

        const startDate = dateText(start);
        const endDate = dateText(end);

        const reportDate = startDate === endDate
            ? endDate
            : `${startDate} — ${endDate}`;

        const violations =
            data.violations.trim() || 'отсутствуют';

        $('end-output').value =
`[b]Время и дата:[/b] с ${time(start)} по ${time(end)} ${reportDate}. (${duration} всего)
[b]Место дежурства:[/b] ${place.report}
[b]Пойманные нарушители:[/b] ${violations}`;

        data.start = null;
        save();
        renderStart();
    };

    function copy(id) {
        const value = $(id).value;

        if (!value) {
            alert('Сначала сформируй отчёт!');
            return;
        }

        GM_setClipboard(value);
    }

    $('copy-start').onclick = () => copy('start-output');
    $('copy-end').onclick = () => copy('end-output');

    renderStart();

})();
