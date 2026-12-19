"""The narrator. An open synthetic voice (Kokoro, Apache-2.0), lowered and put behind iron. No real actor is imitated."""
import numpy as np, soundfile as sf, subprocess, sys, os, json
from kokoro_onnx import Kokoro
from scipy.signal import butter, sosfilt, fftconvolve, resample_poly
# The voice behind the iron is the mask's own. Every line it says is true of a mask. When it comes off, the iron goes with it and he speaks for himself.
LINES = {
 'cover': 'Every legend has a narrator. By the end of this one... you will wish you had asked who I am.',
 'again': 'Back so soon? Good. You know who I am now. Listen to what I was really telling you.',
 'waste': 'He had a machine, and one question. What is moving in there? Most people ask it once. He never stopped.',
 'eyes': 'So he took it apart, until it had no secrets left. I have seen his eyes while he works. Nobody has seen them... from closer.',
 'awaken': 'You asked what moves inside the machine. You should have asked what moves inside... him.',
 'citadel': 'By day, a student of computer science. By night, he climbs. Nobody has told him there is a top.',
 'gate': 'Other people knock. He puts his hand on the lock and listens, until it tells him how it was made.',
 'forge': 'Before any of this, he had no mask. So one night, he lit five fires... and made one. This... is where I come in.',
 'strike': 'Harder. I can take it.',
 'trials': 'Iron proves nothing in the forge. So he went out to be tested, and he took me with him.',
 'relics': 'Seven things he made. Do not take my word for them, I am hardly neutral. Pick them up.',
 'voyager': 'It knows which roads are safe, and who is lying to you on them.',
 'omen': 'He speaks. The machine plans. When the plan breaks, it writes another.',
 'eventqr': 'A gate that knows every guest by their seal.',
 'facelock': 'It opens for one face only. It has never opened... for me.',
 'agni': 'From orbit, every fire looks the same. This one learned to tell the furnace from the forest.',
 'chainflow': 'They talk. It listens, and turns the talk into work.',
 'webguard': 'It can spot a false face on an honest page. I try not to take that personally.',
 'throne': 'You have been waiting for the crown. There is none. A crown tells people who you are. A mask... makes you prove it.',
 'vigil': 'All this time, you have been watching him. You should have been watching... me.',
 'mask': 'I... am the mask. He made me, so that you would meet the work, before you met the face. You have met the work. Now... take me off.',
 'name': [('/aɪ ɐm sʊbɹˈɑːtə sˈɑːhə.', .92, .62), ('I made the mask.', .96, .30), ('I did the work.', .94, .55), ('And I am not finished.', .86, 0)],
 'contact': [('Every issue so far has had one name on the cover.', .95, .45), ('The next one has room for two.', .90, 0)],
}
HUMAN = ('name', 'contact')  # the same voice with the iron coming off it. each sentence is its own breath: (words, pace, the silence after them)
SR = 44100; rng = np.random.default_rng(4); here = os.path.dirname(os.path.abspath(__file__)); out = here + '/../public/audio/voice'
k = Kokoro(here + '/models/kokoro-v1.0.onnx', here + '/models/voices-v1.0.bin')
voice = k.get_voice_style('bm_george') * .55 + k.get_voice_style('am_onyx') * .45
def shift(x, semis, formant='shifted'):
    sf.write('/tmp/_v.wav', x, SR); r = 2 ** (semis / 12)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_v.wav', '-af', f'rubberband=pitch={r}:formant={formant}:transients=smooth', '/tmp/_w.wav'], check=True); return sf.read('/tmp/_w.wav')[0]
bp = lambda x, lo, hi: sosfilt(butter(2, [lo, hi], 'band', fs=SR, output='sos'), x)
hp = lambda x, f: sosfilt(butter(2, f, 'high', fs=SR, output='sos'), x); lp = lambda x, f: sosfilt(butter(2, f, 'low', fs=SR, output='sos'), x)
n = int(SR * 2.6); t = np.arange(n) / SR
hall = [lp(rng.standard_normal(n), 3800) * np.exp(-t * 2.7) * np.clip(t / .03, 0, 1) for _ in (0, 1)]; hall = [h / np.sqrt((h ** 2).sum()) for h in hall]
def iron(x):  # the resonance of a plate a few centimetres from the mouth
    y = x.copy()
    for ms, g in ((1.35, .34), (2.15, -.26), (3.7, .18), (6.1, .12)):
        d = int(ms * SR / 1000); z = np.zeros_like(x); z[d:] = x[:-d]; y += z * g
    return y
