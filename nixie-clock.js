"use strict";

// =========================================================
// CONSTANTS
// =========================================================

class Time {
	static SECOND = 1000;
	static MINUTE = 60000;
	static HOUR = 3600000;
	static DAY = 86400000;
}

// =========================================================
// UTILITIES
// =========================================================

function createImageElement(width, isForeground, src) {
	const img = document.createElement('img');
	img.classList.add('clock-image');
	img.style.width = width + 'px';
	img.style.zIndex = isForeground ? '2' : '1';
	img.src = src;
	return img;
}

// =========================================================
// DISPLAY EFFECTS ABSTRACTION HIERARCHY
// =========================================================

class DisplayEffect {
	constructor(element) {
		if (new.target === DisplayEffect) {
			throw new TypeError("Cannot construct Abstract DisplayEffect instances directly");
		}
		this.element = element;
	}

	play(syncedStartTime) {}
	cancel() {}
	sync(syncedStartTime) {}
}

class WAAPIAnimation extends DisplayEffect {
	constructor(element, keyframes, timing) {
		super(element);
		this.keyframes = keyframes;
		this.timing = timing;
		this.waapiAnim = null;
	}

	play(syncedStartTime) {
		if (this.waapiAnim) this.waapiAnim.cancel();
		this.waapiAnim = this.element.animate(this.keyframes, this.timing);
		
		if (syncedStartTime != null) {
			this.waapiAnim.startTime = syncedStartTime;
		}
	}

	cancel() {
		if (this.waapiAnim) {
			this.waapiAnim.cancel();
			this.waapiAnim = null;
		}
	}

	sync(syncedStartTime) {
		if (this.waapiAnim) {
			this.waapiAnim.startTime = syncedStartTime;
		}
	}

	get startTime() {
		return this.waapiAnim ? this.waapiAnim.startTime : null;
	}
}

class StaticFilterEffect extends DisplayEffect {
	constructor(element, updateIntervalMs) {
		super(element);
		this.updateIntervalMs = updateIntervalMs;
		this.timerId = null;
		this.syncedStartTime = 0;
	}

	play(syncedStartTime) {
		this.cancel();
		if (syncedStartTime != null) {
			this.syncedStartTime = syncedStartTime;
		}
		this.update();
		this.timerId = setInterval(() => this.update(), this.updateIntervalMs);
	}

	cancel() {
		if (this.timerId) {
			clearInterval(this.timerId);
			this.timerId = null;
		}
	}

	sync(syncedStartTime) {
		this.syncedStartTime = syncedStartTime;
		this.update();
	}

	update() {}

	getEffectiveTime() {
		const now = document.timeline ? document.timeline.currentTime : performance.now();
		return now - this.syncedStartTime;
	}
}

// =========================================================
// SPECIFIC EFFECTS
// =========================================================

class HueShiftEffect extends StaticFilterEffect {
	constructor(element, dayHues = [310, 0, 40, 100, 180, 232, 270]) {
		super(element, 60000); 
		this.dayHues = dayHues;
	}

	update() {
		const timeElapsed = this.getEffectiveTime(); 
		const msInDay = Time.DAY;
		
		let dayOfWeek = Math.floor(timeElapsed / msInDay);
		dayOfWeek = ((dayOfWeek % this.dayHues.length) + this.dayHues.length) % this.dayHues.length;
		const currentHue = this.dayHues[dayOfWeek];
		
		this.element.style.filter = `hue-rotate(${currentHue}deg)`;
	}
}

class PulseAnimation extends WAAPIAnimation {
	constructor(element, isSmooth = false, durationMs = 1000) {
		super(element, PulseAnimation.getKeyframes(isSmooth), { duration: durationMs, iterations: Infinity });
		this.isSmooth = isSmooth;
		this.durationMs = durationMs;
	}

	static getKeyframes(isSmooth) {
		if (isSmooth) {
			return [
				{ opacity: 1.0, offset: 0, easing: 'cubic-bezier(0.32, 0, 0.67, 0)' },
				{ opacity: 0.0, offset: 0.75, easing: 'step-end' },
				{ opacity: 0.0, offset: 1.0 }
			];
		} else {
			return [
				{ opacity: 1.0, offset: 0, easing: 'step-end' },
				{ opacity: 0.0, offset: 0.5, easing: 'step-end' },
				{ opacity: 0.0, offset: 1.0 }
			];
		}
	}

