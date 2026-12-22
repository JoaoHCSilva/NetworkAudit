import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '../views/HomeView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/audit',
      name: 'audit',
      component: () => import('../views/AuditOverviewView.vue'),
    },
    {
      path: '/tnc',
      name: 'tnc',
      component: () => import('../views/TncView.vue'),
    },
    {
      path: '/dns',
      name: 'dns',
      component: () => import('../views/DnsView.vue'),
    },
    {
      path: '/tcp',
      name: 'tcp',
      component: () => import('../views/TcpView.vue'),
    },
    {
      path: '/http',
      name: 'http',
      component: () => import('../views/HttpView.vue'),
    },
    {
      path: '/tls',
      name: 'tls',
      component: () => import('../views/TlsView.vue'),
    },
    {
      path: '/speedtest',
      name: 'speedtest',
      component: () => import('../views/SpeedTestView.vue'),
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})

export default router