ACCENT = float(os.environ.get('ACCENT', 1))  # 0: none. 1: light, a Slavic edge (the default). 2: stronger
def accent(ph):  # the sounds of one language laid over another: no new voice, only different mouth-shapes. the words stay as clear as they were
    if ACCENT <= 0: return ph
    out = []
    for w in ph.split(' '):
        w = w.replace('θ', 's' if ACCENT < 2 else 't')                      # 'think' moves; the small words 'the', 'this', 'that' are left as they are, or every sentence would be a caricature
        if ACCENT >= 2 and w.strip('.,!?…ˈˌ') not in ('ðə', 'ðɪ'): w = w.replace('ð', 'd')
        if not any(k in w for k in ('fˈɜːn', 'fˈɒɹ')): w = w.replace('ɹ', 'ɾ')   # 'furnace' and 'forest' lose their meaning with a tapped r
        w = w.replace('ʊ', 'u')
        if 'ˈ' in w: w = w.replace('ɪ', 'i')                                  # only the syllable that carries the stress is made tense; 'it' and 'is' stay small.replace('ə', 'ɐ' if ACCENT >= 2 else 'ə')
        if ACCENT >= 2: w = w.replace('w', 'v').replace('ɒ', 'ɔ')
        core = w.rstrip('.,!?…'); tail = w[len(core):]
        if core and core[-1] in 'dbgz' and len(core) > 1: core = core[:-1] + {'d': 't', 'b': 'p', 'g': 'k', 'z': 's'}[core[-1]]   # a word does not end on a voiced sound
        out.append(core + tail)
    return ' '.join(out)
def fit(a, n): return np.pad(a, (0, max(0, n - len(a))))[:n]
only = sys.argv[1:]; times = {}; tp = here + '/../src/voice-times.json'
if only and os.path.exists(tp): times = json.load(open(tp))
for name, text in LINES.items():
    if only and name not in only: continue
    def say(words, pace):
        ph = words[1:] if words[0] == '/' else k.tokenizer.phonemize(words, 'en-gb')
        y, sr = k.create(accent(ph), voice=voice, speed=pace, lang='en-gb', is_phonemes=True); return resample_poly(y, 147, 80) if sr == 24000 else y
    take = f'{here}/takes/{name}.wav'   # a real recording of a line, if there is one, is always better than this
    if os.path.exists(take): x, sr = sf.read(take); x = x.mean(1) if x.ndim > 1 else x; x = resample_poly(x, SR, sr) if sr != SR else x
    elif name in HUMAN: x = np.concatenate([np.zeros(int(.4 * SR) if name == 'name' else 1)] + [p for words, pace, rest in text for p in (say(words, pace), np.zeros(int(rest * SR)))])
    else: x = say(text, .88)
    x = np.concatenate([np.zeros(2000), x, np.zeros(3000)]); N = len(x)
    off = 0. if name not in HUMAN else np.ones(N) if name == 'contact' else np.clip((np.arange(N) / SR - .5) / 2.2, 0, 1) ** .8   # how far the mask is from his mouth
    if os.path.exists(take): off = np.ones(N)
    main = .80 * fit(shift(x, -4.4, 'preserved'), N) + .20 * fit(shift(x, -4.4), N)   # lower the pitch, but keep most of the shape of the mouth: that is where the words are
    low = fit(shift(x, -12), N); v = main + .16 * (1 - .75 * off) * lp(low, 260)                          # an octave below, felt and not heard
    v = v + .10 * (1 - off) * (iron(v) - v); v = hp(v, 62)
    v = v + .42 * lp(v, 150) - .30 * bp(v, 260, 520) + .55 * bp(v, 1800, 4200) + .30 * hp(v, 5200)   # chest up, mud out, consonants forward
    e = np.sqrt(lp(v * v, 12).clip(1e-9)); ref = np.percentile(e, 92); v = v * np.minimum(1, (e / (ref * .45) + 1e-6) ** -.45).clip(0, 1.0)   # level the ends of the phrases
    v = np.tanh(v / np.abs(v).max() * 1.15)
    wet = [fftconvolve(hp(v, 220), h) for h in hall]; gap = int(.035 * SR); dry = np.pad(v, (0, n - 1)); st = np.stack([dry + (1 - .6 * fit(off + np.zeros(N), len(dry))) * .085 * np.roll(w, gap) for w in wet], 1)   # the hall answers after the word, softly
    end = min(len(st), N + int(1.3 * SR)); st = st[:end]; st[-SR:] *= np.linspace(1, 0, SR)[:, None] ** 1.5; st *= .86 / np.abs(st).max(); sf.write('/tmp/_o.wav', st, SR)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', '/tmp/_o.wav', '-af', 'loudnorm=I=-15:TP=-1.5:LRA=7', '-ar', '44100', '-b:a', '128k', f'{out}/{name}.mp3'], check=True)
    times[name] = round(N / SR, 2); print(name, times[name], flush=True)
json.dump(times, open(tp, 'w'))