	setModeAndRate(isSmooth, durationMs) {
		if (this.isSmooth === isSmooth && this.durationMs === durationMs) return;
		this.isSmooth = isSmooth;
		this.durationMs = durationMs;
		
		const syncedTime = this.startTime;
		this.keyframes = PulseAnimation.getKeyframes(isSmooth);
		this.timing.duration = durationMs;
		this.play(syncedTime); 
	}
}

class SlideAnimation extends WAAPIAnimation {
	constructor(element, sequenceArray, durationMs, tubeWidth) {
		const keyframes = SlideAnimation.generateSteppedKeyframes(sequenceArray, tubeWidth);
		const timing = { duration: durationMs, iterations: Infinity, easing: 'linear' };
		super(element, keyframes, timing);
		this.durationMs = durationMs;
		this.tubeWidth = tubeWidth;
	}

	static getDigitOffset(digit, tubeWidth) {
		if (digit === 'blank') return `-${tubeWidth * 10}px 0px`;
		return `-${digit * tubeWidth}px 0px`;
	}

	static generateSteppedKeyframes(sequenceArray, tubeWidth) {
		const keyframes = [];
		const len = sequenceArray.length;
		for (let i = 0; i < len; i++) {
			keyframes.push({
				objectPosition: SlideAnimation.getDigitOffset(sequenceArray[i], tubeWidth),
				offset: i / len,
				easing: 'step-end'
			});
		}
		keyframes.push({
			objectPosition: SlideAnimation.getDigitOffset(sequenceArray[0], tubeWidth),
			offset: 1
		});
		return keyframes;
	}

	updateSequence(newSequenceArray) {
		const syncedTime = this.startTime;
		this.keyframes = SlideAnimation.generateSteppedKeyframes(newSequenceArray, this.tubeWidth);
		this.play(syncedTime);
	}
}

// =========================================================
// ARCHITECTURE CLASSES
// =========================================================

class Component {
	constructor(width, baseName) {
		if (new.target === Component) {
			throw new TypeError("Cannot construct Abstract Component instances directly");
		}
		this.width = width;
		this.bgElement = createImageElement(this.width, false, `Clock-Images/${baseName}-background.png`);
		this.fgElement = createImageElement(this.width, true, `Clock-Images/${baseName}-foreground.png`);
		this.effects = new Map();
	}
	
	mount(bgContainer, fgContainer, xOffset, syncedStartTime) {
		this.bgElement.style.left = xOffset + 'px';
		this.fgElement.style.left = xOffset + 'px';
		bgContainer.appendChild(this.bgElement);
		fgContainer.appendChild(this.fgElement);
		this.effects.forEach(effect => effect.play(syncedStartTime));
	}

	unmount() {
		if (this.bgElement.parentNode) this.bgElement.parentNode.removeChild(this.bgElement);
		if (this.fgElement.parentNode) this.fgElement.parentNode.removeChild(this.fgElement);
		this.effects.forEach(effect => effect.cancel());
	}

	sync(syncedStartTime) {
		this.effects.forEach(effect => effect.sync(syncedStartTime));
	}
}

class Bookend extends Component {
	constructor(isLeft) {
		super(25, isLeft ? 'bookend-left' : 'bookend-right');
	}
}

class Tube extends Component {
	constructor(width, baseName) {
		if (new.target === Tube) {
			throw new TypeError("Cannot construct Abstract Tube instances directly");
		}
		super(width, baseName);
		this.effects.set('color', new HueShiftEffect(this.fgElement));
	}
}

class ColonTube extends Tube {
	constructor(isSmooth, durationMs) {
		super(250, 'colon');
		this.effects.set('pulse', new PulseAnimation(this.fgElement, isSmooth, durationMs));
	}

	setPulseConfig(isSmooth, durationMs) {
		this.effects.get('pulse').setModeAndRate(isSmooth, durationMs);
	}
}

class PointTube extends Tube {
	constructor() {
		super(250, 'point');
	}
}

