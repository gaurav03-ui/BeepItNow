import { useState } from 'react';
import { Flame, LogOut, Moon, Sparkles, Sun, Volume2, VolumeX } from 'lucide-react';
import { updateUserHandle, updateUserSettings } from '../lib/beepStore';
import { retroAudio } from '../lib/audio';
import type { BurnMode, UserPrivate, UserPublic } from '../types';

interface SettingsPanelProps {
  myProfile: UserPublic;
  myPrivate: UserPrivate;
  onSignOut: () => void;
}

export function SettingsPanel({ myProfile, myPrivate, onSignOut }: SettingsPanelProps) {
  const [handleDraft, setHandleDraft] = useState(myProfile.handle);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const saveHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handleDraft.trim()) return;
    await updateUserHandle(myProfile.uid, myProfile.friendCode, handleDraft);
    retroAudio.playScanSuccess();
    setSavedToast('YOUR NAME HAS BEEN UPDATED.');
  };

  const setBurnMode = async (mode: BurnMode) => {
    retroAudio.playButtonClick();
    await updateUserSettings(myProfile.uid, { burnMode: mode });
    setSavedToast(`SECRET CHAT MODE: ${mode.toUpperCase()}`);
  };

  const toggleSetting = async (
    key: 'soundEnabled' | 'darkMode' | 'cursorSparkles',
    nextVal: boolean
  ) => {
    if (key === 'soundEnabled') {
      retroAudio.enabled = nextVal;
      if (nextVal) retroAudio.playReceiveChime();
    } else {
      retroAudio.playButtonClick();
    }
    await updateUserSettings(myProfile.uid, { [key]: nextVal });
  };

  return (
    <div className="space-y-4 max-w-4xl mx-auto">
      <div className="lcd-panel p-3 flex items-center justify-between">
        <div>
          <h2 className="font-pixel-display text-[11px]">SETTINGS</h2>
          <p className="font-pixel-mono text-base opacity-85">
            CHANGE YOUR NAME, THEME, SOUND &amp; SECRET MESSAGE RULES
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            retroAudio.playButtonClick();
            onSignOut();
          }}
          className="pixel-btn px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] font-pixel-body text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          SIGN OUT
        </button>
      </div>

      {savedToast && (
        <div className="p-2.5 bg-[var(--lcd-ink)] text-[var(--lcd-bg)] font-pixel-body text-xs">
          {savedToast}
        </div>
      )}

      {/* Display Name (No Email Shown Anywhere) */}
      <section className="lcd-panel p-4 space-y-3">
        <h3 className="font-pixel-display text-[10px]">YOUR DISPLAY NAME</h3>
        <form onSubmit={(e) => void saveHandle(e)} className="flex flex-wrap gap-2">
          <input
            type="text"
            value={handleDraft}
            onChange={(e) => setHandleDraft(e.target.value)}
            maxLength={24}
            minLength={2}
            placeholder="Enter your name..."
            className="flex-1 min-w-[200px] px-3 py-2 bg-[var(--lcd-bg)] text-[var(--lcd-ink)] border-2 border-[var(--lcd-ink)] font-pixel-body text-xs"
          />
          <button
            type="submit"
            className="pixel-btn px-4 py-2 bg-[#ff2e93] text-white font-pixel-body text-xs font-bold cursor-pointer"
          >
            SAVE NAME
          </button>
        </form>
        <div className="font-pixel-mono text-sm opacity-80">
          FRIEND CODE: {myProfile.friendCode}
        </div>
      </section>

      {/* Self-Destruct Message Setting */}
      <section className="lcd-panel p-4 space-y-3">
        <div className="flex items-center gap-2 pb-2 border-b-2 border-[var(--lcd-ink)]">
          <Flame className="w-4 h-4 text-[#ff2e93]" />
          <h3 className="font-pixel-display text-[10px]">SECRET SELF-DESTRUCT MESSAGES</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(
            [
              {
                id: 'once',
                title: 'BURN AFTER 1 READ',
                desc: 'Disappears right after your friend reads it once.',
              },
              {
                id: 'timer_10s',
                title: '10S FUSE TIMER',
                desc: 'Shows for 10 seconds then self-destructs.',
              },
              {
                id: 'keep',
                title: 'SAVE HISTORY',
                desc: 'Keeps messages saved in your chat log.',
              },
            ] as const
          ).map((opt) => {
            const active = myPrivate.burnMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => void setBurnMode(opt.id)}
                className={`text-left p-3 border-2 cursor-pointer transition-transform ${
                  active
                    ? 'border-[#ff2e93] bg-[#ff2e93] text-white'
                    : 'border-[var(--lcd-ink)] bg-[var(--lcd-bg)] text-[var(--lcd-ink)]'
                }`}
              >
                <div className="font-pixel-body text-xs font-bold">{opt.title}</div>
                <div className="font-pixel-mono text-sm mt-1 opacity-90">{opt.desc}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Hardware Switches */}
      <section className="lcd-panel p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => void toggleSetting('darkMode', !myPrivate.darkMode)}
          className="p-3 border-2 border-[var(--lcd-ink)] bg-[var(--lcd-bg)] text-left flex items-center justify-between gap-2 cursor-pointer"
        >
          <div>
            <div className="font-pixel-body text-xs font-bold flex items-center gap-1.5">
              {myPrivate.darkMode ? <Moon className="w-4 h-4 text-[#ff2e93]" /> : <Sun className="w-4 h-4 text-[#ff2e93]" />}
              DISPLAY MODE
            </div>
            <div className="font-pixel-mono text-sm opacity-80">
              {myPrivate.darkMode ? 'NIGHT PHOSPHOR DARK' : 'CLASSIC 90S GREEN LCD'}
            </div>
          </div>
          <span className="px-2 py-1 border border-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold">
            {myPrivate.darkMode ? 'DARK' : 'LIGHT'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void toggleSetting('soundEnabled', !myPrivate.soundEnabled)}
          className="p-3 border-2 border-[var(--lcd-ink)] bg-[var(--lcd-bg)] text-left flex items-center justify-between gap-2 cursor-pointer"
        >
          <div>
            <div className="font-pixel-body text-xs font-bold flex items-center gap-1.5">
              {myPrivate.soundEnabled ? <Volume2 className="w-4 h-4 text-[#ff2e93]" /> : <VolumeX className="w-4 h-4" />}
              8-BIT SOUND FX
            </div>
            <div className="font-pixel-mono text-sm opacity-80">
              PAGER BEEPS &amp; FX
            </div>
          </div>
          <span className="px-2 py-1 border border-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold">
            {myPrivate.soundEnabled ? 'ON' : 'MUTE'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => void toggleSetting('cursorSparkles', !myPrivate.cursorSparkles)}
          className="p-3 border-2 border-[var(--lcd-ink)] bg-[var(--lcd-bg)] text-left flex items-center justify-between gap-2 cursor-pointer"
        >
          <div>
            <div className="font-pixel-body text-xs font-bold flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-[#ff2e93]" />
              PIXEL SPARKLES
            </div>
            <div className="font-pixel-mono text-sm opacity-80">
              GLITTERY CURSOR TRAIL
            </div>
          </div>
          <span className="px-2 py-1 border border-[var(--lcd-ink)] font-pixel-body text-[10px] font-bold">
            {myPrivate.cursorSparkles ? 'ON' : 'OFF'}
          </span>
        </button>
      </section>
    </div>
  );
}
