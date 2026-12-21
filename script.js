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