class DigitTube extends Tube {
	constructor(sequenceArray, durationMs) {
		if (new.target === DigitTube) {
			throw new TypeError("Cannot construct Abstract DigitTube instances directly");
		}
		super(500, 'digit');
		this.fgElement.classList.add('digit-fg');
		this.effects.set('slide', new SlideAnimation(this.fgElement, sequenceArray, durationMs, this.width));
	}
}

class HoursTensTube extends DigitTube {
	static MILITARY_SEQUENCE = [
		0,0,0,0,0,0,0,0,0,0,
		1,1,1,1,1,1,1,1,1,1,
		2,2,2,2
	];

	static CIVILIAN_SEQUENCE = [
		1, 'blank', 'blank', 'blank', 'blank', 'blank', 'blank', 'blank', 'blank', 'blank',
		1, 1, 1, 'blank', 'blank', 'blank', 'blank', 'blank', 'blank', 'blank', 'blank', 'blank',
		1, 1
	];

	constructor() {
		super(HoursTensTube.MILITARY_SEQUENCE, Time.DAY);
	}

	setFormat(isCivilian) {
		const newSequence = isCivilian ? HoursTensTube.CIVILIAN_SEQUENCE : HoursTensTube.MILITARY_SEQUENCE;
		this.effects.get('slide').updateSequence(newSequence);
	}
}

class HoursOnesTube extends DigitTube {
	static MILITARY_SEQUENCE = [
		0,1,2,3,4,5,6,7,8,9,
		0,1,2,3,4,5,6,7,8,9,
		0,1,2,3
	];

	static CIVILIAN_SEQUENCE = [
		2, 1, 2, 3, 4, 5, 6, 7, 8, 9,
		0, 1, 2, 1, 2, 3, 4, 5, 6, 7, 8, 9,
		0, 1
	];

	constructor() {
		super(HoursOnesTube.MILITARY_SEQUENCE, Time.DAY);
	}

	setFormat(isCivilian) {
		const newSequence = isCivilian ? HoursOnesTube.CIVILIAN_SEQUENCE : HoursOnesTube.MILITARY_SEQUENCE;
		this.effects.get('slide').updateSequence(newSequence);
	}
}

class Base10Tube extends DigitTube {
	constructor(durationMs) {
		super([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], durationMs);
	}
}

class Base6Tube extends DigitTube {
	constructor(durationMs) {
		super([0, 1, 2, 3, 4, 5], durationMs);
	}
}

class Frame {
	constructor(isSmoothPulse, pulseDurationMs) {
		this.element = document.getElementById('clock-frame');
		this.bgLayer = document.getElementById('bg-layer');
		this.fgLayer = document.getElementById('fg-layer');
		
		this.maxFormatLevel = 4;
		this.formatLevel = 0; 
		this.activeComponents = [];
		this.currentWidth = 0;

		this.bookendLeft = new Bookend(true);
		this.hoursTens = new HoursTensTube();
		this.hoursOnes = new HoursOnesTube();
		this.colon1 = new ColonTube(isSmoothPulse, pulseDurationMs);
		this.minTens = new Base6Tube(Time.HOUR);
		this.minOnes = new Base10Tube(10 * Time.MINUTE);
		this.colon2 = new ColonTube(isSmoothPulse, pulseDurationMs);
		this.secTens = new Base6Tube(Time.MINUTE);
		this.secOnes = new Base10Tube(10 * Time.SECOND);
		this.point = new PointTube();
		this.f1 = new Base10Tube(Time.SECOND); // .f
		this.f2 = new Base10Tube(100);         // .ff
		this.f3 = new Base10Tube(10);          // .fff
		this.bookendRight = new Bookend(false);
	}

	getFormatComponents(level) {
		const comps = [
			this.bookendLeft, 
			this.hoursTens, this.hoursOnes, 
			this.colon1, 
			this.minTens, this.minOnes
		];
		
		if (level >= 1) comps.push(this.colon2, this.secTens, this.secOnes);
		if (level >= 2) comps.push(this.point, this.f1);
		if (level >= 3) comps.push(this.f2);
		if (level >= 4) comps.push(this.f3);
		
		comps.push(this.bookendRight);
		return comps;
	}

