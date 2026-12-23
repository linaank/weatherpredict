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