/* Orbit · 账号层：Altare 自有后端邮箱验证码登录；收藏/设置同步保存在本地。 */
(function (w) {
  'use strict';
  var G = w.GH;
  var API = 'https://www.cqnb.kz.ci/auth';
  var TOKEN_KEY = 'orbit:altare-token';
  var USER_KEY = 'orbit:altare-user';
  var GH_KEY = 'orbit:github-account:v1';
  var PROFILE_KEY = 'orbit:profile:v1';
  var state = {
    ready: false,
    sdkError: '',
    cloud: null,
    session: null,
    user: null,
    github: G.LS.get(GH_KEY, null),
    profile: G.LS.get(PROFILE_KEY, null),
  };
  var listeners = [];
  var on = function (fn) { listeners.push(fn); };
  var emit = function (type) { listeners.forEach(function (fn) { try { fn(type, state); } catch (e) { console.warn(e); } }); };
  function token() { return localStorage.getItem(TOKEN_KEY) || ''; }
  async function req(path, opts) {
    opts = opts || {};
    var headers = {};
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (token()) headers.Authorization = 'Bearer ' + token();
    var res;
    try { res = await fetch(API + path, { method: opts.method || 'GET', headers: headers, body: opts.body }); }
    catch (e) { throw new Error('无法连接登录服务，请检查网络后重试'); }
    var j = await res.json().catch(function () { return {}; });
    if (!res.ok) throw new Error(j.error || j.message || j.detail || ('请求失败（' + res.status + '）'));
    return j;
  }
  function setUser(u) {
    state.user = u || null;
    state.session = u ? { user: u } : null;
    if (u) localStorage.setItem(USER_KEY, JSON.stringify(u)); else localStorage.removeItem(USER_KEY);
    emit('auth');
  }
  async function getSession() {
    if (!token()) { setUser(null); return null; }
    var j = await req('/me');
    var u = j.user || (j.authenticated ? j : null);
    if (!u) { localStorage.removeItem(TOKEN_KEY); setUser(null); return null; }
    setUser(u);
    return u;
  }
  async function init() {
    try { await getSession(); }
    catch (e) { try { state.user = JSON.parse(localStorage.getItem(USER_KEY) || 'null'); } catch (err) { state.user = null; } }
    state.ready = true;
    state.sdkError = '';
    emit('init');
    return state.user;
  }
  async function fetchCaptcha() {
    var res;
    try { res = await fetch(API + '/captcha'); }
    catch (e) { throw new Error('无法连接登录服务，请检查网络后重试'); }
    if (!res.ok) throw new Error('图形验证码获取失败，请重试');
    var blob = await res.blob();
    return { id: res.headers.get('X-Captcha-Id') || '', url: URL.createObjectURL(blob) };
  }
  async function sendEmailCode(email, captchaId, captcha) {
    return req('/send-code', { method: 'POST', body: JSON.stringify({ email: email, captcha_id: captchaId, captcha: captcha }) });
  }
  async function verifyEmailCode(email, code) {
    var j = await req('/verify', { method: 'POST', body: JSON.stringify({ email: email, code: code }) });
    var t = j.token || j.access_token;
    if (!t) throw new Error('登录失败：服务未返回令牌');
    localStorage.setItem(TOKEN_KEY, t);
    if (j.user) setUser(j.user); else await getSession();
    return state.user;
  }
  async function signOut() { localStorage.removeItem(TOKEN_KEY); setUser(null); }
  async function loadProfile() { return state.profile; }
  async function saveProfile(p) {
    state.profile = p;
    G.LS.set(PROFILE_KEY, p);
    emit('profile');
    return p;
  }
  function setGithub(g) {
    state.github = g || null;
    if (g) G.LS.set(GH_KEY, g); else G.LS.remove(GH_KEY);
    emit('github');
  }
  function github() { return state.github; }
  function githubToken() { return (state.github && state.github.token) || ''; }
  async function githubConnectWithToken(tok, via) {
    var res = await fetch('https://api.github.com/user', { headers: { Authorization: 'Bearer ' + tok, Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error('GitHub 令牌无效或已过期');
    var u = await res.json();
    setGithub({ token: tok, login: u.login, avatar_url: u.avatar_url, via: via || 'token' });
    return state.github;
  }
  function githubOAuthConfigured() { return false; }
  async function githubStartOAuth() { throw new Error('GitHub 一键授权未配置，请使用令牌连接'); }
  async function githubHandleCallback() { return false; }
  function githubDisconnect() { setGithub(null); }
  w.GHCloud = {
    state: state, on: on, emit: emit, init: init, getSession: getSession, signOut: signOut,
    fetchCaptcha: fetchCaptcha, sendEmailCode: sendEmailCode, verifyEmailCode: verifyEmailCode,
    loadProfile: loadProfile, saveProfile: saveProfile,
    github: github, githubToken: githubToken, githubConnectWithToken: githubConnectWithToken,
    githubStartOAuth: githubStartOAuth, githubHandleCallback: githubHandleCallback,
    githubOAuthConfigured: githubOAuthConfigured, githubDisconnect: githubDisconnect,
  };
})(window);