	setFormatLevel(level, syncedStartTime) {
		this.formatLevel = Math.max(0, Math.min(this.maxFormatLevel, level));
		const newComps = this.getFormatComponents(this.formatLevel);
		
		this.activeComponents.forEach(comp => {
			if (!newComps.includes(comp)) {
				comp.unmount();
			}
		});
		
		let currentX = 0;
		newComps.forEach(comp => {
			if (!this.activeComponents.includes(comp)) {
				comp.mount(this.bgLayer, this.fgLayer, currentX, syncedStartTime);
			} else {
				comp.bgElement.style.left = currentX + 'px';
				comp.fgElement.style.left = currentX + 'px';
			}
			currentX += comp.width;
		});
		
		this.activeComponents = newComps;
		this.currentWidth = currentX;
		
		this.element.style.width = this.currentWidth + 'px';
		this.bgLayer.style.width = this.currentWidth + 'px';
		this.fgLayer.style.width = this.currentWidth + 'px';
	}

	setCivilianFormat(isCivilian) {
		this.hoursTens.setFormat(isCivilian);
		this.hoursOnes.setFormat(isCivilian);
	}

	setColonPulseConfig(isSmooth, durationMs) {
		this.colon1.setPulseConfig(isSmooth, durationMs);
		this.colon2.setPulseConfig(isSmooth, durationMs);
	}

	sync(syncedStartTime) {
		this.activeComponents.forEach(comp => comp.sync(syncedStartTime));
	}
}

// =========================================================
// SYNCHRONIZATION ENGINE
// =========================================================

class Synchronizer {
	constructor(syncCallback) {
		this.syncCallback = syncCallback;
		
		this.REALTIME = true;
		this.DAY_OFFSET = 7;
		this.ADVANCED = 5000;
		this.lastSyncedTime = null;
	}

	init() {
		this.resyncAnimations();
		this.scheduleDSTSync();

		document.addEventListener("visibilitychange", () => {
			if (document.visibilityState === 'visible') {
				this.resyncAnimations();
			}
		});

		setInterval(() => this.resyncAnimations(), 300000);
	}

	resyncAnimations() {
		let timelineNow;
		let baseDelay;

		if (!this.REALTIME) {
			timelineNow = document.timeline.currentTime || performance.now();
			baseDelay = (- (this.DAY_OFFSET * Time.DAY)) + this.ADVANCED;
		} else {
			let attempts = 0;
			let timelineBefore, wallClock, timelineAfter;

			do {
				timelineBefore = document.timeline.currentTime || performance.now();
				wallClock = Date.now();
				timelineAfter = document.timeline.currentTime || performance.now();
				attempts++;
			} while (timelineAfter - timelineBefore > 2 && attempts < 5);

			timelineNow = (timelineBefore + timelineAfter) / 2;
			const nowLocal = new Date(wallClock);

			const trueTimeSinceWeekStart = (nowLocal.getDay() * Time.DAY) + 
			                               (nowLocal.getHours() * Time.HOUR) + 
			                               (nowLocal.getMinutes() * Time.MINUTE) + 
			                               (nowLocal.getSeconds() * Time.SECOND) + 
			                               nowLocal.getMilliseconds();

			baseDelay = -trueTimeSinceWeekStart;
		}

		const syncedStartTime = timelineNow + baseDelay;
		this.lastSyncedTime = syncedStartTime;
		this.syncCallback(syncedStartTime);
	}

	getNextDSTTarget(nowLocal) {
		const targetHours = [23, 0, 1, 2, 3, 4];
		let nextTargetTime = Infinity;

		targetHours.forEach(hour => {
			const testDate = new Date(nowLocal);
			testDate.setHours(hour, 0, 0, 0);

			if (testDate.getTime() <= nowLocal.getTime()) {
				testDate.setDate(testDate.getDate() + 1);
			}

			if (testDate.getTime() < nextTargetTime) {
				nextTargetTime = testDate.getTime();
			}
		});

		return new Date(nextTargetTime);
	}

