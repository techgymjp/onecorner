// Google AdMob の広告。アプリのときだけ動き、Web 版では何もしない。
// 構成は techgymjp/jet-fighter と techgymjp/corner-kick の ads.js と同じ
import { AD_MODE } from './ads-config.js';
import { plugin } from './native.js';

const UNITS = {
  // Google 公式のテスト用
  test: {
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
    banner: 'ca-app-pub-3940256099942544/6300978111',
  },
  // 本番（AdMob の「コーナーの神」Android）。空の種類は、本番ビルドでは出さない
  production: {
    interstitial: 'ca-app-pub-6411535997477460/2589123283',
    rewarded: 'ca-app-pub-6411535997477460/3469235319',
    banner: 'ca-app-pub-6411535997477460/3902204954',
  },
};
const RETRY = 20000; // 読み込みに失敗したら、少し待ってもう一度（ミリ秒）

const testing = AD_MODE !== 'production', ids = UNITS[testing ? 'test' : 'production'];
const AdMob = Object.values(ids).some(Boolean) ? plugin('AdMob') : null;
let ready = false, showing = false, privacy = false, away = () => {};
const waiting = {}; // 出している広告が閉じた時に呼ぶ
const slots = {
  interstitial: { loaded: false, pending: null, load: () => AdMob.prepareInterstitial({ adId: ids.interstitial, isTesting: testing }) },
  rewarded: { loaded: false, pending: null, load: () => AdMob.prepareRewardVideoAd({ adId: ids.rewarded, isTesting: testing }) },
};

function prepare(kind) {
  const s = slots[kind];
  if (!ready || !ids[kind]) return Promise.resolve(false);
  if (s.loaded) return Promise.resolve(true);
  s.pending ??= s.load().then(() => (s.loaded = true), () => { setTimeout(() => prepare(kind), RETRY); return false; }).finally(() => { s.pending = null; });
  return s.pending;
}
const loaded = (kind, ms) => Promise.race([prepare(kind), new Promise((r) => setTimeout(() => r(false), ms))]);

function closed(kind, result) {
  if (!waiting[kind]) return;
  const done = waiting[kind]; waiting[kind] = null; showing = false;
  away(false); sync(); prepare(kind); done(result);
}
// 全画面の広告を出し、閉じたら結果を返す
async function show(kind, ms, open) {
  if (!AdMob || !ready || showing || !ids[kind] || !(await loaded(kind, ms)) || showing) return null;
  showing = true; slots[kind].loaded = false; away(true); sync();
  return new Promise((r) => { waiting[kind] = r; open().catch(() => closed(kind, null)); });
}

// 下の中央の帯。走っている間は出さない
const banner = { want: false, state: 'none', busy: false, height: 0 }; // state: none | shown | hidden
const space = () => document.documentElement.style.setProperty('--banner', `${banner.want && banner.state === 'shown' ? banner.height : 0}px`);
async function sync() {
  if (!AdMob || !ready || !ids.banner || banner.busy) return;
  const goal = () => (banner.want && !showing ? 'shown' : banner.state === 'none' ? 'none' : 'hidden'), to = goal();
  if (to === banner.state) { space(); return; }
  banner.busy = true; let failed = false;
  try {
    if (to === 'hidden') await AdMob.hideBanner();
    else if (banner.state === 'hidden') await AdMob.resumeBanner();
    else await AdMob.showBanner({ adId: ids.banner, adSize: 'BANNER', position: 'BOTTOM_CENTER', margin: 0, isTesting: testing });
    banner.state = to;
  } catch { failed = true; }
  banner.busy = false; space();
  if (!failed && goal() !== banner.state) sync(); // 待っている間に画面が変わっていたら、追いかける
}

async function init() {
  try { await AdMob.initialize({ initializeForTesting: testing }); } catch { return; }
  // 欧州などで必要な同意の確認。確認そのものが失敗したら、いらない地域とみなして続ける
  try {
    let c = await AdMob.requestConsentInfo();
    if (c.status === 'REQUIRED' && c.isConsentFormAvailable) c = await AdMob.showConsentForm();
    ready = c.canRequestAds !== false; privacy = c.privacyOptionsRequirementStatus === 'REQUIRED';
  } catch { ready = true; }
  let earned = false;
  AdMob.addListener('bannerAdSizeChanged', (i) => { banner.height = i?.height || 0; space(); });
  AdMob.addListener('bannerAdFailedToLoad', () => { banner.height = 0; space(); });
  AdMob.addListener('interstitialAdDismissed', () => closed('interstitial', true));
  AdMob.addListener('interstitialAdFailedToShow', () => closed('interstitial', null));
  AdMob.addListener('onRewardedVideoAdShowed', () => { earned = false; });
  AdMob.addListener('onRewardedVideoAdReward', () => { earned = true; });
  AdMob.addListener('onRewardedVideoAdDismissed', () => closed('rewarded', earned ? 'rewarded' : 'skipped'));
  AdMob.addListener('onRewardedVideoAdFailedToShow', () => closed('rewarded', null));
  prepare('interstitial'); prepare('rewarded'); sync();
}

export const Ads = {
  get canReward() { return slots.rewarded.loaded; }, // 読み込めている時だけ、やり直しを案内する
  get showing() { return showing; },
  get privacy() { return privacy; },               // 「広告の設定」を出す必要があるか
  onAway(f) { away = f; },                         // 広告が出た時に true、閉じた時に false で呼ぶ
  ready: AdMob ? init() : Promise.resolve(),
  interstitial: () => show('interstitial', 3000, () => AdMob.showInterstitial()),
  rewarded: () => show('rewarded', 8000, () => AdMob.showRewardVideoAd()), // 'rewarded'（最後まで見た）/ 'skipped' / null（出せなかった）
  banner(on) { banner.want = on; space(); sync(); },
  openPrivacy: () => AdMob?.showPrivacyOptionsForm().catch(() => {}),
};
