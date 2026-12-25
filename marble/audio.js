class AudioManager {
    constructor() {
        this.baseSFX = 'sounds/';
        this.baseVoice = 'voice/';
        this.bgm = null;
        this.bgmName = null;
        // 음악 / 효과음 / 음성 켜기·끄기 (설정에서 바꿈, 브라우저에 저장)
        this.on = { music: true, sfx: true, voice: true };
        for (const k of Object.keys(this.on)) {
            try { if (localStorage.getItem('sound.' + k) === 'off') this.on[k] = false; } catch (e) { /* 저장 불가 */ }
        }
    }

    setEnabled(kind, value) {
        if (!(kind in this.on)) return;
        this.on[kind] = !!value;
        try { localStorage.setItem('sound.' + kind, value ? 'on' : 'off'); } catch (e) { /* 저장 불가 */ }
        if (kind === 'music') {
            if (!value) this.stopBGM(false);
            else if (this.bgmName) this.playBGM(this.bgmName);
        }
        window.dispatchEvent(new CustomEvent('soundsettingschanged', { detail: { kind, value: !!value } }));
    }

    playBGM(name) {
        // 같은 곡이 이미 재생 중이면 그대로 둠
        if (this.bgm && this.bgmName === name && !this.bgm.paused) return;
        this.bgmName = name;
        if (this.bgm) {
            this.bgm.pause();
            this.bgm.currentTime = 0;
            this.bgm = null;
        }
        if (!this.on.music) return;
        this.bgm = new Audio(`${this.baseSFX}${name}.mp3`);
        this.bgm.loop = true;
        const bgm = this.bgm;
        bgm.volume = 0;
        bgm.play().then(() => this.fadeIn(bgm)).catch(() => {
            // 브라우저가 자동재생을 막으면 첫 클릭/키 입력 때 다시 시도
            const retry = () => {
                document.removeEventListener('pointerdown', retry);
                document.removeEventListener('keydown', retry);
                if (this.bgm === bgm && this.on.music) bgm.play().then(() => this.fadeIn(bgm)).catch(() => {});
            };
            document.addEventListener('pointerdown', retry);
            document.addEventListener('keydown', retry);
        });
    }

    // 0.1초 동안 볼륨을 0 → 1로
    fadeIn(audio, ms = 100) {
        const start = performance.now();
        const step = (now) => {
            const t = Math.min(1, (now - start) / ms);
            audio.volume = t;
            if (t < 1 && !audio.paused) requestAnimationFrame(step);
            else audio.volume = 1;
        };
        requestAnimationFrame(step);
    }

    stopBGM(forget = true) {
        if (forget) this.bgmName = null;
        if (this.bgm) {
            this.bgm.pause();
            this.bgm.currentTime = 0;
        }
    }

    playSFX(name, volume = 1) {
        if (!this.on.sfx) return;
        const audio = new Audio(`${this.baseSFX}${name}.mp3`);
        audio.volume = volume;
        audio.play().catch(e => console.warn('Audio play blocked:', e));
    }

    playVoice(name) {
        if (!this.on.voice) return;
        const audio = new Audio(`${this.baseVoice}${name}.mp3`);
        audio.play().catch(e => console.warn('Audio play blocked:', e));
    }

    async playVoiceSequence(names) {
        if (!this.on.voice) return;
        for (const name of names) {
            await new Promise(resolve => {
                const audio = new Audio(`${this.baseVoice}${name}.mp3`);
                audio.onended = resolve;
                audio.onerror = resolve; // skip if error
                audio.play().catch(e => {
                    console.warn('Audio play blocked:', e);
                    resolve();
                });
            });
        }
    }

    playMove() {
        const n = Math.floor(Math.random() * 3) + 1; // 1 to 3
        this.playSFX(`move${n}`);
    }
}

// 전역 인스턴스
window.audioManager = new AudioManager();
