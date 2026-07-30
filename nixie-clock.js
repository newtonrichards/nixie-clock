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
	img.style.position = 'absolute';
	img.style.top = '0px';
	img.style.height = '1280px';
	img.style.width = width + 'px';
	img.style.zIndex = isForeground ? '2' : '1';
	img.src = src;
	return img;
}

// =========================================================
// ANIMATION CLASSES
// =========================================================

class BaseAnimation {
	constructor(element, keyframes, timing) {
		this.element = element;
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

	get startTime() {
		return this.waapiAnim ? this.waapiAnim.startTime : null;
	}

	set startTime(time) {
		if (this.waapiAnim) this.waapiAnim.startTime = time;
	}
}

class HueAnimation extends BaseAnimation {
	constructor(element, dayHues = [310, 0, 40, 100, 180, 232, 270]) {
		const keyframes = [];
		
		dayHues.forEach((hue, index) => {
			keyframes.push({
				filter: `hue-rotate(${hue}deg)`,
				offset: index / dayHues.length,
				easing: 'steps(1, end)'
			});
		});
		
		keyframes.push({
			filter: `hue-rotate(${dayHues[0]}deg)`,
			offset: 1
		});

		const timing = { 
			duration: dayHues.length * Time.DAY, 
			iterations: Infinity 
		};

		super(element, keyframes, timing);
	}
}

class PulseAnimation extends BaseAnimation {
	constructor(element) {
		const keyframes = [
			{ opacity: 1.0, offset: 0, easing: 'cubic-bezier(0.32, 0, 0.67, 0)' },
			{ opacity: 0.0, offset: 0.75, easing: 'step-end' },
			{ opacity: 0.0, offset: 1.0 }
		];
		
		const timing = { 
			duration: Time.SECOND, 
			iterations: Infinity 
		};

		super(element, keyframes, timing);
	}
}

class SlideAnimation extends BaseAnimation {
	constructor(element, sequenceArray, durationMs, tubeWidth) {
		const keyframes = SlideAnimation.generateSteppedKeyframes(sequenceArray, tubeWidth);
		const timing = { 
			duration: durationMs, 
			iterations: Infinity, 
			easing: 'linear' 
		};
		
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
		this.animations = new Map();
	}
	
	mount(container, xOffset, syncedStartTime) {
		this.bgElement.style.left = xOffset + 'px';
		this.fgElement.style.left = xOffset + 'px';
		container.appendChild(this.bgElement);
		container.appendChild(this.fgElement);
		this.animations.forEach(anim => anim.play(syncedStartTime));
	}

	unmount() {
		if (this.bgElement.parentNode) this.bgElement.parentNode.removeChild(this.bgElement);
		if (this.fgElement.parentNode) this.fgElement.parentNode.removeChild(this.fgElement);
		this.animations.forEach(anim => anim.cancel());
	}

	sync(syncedStartTime) {
		this.animations.forEach(anim => {
			if (anim.waapiAnim) anim.startTime = syncedStartTime;
		});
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
		this.animations.set('color', new HueAnimation(this.fgElement));
	}
}

class ColonTube extends Tube {
	constructor() {
		super(250, 'colon');
		this.animations.set('pulse', new PulseAnimation(this.fgElement));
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
		this.fgElement.style.objectFit = 'none';
		this.fgElement.style.objectPosition = '0px 0px';
		
		this.animations.set('slide', new SlideAnimation(this.fgElement, sequenceArray, durationMs, this.width));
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
		this.animations.get('slide').updateSequence(newSequence);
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
		this.animations.get('slide').updateSequence(newSequence);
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
	constructor() {
		this.element = document.createElement('div');
		this.element.style.position = 'absolute';
		this.element.style.top = '50%';
		this.element.style.left = '50%';
		this.element.style.height = '1280px';
		this.element.style.transformOrigin = 'center center';
		
		// Hardcoded maximum format level to expose all fractional tubes
		this.maxFormatLevel = 4;
		this.formatLevel = 1; 
		this.activeComponents = [];
		this.currentWidth = 0;

		this.bookendLeft = new Bookend(true);
		this.hoursTens = new HoursTensTube();
		this.hoursOnes = new HoursOnesTube();
		this.colon1 = new ColonTube();
		this.minTens = new Base6Tube(Time.HOUR);
		this.minOnes = new Base10Tube(10 * Time.MINUTE);
		this.colon2 = new ColonTube();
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
				comp.mount(this.element, currentX, syncedStartTime);
			} else {
				comp.bgElement.style.left = currentX + 'px';
				comp.fgElement.style.left = currentX + 'px';
			}
			currentX += comp.width;
		});
		
