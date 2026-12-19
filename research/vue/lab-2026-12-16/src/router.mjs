// Vue Router 5.7.1 probes (vue 3.5.47 in jsdom, memory history): guard order on one navigation, param-only changes,
// guard return values, next() deprecation, onError.
import { installDom } from './dom.mjs';
installDom();
const { createApp, h, onMounted, version } = await import('vue');
const { createRouter, createMemoryHistory, RouterView, onBeforeRouteUpdate, onBeforeRouteLeave, isNavigationFailure } = await import('vue-router');
console.log('vue', version);
const ev = [];
const warns = []; const ow = console.warn; console.warn = (...a) => warns.push(a.map(String).join(' ').split('\n')[0]);
const User = { name: 'User', beforeRouteEnter(to, from) { ev.push('User.beforeRouteEnter'); }, setup() {
  onMounted(() => ev.push('User.mounted'));
  onBeforeRouteUpdate(() => ev.push('User.beforeRouteUpdate'));
  onBeforeRouteLeave(() => ev.push('User.beforeRouteLeave'));
  return () => h('p', 'user'); } };
const Home = { setup: () => () => h('p', 'home') };
const router = createRouter({ history: createMemoryHistory(), routes: [
  { path: '/', component: Home },
  { path: '/users/:id', component: User, beforeEnter: () => { ev.push('route.beforeEnter'); } },
  { path: '/blocked', component: Home, beforeEnter: () => false },
  { path: '/redirect', component: Home, beforeEnter: () => '/' },
  { path: '/throws', component: Home, beforeEnter: () => { throw new Error('boom'); } },
  { path: '/next-and-return', component: Home, beforeEnter: (to, from, next) => true },
] });
router.beforeEach(() => { ev.push('global.beforeEach'); });
router.beforeResolve(() => { ev.push('global.beforeResolve'); });
router.afterEach(() => { ev.push('global.afterEach'); });
router.onError((e) => ev.push('onError: ' + e.message));
const app = createApp({ setup: () => () => h(RouterView) }); app.use(router);
await router.push('/'); await router.isReady(); app.mount('#app');
ev.length = 0; await router.push('/users/2'); await new Promise((r) => setTimeout(r, 10));
console.log('1 / -> /users/2:', ev.join(' > ')); ev.length = 0;
await router.push('/users/3'); await new Promise((r) => setTimeout(r, 10));
console.log('2 /users/2 -> /users/3:', ev.join(' > ')); ev.length = 0;
const r3 = await router.push('/blocked');
console.log('3 return false: failure =', isNavigationFailure(r3), '| current =', router.currentRoute.value.fullPath, '|', ev.join(' > ')); ev.length = 0;
await router.push('/redirect');
console.log('4 return "/": current =', router.currentRoute.value.fullPath, '|', ev.join(' > ')); ev.length = 0;
let thrown = 'none'; try { await router.push('/throws'); } catch (e) { thrown = e.message; }
console.log('5 throw: push rejected with =', thrown, '|', ev.join(' > ')); ev.length = 0;
warns.length = 0;
const r6 = await Promise.race([router.push('/next-and-return').then(() => 'resolved', (e) => 'rejected: ' + e.message), new Promise((r) => setTimeout(() => r('still pending after 1s'), 1000))]);
console.log('6 guard declares next but returns true:', r6, '| current =', router.currentRoute.value.fullPath, '| warnings:', JSON.stringify(warns));
console.warn = ow;