	scheduleDSTSync() {
		if (!this.REALTIME) return;

		const nowLocal = new Date();
		const nextTarget = this.getNextDSTTarget(nowLocal);
		const timeUntilTarget = nextTarget.getTime() - nowLocal.getTime();
		const wakeUpLeadTime = 1000; 

		if (timeUntilTarget > wakeUpLeadTime) {
			setTimeout(() => this.scheduleDSTSync(), timeUntilTarget - wakeUpLeadTime);
		} else {
			const poll = () => {
				if (Date.now() >= nextTarget.getTime() + 50) {
					this.resyncAnimations();
					this.scheduleDSTSync(); 
				} else {
					setTimeout(poll, 10);
				}
			};
			poll();
		}
	}
}

// =========================================================
// MAIN CLOCK CONTROLLER
// =========================================================

class NixieClock {
	constructor() {
		this.wakeLock = null;
		this.isCivilianFormat = false;
		this.brightness = 1.0;
		
		// Auto-detect device capability for defaults
		const isTouchScreen = window.matchMedia("(pointer: coarse)").matches;
		this.isSmoothPulse = isTouchScreen; // Touch = pulse, Desktop = blink
		this.pulseDurationMs = isTouchScreen ? 1000 : 2000; // Touch = fast, Desktop = slow
		
		this.wrapper = document.getElementById('clock-wrapper');
		this.frame = new Frame(this.isSmoothPulse, this.pulseDurationMs);
		
		this.synchronizer = new Synchronizer((syncedStartTime) => {
			this.frame.sync(syncedStartTime);
		});
	}

	async requestWakeLock() {
		if ('wakeLock' in navigator) {
			try {
				this.wakeLock = await navigator.wakeLock.request('screen');
				this.wakeLock.addEventListener('release', () => {
					console.log('Screen Wake Lock was released');
				});
				console.log('Screen Wake Lock is active');
			} catch (err) {
				console.error(`${err.name}, ${err.message}`);
			}
		}
	}

	scaleFrame() {
		const clockWidth = this.frame.currentWidth;
		const clockHeight = 1280;
		const scaleX = window.innerWidth / clockWidth;
		const scaleY = window.innerHeight / clockHeight;
		const scale = Math.min(scaleX, scaleY);
		
		this.frame.element.style.transform = `translate(-50%, -50%) scale(${scale})`;
	}

	toggleFullScreen() {
		if (!document.fullscreenElement) {
			document.documentElement.requestFullscreen().catch(err => {
				console.warn(`Error attempting to enable fullscreen: ${err.message}`);
			});
		} else {
			document.exitFullscreen();
		}
	}

	adjustBrightness(deltaAmount) {
		let newBrightness = this.brightness + (deltaAmount * 0.1);
		newBrightness = Math.max(0.1, Math.min(1.0, newBrightness));
		
		this.brightness = newBrightness;
		this.frame.fgLayer.style.filter = `brightness(${this.brightness})`;
	}

	toggleMilitaryTime() {
		this.isCivilianFormat = !this.isCivilianFormat;
		this.frame.setCivilianFormat(this.isCivilianFormat);
	}

	cycleDisplayMode() {
		const nextLevel = (this.frame.formatLevel + 1) % (this.frame.maxFormatLevel + 1);
		this.frame.setFormatLevel(nextLevel, this.synchronizer.lastSyncedTime);
		this.scaleFrame();
	}

	setPulseConfig(isSmooth, durationMs) {
		this.isSmoothPulse = isSmooth;
		this.pulseDurationMs = durationMs;
		this.frame.setColonPulseConfig(this.isSmoothPulse, this.pulseDurationMs);
	}

