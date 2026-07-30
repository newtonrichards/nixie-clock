"use strict";

const CACHE_NAME = 'nixie-clock-v3';

// Every file the clock needs to run completely offline
const ASSETS = [
	'./nixie-clock.html',
	'./nixie-clock.js',
	'./manifest.json',
	'./Icon-Images/nixie-clock.ico',
	'./Icon-Images/nixie-clock-icon-192.png',
	'./Icon-Images/nixie-clock-icon-512.png',
	'./Clock-Images/bookend-left-background.png',
	'./Clock-Images/bookend-left-foreground.png',
	'./Clock-Images/bookend-right-background.png',
	'./Clock-Images/bookend-right-foreground.png',
	'./Clock-Images/colon-background.png',
	'./Clock-Images/colon-foreground.png',
	'./Clock-Images/point-background.png',
	'./Clock-Images/point-foreground.png',
	'./Clock-Images/digit-background.png',
	'./Clock-Images/digit-foreground.png'
];

self.addEventListener('install', (event) => {
	event.waitUntil(
		caches.open(CACHE_NAME).then((cache) => {
			console.log('Service Worker: Caching Files');
			return cache.addAll(ASSETS);
		}).then(() => self.skipWaiting())
	);
});

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches.keys().then((cacheNames) => {
			return Promise.all(
				cacheNames.map((cache) => {
					if (cache !== CACHE_NAME) {
						console.log('Service Worker: Clearing Old Cache');
						return caches.delete(cache);
					}
				})
			);
		}).then(() => self.clients.claim())
	);
});

self.addEventListener('fetch', (event) => {
	event.respondWith(
		fetch(event.request).then((networkResponse) => {
			// If the network request succeeds, clone it, save to cache, and serve it
			return caches.open(CACHE_NAME).then((cache) => {
				cache.put(event.request, networkResponse.clone());
				return networkResponse;
			});
		}).catch(() => {
			// If the network request fails (offline), fall back to the cache
			return caches.match(event.request);
		})
	);
});