		this.activeComponents = newComps;
		this.currentWidth = currentX;
		this.element.style.width = this.currentWidth + 'px';
	}

	setCivilianFormat(isCivilian) {
		this.hoursTens.setFormat(isCivilian);
		this.hoursOnes.setFormat(isCivilian);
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

class NixieClock {
	constructor(container) {
		this.container = container;
		this.wakeLock = null; // Wake Lock reference
		
		this.wrapper = document.createElement('div');
		this.wrapper.style.position = 'fixed';
		this.wrapper.style.top = '0px';
		this.wrapper.style.left = '0px';
		this.wrapper.style.width = '100vw';
		this.wrapper.style.height = '100vh';
		this.wrapper.style.backgroundColor = '#24343c';
		this.wrapper.style.overflow = 'hidden';
		this.container.appendChild(this.wrapper);
		
		this.frame = new Frame();
		this.wrapper.appendChild(this.frame.element);
		
		// Full-screen introductory overlay
		this.overlay = document.createElement('div');
		this.overlay.style.position = 'fixed';
		this.overlay.style.top = '0px';
		this.overlay.style.left = '0px';
		this.overlay.style.width = '100vw';
		this.overlay.style.height = '100vh';
		this.overlay.style.backgroundColor = '#1a252b';
		this.overlay.style.zIndex = '9999';
		this.overlay.style.display = 'flex';
		this.overlay.style.flexDirection = 'column';
		this.overlay.style.justifyContent = 'center';
		this.overlay.style.alignItems = 'center';
		this.overlay.style.color = '#ffffff';
		this.overlay.style.fontFamily = 'sans-serif';
		this.overlay.style.cursor = 'pointer';
		
		this.overlay.innerHTML = `
			<h1 style="font-weight: normal; margin-bottom: 40px; letter-spacing: 2px;">Project Nixie Clock</h1>
			<div style="font-size: 24px; line-height: 2; text-align: center;">
				<div><strong>Desktop:</strong> Click anywhere or press 'F'</div>
				<div><strong>Tablet:</strong> Tap anywhere</div>
				<div style="margin-top: 30px; font-size: 18px; color: #888;">(This will enter full-screen mode and reveal the clock)</div>
			</div>
		`;
		
		// Automatically hide the overlay if launched natively as a PWA
		const isStandalone = window.matchMedia('(display-mode: fullscreen)').matches || 
		                     window.matchMedia('(display-mode: standalone)').matches || 
		                     navigator.standalone;
		                     
		if (isStandalone) {
			this.overlay.style.display = 'none';
		}
		
		this.container.appendChild(this.overlay);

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

	init() {
		this.frame.setFormatLevel(1, null);
		this.scaleFrame();
		
		this.synchronizer.init();
		this.requestWakeLock();
		
		window.addEventListener('resize', () => this.scaleFrame());

		// Re-acquire the wake lock if the user minimizes and then restores the PWA
		document.addEventListener('visibilitychange', () => {
			if (this.wakeLock !== null && document.visibilityState === 'visible') {
				this.requestWakeLock();
			}
		});

		this.overlay.addEventListener('click', () => {
			this.overlay.style.display = 'none';
			if (!document.fullscreenElement) {
				this.toggleFullScreen();
			}
		});

		this.wrapper.addEventListener('click', (event) => {
			if (this.overlay.style.display === 'none') {
				if (!document.fullscreenElement && !window.matchMedia('(display-mode: fullscreen)').matches) {
					this.toggleFullScreen();
				} else {
					if (event.clientX < window.innerWidth / 2) {
						this.frame.setFormatLevel(this.frame.formatLevel - 1, this.synchronizer.lastSyncedTime);
					} else {
						this.frame.setFormatLevel(this.frame.formatLevel + 1, this.synchronizer.lastSyncedTime);
					}
					this.scaleFrame();
				}
			}
		});

		document.addEventListener('keydown', (event) => {
			const key = event.key;
			if (key.toLowerCase() === 'c') {
				this.frame.setCivilianFormat(true);
			} else if (key.toLowerCase() === 'm') {
				this.frame.setCivilianFormat(false);
			} else if (key.toLowerCase() === 'f') {
				if (this.overlay.style.display !== 'none') {
					this.overlay.style.display = 'none';
				}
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
// APPLICATION ENTRY POINT
// =========================================================

{
	document.body.style.margin = '0px';
	document.body.style.padding = '0px';
	
	const clock = new NixieClock(document.body);
	clock.init();
}