	init() {
		this.frame.setFormatLevel(0, null); 
		this.scaleFrame();
		
		this.synchronizer.init();
		this.requestWakeLock();
		
		window.addEventListener('resize', () => this.scaleFrame());

		document.addEventListener('visibilitychange', () => {
			if (this.wakeLock !== null && document.visibilityState === 'visible') {
				this.requestWakeLock();
			}
		});

		document.addEventListener('keydown', (event) => {
			const key = event.key;
			if (key.toLowerCase() === 'c') {
				this.isCivilianFormat = true;
				this.frame.setCivilianFormat(this.isCivilianFormat);
			} else if (key.toLowerCase() === 'm') {
				this.isCivilianFormat = false;
				this.frame.setCivilianFormat(this.isCivilianFormat);
			} else if (key.toLowerCase() === 'f') {
				this.toggleFullScreen();
			} else if (key === 'ArrowLeft') {
				this.frame.setFormatLevel(this.frame.formatLevel - 1, this.synchronizer.lastSyncedTime);
				this.scaleFrame();
			} else if (key === 'ArrowRight') {
				this.frame.setFormatLevel(this.frame.formatLevel + 1, this.synchronizer.lastSyncedTime);
				this.scaleFrame();
			}
		});
	}
}

// =========================================================
// LEVEL 1 UI MANAGER
// =========================================================

class LevelOneUI {
	constructor() {
		this.overlay = document.getElementById('level-1-ui');
		this.isActive = false;
		this.timerId = null;
		this.ignoreNextUp = false;

		document.body.addEventListener('pointerdown', (e) => {
			if (!this.isActive) {
				this.wakeUI();
				this.ignoreNextUp = true; 
			} else {
				this.resetTimer(2000);
			}
		});

		document.body.addEventListener('pointerup', (e) => {
			if (this.ignoreNextUp) {
				setTimeout(() => { this.ignoreNextUp = false; }, 10);
			}
		});

		this.setupRegion('region-top', 'brighten');
		this.setupRegion('region-bottom', 'dim');
		this.setupRegion('region-left', 'toggleFormat');
		this.setupRegion('region-right', 'cycleMode');
		this.setupRegion('region-center', 'openSettings');
	}

	setupRegion(elementId, actionName) {
		const el = document.getElementById(elementId);
		if (!el) return;

		el.addEventListener('pointerdown', (e) => {
			if (this.isActive && !this.ignoreNextUp) {
				el.classList.add('flash');
			}
		});

		el.addEventListener('pointerup', (e) => {
			el.classList.remove('flash');
			
			if (!this.isActive || this.ignoreNextUp) return; 
			
			e.stopPropagation(); 
			
			document.dispatchEvent(new CustomEvent('clockCommand', { 
				detail: { action: actionName } 
			}));

			this.resetTimer(2000); 
		});

		el.addEventListener('pointerleave', () => el.classList.remove('flash'));
		el.addEventListener('pointercancel', () => el.classList.remove('flash'));
	}

	wakeUI() {
		this.isActive = true;
		this.overlay.classList.remove('ui-hidden');
		this.resetTimer(4000); 
	}

	hideUI() {
		this.isActive = false;
		this.overlay.classList.add('ui-hidden');
	}

	resetTimer(duration) {
		if (this.timerId) {
			clearTimeout(this.timerId);
		}
		this.timerId = setTimeout(() => {
			this.hideUI();
		}, duration);
	}
}

// =========================================================
// APPLICATION ENTRY POINT
// =========================================================

function setupCommandRouter(clock) {
	document.addEventListener('clockCommand', (e) => {
		const action = e.detail.action;
		let completionStatus = false; 

		if (action === 'brighten') {
			clock.adjustBrightness(1); 
			completionStatus = true;
		} 
		else if (action === 'dim') {
			clock.adjustBrightness(-1);
			completionStatus = true;
		} 
		else if (action === 'toggleFormat') {
			clock.toggleMilitaryTime();
			completionStatus = true;
		} 
		else if (action === 'cycleMode') {
			clock.cycleDisplayMode();
			completionStatus = true;
		} 
		else if (action === 'openSettings') {
			console.log("Level 2 UI requested. Feature pending.");
			completionStatus = true;
		}

		return completionStatus;
	});
}

function registerServiceWorker() {
	if ('serviceWorker' in navigator) {
		window.addEventListener('load', () => {
			navigator.serviceWorker.register('./sw.js')
				.then(reg => console.log('Service Worker registered.', reg))
				.catch(err => console.error('Service Worker registration failed.', err));
		});
	}
}

function main() {
	const clock = new NixieClock();
	const ui = new LevelOneUI();
	
	setupCommandRouter(clock);
	registerServiceWorker();
	
	clock.init();
}

main();