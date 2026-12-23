'use strict';
const STORAGE_KEY = 'weather-app-state';
const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
const $ = (selector) => document.querySelector(selector);

const els = {
    weather: $('#weather'),
    cities: $('#cities'),
    refreshBtn: $('#refresh-btn'),
    retryBtn: $('#retry-btn'),
    errorText: $('#error-text'),
    modal: $('#city-modal'),
    form: $('#city-form'),
    input: $('#city-input'),
    field: $('.field'),
    fieldError: $('#city-error'),
    suggest: $('#suggest'),
    cancelBtn: $('#cancel-btn'),
    submitBtn: $('#city-form button[type="submit"]'),
    todayIcon: $('.today-icon'),
    todayTemp: $('.today-temp'),
    todayDesc: $('.today-desc'),
    todayMeta: document.querySelectorAll('.today-meta dd'),
    forecast: $('.forecast'),
};

let state = loadState();
let activeId = null;
let cache = {};
let requestCounter = 0;

function loadState() {
    const empty = { main: null, cities: [] };
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return empty;
        const parsed = JSON.parse(raw);
        return {
            main: parsed.main || null,
            cities: Array.isArray(parsed.cities) ? parsed.cities : [],};
    } catch {
        return empty;}
}

function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));}

function makePlace({ kind, name, lat, lon }) {
    return { id: `${lat.toFixed(2)},${lon.toFixed(2)}`, kind, name, lat, lon };
}

function allPlaces() {
    return [state.main, ...state.cities].filter(Boolean);}
function getPlace(id) {
    return allPlaces().find((place) => place.id === id);}

async function fetchJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json();
}

async function getWeather(place) {
    const params = new URLSearchParams({
        latitude: place.lat,
        longitude: place.lon,
        current: 'temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code',
        daily: 'weather_code,temperature_2m_max,temperature_2m_min',
        timezone: 'auto',
        forecast_days: '4',
        wind_speed_unit: 'ms',
    });
    return fetchJson(`${FORECAST_URL}?${params}`);
}

async function searchCities(query, count = 5) {
    const params = new URLSearchParams({ name: query, count, language: 'ru', format: 'json' });
    const data = await fetchJson(`${GEO_URL}?${params}`);
    return (data.results || []).map((item) => ({
        name: item.name,
        lat: item.latitude,
        lon: item.longitude,
        label: [item.name, item.admin1, item.country].filter(Boolean).join(', '),
    }));
}

function requestGeolocation() {
    return new Promise((resolve, reject) => {
        if (!('geolocation' in navigator)) {
            reject(new Error('Геолокация не поддерживается'));
            return;
        }
        navigator.geolocation.getCurrentPosition(
            (position) => resolve(position.coords),
            reject,
            { timeout: 10000 }
        );
    });
}
searchCities('Мурманск').then(console.log)
getWeather({ lat: 55.75, lon: 37.62 }).then(console.log)

function describeWeather(code) {
    if (code === 0) return { icon: '☀️', text: 'Ясно' };
    if (code <= 2) return { icon: '⛅', text: 'Переменная облачность' };
    if (code === 3) return { icon: '☁️', text: 'Пасмурно' };
    if (code === 45 || code === 48) return { icon: '🌫️', text: 'Туман' };
    if (code >= 51 && code <= 57) return { icon: '🌦️', text: 'Морось' };
    if (code >= 61 && code <= 67) return { icon: '🌧️', text: 'Дождь' };
    if (code >= 71 && code <= 77) return { icon: '❄️', text: 'Снег' };
    if (code >= 80 && code <= 82) return { icon: '🌧️', text: 'Ливень' };
    if (code === 85 || code === 86) return { icon: '🌨️', text: 'Снегопад' };
    if (code >= 95) return { icon: '⛈️', text: 'Гроза' };
    return { icon: '🌡️', text: 'Без описания' };
}

const formatTemp = (value) => `${Math.round(value)}°`;

function weekdayName(dateString, index) {
    if (index === 1) return 'Завтра';
    const name = new Date(`${dateString}T00:00:00`).toLocaleDateString('ru-RU', { weekday: 'short' });
    return name.charAt(0).toUpperCase() + name.slice(1);
}
function setView(view) {
    els.weather.dataset.state = view;
}

function setRefreshing(isLoading) {
    els.refreshBtn.disabled = isLoading;
    els.refreshBtn.classList.toggle('is-loading', isLoading);
}

function renderWeather(data) {
    const now = describeWeather(data.current.weather_code);
    els.todayIcon.textContent = now.icon;
    els.todayTemp.textContent = formatTemp(data.current.temperature_2m);
    els.todayDesc.textContent = now.text;
    els.todayMeta[0].textContent = `${Math.round(data.current.wind_speed_10m)} м/с`;
    els.todayMeta[1].textContent = `${Math.round(data.current.relative_humidity_2m)}%`;

    const daily = data.daily;
    els.forecast.innerHTML = '';
    for (let i = 1; i < daily.time.length; i++) {
        const info = describeWeather(daily.weather_code[i]);
        const item = document.createElement('li');
        item.className = 'card day';
        item.innerHTML = `
      <p class="day-name">${weekdayName(daily.time[i], i)}</p>
      <p class="day-icon" aria-hidden="true">${info.icon}</p>
      <p class="day-temp"><strong>${formatTemp(daily.temperature_2m_max[i])}</strong>
      <span>${formatTemp(daily.temperature_2m_min[i])}</span></p>`;
        els.forecast.append(item);
    }
}

function renderCities() {
    els.cities.innerHTML = '';

    allPlaces().forEach((place, index) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip' + (place.id === activeId ? ' is-active' : '');
        chip.dataset.id = place.id;
        chip.textContent = place.kind === 'geo' ? 'Текущее местоположение' : place.name;

        if (index > 0) {
            const remove = document.createElement('span');
            remove.className = 'chip-remove';
            remove.dataset.remove = place.id;
            remove.setAttribute('aria-label', `Удалить ${place.name}`);
            remove.textContent = '×';
            chip.append(remove);
        }
        els.cities.append(chip);
    });

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'chip chip-add';
    addBtn.id = 'add-city-btn';
    addBtn.textContent = '+ Добавить город';
    els.cities.append(addBtn);
}
getWeather({ lat: 55.75, lon: 37.62 }).then(renderWeather)
state.main = makePlace({ kind: 'geo', name: 'Москва', lat: 55.75, lon: 37.62 }); activeId = state.main.id; renderCities()

async function loadActive() {
    const place = getPlace(activeId);
    if (!place) {
        setView('empty');
        return;
    }

    const myRequest = ++requestCounter;
    setView('loading');
    setRefreshing(true);

    try {
        const data = cache[place.id] ?? (await getWeather(place));
        if (myRequest !== requestCounter) return; 
        cache[place.id] = data;
        renderWeather(data);
        setView('success');
    } catch {
        if (myRequest !== requestCounter) return;
        els.errorText.textContent = 'Не получилось получить прогноз. Проверьте соединение и попробуйте ещё раз.';
        setView('error');
    } finally {
        if (myRequest === requestCounter) setRefreshing(false);
    }
}

function selectCity(id) {
    activeId = id;
    renderCities();
    loadActive();
}

function refresh() {
    cache = {};
    loadActive();
}